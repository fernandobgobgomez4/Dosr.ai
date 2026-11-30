// Push token groundwork (11-30). Nothing the user sees.
//
// Why: the app had no remote push, only local reminders. Fernando wants to be able to tell people
// who stopped opening the app "DOSR-AI has a new build", sent by hand every few builds through the
// send-update-nudge Edge Function. A phone can only ever get that if its build registered a push
// token, so from 1.0.7 on the app quietly files one.
//
// The rules:
//   - Only when signed in AND notification permission is ALREADY granted. This never asks: the
//     reminder settings own the permission prompt (lib/notifications.ts).
//   - At most once a day per account per phone, on launch / coming back to the app. That same
//     write stamps last_active_at, which is how the sender finds inactive people.
//   - Fails silently everywhere and never blocks launch: a missing table (migration 0034 not run
//     yet), an offline phone, or an Android build without Firebase all just end quietly with a
//     Sentry breadcrumb. The token itself never goes in a breadcrumb or an analytics event.
//   - Sign-out removes this phone's row (best-effort, capped at a couple of seconds).
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import * as Sentry from '@sentry/react-native';
import { supabase } from './supabase';
import { currentAppVersion } from './appRelease';
import { track } from './analytics';

const DAY_MS = 24 * 60 * 60 * 1000;
const FIRST_SYNC_DELAY_MS = 4000; // let the launch pulls go first
const FORGET_TIMEOUT_MS = 2500; // sign-out never waits longer than this on the network

// What this phone last did for an account: the token it filed (empty = none yet), when it last
// tried, and for which app version (a new version re-files at once so app_version stays true).
type Mark = { token: string; at: number; version: string | null };
const markKey = (userId: string) => `dosr_pushToken:${userId}`;

async function readMark(userId: string): Promise<Mark | null> {
  try {
    const raw = await AsyncStorage.getItem(markKey(userId));
    if (!raw) return null;
    const m = JSON.parse(raw) as Partial<Mark>;
    return typeof m.at === 'number' ? { token: typeof m.token === 'string' ? m.token : '', at: m.at, version: m.version ?? null } : null;
  } catch {
    return null;
  }
}

async function writeMark(userId: string, mark: Mark) {
  try {
    await AsyncStorage.setItem(markKey(userId), JSON.stringify(mark));
  } catch {
    // storage full or unavailable: worst case it tries again next foreground
  }
}

function note(message: string, e?: unknown) {
  try {
    const why = e instanceof Error ? e.message : typeof e === 'object' && e && 'code' in e ? String((e as { code: unknown }).code) : '';
    Sentry.addBreadcrumb({ category: 'push', level: 'info', message: why ? `${message}: ${why.slice(0, 120)}` : message });
  } catch {
    // Sentry not initialised (dev / web)
  }
}

function projectId(): string | undefined {
  const fromConfig = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
  return fromConfig ?? Constants.easConfig?.projectId ?? undefined;
}

// One flag for the whole phone (one account is signed in at a time). A fast account switch can
// skip the new account's first try; the next foreground picks it up.
let inflight = false;
const TOKEN_TIMEOUT_MS = 15000; // a hung token request must not hold `inflight` for the session

/** Files this phone's push token for the signed-in account, at most once a day. Never throws. */
export async function syncPushToken(userId: string): Promise<void> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
  if (!Device.isDevice || inflight) return; // simulators have no push token
  inflight = true;
  try {
    const version = currentAppVersion();
    const mark = await readMark(userId);
    if (mark && Date.now() - mark.at < DAY_MS && mark.version === version) return;

    // NON-prompting check: no permission = nothing to do, and no attempt counted, so turning
    // reminders on later is picked up on the next foreground.
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;

    const id = projectId();
    if (!id) return;

    // Count the attempt before the network calls, so a phone that can't get a token (Android
    // without Firebase) or can't save it (table not there yet) retries once a day, not on every
    // foreground.
    await writeMark(userId, { token: mark?.token ?? '', at: Date.now(), version });

    const got = await Promise.race([
      Notifications.getExpoPushTokenAsync({ projectId: id }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), TOKEN_TIMEOUT_MS)),
    ]);
    const token = got?.data;
    if (!token) return;

    const { error } = await supabase.rpc('register_push_token', {
      p_token: token,
      p_platform: Platform.OS,
      p_app_version: version,
    });
    if (error) {
      note('push token not saved', error);
      return;
    }
    if (mark?.token !== token) track('push_registered', { platform: Platform.OS });
    await writeMark(userId, { token, at: Date.now(), version });
  } catch (e) {
    note('push token skipped', e);
  } finally {
    inflight = false;
  }
}

/**
 * Removes this phone's row for the signed-in account. Call it BEFORE supabase.auth.signOut()
 * (the delete needs the session). Best-effort and time-capped: it never holds up a sign-out.
 */
export async function forgetPushToken(): Promise<void> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
  try {
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user?.id;
    if (!userId) return;
    const mark = await readMark(userId);
    try {
      await AsyncStorage.removeItem(markKey(userId)); // signing back in files it again at once
    } catch {
      // fine: the row delete below is what matters
    }
    if (!mark?.token) return;
    const del = Promise.resolve(supabase.from('push_tokens').delete().eq('token', mark.token)).then(({ error }) => {
      if (error) note('push token not removed', error);
    });
    await Promise.race([del, new Promise<void>((resolve) => setTimeout(resolve, FORGET_TIMEOUT_MS))]);
  } catch (e) {
    note('push token not removed', e);
  }
}

/** Keeps the signed-in account's push token fresh: shortly after launch/sign-in, then on foreground. */
export function usePushTokenSync(userId: string | null) {
  useEffect(() => {
    if (!userId || (Platform.OS !== 'ios' && Platform.OS !== 'android')) return;
    const t = setTimeout(() => void syncPushToken(userId), FIRST_SYNC_DELAY_MS);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') void syncPushToken(userId);
    });
    return () => {
      clearTimeout(t);
      sub.remove();
    };
  }, [userId]);
}
