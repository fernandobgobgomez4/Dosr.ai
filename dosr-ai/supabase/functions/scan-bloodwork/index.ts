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
//   2. supabase functions deploy scan-bloodwork
//   The app already points at this project's Supabase URL, so once deployed the
//   in-app "Scan a photo" flow turns on automatically. Until then the client
//   falls back to photo-guided manual entry.
//
// Notes:
//   - verify_jwt stays ON (default): only signed-in users can call it.
//   - Model is a vision-capable Claude; bump the version string as new models
//     ship. Keep max_tokens modest — the reply is a small JSON object.

import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ANTHROPIC_API_KEY = Deno.env.get('ANTHROPIC_API_KEY') ?? '';
const ANTHROPIC_MODEL = Deno.env.get('ANTHROPIC_MODEL') ?? 'claude-sonnet-4-6';

// Supabase secrets auto-injected into every deployed Edge Function — no new
// secrets. The anon-key client only reads the caller's identity from their JWT;
// the service-role client only calls bump_ai_usage().
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

// Server-side daily cap on cloud scans, enforced via bump_ai_usage(). Fail-closed:
// any auth/quota failure returns the existing unavailable shape ({ values: {} })
// so the client falls back to manual entry and the Anthropic key is never billed.
const SCAN_DAILY_LIMIT = 10;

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

serve(async (req: Request) => {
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

  // ── Quota (goal 2): atomic daily cap, fail CLOSED. An rpc error OR a `false`
  // return (over limit) both skip Anthropic; only a `true` return proceeds.
  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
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
    return json({ error: 'daily limit reached', values: {} });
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

  const markerList = cappedMarkers
    .map((m) => `- ${m.id}: ${m.name} (${m.unit})`)
    .join('\n');

  const prompt =
    `You are reading a photo of a blood-test / lab report. Extract the numeric ` +
    `result for any of the following markers that appear. Match common lab ` +
    `naming variations and abbreviations. Use the report's own number for each ` +
    `(ignore the reference range). Return ONLY a compact JSON object mapping the ` +
    `marker id to its numeric value — no prose, no units, no markdown fences. ` +
    `Omit markers you can't find. If the image isn't a lab report, return {}.\n\n` +
    `Markers (id: name (unit)):\n${markerList}\n\n` +
    `Example output: {"tt": 612, "e2": 28, "hdl": 54}`;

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
        max_tokens: 1024,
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

  let values: Record<string, number> = {};
  try {
    const match = text.match(/\{[\s\S]*\}/);
    if (match) {
      const parsed = JSON.parse(match[0]);
      for (const [k, v] of Object.entries(parsed)) {
        const n = typeof v === 'number' ? v : parseFloat(String(v));
        if (!isNaN(n)) values[k] = n;
      }
    }
  } catch {
    values = {};
  }

  return json({ values });
});
