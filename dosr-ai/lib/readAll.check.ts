// node lib/readAll.check.ts
import { readPages, type Page } from './readAll';

let failed = 0;
const is = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  if (!ok) console.log(`FAIL ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
};
const id = (n: number) => String(n).padStart(6, '0');
// A server that never gives more than `cap` rows, as Supabase does. `between` runs after each page.
const server = (n: number, cap: number, opts: { count?: boolean; failAt?: number; between?: (rows: { id: string }[], page: number) => { id: string }[] } = {}) => {
  let rows = Array.from({ length: n }, (_, i) => ({ id: id(i) }));
  let pages = 0;
  const page: Page = async (after) => {
    pages++;
    if (pages === opts.failAt) return { data: null, error: { message: 'offline' } };
    const left = rows.filter((r) => after === null || r.id > after);
    const res = { data: left.slice(0, cap), error: null, count: opts.count === false ? null : left.length };
    if (opts.between) rows = opts.between(rows, pages);
    return res;
  };
  return { page, pages: () => pages };
};
const main = async () => {
  for (const [n, want] of [[0, 1], [7, 1], [1000, 1], [1001, 3], [2000, 3], [2500, 4]]) {
    const s = server(n, 1000);
    const r = await readPages(s.page);
    is(`${n} rows all come back`, new Set(r.data?.map((x) => x.id)).size, n);
    is(`${n} rows take ${want} request(s)`, s.pages(), want);
  }
  is('a lower server cap still reads all', (await readPages(server(950, 200).page)).data?.length, 950);
  is('no count from the server still reads all', (await readPages(server(2500, 1000, { count: false }).page)).data?.length, 2500);
  const bad = await readPages(server(2500, 1000, { failAt: 2 }).page);
  is('an error on page 2 gives nothing, not half', [bad.data, bad.error?.message], [null, 'offline']);
  const del = await readPages(server(2500, 1000, { between: (rows, p) => (p === 1 ? rows.slice(5) : rows) }).page);
  is('rows deleted meanwhile skip nothing', del.data?.length, 2500);
  // Another phone adds rows (ids are random, so some land in pages still to come).
  for (const n of [1995, 2000, 2995]) {
    const add = await readPages(server(n, 1000, { between: (rows, p) => (p === 1 ? [...rows, ...Array.from({ length: 10 }, (_, i) => ({ id: `001500_${i}` }))].sort((a, b) => (a.id < b.id ? -1 : 1)) : rows) }).page);
    const got = new Set(add.data?.map((x) => x.id));
    is(`${n} rows + 10 added mid-read: none of the old ones missed`, Array.from({ length: n }, (_, i) => id(i)).filter((x) => !got.has(x)).length, 0);
  }
  const mixed: Page = async () => ({ data: [{ id: 'a', created_at: '2', local_id: 'log_3' }, { id: 'b', created_at: '1', local_id: 'log_10' }, { id: 'c', created_at: '1', local_id: 'log_9' }], error: null, count: 3 });
  is('rows come back oldest first', (await readPages(mixed)).data?.map((r) => r.id), ['c', 'b', 'a']);
  console.log(failed ? `${failed} FAILED` : 'lib/readAll.check.ts: all passed');
  if (failed) process.exitCode = 1;
};
void main();
