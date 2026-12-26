// Read every row, not just the first page. Supabase answers at most its "Max rows" setting (1,000 by
// default) and says nothing about the rest, so a long log came back short on a new phone.
//
// Pages go by id, not by row number: another phone adding or deleting a row between two pages can't
// make one be skipped. The first page also asks how many there are, so a normal account is one request.
// Any error returns no rows at all: half a log must never look like the whole log.
type Err = { message: string };
export type PageRow = Record<string, unknown>;
export type Page = (after: string | null) => PromiseLike<{ data: unknown; error: Err | null; count?: number | null }>;

// Paging sorts by id (random), so put the rows back in the order they were logged, as the server gave them before.
const oldestFirst = (rows: PageRow[]) => {
  const at = (r: PageRow) => String(r.created_at ?? '');
  const lid = (r: PageRow) => String(r.local_id ?? '');
  return rows.sort((a, b) => at(a).localeCompare(at(b)) || lid(a).localeCompare(lid(b), undefined, { numeric: true }));
};

export async function readPages(page: Page): Promise<{ data: PageRow[]; error: null } | { data: null; error: Err }> {
  const out: PageRow[] = [];
  let after: string | null = null;
  let total: number | null = null;
  for (;;) {
    const { data, error, count } = await page(after);
    if (error) return { data: null, error };
    const rows = (data ?? []) as PageRow[];
    if (after === null) total = count ?? null;
    out.push(...rows);
    // No count: read until a page comes back empty.
    if (!rows.length || (total !== null && out.length >= total)) return { data: oldestFirst(out), error: null };
    const last = rows[rows.length - 1].id;
    if (last == null || String(last) === after) return { data: null, error: { message: 'cannot page without an id' } };
    after = String(last);
  }
}
