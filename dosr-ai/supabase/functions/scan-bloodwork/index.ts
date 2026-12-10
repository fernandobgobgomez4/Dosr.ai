// Supabase Edge Function: scan-bloodwork
// -----------------------------------------------------------------------------
// Vision OCR for lab photos. Receives a base64 image + the marker spec from the
// app, asks Claude vision to read the lab report, and returns
//   { values: { <markerId>: <number>, ... } }
// for the markers it can find. The DOSR-AI client (lib/scanBloodwork.ts) calls
// this via supabase.functions.invoke('scan-bloodwork').
//
// DEPLOY (one-time, from dosr-ai/):
//   1. supabase secrets set ANTHROPIC_API_KEY=sk-ant-...      # your key
//   2. apply migrations 0021 (per-user quota), 0023 (global ceiling),
//      0024 (entitlements + lifetime counters — required by the tier gate below)
//   3. supabase functions deploy scan-bloodwork
//   Optional, tunable at any time without redeploying:
//     supabase secrets set GLOBAL_SCAN_DAILY_LIMIT=200       # 0 = kill switch
//
// ── ENTITLEMENT ENFORCEMENT (P2-8) — SHIPS OFF ───────────────────────────────
// The tier lookup and the free lifetime-scan counter both run from the moment this
// deploys, but they only LOG until the flag below is on. Critically, the lifetime
// counter is NOT incremented in shadow mode — otherwise free users would burn
// their 2 scans during the observation window and hit enforcement day already
// locked out.
//     supabase secrets set SCAN_ENTITLEMENT_ENFORCE=true
// Read per invocation — no redeploy, and independent of COACH_ENTITLEMENT_ENFORCE.
// Requires REVENUECAT_API_KEY (secret v1 key) for the REST reconcile path.
//   The app already points at this project's Supabase URL, so once deployed the
//   in-app "Scan a photo" flow turns on automatically. Until then the client
//   falls back to photo-guided manual entry.
//
// Notes:
//   - verify_jwt stays ON (default): only signed-in users can call it.
//   - Model is a vision-capable Claude; bump the version string as new models
//     ship. Keep max_tokens modest — the reply is a small JSON object.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';
import { boolEnv, resolveTier } from '../_shared/entitlements.ts';

