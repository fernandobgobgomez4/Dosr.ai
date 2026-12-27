// Profile sync — pull/push helpers between the local AppDataContext profile
// fields and the Supabase `profiles` table. Local-first: AppDataContext stays
// the primary store; these mirror it to/from the cloud.
//
// Column mapping (app field → profiles column):
//   username            → username
//   userName (display)  → full_name
//   nickname            → nickname
//   bio                 → bio
//   profilePic (URL)    → avatar_url
//   usernameLastChanged → username_last_changed  (bigint epoch-ms)
import { useEffect, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

// The handle the database last refused as taken, per account (C9 #7). A taken handle used to fail
// the whole upsert, so nickname, bio and photo never synced and the push retried forever. Now the
// rest is saved without it and the handle alone is flagged (its field left Edit profile 12-26, while Social is off). Persisted,
// so after a restart the refused handle still isn't shown as theirs or held by the 14-day lock.
type Taken = { userId: string; handle: string };
const TAKEN_KEY = 'dosr_profileTakenHandle';
let taken: Taken = { userId: '', handle: '' };
let takenLoaded = false;
const takenListeners = new Set<() => void>();
const notifyTaken = () => takenListeners.forEach((l) => l());
async function loadTaken() {
  if (takenLoaded) return;
  takenLoaded = true;
  try {
    const raw = await AsyncStorage.getItem(TAKEN_KEY);
    const parsed = raw ? (JSON.parse(raw) as Taken) : null;
    // A value set this session wins over the one on disk.
    if (parsed?.userId && parsed.handle && !taken.userId) {
      taken = parsed;
      notifyTaken();
    }
  } catch {
    // nothing stored
  }
}
const setTaken = (userId: string, handle: string) => {
  if (taken.userId === userId && taken.handle === handle) return;
  // Clearing only clears this account's flag.
  if (!handle && taken.userId && taken.userId !== userId) return;
  taken = { userId, handle };
  takenLoaded = true;
  notifyTaken();
  (handle ? AsyncStorage.setItem(TAKEN_KEY, JSON.stringify(taken)) : AsyncStorage.removeItem(TAKEN_KEY)).catch(() => undefined);
};
/** The handle the cloud refused as already taken for this account, or '' if none. */
export function useTakenHandle(userId: string) {
  useEffect(() => {
    void loadTaken();
  }, []);
  const t = useSyncExternalStore(
    (l) => {
      takenListeners.add(l);
      return () => takenListeners.delete(l);
    },
    () => taken,
  );
  return userId && t.userId === userId ? t.handle : '';
}

export type CloudProfile = {
  username: string;
  fullName: string;
  nickname: string;
  bio: string;
  avatarUrl: string;
  usernameLastChanged: number;
};

// Read the user's profile row.
//
// Uses `select('*')` deliberately: naming columns that don't exist yet (e.g.
// before the Phase-2 migration adds nickname/bio/username_last_changed) makes
// Postgres reject the WHOLE query, which would silently wipe out syncing even
// the columns that DO exist. `*` returns whatever columns are present, and we
// read each field defensively — a missing column just yields its default.
//
// Returns null when there's genuinely no row (new user) and undefined on a real error (RLS / network), so
// the caller never sends this phone's copy over one it couldn't read. Logs the error so it's not swallowed.
export async function pullProfile(userId: string): Promise<CloudProfile | null | undefined> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error) {
    console.warn('[profileSync] pull failed:', error.message);
    return undefined;
  }
  if (!data) return null;
  const row = data as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const num = (v: unknown) => (typeof v === 'number' ? v : 0);
  return {
    username: str(row.username),
    fullName: str(row.full_name),
    nickname: str(row.nickname),
    bio: str(row.bio),
    avatarUrl: str(row.avatar_url),
    usernameLastChanged: num(row.username_last_changed),
  };
}

// Upsert the profile row keyed by the auth user id. Works whether or not a
// row already exists (no dependency on an auth-insert trigger). Errors are
// logged rather than thrown. Returns true on success so the caller can decide
// whether to advance its echo-guard snapshot — a failed push stays "dirty"
// and is retried on the next render.
export async function pushProfile(userId: string, p: CloudProfile): Promise<boolean> {
  // A phone-only photo path (an upload that never finished) means nothing on another phone: leave
  // the cloud's photo as it is rather than write a path to a file that isn't there (S5).
  const localPic = /^(file|content|ph|assets-library):/.test(p.avatarUrl);
  const rest = {
    id: userId,
    full_name: p.fullName || null,
    nickname: p.nickname || null,
    bio: p.bio || null,
    ...(localPic ? {} : { avatar_url: p.avatarUrl || null }),
  };
  const { error } = await supabase.from('profiles').upsert(
    { ...rest, username: p.username || null, username_last_changed: p.usernameLastChanged || null },
    { onConflict: 'id' },
  );
  if (!error) setTaken(userId, '');
  if (error) {
    if (error.code === '23505') {
      // Unique-violation: the lower(username) unique index (migration 0020) rejected this handle,
      // someone already has it. Permanent, not transient. Save everything else, leaving the cloud's
      // handle as it was, and flag the handle alone for Edit profile (C9 #7). Returning true lets
      // the caller stop retrying; picking a new handle is a new edit and pushes again.
      console.warn('[profileSync] username already taken (23505) — handle left out, rest saved');
      setTaken(userId, p.username || '');
      const { error: restErr } = await supabase.from('profiles').upsert(rest, { onConflict: 'id' });
      return !restErr;
    }
    console.warn('[profileSync] push failed:', error.message);
    return false;
  }
  return true;
}
