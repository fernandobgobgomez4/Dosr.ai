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
import { supabase } from './supabase';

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
// Returns null only when there's genuinely no row (new user) or a real error
// (RLS / network), and logs the error so it's not swallowed.
export async function pullProfile(userId: string): Promise<CloudProfile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error) {
    console.warn('[profileSync] pull failed:', error.message);
    return null;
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
  const { error } = await supabase.from('profiles').upsert(
    {
      id: userId,
      username: p.username || null,
      full_name: p.fullName || null,
      nickname: p.nickname || null,
      bio: p.bio || null,
      avatar_url: p.avatarUrl || null,
      username_last_changed: p.usernameLastChanged || null,
    },
    { onConflict: 'id' },
  );
  if (error) {
    if (error.code === '23505') {
      // Unique-violation: the lower(username) unique index (migration 0020)
      // rejected this handle — someone already has it. This is a PERMANENT
      // rejection, not a transient network/RLS error. Layer 2 (the EditProfile
      // pre-save check) should catch most collisions first; this is the
      // race-condition backstop. Logged distinctly so it isn't mistaken for a
      // retryable failure. (Returns false like any failed write; the local edit
      // stays unsynced until the user picks a free handle.)
      console.warn('[profileSync] username already taken (23505) — change rejected by DB');
      return false;
    }
    console.warn('[profileSync] push failed:', error.message);
    return false;
  }
  return true;
}
