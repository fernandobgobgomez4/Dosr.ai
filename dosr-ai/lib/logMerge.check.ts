// The signed-out first log carried onto an account (E3): `npx tsx lib/logMerge.check.ts`.
import { mergeById, mergeWaterDay } from './logMerge';
let failed = 0;
const ok = (name: string, cond: boolean) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}`); if (!cond) failed++; };
const T = '2026-12-18';
const a = [{ id: 1, v: 'acct' }, { id: 2, v: 'acct' }];
ok('a new log joins the account', mergeById(a, [{ id: 3, v: 'guest' }]).map((r) => r.id).join() === '1,2,3');
ok('an id already there is not doubled, and the account copy wins', (() => { const m = mergeById(a, [{ id: 2, v: 'guest' }]); return m.length === 2 && m[1].v === 'acct'; })());
ok('a second carry is a no-op (same array back)', (() => { const once = mergeById(a, [{ id: 3, v: 'g' }]); return mergeById(once, [{ id: 3, v: 'g' }]) === once; })());
ok('string and number ids match', mergeById([{ id: '1734500000000' }], [{ id: 1734500000000 }]).length === 1);
ok('empty account gets the log', mergeById([], [{ id: 'nl-1' }]).length === 1);
const day = (date: string, ts: number[]) => ({ date, entries: ts.map((t) => ({ t, oz: 12 })) });
ok('water: guest glass joins today', mergeWaterDay(day(T, [5]), day(T, [9]), T).entries.map((e) => e.t).join() === '5,9');
ok('water: same glass not doubled', mergeWaterDay(day(T, [5]), day(T, [5]), T).entries.length === 1);
ok('water: account day from yesterday is replaced by today', (() => { const m = mergeWaterDay(day('2026-12-17', [1]), day(T, [9]), T); return m.date === T && m.entries.length === 1; })());
ok('water: a guest day from yesterday never crosses over', mergeWaterDay(day(T, [5]), day('2026-12-17', [9]), T).entries.length === 1);
ok('water: entries sorted by time', mergeWaterDay(day(T, [20]), day(T, [10]), T).entries.map((e) => e.t).join() === '10,20');
if (failed) { console.log(`${failed} failed`); process.exit(1); } else console.log('all passed');
