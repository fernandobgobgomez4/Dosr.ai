// Every row of one user's list, in pages (11-19). A plain select returns at most the API's
// row cap (1,000 on Supabase by default) with no error, so a long history (food logs, doses)
// came back cut short on a new phone.
//
// Paged by key, not offset: each page starts after the last row id seen, so a row inserted
// or deleted by another phone mid-read can't shift a page (offsets would skip or repeat rows).
// Reads until a page comes back empty, so a lower row cap than PAGE still reads everything.
// Rows are also de-duplicated by id. Same { data, error } shape as a supabase select.
import { supabase } from './supabase';

const PAGE = 1000;

export async function selectAll(
  table: string,
  userId: string,
): Promise<{ data: Record<string, unknown>[] | null; error: { message: string } | null }> {
  const out: Record<string, unknown>[] = [];
  const ids = new Set<string>();
  let after: string | null = null;
  for (;;) {
    let q = supabase.from(table).select('*').eq('user_id', userId).order('id', { ascending: true }).limit(PAGE);
    if (after != null) q = q.gt('id', after);
    const { data, error } = await q;
    if (error) return { data: null, error };
    const rows = (data ?? []) as Record<string, unknown>[];
    if (!rows.length) return { data: out, error: null };
    for (const r of rows) {
      const id = String(r.id);
      if (ids.has(id)) continue;
      ids.add(id);
      out.push(r);
    }
    const last = String(rows[rows.length - 1].id);
    if (last === after) return { data: out, error: null }; // no progress: stop, never loop
    after = last;
  }
}
