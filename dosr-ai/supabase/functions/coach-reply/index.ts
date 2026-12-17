// Supabase Edge Function: coach-reply
// -----------------------------------------------------------------------------
// Cloud AI Coach. Receives the user's message, prior chat history, and a
// CoachContext snapshot of their logged data, asks Claude for a grounded coaching
// reply, and returns
//   { reply: <string> }
// on success. The DOSR-AI client will call this via
// supabase.functions.invoke('coach-reply') as the cloud swap-in for the
// on-device buildCoachReply (lib/coachReply.ts).
//
// NEVER-THROWS CONTRACT (mirrors scan-bloodwork's graceful-degradation style,
// but stricter): EVERY failure path — missing key, bad body, Anthropic fetch
// failure, non-200, or parse failure — is logged and returned as HTTP 200 with
//   { reply: null, error: <string> }
// The client treats `reply: null` as "fall back to the on-device coach", so this
// function must never throw and never return 500.
//
// ⚠️ CONSENT GATE: this function transmits the user's message, chat history, and
// full health profile (protocols, doses, weights, lifts, nutrition, demographics)
// to Anthropic. The client MUST ship an AI-consent modal that names Anthropic and
// discloses this data BEFORE it is allowed to call this function. Do not wire the
// client send path to this function without that gate in place (see the guard-rail
// in lib/coachReply.ts).
//
// DEPLOY (one-time, from dosr-ai/):
//   1. supabase secrets set ANTHROPIC_API_KEY=sk-ant-...      # your key
//   2. apply migrations 0021 (per-user quota), 0023 (global ceiling),
//      0024 (entitlements — required by the tier lookup below)
//   3. supabase functions deploy coach-reply
//   verify_jwt stays ON (declared in supabase/config.toml): only signed-in users
//   can call it.
//   Optional, tunable at any time without redeploying:
//     supabase secrets set GLOBAL_COACH_DAILY_LIMIT=1000   # 0 = kill switch
//
// ── ENTITLEMENT ENFORCEMENT (P2-8) — SHIPS OFF ───────────────────────────────
// The tier lookup runs on every request from the moment this deploys, but it only
// LOGS its decision until the flag below is on. Ship dark, read the logs, and turn
// it on once no real subscriber shows up as free:
//     supabase secrets set COACH_ENTITLEMENT_ENFORCE=true
// Read per invocation — no redeploy, and independent of SCAN_ENTITLEMENT_ENFORCE.
// Requires REVENUECAT_API_KEY (secret v1 key) for the REST reconcile path.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';
import { boolEnv, resolveTier } from '../_shared/entitlements.ts';
import { stripDoctorLines } from './doctorLines.ts';
import { guardDoses } from './doseGuard.ts';
import {
  DEFAULT_MODEL,
  PROMPT_VERSION,
  SYSTEM_PROMPT,
  buildContextBlock,
  localDayFrom,
  normalizeTurns,
  stackDoses,
} from './prompt.ts';
import type { RequestBody, Turn } from './prompt.ts';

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
const ANTHROPIC_MODEL = Deno.env.get('ANTHROPIC_MODEL') ?? DEFAULT_MODEL;

// ── Observer (E1, 12-17) ─────────────────────────────────────────────────────
// Every call that gets past the per-user quota leaves one row in coach_events (migration 0039):
// outcome, model, prompt version, tokens, latency, dose-check cuts. Never the text, unless
// COACH_LOG_CONTENT=true — and that stays off until the privacy policy says chats are kept for
// quality review. Read per invocation, so it can be turned on or off with no redeploy.
// A failed insert is logged and skipped: the observer can never cost the user a reply.
type CoachEvent = {
  outcome: 'reply' | 'guarded' | 'anthropic_error' | 'empty' | 'parse_error' | 'global_cap';
  input_tokens?: number;
  output_tokens?: number;
  latency_ms?: number;
  guard_hits?: number;
  guard_reasons?: string[];
  error?: string;
  reply?: string;
};

// Supabase secrets auto-injected into every deployed Edge Function — no new
// secrets to set. The anon-key client only *reads* the caller's identity from
// their JWT; the service-role client only calls bump_ai_usage().
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

// Server-side daily cap on cloud coach calls, enforced via bump_ai_usage() where
// the client can't reach it. Fail-closed: any auth/quota failure returns
// { reply: null } so the app falls back to the free on-device coach (cost $0).
//
// This flat, tier-blind limit is the SHADOW-MODE value — what every caller gets
// while COACH_ENTITLEMENT_ENFORCE is off. Once enforcement is on, the tier-aware
// pair below replaces it.
const COACH_DAILY_LIMIT = 30;

