// The Home "Not synced" rule (E33, lib/syncNotice.ts): run with `npx tsx lib/syncHealth.check.ts`.
import { noticeFrom, OFFLINE_NOTICE_MS, type FailKind } from './syncNotice';
let failed = 0;
const ok = (name: string, cond: boolean) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}`); if (!cond) failed++; };
const T = 1_000_000_000;
const state = (rows: [string, number, FailKind, number][]) => [new Map(rows.map((r) => [r[0], r[1]])), new Map(rows.map((r) => [r[0], r[2]])), new Map(rows.map((r) => [r[0], r[3]]))] as const;
const run = (rows: [string, number, FailKind, number][], now = T) => { const [f, k, s] = state(rows); return noticeFrom(f, k, s, now); };

ok('nothing failing: no notice', !run([]).show);
ok('offline, 6 failures over an hour: no notice', !run([['doseLogs', 6, 'network', T - 3600_000]]).show);
const n1 = run([['doseLogs', 3, 'network', T - OFFLINE_NOTICE_MS]]);
ok('offline, oldest change waited 12 h: notice, reason network', n1.show && n1.reason === 'network');
ok('server, 2 failures: not yet', !run([['nutritionLogs', 2, 'server', T]]).show);
const n2 = run([['nutritionLogs', 3, 'server', T - 80_000]]);
ok('server, 3 failures: notice, reason server', n2.show && n2.reason === 'server' && n2.tags.join() === 'nutritionLogs');
const n3 = run([['nutritionLogs', 3, 'server', T - 80_000], ['weights', 4, 'auth', T - 200_000], ['doseLogs', 9, 'network', T - 60_000]]);
ok('sign-in expiry wins; a short offline table stays out', n3.show && n3.reason === 'auth' && n3.tags.join() === 'nutritionLogs,weights');
ok('since = the oldest counted change', n3.show && n3.since === T - 200_000);
ok('quiet offline table: no notice but still pending (no false "Synced")', (() => { const n = run([['doseLogs', 2, 'network', T]]); return !n.show && n.pending; })());
ok('nothing failing: not pending', (() => { const n = run([]); return !n.show && !n.pending; })());
console.log(failed ? `\n${failed} failed` : '\nall passed');
if (failed) process.exit(1);
