// Supabase Edge Function: revenuecat-webhook
// -----------------------------------------------------------------------------
// Receives RevenueCat subscriber events and keeps public.entitlements in sync, so
// the AI Edge Functions can answer "is this user Pro?" without a RevenueCat round
// trip on every request (P2-9).
//
// ⚠️ THIS IS THE FIRST FUNCTION IN THIS PROJECT WITH verify_jwt = false.
// RevenueCat is a server-to-server caller and has no Supabase JWT, so the
// platform-level auth every other function relies on is unavailable here. The
// shared-secret check below is therefore the ONLY thing between the public
// internet and this handler — which is why it is a constant-time comparison over
// SHA-256 digests rather than a string ===.
//
// DEPLOY (one-time, from dosr-ai/):
//   1. Generate a secret:
//        openssl rand -base64 48
//   2. supabase secrets set REVENUECAT_WEBHOOK_SECRET='<that value>'
//   3. supabase secrets set REVENUECAT_API_KEY='<RevenueCat SECRET v1 API key>'
//      (used by _shared/entitlements.ts for REST reconcile, not by this function)
//   4. apply migration 0024
//   5. supabase functions deploy revenuecat-webhook --no-verify-jwt
//      (also declared in supabase/config.toml so it is reviewable in git)
//   6. RevenueCat dashboard → Integrations → Webhooks:
//        URL:            https://<project>.supabase.co/functions/v1/revenuecat-webhook
//        Authorization:  <the same secret, verbatim>
//
// RESPONSE CONTRACT: 2xx means "do not retry". Every event this function
// understands — including ones it deliberately skips — returns 200. Only a bad
// secret (401) and a genuine server-side failure (500) are non-2xx, because those
// are the only cases where a RevenueCat retry could help.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';
import { ENTITLEMENT_ID } from '../_shared/entitlements.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

// Supabase uids are UUIDs. Anything else in app_user_id is not one of our users —
// most commonly '$RCAnonymousID:...' from a purchase made before the SDK was
// identified (lib/RevenueCatContext.tsx logs the user in with their Supabase uid,
// but a purchase can precede sign-in). Writing those would insert rows keyed on
// garbage and violate the FK to auth.users anyway.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

// Constant-time secret comparison.
//
// Both sides are SHA-256'd first, then compared over the fixed-width digests.
// Hashing is not for secrecy here — it equalises LENGTH. timingSafeEqual requires
// equal-length inputs, and comparing raw strings would both leak the secret's
// length through the early-exit and force a length check that is itself a timing
// signal. Digests are always 32 bytes, so the comparison is uniform.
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

type RCEvent = {
  id?: string;
  type?: string;
  app_user_id?: string;
  original_app_user_id?: string;
  event_timestamp_ms?: number;
  expiration_at_ms?: number | null;
  product_id?: string | null;
  store?: string | null;
  entitlement_ids?: string[] | null;
  entitlement_id?: string | null; // legacy singular
  period_type?: string | null; // TRIAL | INTRO | NORMAL | PREPAID (creator_stats, 0040)
  price?: number | null; // USD, gross of the store's cut; negative on a refund
  environment?: string | null; // PRODUCTION | SANDBOX
};

// Does this event type leave the entitlement GRANTED?
//
// The subtle one is CANCELLATION: it means auto-renew was turned off, NOT that
// access ended. The user keeps Pro until the period they already paid for runs
// out. So it stays active:true and the existing expiry does the revoking — see
// the read predicate in 0024. Treating CANCELLATION as immediate revocation would
// cut off users who are still paid up, which is both wrong and a refund request.
//
// BILLING_ISSUE is the same shape: RevenueCat sends a grace-period expiry, and
// access should continue until it passes.
const GRANTING = new Set([
  'INITIAL_PURCHASE',
  'RENEWAL',
  'UNCANCELLATION',
  'NON_RENEWING_PURCHASE',
  'PRODUCT_CHANGE',
  'SUBSCRIPTION_EXTENDED',
  'CANCELLATION',   // still entitled until expiration_at_ms — see above
  'BILLING_ISSUE',  // grace period — same
]);