// ── Tier-aware daily caps (P2-8) ─────────────────────────────────────────────
// Applied only when COACH_ENTITLEMENT_ENFORCE is on; until then they are computed
// and logged but not enforced.
//
// FREE = 4, and this is NOT the client's 2 doubled by accident — it reads like an
// off-by-two and isn't. The client counts days by the user's LOCAL midnight
// (app/more/assistant.tsx: localDateStr) while ai_usage is keyed on current_date,
// which is UTC. One UTC day overlaps at most two local days, so an honest free
// user who takes their 3 messages late on local day N and 3 more early on local
// day N+1 legitimately produces 6 requests inside a single UTC day (the app's
// FREE_DAILY_LIMIT is 3 since 11-05). Setting this to 3 would block real users every evening, in whatever timezone is furthest
// behind UTC — the failure would look random and land hardest on the Americas.
// 6 (2 x the app's 3) is the smallest value that cannot punish honest local-day usage.
const FREE_COACH_DAILY_LIMIT = 6;

// PRO = 100, deliberately not "unlimited" and deliberately not higher.
// A coach message costs ~$0.02; a subscriber nets ~$8.49 after Apple's cut, so
// ~425 messages is the break-even for a single subscriber-month. More decisive
// though: GLOBAL_COACH_DAILY_LIMIT is currently 150, and ANY per-user limit above
// the global ceiling is decorative — it would let one account exhaust the entire
// org's daily budget and take every other user down with it. 100 is roughly 5x a
// heavy user's real day, so it reads as unlimited from inside the app while
// staying bounded from outside it.
const PRO_COACH_DAILY_LIMIT = 100;

// GLOBAL (org-wide) daily ceiling — bounds AGGREGATE Anthropic spend across all
// users, on top of the per-user cap above. The per-user cap is a fairness
// control: it stops one account running away, but total exposure is still
// 30 × N signups × day. This is the cost control.
//
// Tunable WITHOUT a code deploy (it is read per invocation):
//   supabase secrets set GLOBAL_COACH_DAILY_LIMIT=2000
// Set it to 0 as a kill switch — every cloud coach call then falls back to the
// free on-device coach. A missing or malformed value falls back to the default
// below, never to "unlimited".
const GLOBAL_COACH_DAILY_LIMIT = intEnv('GLOBAL_COACH_DAILY_LIMIT', 1000);

// Shown to the user when the ORG ceiling is hit — see the return site below for
// why this is a real reply string and not the usual `reply: null`.
const AT_CAPACITY_REPLY =
  "I'm briefly at capacity right now — please try again shortly. Everything you've logged is saved.";

