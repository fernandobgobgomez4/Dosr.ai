// Every row of one user's list, in pages (11-19). A plain select returns at most the API's
// row cap (1,000 on Supabase by default) with no error, so a long history (food logs, doses)
// came back cut short on a new phone. Ordered by the row id so pages never overlap or skip.
// Same { data, error } shape as a supabase select, so the pulls read it unchanged.
import { supabase } from './supabase';

const PAGE = 1000;

export async function selectAll(
  table: string,
  userId: string,
): Promise<{ data: Record<string, unknown>[] | null; error: { message: string } | null }> {
  const out: Record<string, unknown>[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .eq('user_id', userId)
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) return { data: null, error };
    const rows = (data ?? []) as Record<string, unknown>[];
    out.push(...rows);
    if (rows.length < PAGE) return { data: out, error: null };
  }
}