// Non-negative integer from a secret, with a fail-safe default. An absent or
// malformed value falls back to `fallback` rather than to "no limit", so a typo
// in a secret can never silently uncap spend. 0 is honoured (kill switch).
function intEnv(name: string, fallback: number): number {
  const raw = Deno.env.get(name);
  if (raw == null || raw.trim() === '') return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

const ANTHROPIC_API_KEY = Deno.env.get('ANTHROPIC_API_KEY') ?? '';
const ANTHROPIC_MODEL = Deno.env.get('ANTHROPIC_MODEL') ?? 'claude-sonnet-5';

// Supabase secrets auto-injected into every deployed Edge Function — no new
// secrets. The anon-key client only reads the caller's identity from their JWT;
// the service-role client only calls bump_ai_usage().
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

// Server-side daily cap on cloud scans, enforced via bump_ai_usage(). Fail-closed:
// any auth/quota failure returns the existing unavailable shape ({ values: {} })
// so the client falls back to manual entry and the Anthropic key is never billed.
//
// This is also the PRO limit once entitlement enforcement is on — a subscriber's
// scanning behaviour does not change.
const SCAN_DAILY_LIMIT = 10;

// ── Free-tier scan allowance (P2-8) ──────────────────────────────────────────
// LIFETIME, not per-day and not per-month. Bloodwork draws happen a few times a
// YEAR, so any periodic allowance is indistinguishable from unlimited: a monthly
// reset of even 1 scan covers more draws than a real user has. The only allowance
// that means anything here is a total.
//
// 2 rather than 1, deliberately: backlog P6 documents that the first scan
// occasionally falls back to manual entry and succeeds on retry. The counter
// increments on ATTEMPT (bump_ai_usage_lifetime mirrors bump_ai_usage — a refused
// or failed call still spends one, so a hammering client hits a wall rather than
// retrying for free), which means that known bug can eat a scan. With an
// allowance of 1 the user's single try could be consumed by it, leaving them
// convinced the feature is broken and never seeing what they'd be paying for.
// The second scan is the margin that makes the trial honest.
// 11-04: bloodwork is Pro only (Fernando), so free accounts get no scans.
const FREE_SCAN_LIFETIME_LIMIT = 0;

// Counter key in ai_usage_lifetime (0024). Distinct from the 'bloodwork' key used
// in ai_usage so the daily and lifetime counters can never be confused.
const SCAN_LIFETIME_KIND = 'bloodwork_scan';

// GLOBAL (org-wide) daily ceiling — bounds AGGREGATE Anthropic spend across all
// users, on top of the per-user cap above. The per-user cap is a fairness
// control: it stops one account running away, but total exposure is still
// 10 × N signups × day. This is the cost control. Vision calls carry a full
// image, so each one costs materially more than a coach turn — hence the much
// lower default.
//
// Tunable WITHOUT a code deploy (it is read per invocation):
//   supabase secrets set GLOBAL_SCAN_DAILY_LIMIT=400
// Set it to 0 as a kill switch — scanning then degrades to manual entry. A
// missing or malformed value falls back to the default below, never to
// "unlimited".
const GLOBAL_SCAN_DAILY_LIMIT = intEnv('GLOBAL_SCAN_DAILY_LIMIT', 200);

// Input caps. Anthropic rejects images over ~5 MB decoded; cap the marker list so
// a malformed client can't balloon the prompt.
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_MARKERS = 100;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type MarkerSpec = { id: string; name: string; unit: string };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  if (!ANTHROPIC_API_KEY) {
    // Not configured yet — tell the client so it falls back to manual entry.
    return json({ error: 'ANTHROPIC_API_KEY not set', values: {} }, 503);
  }

  let payload: { image?: string; mime?: string; markers?: MarkerSpec[] };
  try {
    payload = await req.json();
  } catch {
    return json({ error: 'invalid JSON body' }, 400);
  }

  const { image, mime = 'image/jpeg', markers = [] } = payload;
  // E10: only apps that send shape 2 read { value, unit, low, high }. Older binaries parse each result as a number
  // (an object would read NaN and the whole scan would fall back to hand entry), so they keep the old prompt and
  // reply: bare numbers, in the app's unit.
  const rich = (payload as { shape?: unknown }).shape === 2;
  if (!image) return json({ error: 'missing image' }, 400);

  // ── Auth (goal 1): identify the caller from their verified JWT, NEVER the ──
  // body. Anon-key client + forwarded Authorization header (canonical Edge
  // Function idiom) — NOT the service-role client. Every new failure path from
  // here returns the existing unavailable shape at HTTP 200, so the client falls
  // back to manual entry — never throw, never 500.
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
    console.error('[scan-bloodwork] supabase env not configured');
    return json({ error: 'server not configured', values: {} });
  }
  const authHeader = req.headers.get('Authorization') ?? '';
  const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await authClient.auth.getUser();
  if (userErr || !userData?.user) {
    console.error('[scan-bloodwork] invalid session:', userErr?.message ?? 'no user');
    return json({ error: 'invalid session', values: {} });
  }
  const userId = userData.user.id;

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // ── Entitlement (P2-8): resolve the caller's tier server-side ──────────────
  // Never throws, never rejects: a lookup failure resolves to 'free' and logs the
  // uid. Flag read PER INVOCATION so enforcement flips with
  // `supabase secrets set SCAN_ENTITLEMENT_ENFORCE=true` and no redeploy. It is a
  // SEPARATE flag from the coach's so the two gates can go live independently.
  const enforceEntitlement = boolEnv('SCAN_ENTITLEMENT_ENFORCE', false);
  const tierResult = await resolveTier(admin, userId, userData.user.created_at);

  // ── Free-tier LIFETIME gate ───────────────────────────────────────────────
  // Checked BEFORE the daily bump so an exhausted free user does not also inflate
  // the daily counter for a call that was never going to run.
  //
  // In shadow mode the counter is READ, never incremented — otherwise free users
  // would silently burn their 2 lifetime scans during the observation window and
  // arrive at enforcement day already locked out.
  if (tierResult.tier === 'free') {
    if (enforceEntitlement) {
      const { data: lifeOk, error: lifeErr } = await admin.rpc('bump_ai_usage_lifetime', {
        p_user: userId,
        p_kind: SCAN_LIFETIME_KIND,
        p_limit: FREE_SCAN_LIFETIME_LIMIT,
      });
      if (lifeErr || lifeOk !== true) {
        console.error(
          '[scan-bloodwork] free lifetime scans exhausted:',
          lifeErr?.message ?? `over lifetime limit (${FREE_SCAN_LIFETIME_LIMIT})`,
        );
        // DISTINCT, machine-readable reason so the client can present the paywall
        // instead of the generic "couldn't read that photo" path. `values: {}` is
        // unchanged, so lib/scanBloodwork.ts keeps mapping this to its existing
        // manual-entry fallback until the client is taught to read `reason`.
        return json({
          error: 'free scan allowance exhausted',
          reason: 'scan_quota_exhausted',
          values: {},
        });
      }
    } else {
      // Shadow: peek at the counter and log what WOULD have happened.
      const { data: usedRow } = await admin
        .from('ai_usage_lifetime')
        .select('count')
        .eq('user_id', userId)
        .eq('kind', SCAN_LIFETIME_KIND)
        .maybeSingle();
      const used = usedRow?.count ?? 0;
      console.log(
        `[scan-bloodwork] SHADOW lifetime uid=${userId} used=${used}/${FREE_SCAN_LIFETIME_LIMIT} ` +
          `wouldBlock=${used >= FREE_SCAN_LIFETIME_LIMIT}`,
      );
    }
  }

  console.log(
    `[scan-bloodwork] entitlement uid=${userId} tier=${tierResult.tier} ` +
      `source=${tierResult.source} enforce=${enforceEntitlement}`,
  );

  // ── Quota (goal 2): atomic daily cap, fail CLOSED. An rpc error OR a `false`
  // return (over limit) both skip Anthropic; only a `true` return proceeds.
  // Unchanged by tier — it is the per-user cost bound, and the free lifetime gate
  // above (2 total) is already stricter than any daily number.
  const { data: allowed, error: quotaErr } = await admin.rpc('bump_ai_usage', {
    p_user: userId,
    p_kind: 'bloodwork',
    p_limit: SCAN_DAILY_LIMIT,
  });
  if (quotaErr || allowed !== true) {
    console.error(
      '[scan-bloodwork] quota blocked:',
      quotaErr?.message ?? `over limit (${SCAN_DAILY_LIMIT}/day)`,
    );
    return json({ error: 'daily limit reached', reason: 'scan_daily_limit', values: {} });
  }

  // ── Input caps (goal 4): reject oversized images (Anthropic's ~5 MB/image
  // ceiling) and cap the marker list. base64 decodes to ~3/4 of its length,
  // minus the '='-padding chars.
  const padding = image.endsWith('==') ? 2 : image.endsWith('=') ? 1 : 0;
  const imageBytes = Math.floor((image.length * 3) / 4) - padding;
  if (imageBytes > MAX_IMAGE_BYTES) {
    console.error(`[scan-bloodwork] image too large: ~${imageBytes} bytes`);
    return json({ error: 'image too large', values: {} });
  }
  const cappedMarkers = markers.slice(0, MAX_MARKERS);

  // Every field capped too (security pass 2, 11-03): the list comes from the
  // client, and an uncapped name could pad the prompt and the bill.
  const cut = (v: unknown, n: number) => String(v ?? '').replace(/[\r\n]+/g, ' ').slice(0, n);
  const markerList = cappedMarkers
    .map((m) => `- ${cut(m.id, 24)}: ${cut(m.name, 60)} (${cut(m.unit, 16)})`)
    .join('\n');

  // E10 (12-09): each result comes back with the unit and the reference range exactly as printed. The app
  // converts units itself and judges against the lab's own range: a number without its unit ("20" testosterone
  // in nmol/L) read as the app's unit flagged normal results as far out. The model never converts or invents.
  const richPrompt =
    `You are reading a photo of a blood-test / lab report. For each of the following markers that ` +
    `appears, copy the result exactly as printed: the number, the unit printed beside it, and the ` +
    `reference range printed for it. Do NOT convert units and do NOT fill in a range that isn't on the ` +
    `report. Match common lab naming variations and abbreviations. A standard "CRP" and a ` +
    `"high-sensitivity CRP" (hs-CRP, hsCRP, cardio CRP) are different markers: use "crp" or "hcrp" as ` +
    `printed. Return ONLY a compact JSON object mapping the marker id to ` +
    `{"value": number, "unit": "unit as printed", "low": number, "high": number}. Leave out "unit" if none ` +
    `is printed; for a one-sided range like "<200" give only "high", for ">40" only "low"; leave out ` +
    `"low"/"high" if no range is printed. No prose, no markdown fences. Omit markers you can't find. ` +
    `If the image isn't a lab report, return {}.\n\n` +
    `Markers (id: name (the app's usual unit)):\n${markerList}\n\n` +
    `Example output: {"tt": {"value": 20.1, "unit": "nmol/L", "low": 8.6, "high": 29}, "hdl": {"value": 54, "unit": "mg/dL", "low": 39}}`;
  // The pre-E10 prompt, unchanged, for apps that don't send shape 2.
  const legacyPrompt =
    `You are reading a photo of a blood-test / lab report. Extract the numeric ` +
    `result for any of the following markers that appear. Match common lab ` +
    `naming variations and abbreviations. Use the report's own number for each ` +
    `(ignore the reference range). Return ONLY a compact JSON object mapping the ` +
    `marker id to its numeric value — no prose, no units, no markdown fences. ` +
    `Omit markers you can't find. If the image isn't a lab report, return {}.\n\n` +
    `Markers (id: name (unit)):\n${markerList}\n\n` +
    `Example output: {"tt": 612, "e2": 28, "hdl": 54}`;
  const prompt = rich ? richPrompt : legacyPrompt;

  // ── Global ceiling (goal 3): org-wide daily cap on AGGREGATE spend. Runs
  // AFTER the per-user check above and IMMEDIATELY BEFORE the only Anthropic
  // call below, which is deliberate on both ends:
  //   · after the per-user check, so per-user behaviour is unchanged and a user
  //     who is already over their own cap never touches the global counter;
  //   · after the input caps, so an oversized image is rejected without spending
  //     global budget — otherwise one bad client could burn the whole org's day
  //     without ever reaching Anthropic (a cheap DoS on every other user). The
  //     counter therefore tracks calls we are about to BILL.
  // Fail CLOSED: an rpc error OR a `false` return both skip Anthropic, so a
  // broken/missing bump_ai_usage_global() costs $0 rather than uncapping spend.
  const { data: globalOk, error: globalErr } = await admin.rpc('bump_ai_usage_global', {
    p_kind: 'bloodwork',
    p_limit: GLOBAL_SCAN_DAILY_LIMIT,
  });
  if (globalErr || globalOk !== true) {
    console.error(
      '[scan-bloodwork] GLOBAL cap blocked:',
      globalErr?.message ?? `over global limit (${GLOBAL_SCAN_DAILY_LIMIT}/day)`,
    );
    // Existing unavailable shape at HTTP 200 → lib/scanBloodwork.ts maps empty
    // `values` to { source: 'unavailable' } and the UI offers photo-guided
    // manual entry. There is no client-visible message channel on this function
    // (the client reads only `values`), so "at capacity" rides in `error` for
    // the logs and the user simply gets the existing graceful manual fallback.
    return json({ error: 'at capacity — try again shortly', values: {} });
  }

  let anthropicRes: Response;
  try {
    anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: ANTHROPIC_MODEL,
        // Rich replies: ~45 results × value, unit and range ≈ 1,000 tokens, so room to spare or a long panel is cut off.
        max_tokens: rich ? 2048 : 1024,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: { type: 'base64', media_type: mime, data: image },
              },
              { type: 'text', text: prompt },
            ],
          },
        ],
      }),
    });
  } catch (e) {
    return json({ error: `anthropic fetch failed: ${e}`, values: {} }, 502);
  }

  if (!anthropicRes.ok) {
    const detail = await anthropicRes.text();
    return json({ error: `anthropic ${anthropicRes.status}`, detail, values: {} }, 502);
  }

  const data = await anthropicRes.json();
  // Concatenate text blocks, then pull the first JSON object out of the reply.
  const text: string = (data?.content ?? [])
    .filter((b: { type?: string }) => b?.type === 'text')
    .map((b: { text?: string }) => b?.text ?? '')
    .join('');

  // Each result passes through as { value, unit?, low?, high? } (a bare number is kept too); the app checks units.
  type Out = { value: number; unit?: string; low?: number; high?: number };
  let values: Record<string, Out | number> = {};
  const numOf = (v: unknown) => (typeof v === 'number' ? v : parseFloat(String(v)));
  try {
    const match = text.match(/\{[\s\S]*\}/);
    if (match) {
      const parsed = JSON.parse(match[0]);
      for (const [k, v] of Object.entries(parsed)) {
        if (v && typeof v === 'object' && !Array.isArray(v)) {
          const o = v as Record<string, unknown>;
          const n = numOf(o.value);
          if (isNaN(n)) continue;
          if (!rich) {
            values[k] = n;
            continue;
          }
          const e: Out = { value: n };
          if (typeof o.unit === 'string' && o.unit.trim()) e.unit = o.unit.trim().slice(0, 24);
          if (o.low != null && !isNaN(numOf(o.low))) e.low = numOf(o.low);
          if (o.high != null && !isNaN(numOf(o.high))) e.high = numOf(o.high);
          values[k] = e;
        } else {
          const n = numOf(v);
          if (!isNaN(n)) values[k] = n;
        }
      }
    }
  } catch {
    values = {};
  }

  return json({ values });
});
