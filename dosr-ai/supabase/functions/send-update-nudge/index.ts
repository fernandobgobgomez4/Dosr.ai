// Supabase Edge Function: send-update-nudge
// -----------------------------------------------------------------------------
// Fernando's hand-sent "DOSR-AI has a new build" push, every few builds. Reads the
// phones the app filed in public.push_tokens (migration 0034, lib/pushToken.ts),
// picks the ones that match, and sends through the Expo push service in batches
// of 100. Phones Expo says are gone (DeviceNotRegistered = app deleted) are
// removed from the table so the list stays clean.
//
// NOT CALLED BY THE APP. verify_jwt is off (supabase/config.toml), so the shared
// secret below is the ONLY gate: a request without the right `x-nudge-secret`
// header gets 401, and if NUDGE_SECRET isn't set at all every request is refused.
//
// SAFE BY DEFAULT: dryRun defaults to TRUE. A request only sends when the body
// says "dryRun": false. A dry run returns the counts and sends nothing.
//
// Body (JSON):
//   title            string, 1-60 chars                     (required)
//   body             string, 1-180 chars                    (required)
//   inactiveDays     number 1-365: only phones whose app hasn't been opened in
//                    at least this many days                (optional)
//   minVersionBelow  "1.0.7": only phones on an app version below this
//                                                            (optional)
//   dryRun           boolean, default true                  (optional)
//
// Returns: { dryRun, matched, sent, failed, removed, batches }
//
// DEPLOY (Fernando, one-time, from dosr-ai/):
//   1. migration 0034 run in the SQL editor
//   2. openssl rand -base64 48            → the secret
//   3. supabase secrets set NUDGE_SECRET='<that value>' --project-ref jkyqoatqlfdmfvhnebfj
//   4. (only if "Enhanced push security" is turned on in Expo) also
//      supabase secrets set EXPO_ACCESS_TOKEN='<expo access token>' --project-ref jkyqoatqlfdmfvhnebfj
//   5. supabase functions deploy send-update-nudge --no-verify-jwt --project-ref jkyqoatqlfdmfvhnebfj

import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const NUDGE_SECRET = Deno.env.get('NUDGE_SECRET') ?? '';
const EXPO_ACCESS_TOKEN = Deno.env.get('EXPO_ACCESS_TOKEN') ?? '';

const EXPO_SEND_URL = 'https://exp.host/--/api/v2/push/send';
const BATCH = 100; // Expo's per-request limit
const PAGE = 1000; // rows read per database page

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

// Constant-time secret comparison over SHA-256 digests (same as revenuecat-webhook:
// hashing equalises the length so the compare leaks nothing about the secret).
async function secretMatches(provided: string, expected: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(provided)),
    crypto.subtle.digest('SHA-256', enc.encode(expected)),
  ]);
  const av = new Uint8Array(a);
  const bv = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < av.length; i++) diff |= av[i] ^ bv[i];
  return diff === 0;
}

