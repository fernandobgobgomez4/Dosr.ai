// Checks for lib/vialMath.ts. Run: npx sucrase-node lib/vialMath.check.ts. Not shipped.
import { SYRINGES, fmtReading, withMarks } from './syringes';
import { blendDraw, doseUnitFor, solveVial, vialSteps, waterChoices, type VialInputs } from './vialMath';
import { longEvery, scaleNumbers } from './vialArt';

let fails = 0;
const ok = (cond: boolean, msg: string) => { if (!cond) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const by = (id: string) => SYRINGES.find((s) => s.id === id)!;
const q = (p: Partial<VialInputs> = {}): VialInputs => ({ form: 'powder', amount: '5', amountUnit: 'mg', volume: '2', dose: '0.5', doseUnit: 'mg', ...p });
const U = by('u100');

// Every whole microlitre on every syringe and both of its mark sizes, against exact integer maths.
{
  let n = 0;
  let bad = 0;
  for (const base of SYRINGES) for (const step of [base.step, base.alt]) {
    const s = withMarks(base, step);
    const capUl = Math.round((s.cap / (s.perMl ?? 1)) * 1000);
    const stepUl = Math.round((s.step / (s.perMl ?? 1)) * 1000);
    for (let ul = 1; ul <= capUl + 1; ul++) {
      // 1 mg per mL, so `ul` mcg is `ul` microlitres.
      const a = solveVial(q({ amount: '10', volume: '10', dose: String(ul), doseUnit: 'mcg' }), s);
      const off = Math.min(ul % stepUl, stepUl - (ul % stepUl));
      const seen = s.perMl ? (off * s.perMl) / 1000 < 0.05 - 1e-12 : off === 0;
      const want = ul > capUl ? 'over' : ul * 2 < stepUl ? 'tiny' : seen ? 'ok' : 'between';
      if (a.code !== want || Math.abs(a.ml - ul / 1000) > 1e-9 || (want !== 'over' && Math.abs(a.frac - ul / capUl) > 1e-9)) { bad++; if (bad < 6) console.log('   ', s.name, s.step, ul, a.code, want); }
      n++;
    }
  }
  ok(bad === 0, `${n} draws on 7 syringes × 2 mark sizes agree with exact maths`);
}
ok(fmtReading(U, solveVial(q(), U).reading) === '20', '5 mg in 2 mL, 0.5 mg = 20 units');
ok(solveVial(q({ dose: '500', doseUnit: 'mcg' }), U).ml === solveVial(q(), U).ml, 'mcg and mg agree');
ok(solveVial(q({ volume: '2,0', dose: '0,5' }), U).ml === 0.2, 'a decimal comma reads as a point');
ok(solveVial(q(), by('u40')).reading === 8, 'the same draw is 8 units on a U-40');
ok(solveVial(q({ form: 'liquid', amount: '200', volume: '10', dose: '100' }), U).reading === 50 && solveVial(q({ form: 'liquid', amount: '200', volume: '10', dose: '100' }), U).doses === 20, 'liquid 200 mg/mL, 100 mg = 50 units, 20 in a 10 mL vial');
ok(solveVial(q({ form: 'liquid', amount: '200', volume: '', dose: '100' }), U).code === 'ok', 'liquid works without the vial size');
ok(solveVial(q({ amount: '5000', amountUnit: 'IU', dose: '250', doseUnit: 'IU' }), U).reading === 10, '5000 IU in 2 mL, 250 IU = 10 units');
ok(solveVial(q({ amountUnit: 'IU', doseUnit: 'mg' }), U).code === 'units', 'IU never converts to mg');
ok(doseUnitFor('IU', 'mcg') === 'IU' && doseUnitFor('mg', 'IU') === 'mcg' && doseUnitFor('mg', 'mg') === 'mg', 'the dose unit follows the vial between IU and mass');
ok(solveVial(q({ dose: '6' }), by('5ml')).code === 'empty', 'a dose bigger than the vial is caught');
ok(solveVial(q({ dose: '0.0001' }), U).code === 'tiny', 'a dose too small to see is caught, never "0 units"');
ok(solveVial(q({ amount: '', volume: '' }), U).next === 'amount' && solveVial(q({ volume: '0' }), U).next === 'volume' && solveVial(q({ dose: '-1' }), U).next === 'dose', 'the next empty box is named in order');
{
  const b = solveVial(q({ dose: '0.525' }), U);
  ok(b.code === 'between' && b.lo === '20' && b.hi === '22', '21 units on 2-unit marks: between 20 and 22');
  ok(solveVial(q({ dose: '0.525' }), withMarks(U, 1)).code === 'ok', 'and on a mark with 1-unit marks');
}
{
  const w = waterChoices(q({ amount: '10', volume: '', dose: '250', doseUnit: 'mcg' }), U);
  ok(w.length > 0 && w.every((x) => { const a = solveVial(q({ amount: '10', volume: x.water, dose: '250', doseUnit: 'mcg' }), U); return `${fmtReading(U, a.reading)} units` === x.mark; }), `each water choice really gives its mark: ${JSON.stringify(w)}`);
  ok(waterChoices(q({ dose: '' }), U).length === 0, 'no water choices without a dose the user typed');
  let bad = 0;
  for (const s of SYRINGES) for (const amount of [2, 5, 10, 15, 30, 5000]) for (const dose of [0.1, 0.25, 0.5, 1, 2.5]) for (const c of waterChoices(q({ amount: String(amount), dose: String(dose) }), s)) {
    const a = solveVial(q({ amount: String(amount), volume: c.water, dose: String(dose) }), s);
    if (a.code !== 'ok' || Math.abs(a.reading - parseFloat(c.mark)) > 1e-6) bad++;
  }
  ok(bad === 0, 'every water choice on every syringe lands on a real line');
}
ok(vialSteps(q({ amount: '10', dose: '250', doseUnit: 'mcg' }), U).join(' | ') === '10 mg ÷ 2 mL = 5 mg per mL | 250 mcg = 0.25 mg | 0.25 mg ÷ 5 mg per mL = 0.05 mL | 0.05 mL × 100 units per mL = 5 units', 'the working reads right');
ok(blendDraw([{ n: 'A', mg: '50' }, { n: 'B', mg: '10' }, { n: '', mg: '' }], 2, 0.08).map((x) => +x.mg.toFixed(6)).join() === '2,0.4', 'a blend: 2 mg of the first brings 0.4 mg of the second');
for (const base of SYRINGES)
  for (const s of [base, withMarks(base, base.alt)]) {
    const steps = s.cap / s.step;
    ok(scaleNumbers(s).every((n) => { const i = n.at * steps; return Math.abs(i - Math.round(i)) < 1e-6 && (Math.round(i) % longEvery(s) === 0 || Math.round(i) === Math.round(steps)); }), `${s.name}, ${s.step} marks: every printed number has a long line`);
  }
ok(vialSteps({ form: 'powder', amount: '5', amountUnit: 'mg', volume: '1', dose: '0.0004', doseUnit: 'mg' }, SYRINGES[0]).every((l) => !l.startsWith('0 ')), 'the working never prints a tiny dose as 0');
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
