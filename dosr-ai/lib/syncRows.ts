// Upload only what changed (perf + data safety, 11-14). Replaces "delete every row, insert
// every row" on each push: that grew with the user's history, and a crash between the two
// steps left the cloud empty. Needs migration 0032 (unique user_id + local_id).
//
//   rows that are new or different since the last confirmed push -> upsert
//   local_ids that were there last push and are gone now        -> delete
//
// `prev` is the last confirmed push mapped to rows (from the caller's snapshot). Unknown
// (null) = first push of the session: everything is upserted, and the cloud's ids are read
// once so a delete made offline still reaches it. Nothing is ever deleted without a list.
import { supabase } from './supabase';

type Row = { user_id: string; local_id: string | number | null; [k: string]: unknown };
const CHUNK = 400;

export async function pushChanged(table: string, userId: string, next: Row[], prev: Row[] | null, tag: string): Promise<boolean> {
  // One row per local_id (an upsert batch with two rows for one key is rejected).
  const byId = new Map<string, Row>();
  for (const r of next) if (r.local_id != null) byId.set(String(r.local_id), r);

  let before: Map<string, string>;
  if (prev) {
    before = new Map(prev.filter((r) => r.local_id != null).map((r) => [String(r.local_id), JSON.stringify(r)]));
  } else {
    const { data, error } = await supabase.from(table).select('local_id').eq('user_id', userId);
    if (error) {
      console.warn(`${tag} push (read ids) failed:`, error.message);
      return false;
    }
    // Unknown contents: mark every cloud id as "different" so all local rows upsert.
    before = new Map((data ?? []).filter((r) => r.local_id != null).map((r) => [String(r.local_id), '']));
  }

  const changed = [...byId.entries()].filter(([id, r]) => before.get(id) !== JSON.stringify(r)).map(([, r]) => r);
  const removed = [...before.keys()].filter((id) => !byId.has(id));

  for (let i = 0; i < changed.length; i += CHUNK) {
    const { error } = await supabase.from(table).upsert(changed.slice(i, i + CHUNK), { onConflict: 'user_id,local_id' });
    if (error) {
      console.warn(`${tag} push (upsert) failed:`, error.message);
      return false;
    }
  }
  for (let i = 0; i < removed.length; i += CHUNK) {
    const ids = removed.slice(i, i + CHUNK);
    // bigint columns get numbers back, text columns strings.
    const typed = typeof next[0]?.local_id === 'number' || typeof prev?.[0]?.local_id === 'number' ? ids.map(Number) : ids;
    const { error } = await supabase.from(table).delete().eq('user_id', userId).in('local_id', typed);
    if (error) {
      console.warn(`${tag} push (delete) failed:`, error.message);
      return false;
    }
  }
  return true;
}

/** The caller's echo-guard snapshot (JSON of the last confirmed local array) back as a list; '' = unknown. */
export function prevList<T>(snapshot: string): T[] | null {
  if (!snapshot) return null;
  try {
    const v = JSON.parse(snapshot);
    return Array.isArray(v) ? (v as T[]) : null;
  } catch {
    return null;
  }
}
