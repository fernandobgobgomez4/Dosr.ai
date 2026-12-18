// Plan pace (D5, 12-17): run with `npx sucrase-node lib/pace.check.ts`. Default pace scales with body weight.
import { phaseDelta } from './pace';
let failed = 0;
const ok = (name: string, cond: boolean, got: unknown = '') => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${name} ${cond ? '' : `(got ${got})`}`); if (!cond) failed++; };
const lbWk = (delta: number) => (delta * 7) / 3500;
const pctWk = (delta: number, lb: number) => (lbWk(delta) / lb) * 100;
for (const lb of [130, 180, 240]) {
  const cut = phaseDelta('cut', lb);
  ok(`cut at ${lb} lb is 0.5%/wk (±0.05)`, Math.abs(pctWk(cut, lb) + 0.5) <= 0.05, pctWk(cut, lb).toFixed(2));
  ok(`lean bulk at ${lb} lb is 0.25%/wk (±0.05)`, Math.abs(pctWk(phaseDelta('leanbulk', lb), lb) - 0.25) <= 0.05, pctWk(phaseDelta('leanbulk', lb), lb).toFixed(2));
}
ok('180 lb cut is -450 kcal (0.9 lb/wk, was a flat -500)', phaseDelta('cut', 180) === -450, phaseDelta('cut', 180));
ok('a heavier cut asks more: 240 lb -600', phaseDelta('cut', 240) === -600, phaseDelta('cut', 240));
ok('a cut never under 250 kcal', phaseDelta('cut', 80) === -250, phaseDelta('cut', 80));
ok('a cut never past 1000 kcal', phaseDelta('cut', 500) === -1000, phaseDelta('cut', 500));
ok('bulk capped at +500', phaseDelta('bulk', 300) === 500, phaseDelta('bulk', 300));
ok('maintain 0, recomp -200', phaseDelta('maintain', 180) === 0 && phaseDelta('recomp', 180) === -200);
console.log(failed ? `\n${failed} failed` : '\nall passed');
if (failed) process.exit(1);
