// npx sucrase-node lib/stackMerge.check.ts: one stack from the phone's copy and the cloud's, and onboarding's held stack.
import { placeHeldStack, planBehind, withCloudPlan, withLocal, type HeldStack } from './stackMerge';
import { createSyncMarks, NO_EDITS } from './syncMarks';
import { stackRows } from './stackRows';
import type { Protocol } from './AppDataContext';

let failed = 0;
const is = (name: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) === JSON.stringify(want)) return;
  failed++;
  console.log(`FAIL ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
};
const st = (id: number, items: Record<string, unknown>[], more = {}) => ({ id, name: `S${id}`, items, ...more }) as unknown as Protocol;
const a = { compound: 'A', dose: 'x', freq: 'Daily' };
const b = { compound: 'B', dose: 'y', freq: 'Weekly' };
const key = (p: Protocol) => String(p.id);

const main = async () => {
  // Before the marks' first pull (the update's first launch): a table that was failing to upload keeps the phone's (Alex, 12-26).
  const marks = createSyncMarks({ load: async () => ({ seen: {}, edits: NO_EDITS }), save: () => {} });
  await marks.open('u');
  let r = marks.merge('u', 'protocols', [st(1, [a, b])], [st(1, [a])], { key, combine: withLocal, allPending: true });
  is('a waiting edit is kept', [r.merged[0].items.length, r.toSend], [2, true]);
  await marks.open('v');
  r = marks.merge('v', 'protocols', [st(1, [a])], [st(1, [a, b])], { key, combine: withLocal, allPending: false });
  is('nothing waiting: the cloud wins', [r.merged[0].items.length, r.toSend], [2, false]);

  // Fields the cloud lacks stay.
  const dated = { ...a, startDate: '2026-12-01', endDate: '2027-01-01', titration: 'up' };
  let m = withLocal(st(1, [b, dated], { goal: 'x' }), st(1, [{ ...a, dose: 'z' }, b]));
  is('dates and steps survive a pull', m.items[0], { ...a, dose: 'z', startDate: '2026-12-01', endDate: '2027-01-01', titration: 'up' });
  is('a stack field the cloud lacks survives', m.goal, 'x');
  is('the other compound gets none of them', m.items[1], b);
  m = withLocal(st(1, [dated, { ...a, startDate: '2026-12-09' }]), st(1, [a, a]));
  is('the same compound twice keeps its own dates', m.items.map((x) => x.startDate), ['2026-12-01', '2026-12-09']);
  is('a second pull changes nothing', withLocal(m, st(1, [a, a])), m);

  // 0044: the cloud's own dates, once it has them.
  is('the cloud date wins', withLocal(st(1, [dated]), st(1, [{ ...a, startDate: '2026-11-01' }])).items[0].startDate, '2026-11-01');
  is('a date cleared on the other phone stays cleared', withLocal(st(1, [dated]), st(1, [{ ...a, endDate: null }])).items[0].endDate, null);
  is('dates the cloud lacks go up', planBehind([st(1, [dated])], [st(1, [a])]), true);
  is('nothing to add: no re-send', planBehind([st(1, [dated])], [st(1, [dated])]), false);
  const meta = () => ({ id: null, cat: null });
  const row = (withPlan: boolean) => stackRows('u', [st(1, [{ ...dated, endDate: null, titration: undefined }])], meta, withPlan)[0];
  is('before the migration no new column is named', ['item_start', 'item_end', 'dose_steps'].filter((c) => c in row(false)), []);
  is('after it: set, cleared, never set', [row(true).item_start, row(true).item_end, row(true).dose_steps], ['2026-12-01', '', null]);

  // Onboarding's stack, held until the account's own arrive (item 5).
  const held = { id: 9, name: 'Stack 1', items: [a], joined: true } as unknown as HeldStack;
  is('a new account gets it', placeHeldStack([], held).map((p) => p.id), [9]);
  is('an older account keeps its own', placeHeldStack([st(1, [b], { name: 'Stack 1' })], held).map((p) => p.id), [1]);
  is('never placed twice', placeHeldStack([held as Protocol], held).map((p) => p.id), [9]);
  is('one they made meanwhile stays', placeHeldStack([st(12, [b], { name: 'Mine' })], held).map((p) => p.id), [12, 9]);
  is('an account that had other stacks keeps just those', placeHeldStack([st(3, [b], { name: 'Mine' })], held).map((p) => p.id), [3]);
  is('a re-run on their own account adds it beside them', placeHeldStack([st(3, [b], { name: 'Mine' })], { ...held, joined: false }).map((p) => p.id), [3, 9]);
  is('edited before the first pull: dates it never knew are kept', withCloudPlan(st(1, [{ ...a, dose: 'z' }]), st(1, [dated])).items[0], { ...a, dose: 'z', startDate: '2026-12-01', endDate: '2027-01-01', titration: 'up' });
  is('an empty Stack 1 is filled, not doubled', placeHeldStack([st(4, [], { name: 'Stack 1' })], held).map((p) => p.id), [9]);
  console.log(failed ? `${failed} FAILED` : 'lib/stackMerge.check.ts: all passed');
  if (failed) process.exitCode = 1;
};
void main();