// Input caps — bound what we forward to Anthropic regardless of client behavior.
const MSG_MAX_CHARS = 4000; // single user message
const HISTORY_MAX_TURNS = 20; // most recent turns kept
const TURN_MAX_CHARS = 4000; // per-turn content
const CONTEXT_MAX_CHARS = 8000; // the built context block

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  // From here on, EVERY failure returns HTTP 200 { reply: null, error } so the
  // client falls back to the on-device coach. Never throw, never 500.
  if (!ANTHROPIC_API_KEY) {
    console.error('[coach-reply] ANTHROPIC_API_KEY not set');
    return json({ reply: null, error: 'ANTHROPIC_API_KEY not set' });
  }

  let payload: RequestBody;
  try {
    payload = await req.json();
  } catch (e) {
    console.error('[coach-reply] invalid JSON body:', e);
    return json({ reply: null, error: 'invalid JSON body' });
  }

  const message = (payload.message ?? '').trim();
  if (!message) {
    console.error('[coach-reply] missing message');
    return json({ reply: null, error: 'missing message' });
  }

  // ── Auth (goal 1): identify the caller from their verified JWT, NEVER the ──
  // body. Uses the anon-key client with the caller's Authorization header
  // forwarded (canonical Supabase Edge Function idiom) — NOT the service-role
  // client. No valid user (anon-key-only call or expired token) ⇒ fall back
  // without ever reaching Anthropic.
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
    console.error('[coach-reply] supabase env not configured');
    return json({ reply: null, error: 'server not configured' });
  }
  const authHeader = req.headers.get('Authorization') ?? '';
  const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await authClient.auth.getUser();
  if (userErr || !userData?.user) {
    console.error('[coach-reply] invalid session:', userErr?.message ?? 'no user');
    return json({ reply: null, error: 'invalid session' });
  }
  const userId = userData.user.id;

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // ── Entitlement (P2-8): resolve the caller's tier server-side ──────────────
  // resolveTier() never throws and never rejects — a lookup failure resolves to
  // 'free' and logs the uid, so the fallback rate is visible in the function logs
  // rather than silently granting or denying. See _shared/entitlements.ts for why
  // the polarity is the opposite of the client's.
  //
  // The flag is read PER INVOCATION so enforcement can be turned on with
  // `supabase secrets set COACH_ENTITLEMENT_ENFORCE=true` and no redeploy.
  const enforceEntitlement = boolEnv('COACH_ENTITLEMENT_ENFORCE', false);
  const tierResult = await resolveTier(admin, userId, userData.user.created_at);
  const tierLimit =
    tierResult.tier === 'pro' ? PRO_COACH_DAILY_LIMIT : FREE_COACH_DAILY_LIMIT;

  // SHADOW MODE: compute and log the decision, enforce the old flat limit. This
  // is the evidence that the entitlements table is complete before it starts
  // gating anyone — a shadow log with no surprised Pro users is the go-signal.
  const effectiveLimit = enforceEntitlement ? tierLimit : COACH_DAILY_LIMIT;
  console.log(
    `[coach-reply] entitlement uid=${userId} tier=${tierResult.tier} ` +
      `source=${tierResult.source} tierLimit=${tierLimit} ` +
      `applied=${effectiveLimit} enforce=${enforceEntitlement}`,
  );

  // ── Quota (goal 2): atomic server-side daily cap. Fail CLOSED — an rpc error
  // OR a `false` return (over limit) both skip Anthropic, so cost stays $0 and
  // the client uses its on-device coach. Only a `true` return proceeds.
  const { data: allowed, error: quotaErr } = await admin.rpc('bump_ai_usage', {
    p_user: userId,
    p_kind: 'coach',
    p_limit: effectiveLimit,
  });
  if (quotaErr || allowed !== true) {
    console.error(
      '[coach-reply] quota blocked:',
      quotaErr?.message ?? `over limit (${effectiveLimit}/day, tier=${tierResult.tier})`,
    );
    return json({ reply: null, error: 'daily limit reached' });
  }

  const ctx = payload.context ?? {};
  const history = Array.isArray(payload.history) ? payload.history : [];
  // Caller's local calendar day — see localDayFrom(). Never `new Date()` here.
  const todayStr = localDayFrom(payload.localDate, payload.timeZone);

  // ── Input caps (goal 4): bound message, history, and context before we send.
  const cappedMessage = message.slice(0, MSG_MAX_CHARS);
  const cappedHistory = history
    .filter(
      (h): h is Turn =>
        !!h &&
        (h.role === 'user' || h.role === 'assistant') &&
        typeof h.content === 'string',
    )
    .slice(-HISTORY_MAX_TURNS)
    .map((h) => ({ role: h.role, content: h.content.slice(0, TURN_MAX_CHARS) }));
  const contextBlock = buildContextBlock(ctx, todayStr).slice(0, CONTEXT_MAX_CHARS);

  // Build turns: leading context block (user) → prior history → new message (user).
  const rawTurns: Turn[] = [
    { role: 'user', content: contextBlock },
    ...cappedHistory,
    { role: 'user', content: cappedMessage },
  ];
  const messages = normalizeTurns(rawTurns);

  const logContent = boolEnv('COACH_LOG_CONTENT', false);
  const insert = async (e: CoachEvent) => {
    try {
      const { error } = await admin.from('coach_events').insert({
        user_id: userId,
        outcome: e.outcome,
        model: ANTHROPIC_MODEL,
        prompt_version: PROMPT_VERSION,
        tier: tierResult.tier,
        input_tokens: e.input_tokens ?? null,
        output_tokens: e.output_tokens ?? null,
        latency_ms: e.latency_ms ?? null,
        context_chars: contextBlock.length,
        history_turns: cappedHistory.length,
        guard_hits: e.guard_hits ?? 0,
        guard_reasons: e.guard_reasons ?? null,
        error: e.error ?? null,
        message: logContent ? cappedMessage : null,
        reply: logContent ? e.reply ?? null : null,
        context: logContent ? contextBlock : null,
      });
      if (error) console.error('[coach-reply] coach_events insert failed:', error.message);
    } catch (err) {
      console.error('[coach-reply] coach_events insert threw:', err);
    }
  };
  // The row is written after the reply goes out (Supabase's EdgeRuntime.waitUntil), so logging
  // never adds a database round-trip to what the user waits for. Without it, wait as before.
  const record = async (e: CoachEvent) => {
    const runtime = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
    if (typeof runtime?.waitUntil === 'function') runtime.waitUntil(insert(e));
    else await insert(e);
  };

  // ── Global ceiling (goal 3): org-wide daily cap on AGGREGATE spend. Runs
  // AFTER the per-user check above and IMMEDIATELY BEFORE the only Anthropic
  // call below, which is deliberate on both ends:
  //   · after the per-user check, so per-user behaviour is unchanged and a user
  //     who is already over their own cap never touches the global counter;
  //   · after the input caps, so a malformed/oversized request is rejected
  //     without spending global budget — otherwise one bad client could burn the
  //     whole org's day without ever reaching Anthropic (a cheap DoS on every
  //     other user). The counter therefore tracks calls we are about to BILL.
  // Fail CLOSED: an rpc error OR a `false` return both skip Anthropic, so a
  // broken/missing bump_ai_usage_global() costs $0 rather than uncapping spend.
  // `admin` is the service-role client built for the per-user check;
  // bump_ai_usage_global is service_role-only.
  const { data: globalOk, error: globalErr } = await admin.rpc('bump_ai_usage_global', {
    p_kind: 'coach',
    p_limit: GLOBAL_COACH_DAILY_LIMIT,
  });
  if (globalErr || globalOk !== true) {
    console.error(
      '[coach-reply] GLOBAL cap blocked:',
      globalErr?.message ?? `over global limit (${GLOBAL_COACH_DAILY_LIMIT}/day)`,
    );
    // Unlike every other failure path in this function, this returns a real
    // `reply` string instead of `reply: null`. `null` makes the client fall back
    // to the on-device coach silently (assistant.tsx: `cloud ?? buildCoachReply`),
    // which would hide the outage; a string is rendered to the user verbatim, so
    // this is the only way to surface "at capacity" without touching the client.
    // Costs $0 — Anthropic is never called on this path.
    await record({ outcome: 'global_cap', error: 'global daily limit reached' });
    return json({ reply: AT_CAPACITY_REPLY, error: 'global daily limit reached' });
  }

  let anthropicRes: Response;
  const started = Date.now();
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
        system: SYSTEM_PROMPT,
        messages,
      }),
    });
  } catch (e) {
    console.error('[coach-reply] anthropic fetch failed:', e);
    await record({ outcome: 'anthropic_error', latency_ms: Date.now() - started, error: 'anthropic fetch failed' });
    return json({ reply: null, error: 'anthropic fetch failed' });
  }

  if (!anthropicRes.ok) {
    const detail = await anthropicRes.text().catch(() => '');
    console.error(`[coach-reply] anthropic ${anthropicRes.status}:`, detail);
    await record({ outcome: 'anthropic_error', latency_ms: Date.now() - started, error: `anthropic ${anthropicRes.status}` });
    return json({ reply: null, error: `anthropic ${anthropicRes.status}` });
  }

  let data: { content?: { type?: string; text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number } };
  try {
    data = await anthropicRes.json();
  } catch (e) {
    console.error('[coach-reply] parse failure:', e);
    await record({ outcome: 'parse_error', latency_ms: Date.now() - started, error: 'parse failure' });
    return json({ reply: null, error: 'parse failure' });
  }
  const usage = {
    input_tokens: data?.usage?.input_tokens,
    output_tokens: data?.usage?.output_tokens,
    latency_ms: Date.now() - started,
  };
  try {
    const reply: string = (data?.content ?? [])
      .filter((b: { type?: string }) => b?.type === 'text')
      .map((b: { text?: string }) => b?.text ?? '')
      .join('')
      .trim();
    if (!reply) {
      console.error('[coach-reply] empty reply from anthropic');
      await record({ outcome: 'empty', ...usage, error: 'empty reply' });
      return json({ reply: null, error: 'empty reply' });
    }
    // C9: no referral lines on normal answers (the prompt says so; this strips any that slip through).
    // E1: then the dose check — every dose amount must be the user's own or inside what the
    // compound's "What studies used" rows list; anything else is cut and pointed at the studies.
    const guarded = guardDoses(stripDoctorLines(reply), stackDoses(ctx));
    if (guarded.hits.length) {
      console.warn(`[coach-reply] dose check cut ${guarded.hits.length}: ${guarded.hits.map((h) => h.reason).join(',')}`);
    }
    await record({
      outcome: guarded.hits.length ? 'guarded' : 'reply',
      ...usage,
      guard_hits: guarded.hits.length,
      guard_reasons: guarded.hits.length ? [...new Set(guarded.hits.map((h) => h.reason))] : undefined,
      reply: guarded.reply,
    });
    return json({ reply: guarded.reply });
  } catch (e) {
    console.error('[coach-reply] reply handling failed:', e);
    await record({ outcome: 'parse_error', ...usage, error: 'reply handling failed' });
    return json({ reply: null, error: 'parse failure' });
  }
});