// Types that end entitlement outright.
const REVOKING = new Set(['EXPIRATION', 'SUBSCRIPTION_PAUSED']);

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  // ── Auth: shared secret, before anything else touches the body ─────────────
  const expected = Deno.env.get('REVENUECAT_WEBHOOK_SECRET') ?? '';
  if (!expected) {
    // Refuse rather than accept everything. An unset secret with a permissive
    // handler is an open write endpoint onto the entitlements table.
    console.error('[revenuecat-webhook] REVENUECAT_WEBHOOK_SECRET not set — refusing all calls');
    return json({ error: 'unauthorized' }, 401);
  }
  const provided = req.headers.get('Authorization') ?? '';
  if (!(await secretMatches(provided, expected))) {
    // No detail in the body, deliberately: a caller probing this endpoint learns
    // only that it failed, not why or how close they were.
    console.error('[revenuecat-webhook] rejected: bad Authorization header');
    return json({ error: 'unauthorized' }, 401);
  }

  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    console.error('[revenuecat-webhook] supabase env not configured');
    return json({ error: 'server not configured' }, 500);
  }

  let body: { event?: RCEvent };
  try {
    body = await req.json();
  } catch (e) {
    // Malformed JSON will never parse on retry — 200 so RevenueCat stops.
    console.error('[revenuecat-webhook] invalid JSON body:', e);
    return json({ ok: true, skipped: 'invalid_json' });
  }

  const ev = body?.event;
  if (!ev?.id || !ev.type) {
    console.error('[revenuecat-webhook] event missing id or type');
    return json({ ok: true, skipped: 'malformed_event' });
  }

  // ── Which of OUR users is this about? ──────────────────────────────────────
  // TRANSFER moves an entitlement between app_user_ids and carries transferred_to
  // / transferred_from rather than a single subject. Guessing wrong would grant
  // Pro to the wrong account, so it is skipped and logged rather than
  // half-handled. KNOWN GAP: a user who transfers a subscription between accounts
  // is reconciled by the REST fallback in _shared/entitlements.ts (within
  // NEGATIVE_TTL_MS) rather than by this webhook.
  if (ev.type === 'TRANSFER') {
    console.error(`[revenuecat-webhook] TRANSFER event ${ev.id} skipped (see comment); REST reconcile will correct it`);
    return json({ ok: true, skipped: 'transfer_unhandled' });
  }

  const appUserId = ev.app_user_id ?? ev.original_app_user_id ?? '';
  if (!UUID_RE.test(appUserId)) {
    console.error(`[revenuecat-webhook] skipping non-uid app_user_id: ${appUserId.slice(0, 24)}`);
    return json({ ok: true, skipped: 'anonymous_or_non_uid' });
  }

  // Only care about events naming OUR entitlement. RevenueCat sends every
  // entitlement on the account; an unrelated one must not overwrite this row.
  const ids = ev.entitlement_ids ?? (ev.entitlement_id ? [ev.entitlement_id] : []);
  if (ids.length && !ids.includes(ENTITLEMENT_ID)) {
    console.error(`[revenuecat-webhook] event ${ev.id} names other entitlements only: ${ids.join(',')}`);
    return json({ ok: true, skipped: 'other_entitlement' });
  }

  const isGranting = GRANTING.has(ev.type);
  const isRevoking = REVOKING.has(ev.type);
  if (!isGranting && !isRevoking) {
    // TEST events and any type added by RevenueCat after this was written land
    // here. 200 so they are not retried forever; logged so new types are visible.
    console.error(`[revenuecat-webhook] unhandled event type ${ev.type} (id ${ev.id})`);
    return json({ ok: true, skipped: 'unhandled_type' });
  }

  const expiresAt =
    typeof ev.expiration_at_ms === 'number' && Number.isFinite(ev.expiration_at_ms)
      ? new Date(ev.expiration_at_ms).toISOString()
      : null; // null = never expires (lifetime / non-renewing)

  // Fall back to receipt time when RevenueCat omits the event timestamp, so the
  // ordering guard always has something monotonic to compare.
  const eventMs =
    typeof ev.event_timestamp_ms === 'number' && Number.isFinite(ev.event_timestamp_ms)
      ? ev.event_timestamp_ms
      : Date.now();

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  try {
    const { data, error } = await admin.rpc('apply_entitlement_event', {
      p_user: appUserId,
      p_entitlement: ENTITLEMENT_ID,
      p_is_active: isGranting,
      p_expires_at: expiresAt,
      p_product_id: ev.product_id ?? null,
      p_store: ev.store ?? null,
      p_event_id: ev.id,
      p_event_type: ev.type,
      p_event_ms: eventMs,
      p_app_user_id: appUserId,
    });
    if (error) throw error;

    // Creator codes (0040): note what kind of payment this was, so creator_stats can tell a
    // trial start from a real payment. Best effort: before 0040 runs the columns don't exist,
    // and this must never fail the event (the entitlement above is what matters).
    if (data === 'applied' || data === 'stale') {
      try {
        const { error: noteErr } = await admin
          .from('revenuecat_events')
          .update({
            period_type: ev.period_type ?? null,
            product_id: ev.product_id ?? null,
            price_usd: typeof ev.price === 'number' && Number.isFinite(ev.price) ? Math.round(ev.price * 100) / 100 : null,
            environment: ev.environment ?? null,
          })
          .eq('event_id', ev.id);
        if (noteErr) console.error(`[revenuecat-webhook] payment note skipped for ${ev.id}: ${noteErr.message}`);
      } catch (noteErr) {
        console.error(`[revenuecat-webhook] payment note skipped for ${ev.id}:`, noteErr);
      }
    }

    // 'applied' | 'duplicate' | 'stale' — all three are successful outcomes and
    // must not be retried. 'duplicate' is a replay; 'stale' is an out-of-order
    // delivery the guard correctly refused (e.g. a retried CANCELLATION arriving
    // after the RENEWAL that superseded it).
    console.log(`[revenuecat-webhook] ${ev.type} ${ev.id} uid=${appUserId} → ${data}`);
    return json({ ok: true, result: data });
  } catch (e) {
    // A real server-side failure: 500 so RevenueCat retries. apply_entitlement_event
    // is idempotent on event id, so a retry is safe.
    console.error(`[revenuecat-webhook] apply failed for event ${ev.id}:`, e);
    return json({ error: 'apply failed' }, 500);
  }
});
