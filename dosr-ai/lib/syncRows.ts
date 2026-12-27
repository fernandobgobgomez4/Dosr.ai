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
import { readPages } from './readAll';
import { supabase } from './supabase';

type Row = { user_id: string; local_id: string | number | null; [k: string]: unknown };
const CHUNK = 400;

/** Every row a user has in a table with an `id` (all pages, or an error; never part of them). */
export function readAll(table: string, userId: string, cols = '*') {
  return readPages((after) => {
    const q = supabase.from(table).select(cols, after === null ? { count: 'exact' } : undefined).eq('user_id', userId);
    return (after === null ? q : q.gt('id', after)).order('id').limit(1000);
  });
}

export async function pushChanged(table: string, userId: string, next: Row[], prev: Row[] | null, tag: string): Promise<boolean> {
  // One row per local_id (an upsert batch with two rows for one key is rejected).
  const byId = new Map<string, Row>();
  for (const r of next) if (r.local_id != null) byId.set(String(r.local_id), r);

  let before: Map<string, string>;
  if (prev) {
    before = new Map(prev.filter((r) => r.local_id != null).map((r) => [String(r.local_id), JSON.stringify(r)]));
  } else {
    const { data, error } = await readAll(table, userId, 'id, local_id');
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

// For tables with no per-row local id (weight_entries, stacks), which 0032 could not key.
// Old way: delete every row, then insert the new set; a crash between the two left the cloud
// empty. Now the order is flipped: read the ids already there, insert the new set, then
// delete only those old ids. A crash part-way leaves a duplicate, never a hole; the next
// push removes it (it reads every id, both copies) and the pull keeps the newest copy.
//
// D10: only the items this phone changed or deleted are replaced (`touched`, by the column naming the item).
// Rewriting the whole table wiped what another phone had just added, undid its edits and brought back what
// it had deleted. A table still holding rows with no item id (before 0002) is rewritten once, whole, from
// what this phone knows (`known`), so they all get one.
export async function swapRows(table: string, userId: string, rows: Record<string, unknown>[], tag: string, item: { col: string; touched: Set<string>; known: Set<string> }): Promise<boolean> {
  const { data, error } = table === 'stacks' // a handful of rows, and its id column isn't in our migrations
    ? await supabase.from(table).select('*').eq('user_id', userId)
    : await readAll(table, userId);
  if (error) {
    console.warn(`${tag} push (read ids) failed:`, error.message);
    return false;
  }
  const there = (data ?? []) as Record<string, unknown>[];
  const legacy = there.some((r) => r[item.col] == null);
  const mine = legacy ? item.known : item.touched;
  const old = there.filter((r) => r[item.col] == null || mine.has(String(r[item.col])));
  const put = legacy ? rows : rows.filter((r) => mine.has(String(r[item.col])));
  const ids = old.map((r) => r.id);
  const idsKnown = ids.every((id) => typeof id === 'string' || typeof id === 'number');

  if (!idsKnown) {
    // A table without an id column: no safe way to tell old from new, so these items' rows go first.
    if (legacy) return false; // and no way to name them either: leave the cloud as it is
    const del = await supabase.from(table).delete().eq('user_id', userId).in(item.col, [...mine]);
    if (del.error) {
      console.warn(`${tag} push (delete) failed:`, del.error.message);
      return false;
    }
  }
  for (let i = 0; i < put.length; i += CHUNK) {
    const { error: insErr } = await supabase.from(table).insert(put.slice(i, i + CHUNK));
    if (insErr) {
      console.warn(`${tag} push (insert) failed:`, insErr.message);
      return false;
    }
  }
  if (idsKnown) {
    for (let i = 0; i < ids.length; i += CHUNK) {
      const { error: delErr } = await supabase.from(table).delete().eq('user_id', userId).in('id', ids.slice(i, i + CHUNK) as (string | number)[]);
      if (delErr) {
        console.warn(`${tag} push (delete old) failed:`, delErr.message);
        return false;
      }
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
