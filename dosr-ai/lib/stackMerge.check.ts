// node lib/stackMerge.check.ts
import { mergeStacks } from './stackMerge';
import type { Protocol } from './AppDataContext';

let failed = 0;
const is = (name: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) === JSON.stringify(want)) return;
  failed++;
  console.log(`FAIL ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
};
const st = (id: number, items: Record<string, unknown>[], more = {}) => ({ id, name: `S${id}`, items, ...more }) as unknown as Protocol;
const a = { compound: 'A', dose: '1mg', freq: 'Daily' };
const b = { compound: 'B', dose: '2mg', freq: 'Weekly' };

// A change that never reached the cloud (Alex, 12-26): a relaunch must not bring the old copy back.
const edited = [st(1, [a, b])];
let r = mergeStacks(edited, [st(1, [a])], true);
is('a waiting edit is kept', [r.merged, r.toSend], [edited, true]);
r = mergeStacks([st(1, [a])], [st(1, [a, b])], false);
is('nothing waiting: the cloud wins', [r.merged[0].items.length, r.toSend], [2, false]);

// Fields with no cloud column stay.
const dated = { ...a, startDate: '2026-12-01', endDate: '2027-01-01', titration: 'up' };
r = mergeStacks([st(1, [b, dated], { goal: 'x' })], [st(1, [{ ...a, dose: '5mg' }, b])], false);
is('dates and steps survive a pull', r.merged[0].items[0], { ...a, dose: '5mg', startDate: '2026-12-01', endDate: '2027-01-01', titration: 'up' });
is('a stack field the cloud lacks survives', r.merged[0].goal, 'x');
is('the other compound gets none of them', r.merged[0].items[1], b);
r = mergeStacks([st(1, [dated, { ...a, startDate: '2026-12-09' }])], [st(1, [a, a])], false);
is('the same compound twice keeps its own dates', r.merged[0].items.map((x) => x.startDate), ['2026-12-01', '2026-12-09']);
is('a second pull changes nothing', mergeStacks(r.merged, [st(1, [a, a])], false).merged, r.merged);

r = mergeStacks([st(1, [a])], [st(2, [b])], false);
is('a stack on one side only is kept', [r.merged.map((p) => p.id), r.toSend], [[1, 2], true]);
console.log(failed ? `${failed} FAILED` : 'lib/stackMerge.check.ts: all passed');
if (failed) process.exitCode = 1;
