// Table test for merge3Rows (lib/merge3.ts), the three-way merge every synced list uses on pull.
// Run: node scripts/merge3-check.mjs   (Node 22.6+ strips the .ts types itself; no install)
// Exits 1 on any failure. Add a row here for every sync bug found, so it stays fixed.
import { merge3Rows } from '../lib/merge3.ts';

const r = (id, v = 0) => ({ id, v });
const ids = (x) => x.map((y) => y.id).sort((a, b) => a - b).join(',');
let fail = 0;
const t = (name, got, want) => {
  const ok = got === want;
  if (!ok) fail++;
  console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : `got ${got}, want ${want}`);
};

// 1 both · 2 deleted there · 3 new here · 4 deleted here · 5 new there
let m = merge3Rows([r(1), r(2), r(3)], [r(1), r(4), r(5)], ['1', '2', '4']);
t('the four cases', ids(m.merged), '1,3,5');
t('snapshot = cloud, so the push deletes 4 and uploads 3', ids(JSON.parse(m.snap)), '1,4,5');
t('base kept', String(m.keepBase), 'true');

m = merge3Rows([r(1)], [r(1), r(2)], undefined);
t('no base yet = union, nothing dropped', ids(m.merged), '1,2');

m = merge3Rows([], [r(1), r(2)], ['1', '2']);
t('phone lost its list = bad read, cloud restores it', `${ids(m.merged)} ${m.keepBase}`, '1,2 false');

m = merge3Rows([r(1), r(2)], [], ['1', '2']);
t('cloud empty = bad read, kept, nothing pushed', `${ids(m.merged)} ${ids(JSON.parse(m.snap))} ${m.keepBase}`, '1,2 1,2 false');

const big = Array.from({ length: 30 }, (_, i) => r(i + 1));
const seenBig = big.map((x) => String(x.id));
m = merge3Rows(big, big.slice(0, 5), seenBig);
t('cloud missing 25 of 30 = bad read, all kept', `${m.merged.length} ${m.keepBase}`, '30 false');

m = merge3Rows(big.slice(0, 25), big, seenBig);
t('5 of 30 deleted here = real delete', `${m.merged.length} ${JSON.parse(m.snap).length}`, '25 30');

m = merge3Rows([r(2), r(1)], [r(1), r(2)], ['1', '2']);
t('same rows, other order = no push', m.snap, JSON.stringify(m.merged));

m = merge3Rows([r(1, 0)], [r(1, 9)], ['1']);
t('cloud edit wins', String(m.merged[0].v), '9');

m = merge3Rows([r(1), r(2)], [r(1)], ['1', '2']);
t('one of two deleted on the other phone', `${ids(m.merged)} ${m.keepBase}`, '1 true');

// Verifier round 2: a row made here during a bad read must still upload.
m = merge3Rows([r(9)], [r(1), r(2)], ['1', '2']);
t('bad read + new row here: kept', ids(m.merged), '1,2,9');
t('bad read + new row here: not in the snapshot, so it uploads', ids(JSON.parse(m.snap)), '1,2');

console.log(fail ? `${fail} FAILED` : 'ALL PASS');
process.exit(fail ? 1 : 0);
