// When a lift is stalling (E9, 12-27): run with `npx sucrase-node lib/liftStats.check.ts`.
import type { LiftSession, LiftSet } from './lifts';
import { summarise } from './liftStats';
let failed = 0;
const ok = (name: string, cond: boolean, got: unknown = '') => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${name} ${cond ? '' : `(got ${got})`}`); if (!cond) failed++; };
/** One session a day, oldest first; each is [weight in kg, reps]. */
const lift = (...tops: [number, number][]) =>
  summarise(tops.map(([weight, reps], i) => ({ id: `s${i}`, exerciseId: 'x', date: `2026-12-${String(i + 1).padStart(2, '0')}`, sets: [{ weight, reps }] as LiftSet[] }) as LiftSession)).get('x')!;
const stalls = (name: string, want: boolean, ...tops: [number, number][]) => { const s = lift(...tops); ok(name, s.stalling === want, s.stalling); };

stalls('climbing every session: no', false, [100, 5], [105, 5], [110, 5], [115, 5]);
stalls('one repeat of the top weight: no', false, [100, 5], [105, 5], [110, 5], [110, 5]);
stalls('a second repeat: still no', false, [100, 5], [105, 5], [110, 5], [110, 5], [110, 5]);
stalls('three sessions with no new best: yes', true, [100, 5], [105, 5], [110, 5], [110, 5], [110, 5], [110, 5]);
stalls('the same session four times: yes', true, [100, 5], [100, 5], [100, 5], [100, 5]);
stalls('more reps at one weight: no', false, [100, 5], [100, 6], [100, 7], [100, 8]);
stalls('more reps on a light lift, where 1RM rounds to the same kilo: no', false, [5, 10], [5, 10], [5, 11], [5, 12]);
stalls('a real drop, three sessions long: yes', true, [100, 5], [110, 5], [100, 5], [95, 5], [90, 5]);
stalls('one bad day after a best: no', false, [100, 5], [105, 5], [110, 5], [90, 5]);
stalls('back from a drop, not yet past the old best: yes', true, [110, 5], [90, 5], [95, 5], [100, 5]);
stalls('three sessions only: never', false, [100, 5], [100, 5], [100, 5]);
stalls('bodyweight, more reps: no', false, [0, 8], [0, 8], [0, 9], [0, 10]);
stalls('bodyweight, one repeat of the best: no', false, [0, 8], [0, 9], [0, 10], [0, 10]);
stalls('bodyweight, no new best in three: yes', true, [0, 10], [0, 10], [0, 9], [0, 10]);
stalls('weighted once, then bodyweight with more reps: no', false, [5, 5], [0, 8], [0, 9], [0, 10], [0, 12]);
stalls('weighted once, then bodyweight going nowhere: yes', true, [5, 5], [0, 10], [0, 10], [0, 9], [0, 10]);
stalls('bodyweight, then weight added: no', false, [0, 10], [0, 11], [0, 12], [5, 5]);
stalls('80 kg re-saved as 80.01 after a unit switch: still yes', true, [80, 5], [80, 5], [80, 5], [80, 5], [80.01, 5]);
ok('bodyweight is measured in reps', lift([0, 8]).metric === 'reps');

console.log(failed ? `${failed} FAILED` : 'liftStats.check: all passed');
if (failed) process.exitCode = 1;
