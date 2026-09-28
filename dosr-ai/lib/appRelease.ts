// Store-update check — reads public.app_release (supabase/migrations/0025) and
// decides whether this install is older than the newest store version.
//
// The version compared is the one this JS bundle was built for. That is honest
// under OTA too: `version` is a fingerprint input, so an update can only ever
// land on a build with the same version string it was published from.
//
// Fails open everywhere — any error, missing row, or odd version string returns
// null, and null means "show nothing". A prompt that locks people out by
// accident is far worse than one that doesn't appear.
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { supabase } from './supabase';

export type ReleaseMode = 'nudge' | 'block';

export type PendingRelease = {
  latestVersion: string;
  mode: ReleaseMode;
  message: string | null;
};

const IOS_STORE_URL = 'https://apps.apple.com/app/id6789022725';
const ANDROID_STORE_URL = 'market://details?id=com.dosrai.app';
const ANDROID_STORE_WEB_URL = 'https://play.google.com/store/apps/details?id=com.dosrai.app';

// "1.0.10" > "1.0.9". Returns null if either side isn't plain dotted numbers.
export function compareVersions(a: string, b: string): number | null {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  if ([...pa, ...pb].some((n) => !Number.isInteger(n) || n < 0)) return null;
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

export function currentAppVersion(): string | null {
  return Constants.expoConfig?.version ?? null;
}

export async function fetchPendingRelease(): Promise<PendingRelease | null> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return null;
  const current = currentAppVersion();
  if (!current) return null;
  try {
    const { data, error } = await supabase
      .from('app_release')
      .select('latest_version, mode, message')
      .eq('platform', Platform.OS)
      .maybeSingle();
    if (error || !data) return null;
    if (data.mode !== 'nudge' && data.mode !== 'block') return null;
    const cmp = compareVersions(current, data.latest_version);
    if (cmp === null || cmp >= 0) return null;
    return { latestVersion: data.latest_version, mode: data.mode, message: data.message ?? null };
  } catch {
    return null;
  }
}

export const storeUrls =
  Platform.OS === 'android' ? [ANDROID_STORE_URL, ANDROID_STORE_WEB_URL] : [IOS_STORE_URL];
