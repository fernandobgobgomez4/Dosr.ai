// Sanity checks for lib/pk.ts (C7 #2, #26-28). Run: npx sucrase-node lib/pk.check.ts
// Not shipped (no screen imports it).
import { buildDoseSchedule, concentrationAt, parseDoseToMg, parseHalfLife, sampleTimes } from './pk';
import type { Protocol } from './AppDataContext';

let fails = 0;
const ok = (cond: boolean, msg: string) => { if (!cond) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };

// #2: one known compound. BPC-157, 250 mcg, t½ ~4h, 80 kg.
{
  const doseMg = parseDoseToMg('250', 'mcg')!;
  const hl = parseHalfLife('~4h')!;
  const at0 = concentrationAt([{ compound: 'BPC-157', timeOffset: 0, doseMg, halfLife: hl, logged: true }], 0, 80).byCompound['BPC-157'];
  const at4 = concentrationAt([{ compound: 'BPC-157', timeOffset: 0, doseMg, halfLife: hl, logged: true }], 4, 80).byCompound['BPC-157'];
  console.log(`     250 mcg = ${doseMg} mg; model at dose = ${at0} mg/kg = ${at0 * 1000} μg/kg; one t½ later = ${at4 * 1000} μg/kg`);
  ok(Math.abs(at0 - 0.003125) < 1e-12, 'model returns mg/kg (0.25 mg / 80 kg = 0.003125)');
  ok(Math.abs(at0 * 1000 - 3.125) < 1e-9, 'shown as μg/kg it is 3.125, not 0.003');
  ok(Math.abs(at4 / at0 - 0.5) < 1e-12, 'halves after one half-life');
}

// Fixed clock: 2026-11-26 12:00 local.
const NOW = new Date(2026, 10, 26, 12, 0, 0);
const day = (n: number) => { const x = new Date(2026, 10, 26 + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const stack = (o: Partial<Protocol>) => ({ id: 1, name: 'S', items: [{ compound: 'BPC-157', dose: '250 mcg', freq: 'Daily' }], ...o }) as Protocol;

// #26: no projected doses in the past; they follow the last logged dose; they stop at the stack's end.
{
  const ev = buildDoseSchedule([], [stack({})], 7, 7, [], NOW);
  ok(ev.length > 0 && ev.every((e) => e.timeOffset >= 0), `ongoing stack, nothing logged: ${ev.length} projected doses, none in the past`);
  const logged = [{ id: 1, peptide: 'BPC-157', amount: '250', unit: 'mcg', date: day(-1), time: '20:00' }] as never;
  const ev2 = buildDoseSchedule(logged, [stack({})], 7, 7, [], NOW);
  const proj = ev2.filter((e) => !e.logged).map((e) => e.timeOffset);
  ok(ev2.filter((e) => e.logged).length === 1, 'the logged dose is drawn in the past');
  ok(Math.abs(proj[0] - 8) < 1e-9, `first projected dose = last logged (yesterday 20:00) + 24h = in ${proj[0]}h`);
  const done = buildDoseSchedule([], [stack({ startDate: day(-30), weeks: 2 })], 7, 7, [], NOW);
  ok(done.length === 0, 'a stack that ended (2 weeks from 30 days ago) projects nothing');
  const ends = buildDoseSchedule([], [stack({ startDate: day(-12), weeks: 2 })], 7, 7, [], NOW);
  const endH = (new Date(2026, 10, 26 - 12 + 14).getTime() - NOW.getTime()) / 3600000;
  ok(ends.length > 0 && ends.every((e) => e.timeOffset < endH), `a stack ending in ${endH}h stops there (${ends.length} doses)`);
  const later = buildDoseSchedule([], [stack({ startDate: day(3) })], 7, 7, [], NOW);
  const startH = (new Date(2026, 10, 29).getTime() - NOW.getTime()) / 3600000;
  ok(later.length > 0 && later.every((e) => e.timeOffset >= startH), `a stack starting in 3 days starts there (first at ${later[0]?.timeOffset}h)`);
}

// #27: a 17-min half-life still shows its peak.
{
  const ev = [{ compound: 'GHRP-2', timeOffset: -30.3, doseMg: 0.1, halfLife: 17 / 60, logged: true }];
  const grid = Array.from({ length: 81 }, (_, i) => -168 + i * (336 / 80));
  const gridPeak = Math.max(...grid.map((t) => concentrationAt(ev, t, 80).total));
  const newPeak = Math.max(...sampleTimes(ev, -168, 168).map((t) => concentrationAt(ev, t, 80).total));
  console.log(`     GHRP-2 100 mcg at 80 kg: old 80-sample peak ${(gridPeak * 1000).toFixed(4)} μg/kg, now ${(newPeak * 1000).toFixed(4)} μg/kg (true 1.25)`);
  ok(Math.abs(newPeak * 1000 - 1.25) < 1e-9, 'peak sampled at the dose');
}

// #28: a custom compound with a half-life is drawn.
{
  const logged = [{ id: 1, peptide: 'My Peptide', amount: '2', unit: 'mg', date: day(0), time: '08:00' }] as never;
  ok(buildDoseSchedule(logged, [], 7, 7, [], NOW).length === 0, 'custom without its record: not drawn (as before)');
  ok(buildDoseSchedule(logged, [], 7, 7, [{ name: 'My Peptide', hl: '~2h' }], NOW).length === 1, 'custom with hl "~2h": drawn');
  ok(buildDoseSchedule(logged, [], 7, 7, [{ name: 'My Peptide', hl: '—' }], NOW).length === 0, 'custom with no half-life ("—"): not drawn');
}

if (fails) { console.log(`\n${fails} failed`); process.exit(1); }
console.log('\nall passed');
