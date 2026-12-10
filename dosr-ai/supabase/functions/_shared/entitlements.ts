// Shared server-side entitlement resolution (P2-8).
// -----------------------------------------------------------------------------
// Answers one question for the AI Edge Functions: "is this user Pro?" — from a
// source the client cannot forge. Both coach-reply and scan-bloodwork import
// resolveTier() and size their quota off the result.
//
// `_shared/` is not deployed as a function (the leading underscore excludes it),
// it is bundled into each function that imports it.
//
// ── CACHE, NOT SOURCE OF TRUTH ───────────────────────────────────────────────
// RevenueCat is authoritative — it is the system that actually talks to Apple and
// Google. public.entitlements is a read-through cache in front of it:
//
//   hot path   → one PK lookup on entitlements (no added latency)
//   miss       → RevenueCat REST, then write back
//   stale      → RevenueCat REST, then write back
//   expired    → RevenueCat REST (rate-limited), then write back
//   any error  → FREE tier, logged
//
// The REST fallback is what makes a missing row safe. A user who subscribed
// before this table existed, or whose webhook was dropped, gets one slow request
// and a correct answer — not a lockout.
//
// ── FAIL POLARITY: CLOSED TO FREE, NEVER TO ZERO ─────────────────────────────
// lib/RevenueCatContext.tsx fails OPEN on the client, and that is right there:
// the cost of being wrong is a paywall flashed at someone who already paid.
// Server-side the asymmetry inverts — an entitlement check that grants Pro
// whenever it errors is not an access control at all, because its strength
// equals the availability of its weakest dependency.
//
// So: a lookup error resolves to FREE, never to a hard rejection. The free tier
// still works, the coach still answers, the user is inconvenienced rather than
// locked out. That is only defensible while free tier remains usable — if the
// coach ever becomes Pro-only, revisit this.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';

// MUST match ENTITLEMENT_ID in lib/RevenueCatContext.tsx (:31). If these drift,
// the server and the client disagree about who is Pro.
export const ENTITLEMENT_ID = 'Dosr.ai Pro';

// How long a cached POSITIVE (Pro) row is trusted before we reconcile against
// REST. Webhooks keep rows fresh in normal operation; this is the safety net for
// a webhook that was dropped entirely.
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24h

// How long a cached NEGATIVE (free / expired) row is trusted. Much shorter,
// because this is the window a just-subscribed user waits if their webhook is
// slow. Short enough to feel instant, long enough that free users — the majority
// — do not generate a RevenueCat REST call on every single request.
const NEGATIVE_TTL_MS = 15 * 60 * 1000; // 15m

// A hung RevenueCat must not hang the Edge Function. On timeout we fall through
// to whatever the cache said, or to free.
const REST_TIMEOUT_MS = 3000;

export type Tier = 'free' | 'pro';

export type TierSource =
  | 'cache'          // fresh row in public.entitlements
  | 'cache-stale-ok' // stale row, REST reconcile failed, cache honoured anyway
  | 'rest'           // fetched from RevenueCat and written back
  | 'no-row'         // no row and REST could not confirm Pro
  | 'trial'          // not paid, inside the account's 7-day reverse trial (D20)
  | 'error';         // lookup failed outright — see FAIL POLARITY above

export type TierResult = {
  tier: Tier;
  source: TierSource;
  expiresAt: string | null;
};

// Boolean from a secret. Anything other than an explicit truthy string is false,
// so a typo can never accidentally enable enforcement. Read PER INVOCATION (not
// at module scope) so the flag can be flipped with `supabase secrets set` and
// takes effect on the next request, with no redeploy.
export function boolEnv(name: string, fallback = false): boolean {
  const raw = Deno.env.get(name);
  if (raw == null || raw.trim() === '') return fallback;
  const v = raw.trim().toLowerCase();
  if (v === '1' || v === 'true' || v === 'yes' || v === 'on') return true;
  if (v === '0' || v === 'false' || v === 'no' || v === 'off') return false;
  return fallback;
}

// Is a cached row currently granting Pro? Time does the work, not the event
// stream — see the schema comment in 0024. A row whose expiry has passed stops
// granting Pro immediately, even if the EXPIRATION webhook never arrived.
function rowGrantsPro(row: { is_active?: boolean; expires_at?: string | null }): boolean {
  if (!row?.is_active) return false;
  if (row.expires_at == null) return true; // null = never expires
  const t = Date.parse(row.expires_at);
  return Number.isFinite(t) && t > Date.now();
}

