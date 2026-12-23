// Creator codes (D1, 12-17). A creator Alex works with gives their audience a code (ALEX). A new
// user types it on the Pro sheet ("Have a creator code?", moved there from the welcome screen, E6 /
// C96). The app itself never changes a price or unlocks anything (Apple 3.1.1, research: vault
// WIKI/Dosr-AI/Creator-Codes-Research.md): a discount is the store's own. On iOS a live code opens
// Apple's offer-code sheet, where the creator's App Store offer code (same name) is redeemed; on
// Android a Play offer tagged with the code is bought in place of the base plan
// (lib/usePaywallPurchase). Either way it tells us which creator brought which installs, accounts,
// logs and paid users.
//
// Never signed in (Save your plan's "Not now"): the code still waits on the phone, PostHog carries it,
// and RevenueCat's anonymous customer is tagged with it the moment it's added, so a purchase made
// before (or without) an account still credits the creator in RevenueCat.
//
// Before an account exists the code waits on the phone (AsyncStorage). It reaches the account
// two ways, whichever comes first: email sign-up carries it in the sign-up metadata (migration
// 0040's trigger files it), and every signed-in launch files a waiting code through
// creator_redeem (Apple / Google sign-in, or a sign-up that lost it). The server keeps the first
// code an account files, forever.
//
// Analytics: from the moment a live code is typed, every PostHog event on this phone carries
// creator_code (a super property), so the funnel can be split by creator from install on.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import Purchases from 'react-native-purchases';
import { supabase } from './supabase';
import { setCreatorProperty, track } from './analytics';

const CODE_RE = /^[A-Z0-9]{3,20}$/;
const PENDING_KEY = 'pendingCreatorCode';
const HANDLE_KEY = 'pendingCreatorHandle'; // the checked code's handle, so the welcome line shows offline

/** Uppercases and strips spaces/dashes; null unless it's a well-formed code. */
export function normalizeCreatorCode(raw: string | null | undefined): string | null {
  const c = (raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return CODE_RE.test(c) ? c : null;
}

export type LookupResult = { ok: true; handle: string } | { ok: false; reason: 'bad_code' | 'offline' };

/** Is this a live creator code? Works signed out. */
export async function lookupCreatorCode(code: string): Promise<LookupResult> {
  try {
    const { data, error } = await supabase.rpc('creator_lookup', { p_code: code });
    if (error) return { ok: false, reason: 'offline' };
    return typeof data === 'string' && data ? { ok: true, handle: data } : { ok: false, reason: 'bad_code' };
  } catch {
    return { ok: false, reason: 'offline' };
  }
}

/** A live code typed before there's an account: kept until it's filed. */
export async function setPendingCreatorCode(code: string, handle: string): Promise<void> {
  try {
    await AsyncStorage.multiSet([
      [PENDING_KEY, code],
      [HANDLE_KEY, handle],
    ]);
  } catch {}
  setCreatorProperty(code);
  track('creator_code', { result: 'entered', code });
  await tagRevenueCat(code);
}

/**
 * A well-formed code typed but never checked (they tapped "Let's go" instead of Add). Kept so the
 * creator isn't lost; the server files it only if it's a live code. No analytics until then.
 */
export async function keepUncheckedCreatorCode(code: string): Promise<void> {
  try {
    // A code already checked on this phone wins over a half-typed different one.
    if ((await AsyncStorage.getItem(HANDLE_KEY)) && (await getPendingCreatorCode())) return;
    await AsyncStorage.setItem(PENDING_KEY, code);
    await AsyncStorage.removeItem(HANDLE_KEY);
  } catch {}
}

/**
 * Put a kept code back as it was, silently (no analytics, no RevenueCat): an email sign-up's account
 * that was dropped again (lib/emailSignUp) may have filed and cleared it meanwhile (settleCreatorCode).
 */
export async function restorePendingCreatorCode(code: string, handle: string | null): Promise<void> {
  try {
    await AsyncStorage.setItem(PENDING_KEY, code);
    if (handle) await AsyncStorage.setItem(HANDLE_KEY, handle);
  } catch {}
}

/** The kept code's handle, when it was checked on this phone. */
export async function getPendingCreatorHandle(): Promise<string | null> {
  try {
    return (await getPendingCreatorCode()) ? await AsyncStorage.getItem(HANDLE_KEY) : null;
  } catch {
    return null;
  }
}

export async function getPendingCreatorCode(): Promise<string | null> {
  try {
    return normalizeCreatorCode(await AsyncStorage.getItem(PENDING_KEY));
  } catch {
    return null;
  }
}

export async function clearPendingCreatorCode(): Promise<void> {
  try {
    await AsyncStorage.multiRemove([PENDING_KEY, HANDLE_KEY]);
  } catch {}
}

/** RevenueCat sees the code too, so its purchase events carry it. Best effort. */
async function tagRevenueCat(code: string) {
  if (Platform.OS === 'web') return;
  try {
    if (await Purchases.isConfigured()) await Purchases.setAttributes({ creator_code: code });
  } catch {
    // not configured yet (dev/web): the next launch tags it
  }
}

/**
 * A code added on the Pro sheet while signed in: file it now (creator_redeem), not at the next launch.
 * Signed out, it waits for the account (settleCreatorCode at sign-in, or the email sign-up's metadata).
 */
export async function fileCreatorCodeNow(userId: string | null): Promise<void> {
  if (!userId) return;
  settledFor = null;
  await settleCreatorCode(userId);
}

/** iOS: Apple's own offer-code sheet, where the creator's App Store offer code is redeemed. Best effort. */
export async function presentAppleCodeSheet(code: string): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    if (!(await Purchases.isConfigured())) return false;
    await Purchases.presentCodeRedemptionSheet();
    track('creator_code', { result: 'redeem_sheet', code });
    return true;
  } catch {
    return false;
  }
}

// Once per account per app run: one small call at sign-in, nothing after.
let settledFor: string | null = null;

/**
 * Signed in: files a waiting code, then reads the account's creator and tags analytics and
 * RevenueCat with it (also on a second phone that never saw the code typed). Fire and forget.
 */
export async function settleCreatorCode(userId: string | null): Promise<void> {
  if (!userId) {
    settledFor = null; // signed out: analytics reset() dropped the tag, so the next sign-in sets it again
    return;
  }
  if (settledFor === userId) return;
  settledFor = userId;
  try {
    const pending = await getPendingCreatorCode();
    if (pending) {
      const { data, error } = await supabase.rpc('creator_redeem', { p_code: pending });
      if (error) {
        settledFor = null; // network or server trouble: the next launch tries again
        return;
      }
      // ok = filed; already = this account had a code (theirs stands); bad_code = not a live code;
      // too_late = an account older than 3 days (an existing user, not one the creator brought).
      await clearPendingCreatorCode();
      if (data === 'ok') track('creator_code', { result: 'filed', code: pending });
    }
    const { data: mine } = await supabase.rpc('creator_mine');
    const row = Array.isArray(mine) ? (mine[0] as { code?: string } | undefined) : undefined;
    if (row?.code) {
      setCreatorProperty(row.code);
      await tagRevenueCat(row.code);
    }
  } catch {
    settledFor = null;
  }
}