// "1.0.10" vs "1.0.9" → positive. null if either isn't plain dotted numbers.
function compareVersions(a: string, b: string): number | null {
  if (!/^\d+(\.\d+)*$/.test(a) || !/^\d+(\.\d+)*$/.test(b)) return null;
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  if ([...pa, ...pb].some((n) => !Number.isInteger(n) || n < 0)) return null;
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

type Ask = { title: string; body: string; inactiveDays: number | null; minVersionBelow: string | null; dryRun: boolean };

function parseAsk(raw: unknown): Ask | string {
  if (!raw || typeof raw !== 'object') return 'body must be a JSON object';
  const r = raw as Record<string, unknown>;
  const title = typeof r.title === 'string' ? r.title.trim() : '';
  const body = typeof r.body === 'string' ? r.body.trim() : '';
  if (!title || title.length > 60) return 'title: 1-60 characters';
  if (!body || body.length > 180) return 'body: 1-180 characters';
  let inactiveDays: number | null = null;
  if (r.inactiveDays != null) {
    if (typeof r.inactiveDays !== 'number' || !Number.isFinite(r.inactiveDays) || r.inactiveDays < 1 || r.inactiveDays > 365) {
      return 'inactiveDays: a number from 1 to 365';
    }
    inactiveDays = r.inactiveDays;
  }
  let minVersionBelow: string | null = null;
  if (r.minVersionBelow != null) {
    if (typeof r.minVersionBelow !== 'string' || compareVersions(r.minVersionBelow, '0') === null) {
      return 'minVersionBelow: a version like "1.0.7"';
    }
    minVersionBelow = r.minVersionBelow;
  }
  if (r.dryRun != null && typeof r.dryRun !== 'boolean') return 'dryRun: true or false';
  return { title, body, inactiveDays, minVersionBelow, dryRun: r.dryRun !== false };
}

type Row = { token: string; app_version: string | null };
type Ticket = { status?: string; details?: { error?: string } };

serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  // An unset secret refuses everything, rather than matching an empty header.
  if (!NUDGE_SECRET) return json({ error: 'server not configured' }, 500);
  const provided = req.headers.get('x-nudge-secret') ?? '';
  if (!(await secretMatches(provided, NUDGE_SECRET))) return json({ error: 'unauthorized' }, 401);
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return json({ error: 'server not configured' }, 500);

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return json({ error: 'body must be JSON' }, 400);
  }
  const ask = parseAsk(raw);
  if (typeof ask === 'string') return json({ error: ask }, 400);

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

  // ── Pick the phones ────────────────────────────────────────────────────────
  const cutoff = ask.inactiveDays != null ? new Date(Date.now() - ask.inactiveDays * 86_400_000).toISOString() : null;
  const tokens: string[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = admin.from('push_tokens').select('token, app_version').order('token').range(from, from + PAGE - 1);
    if (cutoff) q = q.lt('last_active_at', cutoff);
    const { data, error } = await q;
    if (error) return json({ error: 'could not read push_tokens', code: error.code ?? null }, 500);
    const rows = (data ?? []) as Row[];
    for (const row of rows) {
      if (ask.minVersionBelow) {
        const cmp = row.app_version ? compareVersions(row.app_version, ask.minVersionBelow) : null;
        if (cmp === null || cmp >= 0) continue; // unknown version or already up to date
      }
      tokens.push(row.token);
    }
    if (rows.length < PAGE) break;
  }

  const batches = Math.ceil(tokens.length / BATCH);
  if (ask.dryRun) return json({ dryRun: true, matched: tokens.length, sent: 0, failed: 0, removed: 0, batches });

  // ── Send ──────────────────────────────────────────────────────────────────
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (EXPO_ACCESS_TOKEN) headers.Authorization = `Bearer ${EXPO_ACCESS_TOKEN}`;

  let sent = 0;
  let failed = 0;
  const gone: string[] = [];
  for (let i = 0; i < tokens.length; i += BATCH) {
    const chunk = tokens.slice(i, i + BATCH);
    const messages = chunk.map((to) => ({ to, title: ask.title, body: ask.body, sound: 'default', data: { kind: 'update_nudge' } }));
    try {
      const res = await fetch(EXPO_SEND_URL, { method: 'POST', headers, body: JSON.stringify(messages) });
      if (!res.ok) {
        failed += chunk.length;
        continue;
      }
      const out = (await res.json()) as { data?: Ticket[] };
      const tickets = Array.isArray(out.data) ? out.data : [];
      chunk.forEach((token, k) => {
        const t = tickets[k];
        if (t?.status === 'ok') sent++;
        else {
          failed++;
          if (t?.details?.error === 'DeviceNotRegistered') gone.push(token);
        }
      });
    } catch {
      failed += chunk.length;
    }
  }

  // ── Forget phones that deleted the app ────────────────────────────────────
  let removed = 0;
  for (let i = 0; i < gone.length; i += BATCH) {
    const chunk = gone.slice(i, i + BATCH);
    const { error } = await admin.from('push_tokens').delete().in('token', chunk);
    if (!error) removed += chunk.length;
  }

  return json({ dryRun: false, matched: tokens.length, sent, failed, removed, batches });
});