// ── RevenueCat REST ──────────────────────────────────────────────────────────
// GET /v1/subscribers/{app_user_id} with the SECRET API key (not the public SDK
// key the app ships — that one cannot read this endpoint).
//
// Returns null when the key is unset or the call fails/times out; callers treat
// null as "could not confirm" and fall back to the cache or to free.
async function fetchFromRevenueCat(
  userId: string,
): Promise<{ isActive: boolean; expiresAt: string | null; productId: string | null } | null> {
  const key = Deno.env.get('REVENUECAT_API_KEY') ?? '';
  if (!key) {
    console.error('[entitlements] REVENUECAT_API_KEY not set — REST reconcile unavailable');
    return null;
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REST_TIMEOUT_MS);
  try {
    const res = await fetch(
      `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        signal: ctrl.signal,
      },
    );
    if (!res.ok) {
      console.error(`[entitlements] revenuecat REST ${res.status} for ${userId}`);
      return null;
    }
    const body = await res.json();
    // An unknown subscriber returns 200 with an empty entitlements map, which is
    // a legitimate "not Pro" answer rather than a failure.
    const ent = body?.subscriber?.entitlements?.[ENTITLEMENT_ID];
    if (!ent) return { isActive: false, expiresAt: null, productId: null };

    const expiresAt: string | null = ent.expires_date ?? null;
    // RevenueCat returns EXPIRED entitlements in this map too, so presence alone
    // is not entitlement — the date has to be checked.
    const isActive =
      expiresAt == null || (Number.isFinite(Date.parse(expiresAt)) && Date.parse(expiresAt) > Date.now());
    return { isActive, expiresAt, productId: ent.product_identifier ?? null };
  } catch (e) {
    console.error(`[entitlements] revenuecat REST failed for ${userId}:`, e);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// ── Public API ───────────────────────────────────────────────────────────────
// Resolve a user's tier. NEVER throws and never rejects a caller: every failure
// path returns { tier: 'free' } with a source explaining why, and logs the uid so
// the fallback rate is observable in the function logs.
// ── Reverse trial (D20) ──────────────────────────────────────────────────────
// Every account is Pro for its first 7 days from auth.users.created_at: no payment, no store trial.
// MUST match lib/proTrial.ts (PRO_TRIAL_DAYS) in the app, which reads the same created_at.
export const PRO_TRIAL_DAYS = 7;
export function proTrialEndsAt(createdAt: string | null | undefined, now = Date.now()): string | null {
  const t = createdAt ? Date.parse(createdAt) : NaN;
  if (!Number.isFinite(t)) return null;
  const end = t + PRO_TRIAL_DAYS * 86_400_000;
  return now < end ? new Date(end).toISOString() : null;
}

/**
 * The caller's tier. A paid entitlement always wins; otherwise an account inside its reverse trial is
 * Pro until the trial ends. Pass the caller's created_at (from auth.getUser()); without it no trial.
 */
export async function resolveTier(admin: SupabaseClient, userId: string, createdAt?: string | null): Promise<TierResult> {
  const paid = await resolvePaidTier(admin, userId);
  if (paid.tier === 'pro') return paid;
  const trialEnd = proTrialEndsAt(createdAt);
  return trialEnd ? { tier: 'pro', source: 'trial', expiresAt: trialEnd } : paid;
}

async function resolvePaidTier(admin: SupabaseClient, userId: string): Promise<TierResult> {
  let row:
    | { is_active: boolean; expires_at: string | null; updated_at: string; last_event_ms: number | null }
    | null = null;

  try {
    const { data, error } = await admin
      .from('entitlements')
      .select('is_active, expires_at, updated_at, last_event_ms')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw error;
    row = data ?? null;
  } catch (e) {
    // Cache unreadable. Try REST before giving up — the two dependencies fail
    // independently, so one being down does not mean we are blind.
    console.error(`[entitlements] cache read failed for ${userId}:`, e);
    const rest = await fetchFromRevenueCat(userId);
    if (rest == null) {
      console.error(`[entitlements] FALLBACK to free (cache+REST both failed) uid=${userId}`);
      return { tier: 'free', source: 'error', expiresAt: null };
    }
    return {
      tier: rest.isActive ? 'pro' : 'free',
      source: 'rest',
      expiresAt: rest.expiresAt,
    };
  }

  const now = Date.now();
  const cachedPro = row ? rowGrantsPro(row) : false;
  const ageMs = row ? now - Date.parse(row.updated_at) : Infinity;
  const ttl = cachedPro ? CACHE_TTL_MS : NEGATIVE_TTL_MS;
  const fresh = Number.isFinite(ageMs) && ageMs < ttl;

  // Fresh cache — the common case, one PK lookup and done.
  if (row && fresh) {
    return {
      tier: cachedPro ? 'pro' : 'free',
      source: 'cache',
      expiresAt: row.expires_at,
    };
  }

  // Missing or stale → reconcile against RevenueCat.
  const fetchedMs = Date.now();
  const rest = await fetchFromRevenueCat(userId);

  if (rest == null) {
    // REST unavailable. A stale cached row is better evidence than nothing: honour
    // it rather than downgrading a paying subscriber over a transient outage.
    if (row) {
      console.error(`[entitlements] REST unavailable, honouring stale cache uid=${userId}`);
      return { tier: cachedPro ? 'pro' : 'free', source: 'cache-stale-ok', expiresAt: row.expires_at };
    }
    console.error(`[entitlements] FALLBACK to free (no row, REST unavailable) uid=${userId}`);
    return { tier: 'free', source: 'no-row', expiresAt: null };
  }

  // Write the fresh answer back. Guarded inside the SQL function against a
  // webhook that landed while this HTTP request was in flight.
  try {
    await admin.rpc('refresh_entitlement_from_rest', {
      p_user: userId,
      p_entitlement: ENTITLEMENT_ID,
      p_is_active: rest.isActive,
      p_expires_at: rest.expiresAt,
      p_product_id: rest.productId,
      p_fetched_ms: fetchedMs,
    });
  } catch (e) {
    // The answer is still good even if caching it failed — do not fail the
    // request over a cache write.
    console.error(`[entitlements] cache write-back failed for ${userId}:`, e);
  }

  return {
    tier: rest.isActive ? 'pro' : 'free',
    source: 'rest',
    expiresAt: rest.expiresAt,
  };
}

// Convenience for building the admin client identically in both functions.
export function adminClient(url: string, serviceRoleKey: string): SupabaseClient {
  return createClient(url, serviceRoleKey);
}
