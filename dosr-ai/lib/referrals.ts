// Invite friends (11-08): every friend who signs up with your code and logs
// their first dose = 2 weeks of Pro (up to 12 friends). All counting and granting is server-side
// (supabase/functions/referrals, migration 0030); this file only asks for the
// progress, shares the code, and carries a code from an invite link to sign-up.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, Share } from 'react-native';
import Purchases from 'react-native-purchases';
import { supabase } from './supabase';

export type ReferralStatus = {
  code: string;
  /** Friends who signed up with the code AND logged a dose. */
  counted: number;
  /** Signed up with the code, not counted yet (no dose, or email unconfirmed). */
  joined: number;
  /** 2-week rewards granted so far (one per counted friend). */
  rewards: number;
  /** ISO end of the granted Pro time while it's still running. */
  proUntil: string | null;
  /** This account can still enter a friend's code (first 3 days, not referred yet). */
  canRedeem: boolean;
  redeemUntil: string | null;
};

export type RedeemResult = 'ok' | 'bad_code' | 'own_code' | 'already' | 'too_late' | 'offline';

const CODE_RE = /^[A-HJ-KM-NP-Z2-9]{6}$/;

/** Uppercases and strips spaces/dashes; null unless it's a well-formed code. */
export function normalizeInviteCode(raw: string | null | undefined): string | null {
  const c = (raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return CODE_RE.test(c) ? c : null;
}

/** Progress for the signed-in user. Null when signed out or the server can't answer. */
export async function fetchReferralStatus(): Promise<ReferralStatus | null> {
  return (await call({})).status;
}

/** A new account (first 3 days) enters a friend's code. */
export async function redeemInviteCode(code: string): Promise<{ result: RedeemResult; status: ReferralStatus | null }> {
  const r = await call({ action: 'redeem', code });
  return { result: (r.redeem as RedeemResult | undefined) ?? 'offline', status: r.status };
}

async function call(body: Record<string, unknown>): Promise<{ status: ReferralStatus | null; redeem?: string }> {
  try {
    const { data, error } = await supabase.functions.invoke('referrals', { body, timeout: 15_000 });
    if (error) {
      console.warn('[referrals] function error:', error.message);
      return { status: null };
    }
    const d = data as Partial<ReferralStatus> & { grantedNow?: number; redeem?: string };
    if (!d?.code) return { status: null };
    // Pro time was just granted: make RevenueCat re-read the customer so Pro
    // unlocks now (RevenueCatContext's update listener picks it up).
    if ((d.grantedNow ?? 0) > 0 && Platform.OS !== 'web') {
      try {
        await Purchases.invalidateCustomerInfoCache();
        await Purchases.getCustomerInfo();
      } catch {
        // SDK not configured (dev/web): the next launch picks it up
      }
    }
    return {
      redeem: d.redeem,
      status: {
        code: d.code,
        counted: d.counted ?? 0,
        joined: d.joined ?? 0,
        rewards: d.rewards ?? 0,
        proUntil: d.proUntil ?? null,
        canRedeem: !!d.canRedeem,
        redeemUntil: d.redeemUntil ?? null,
      },
    };
  } catch (e) {
    console.warn('[referrals] call failed:', e instanceof Error ? e.message : e);
    return { status: null };
  }
}

// ── Friend side: tell the server right after a dose syncs ───────────────────
// A friend counts when the server sees their dose log, and the reward is
// granted by the next call to the referrals function from EITHER account. So a
// new account pings once its doses reach the cloud: the referrer's 2 weeks
// land within seconds instead of whenever someone next opens the You screen.
// Only for accounts in their first 14 days (3 to enter a code, then time to
// confirm the email and log), at most every 10 minutes. Fire and forget.
const PING_ACCOUNT_DAYS = 14;
const PING_GAP_MS = 10 * 60 * 1000;
let lastPing = 0;
export function pingReferralsAfterDoseSync(): void {
  if (Date.now() - lastPing < PING_GAP_MS) return;
  lastPing = Date.now();
  supabase.auth
    .getSession()
    .then(({ data }) => {
      const created = Date.parse(data.session?.user?.created_at ?? '');
      if (!Number.isFinite(created) || Date.now() - created > PING_ACCOUNT_DAYS * 86400000) return;
      return fetchReferralStatus();
    })
    .catch(() => {});
}

export const INVITE_LINK_BASE = 'dosrai://invite/';
const APP_STORE_URL = 'https://apps.apple.com/app/id6789022725';
const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.dosrai.app';

/** Opens the share sheet with the code, the store links and the invite link. */
export async function shareInvite(code: string): Promise<void> {
  const message =
    `I track my protocol in DOSR-AI. Use my code ${code} when you sign up.\n\n` +
    `iPhone: ${APP_STORE_URL}\nAndroid: ${PLAY_URL}\n\nAlready installed? ${INVITE_LINK_BASE}${code}`;
  try {
    await Share.share({ message });
  } catch {
    // dismissed or unavailable
  }
}

// ── A code from an invite link, held until sign-up ──────────────────────────
const PENDING_KEY = 'pendingInviteCode';

export async function setPendingInviteCode(code: string): Promise<void> {
  try {
    await AsyncStorage.setItem(PENDING_KEY, code);
  } catch {}
}

export async function getPendingInviteCode(): Promise<string | null> {
  try {
    return normalizeInviteCode(await AsyncStorage.getItem(PENDING_KEY));
  } catch {
    return null;
  }
}

export async function clearPendingInviteCode(): Promise<void> {
  try {
    await AsyncStorage.removeItem(PENDING_KEY);
  } catch {}
}
