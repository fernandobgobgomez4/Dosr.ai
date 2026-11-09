// referrals — the invite program's server (11-08). Every friend who signs up
// with your code and logs their first dose = 2 weeks of Pro (max 12 friends).
//
// POST { action: 'redeem', code } with the user's JWT: a new account (first 3
// days) enters a friend's code. Answers { redeem: 'ok' | 'bad_code' |
// 'own_code' | 'already' | 'too_late' } plus the status below.
//
// POST {} with the user's JWT. It:
//   1. gets (or makes) the caller's invite code,
//   2. runs referral_claim() for the caller (stamps friends who now qualify,
//      books 2 weeks per counted friend) and, if the caller was referred, for the person
//      who referred them, so a friend opening the app can complete the
//      referrer's reward without the referrer doing anything,
//   3. grants every booked-but-unconfirmed reward in RevenueCat as a
//      promotional "Dosr.ai Pro" entitlement,
//   4. returns the caller's progress: { code, counted, joined, rewards,
//      proUntil, grantedNow } and whether they can still enter a friend's
//      code ({ canRedeem, redeemUntil }: first 3 days, not referred yet).
//
// The app never writes referral data and never talks to RevenueCat's secret
// API: all of that happens here with the service-role client and the secret
// key. See supabase/migrations/0030_referrals.sql for the tables and rules.
//
// RevenueCat: POST /v1/subscribers/{app_user_id}/entitlements/{id}/promotional
// with { end_time_ms } (the `duration` field is deprecated). app_user_id is the
// Supabase user id (lib/RevenueCatContext.tsx logs in with it). Needs the
// SECRET v1 key, the same REVENUECAT_API_KEY the entitlement cache already uses.
//
// Deploy: npx supabase functions deploy referrals --project-ref jkyqoatqlfdmfvhnebfj
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { ENTITLEMENT_ID } from '../_shared/entitlements.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const REDEEM_WINDOW_MS = 3 * 24 * 60 * 60 * 1000; // matches referral_redeem() in 0030
const REWARD_MS = 14 * 24 * 60 * 60 * 1000; // one friend = 2 weeks, matches referral_claim() in 0030
const RC_TIMEOUT_MS = 5000;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

/** Grants Pro until endsAt in RevenueCat (one reward = 2 more weeks). Returns null on success, else a short error. */
async function grantInRevenueCat(userId: string, endsAt: string): Promise<string | null> {
  const key = Deno.env.get('REVENUECAT_API_KEY') ?? '';
  if (!key) return 'REVENUECAT_API_KEY not set';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), RC_TIMEOUT_MS);
  try {
    const res = await fetch(
      `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}/entitlements/${encodeURIComponent(ENTITLEMENT_ID)}/promotional`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ end_time_ms: Date.parse(endsAt) }),
        signal: ctrl.signal,
      },
    );
    if (res.ok) return null;
    const text = (await res.text()).slice(0, 300);
    return `RevenueCat ${res.status}: ${text}`;
  } catch (e) {
    return `RevenueCat call failed: ${e instanceof Error ? e.message : String(e)}`;
  } finally {
    clearTimeout(timer);
  }
}

