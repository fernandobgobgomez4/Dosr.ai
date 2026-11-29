// Sanity checks for the stack scan's name matching (C7 #3). Run: npx sucrase-node lib/interactions.check.ts
// One sample stack per rule. Not shipped (no screen imports it).
import { analyzeStack, checkInteractions, isTestosterone } from './interactions';
import type { Protocol } from './AppDataContext';
import { modesOf } from './compoundModes';

let fails = 0;
const ok = (cond: boolean, msg: string) => { if (!cond) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const stack = (...names: string[]) => ({ id: 1, name: 'S', items: names.map((compound) => ({ compound, dose: '', freq: 'Daily' })) }) as unknown as Protocol;
const titles = (...names: string[]) => analyzeStack(stack(...names)).concerns.map((c) => c.title);
const NO_AI = 'No AI/SERM in stack';

// (a) every catalogue AI/SERM silences "No AI/SERM in stack"
for (const ai of ['Exemestane', 'Clomiphene', 'Letrozole', 'Enclomiphene', 'Raloxifene', 'Anastrozole', 'Tamoxifen']) {
  ok(!titles('Testosterone Cypionate', ai).includes(NO_AI), `Test Cyp + ${ai}: no "${NO_AI}"`);
}
ok(!titles('Testosterone Cypionate', 'Aromasin').includes(NO_AI), 'brand alias "Aromasin" (custom name) counts as an AI');
ok(titles('Testosterone Cypionate').includes(NO_AI), 'Test Cyp alone still gets the AI/SERM note');
ok(titles('RAD-140 (Testolone)').includes(NO_AI), 'RAD-140 alone (SARM) still gets the AI/SERM note');

// (b) RAD-140 "Testolone" is not testosterone
ok(!isTestosterone('RAD-140 (Testolone)'), 'isTestosterone(RAD-140 (Testolone)) = false');
ok(isTestosterone('Testosterone Enanthate') && isTestosterone('Test E'), 'Testosterone Enanthate and a custom "Test E" are testosterone');
ok(!titles('RAD-140 (Testolone)', 'Trenbolone Acetate').includes('Test + Tren cardiovascular load'), 'RAD-140 + Tren: no "Test + Tren"');
ok(titles('Testosterone Cypionate', 'Trenbolone Acetate').includes('Test + Tren cardiovascular load'), 'Test Cyp + Tren: "Test + Tren" still fires');
ok(!checkInteractions(['RAD-140 (Testolone)'], { labs: { hdl: 30 } }).some((i) => i.id === 'aas_lipids'), 'RAD-140 on low HDL: no AAS-lipids rule');
ok(checkInteractions(['Testosterone Cypionate'], { labs: { hdl: 30 } }).some((i) => i.id === 'aas_lipids'), 'Test Cyp on low HDL: AAS-lipids rule still fires');
ok(!checkInteractions(['RAD-140 (Testolone)', 'Insulin (Humalog)']).some((i) => i.id === 'insulin_aas'), 'RAD-140 + insulin: no insulin+AAS rule');
ok(checkInteractions(['Testosterone Cypionate', 'Insulin (Humalog)']).some((i) => i.id === 'insulin_aas'), 'Test Cyp + insulin: insulin+AAS rule still fires');

// custom (off-catalogue) names: whole-word "test" only
ok(isTestosterone('Testosterone') && isTestosterone('Test') && isTestosterone('Testing blend') === false, 'custom "Testosterone" and "Test" are testosterone; "Testing blend" is not');
ok(titles('Testosterone', 'Trenbolone Acetate').includes('Test + Tren cardiovascular load'), 'custom "Testosterone" + Tren: "Test + Tren" fires');
ok(titles('Test', 'Trenbolone Acetate').includes('Test + Tren cardiovascular load'), 'custom "Test" + Tren: "Test + Tren" fires');
ok(checkInteractions(['Test', 'Insulin (Humalog)']).some((i) => i.id === 'insulin_aas'), 'custom "Test" + insulin: insulin+AAS fires');
ok(checkInteractions(['Testosterone'], { labs: { hdl: 30 } }).some((i) => i.id === 'aas_lipids'), 'custom "Testosterone" on low HDL: AAS-lipids fires');
ok(!titles('RAD-140 (Testolone)', 'Trenbolone Acetate').includes('Test + Tren cardiovascular load'), 'RAD-140 + Tren: still no "Test + Tren"');

// cycle block stays catalogue-only (C7 #4 exposure unchanged)
ok(analyzeStack(stack('Test E')).cycleLength.weeks === 16 && analyzeStack(stack('Dbol')).cycleLength.weeks === 16, 'custom "Test E" / "Dbol": cycle block unchanged (16, peptide default)');
ok(analyzeStack(stack('Testosterone Cypionate')).cycleLength.weeks === 12, 'catalogue Test Cyp: cycle block 12 as before');

// (c) steroid + peptide gets the mixed note
ok(analyzeStack(stack('Testosterone Cypionate', 'BPC-157')).compositionNote.startsWith('Mixed AAS + peptide'), 'Test Cyp + BPC-157: "Mixed AAS + peptide" note');

// (d) MK-677 (Ibutamoren) counts on the GH axis
ok(titles('MK-677 (Ibutamoren)', 'Ipamorelin', 'CJC-1295 no DAC').includes('Multiple GH-axis compounds'), 'MK-677 + Ipamorelin + CJC: 3 GH-axis compounds');
ok(!titles('Ipamorelin', 'CJC-1295 no DAC').includes('Multiple GH-axis compounds'), 'Ipamorelin + CJC alone: only 2, no flag');

// C7 #35: empty / custom-only stacks and single-category labels
{
  const empty = analyzeStack(stack());
  ok(!/0 compound categories/.test(empty.compositionNote) && empty.verdict === 'Nothing to scan yet', `empty stack: "${empty.compositionNote}" / ${empty.verdict}`);
  const custom = analyzeStack(stack('My Custom Thing'));
  ok(!/0 compound categories/.test(custom.compositionNote) && custom.verdict === 'Nothing to scan yet', `custom-only: "${custom.compositionNote}"`);
  const glp = analyzeStack(stack('Semaglutide'));
  ok(glp.compositionNote.includes('GLP-1s') && !glp.compositionNote.includes('glp1-class'), `one category: "${glp.compositionNote}"`);
}

// Sweep 11-29 #2: one isTestosterone for warnings, Steroid mode (aasMode) and the TRT card (compoundModes).
// aasMode can't load here (it imports storage); it calls this same helper, so isTestosterone covers it.
for (const t of ['Testosterone Cypionate', 'Testosterone Enanthate', 'Testosterone Propionate', 'Testosterone Undecanoate', 'Testosterone Suspension', 'Sustanon 250']) {
  ok(isTestosterone(t), `${t} is testosterone`);
  ok(titles(t, 'Trenbolone Enanthate').includes('Test + Tren cardiovascular load'), `${t} + Tren: "Test + Tren" fires`);
  ok(checkInteractions([t], { labs: { hdl: 30 } }).some((i) => i.id === 'aas_lipids'), `${t} on low HDL: AAS-lipids fires`);
  ok(modesOf([stack(t)], []).trt === t, `${t}: TRT focus card mode on`);
}
ok(isTestosterone('Sustanon') && isTestosterone('TRT') && isTestosterone('Test C'), 'custom "Sustanon", "TRT", "Test C" are testosterone');
ok(modesOf([stack('Sustanon')], []).trt === 'Sustanon', 'custom "Sustanon": TRT mode on');
ok(modesOf([], [{ peptide: 'Sustanon 250', date: new Date().toISOString() } as never]).trt === 'Sustanon 250', 'Sustanon 250 dosed (no stack): TRT mode on');
for (const n of ['Halotestin (Fluoxymesterone)', 'DHB (1-Test Cyp)', 'RAD-140 (Testolone)']) {
  ok(!isTestosterone(n), `${n} is not testosterone (stays AAS/SARM)`);
  ok(!modesOf([stack(n)], []).trt, `${n}: no TRT mode`);
}
// Aliases resolve to the catalogue entry, so they still get both AAS lines (verifier 11-29 MUST 2).
for (const n of ['Halotestin (Fluoxymesterone)', 'DHB (1-Test Cyp)', 'Halo', 'Halotestin', 'Dihydroboldenone', '1-Testosterone', 'DHB']) {
  ok(!isTestosterone(n), `${n}: not testosterone`);
  ok(checkInteractions([n], { labs: { hdl: 30 } }).some((i) => i.id === 'aas_lipids'), `${n} on low HDL: AAS-lipids still fires`);
  ok(checkInteractions([n, 'Insulin (Humalog)']).some((i) => i.id === 'insulin_aas'), `${n} + insulin: insulin+AAS still fires`);
}

if (fails) { console.log(`\n${fails} failed`); process.exit(1); }
console.log('\nall passed');
