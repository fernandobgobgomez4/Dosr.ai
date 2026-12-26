// The automatic water goal (D15): run with `npx sucrase-node lib/waterGoal.check.ts`. Never past 135 oz, lift day included.
import { AUTO_MAX_OZ, autoGoal } from './waterGoal';
let failed = 0;
const ok = (name: string, cond: boolean, got: unknown = '') => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${name} ${cond ? '' : `(got ${got})`}`); if (!cond) failed++; };
const kg = (lb: number) => lb / 2.20462;
for (const [lb, rest, lift] of [[130, 65, 89], [200, 100, 124], [222, 111, 135], [250, 125, 135], [270, 135, 135], [300, 135, 135], [400, 135, 135]]) {
  const r = autoGoal(kg(lb), false), l = autoGoal(kg(lb), true);
  ok(`${lb} lb: ${rest} oz, ${lift} on a lift day`, r.total === rest && l.total === lift && r.base + r.bonus === lift, `${r.total}/${l.total}`);
}
ok('no weight: 64 / 88', autoGoal(null, false).total === 64 && autoGoal(null, true).total === 88);
let worst = 0;
for (let lb = 60; lb <= 700; lb++) worst = Math.max(worst, autoGoal(kg(lb), true).total);
ok('never past the cap at any weight', worst === AUTO_MAX_OZ, worst);
if (failed) process.exit(1);