/** Books what's earned for one referrer and pushes pending rewards to RevenueCat. */
async function settle(admin: SupabaseClient, referrerId: string): Promise<{ counted: number; grantedNow: number }> {
  const { data: counted, error } = await admin.rpc('referral_claim', { p_referrer: referrerId });
  if (error) throw new Error(`referral_claim: ${error.message}`);

  const { data: pending } = await admin
    .from('referral_rewards')
    .select('reward_no, ends_at')
    .eq('referrer_id', referrerId)
    .eq('status', 'pending')
    .order('reward_no');

  let grantedNow = 0;
  for (const r of pending ?? []) {
    // A reward booked during a RevenueCat outage can reach its end date before
    // it's ever granted; RevenueCat won't grant into the past, and the loop
    // stops at the first failure, so that row would block every later one.
    // Re-base it to a full 2 weeks from now (later rows are re-based the same
    // way when their turn comes, if needed).
    if (Date.parse(r.ends_at) <= Date.now() + 60 * 60 * 1000) {
      r.ends_at = new Date(Date.now() + REWARD_MS).toISOString();
      await admin.from('referral_rewards').update({ ends_at: r.ends_at }).eq('referrer_id', referrerId).eq('reward_no', r.reward_no);
    }
    const err = await grantInRevenueCat(referrerId, r.ends_at);
    if (err) {
      console.error(`[referrals] grant failed for ${referrerId} #${r.reward_no}: ${err}`);
      await admin.from('referral_rewards').update({ last_error: err }).eq('referrer_id', referrerId).eq('reward_no', r.reward_no);
      break; // keep rewards in order; the next call retries from here
    }
    await admin
      .from('referral_rewards')
      .update({ status: 'granted', granted_at: new Date().toISOString(), last_error: null })
      .eq('referrer_id', referrerId)
      .eq('reward_no', r.reward_no);
    grantedNow++;
  }

  // Let the entitlement cache (public.entitlements) see the new Pro time right away
  // instead of after its 15-minute negative TTL. Only ever extends: a paid
  // subscription that runs later than the promo is left alone.
  if (grantedNow > 0) {
    const { data: last } = await admin
      .from('referral_rewards')
      .select('ends_at')
      .eq('referrer_id', referrerId)
      .eq('status', 'granted')
      .order('ends_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    const { data: row } = await admin.from('entitlements').select('is_active, expires_at').eq('user_id', referrerId).maybeSingle();
    const cachedLater = row?.is_active && (row.expires_at === null || (last && Date.parse(row.expires_at) >= Date.parse(last.ends_at)));
    if (last && !cachedLater) {
      await admin.rpc('refresh_entitlement_from_rest', {
        p_user: referrerId,
        p_entitlement: ENTITLEMENT_ID,
        p_is_active: true,
        p_expires_at: last.ends_at,
        p_product_id: 'referral_promo',
        p_fetched_ms: Date.now(),
      });
    }
  }
  return { counted: typeof counted === 'number' ? counted : 0, grantedNow };
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
    console.error('[referrals] supabase env not configured');
    return json({ error: 'server not configured' }, 500);
  }

  // Identify the caller from their verified JWT, never the body.
  const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: userData, error: userErr } = await authClient.auth.getUser();
  if (userErr || !userData?.user) return json({ error: 'invalid session' }, 401);
  const userId = userData.user.id;
  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  let body: { action?: string; code?: string } = {};
  try {
    body = await req.json();
  } catch {
    // empty body = status
  }

  try {
    // A friend's code, entered in the app (sign-up codes arrive via the auth trigger).
    let redeem: string | undefined;
    if (body.action === 'redeem') {
      const { data, error } = await admin.rpc('referral_redeem', { p_user: userId, p_code: String(body.code ?? '').slice(0, 20) });
      if (error) throw new Error(`referral_redeem: ${error.message}`);
      redeem = String(data);
    }

    const { data: code, error: codeErr } = await admin.rpc('referral_code_for', { p_user: userId });
    if (codeErr) throw new Error(`referral_code_for: ${codeErr.message}`);

    const mine = await settle(admin, userId);

    // If the caller was referred, their first dose may have just made their
    // referrer's friend count. Settle the referrer too (errors there don't
    // fail the caller's own request).
    const { data: ref } = await admin.from('referrals').select('referrer_id').eq('referred_id', userId).maybeSingle();
    if (ref?.referrer_id) {
      try {
        await settle(admin, ref.referrer_id);
      } catch (e) {
        console.error('[referrals] settling referrer failed:', e instanceof Error ? e.message : e);
      }
    }

    const createdMs = Date.parse(userData.user.created_at ?? '');
    const redeemUntil = Number.isFinite(createdMs) ? new Date(createdMs + REDEEM_WINDOW_MS).toISOString() : null;
    const canRedeem = !ref?.referrer_id && redeemUntil !== null && Date.parse(redeemUntil) > Date.now();

    const { count: total } = await admin.from('referrals').select('referred_id', { count: 'exact', head: true }).eq('referrer_id', userId);
    const { data: granted } = await admin
      .from('referral_rewards')
      .select('ends_at')
      .eq('referrer_id', userId)
      .eq('status', 'granted')
      .order('ends_at', { ascending: false });
    const proUntil = granted?.length && Date.parse(granted[0].ends_at) > Date.now() ? granted[0].ends_at : null;

    return json({
      ...(redeem ? { redeem } : {}),
      canRedeem, // can still enter a friend's code (first 3 days, not referred yet)
      redeemUntil,
      code,
      counted: mine.counted, // friends who signed up AND logged a dose
      joined: Math.max(0, (total ?? 0) - mine.counted), // signed up, no dose yet (or email unconfirmed)
      rewards: granted?.length ?? 0, // 2-week rewards granted so far
      proUntil, // ISO end of the granted Pro time, if still running
      grantedNow: mine.grantedNow, // rewards granted by THIS call: the app refreshes Pro when > 0
    });
  } catch (e) {
    console.error('[referrals] failed:', e instanceof Error ? e.message : e);
    return json({ error: 'referrals unavailable' }, 500);
  }
});
