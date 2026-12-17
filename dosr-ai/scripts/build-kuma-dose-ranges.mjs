#!/usr/bin/env node
// Kuma's dose-check data (E1, 12-17). The coach-reply Edge Function runs on Deno and can't import
// the app's lib/, so this script turns lib/studyDosing.ts ("What studies used") and the catalogue
// names in lib/compounds.ts into a plain data file the function can read:
//   supabase/functions/_shared/studyDoseRanges.ts
//
//   node scripts/build-kuma-dose-ranges.mjs           rewrite the file
//   node scripts/build-kuma-dose-ranges.mjs --check   exit 1 if the file is out of date
//
// Run it after any change to lib/studyDosing.ts or the catalogue. A stale file only makes the
// guard stricter for a new row (it doesn't know the row yet), never looser.
// Reads and writes local files only; never connects to anything.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(root, 'supabase/functions/_shared/studyDoseRanges.ts');
const read = (p) => readFileSync(join(root, p), 'utf8').replace(/\r\n/g, '\n');

const { STUDY_DOSING } = await import(pathToFileURL(join(root, 'lib/studyDosing.ts')).href);
const catalogue = [...read('lib/compounds.ts').matchAll(/\{ id: \d+, name: '([^']+)'/g)].map((m) => m[1]);
if (catalogue.length < 100) {
  console.error(`only ${catalogue.length} catalogue names parsed from lib/compounds.ts; the pattern broke`);
  process.exit(1);
}

// ── Dose strings → numeric ranges ─────────────────────────────────────────────
// Every amount is brought to one base per dimension: mass in µg, IU, insulin-style units, nmol.
// A "/kg" or "/mL" suffix makes its own dimension (mg/kg is never compared with mg).
const MASS = { g: 1e6, mg: 1e3, mcg: 1, 'µg': 1, 'μg': 1, ug: 1 };
function unitOf(raw) {
  const u = raw.toLowerCase();
  if (u in MASS) return { base: 'mass', f: MASS[u] };
  if (u === 'iu') return { base: 'iu', f: 1 };
  if (u === 'u' || u === 'unit' || u === 'units') return { base: 'unit', f: 1 };
  if (u === 'nmol') return { base: 'nmol', f: 1 };
  return null;
}
const num = (s) => Number(s.replace(/,/g, ''));

export function parseStudyDose(dose) {
  const s = dose.replace(/^(about|up to)\s+/i, (m) => (m.toLowerCase().startsWith('up') ? 'UPTO ' : ''));
  const upTo = s.startsWith('UPTO ');
  const body = upTo ? s.slice(5) : s;
  // "2 × 50 mg": 50 mg a time, 100 mg a day; both count as what the study gave.
  const times = body.match(/^(\d+)\s*×\s*([\d.,]+)\s*([a-zA-Zµμ]+)(?:\/(kg|mL|ml))?$/);
  if (times) {
    const u = unitOf(times[3]);
    if (!u) return null;
    const per = times[4] ? `/${times[4].toLowerCase()}` : '';
    const one = num(times[2]) * u.f;
    return { dim: u.base + per, min: one, max: one * Number(times[1]) };
  }
  const m = body.match(/^([\d.,]+)(?:\s*–\s*([\d.,]+))?\s*([a-zA-Zµμ]+)(?:\/(kg|mL|ml))?$/);
  if (!m) return null;
  const u = unitOf(m[3]);
  if (!u) return null;
  const per = m[4] ? `/${m[4].toLowerCase()}` : '';
  const lo = num(m[1]) * u.f;
  const hi = m[2] ? num(m[2]) * u.f : lo;
  return { dim: u.base + per, min: upTo ? 0 : lo, max: hi };
}

// ── Names a reply might use for a compound ────────────────────────────────────
// The full catalogue name, the name before and inside brackets, plus a few common names.
// Lowercase; matched as whole words by the guard. Under 3 characters is too ambiguous to use.
const EXTRA = {
  'BPC-157': ['bpc', 'bpc157'],
  'TB-500': ['tb500'],
  'MK-677 (Ibutamoren)': ['mk677'],
  'Semaglutide': ['ozempic', 'wegovy', 'rybelsus'],
  'Tirzepatide': ['mounjaro', 'zepbound'],
  'Liraglutide': ['saxenda', 'victoza'],
  'Dulaglutide': ['trulicity'],
  'Clomiphene': ['clomid'],
  'Anastrozole': ['arimidex'],
  'Exemestane': ['aromasin'],
  'Letrozole': ['femara'],
  'Tamoxifen': ['nolvadex'],
  'Sildenafil': ['viagra'],
  'Tadalafil': ['cialis'],
  'Finasteride': ['propecia'],
  'Dutasteride': ['avodart'],
  'Modafinil': ['provigil'],
  'Metformin': ['glucophage'],
  'HGH (Somatropin)': ['growth hormone', 'hgh'],
  'Vitamin D3': ['vitamin d'],
  'Vitamin B12': ['b12'],
  'Vitamin K2 (MK-7)': ['vitamin k2', 'k2'],
  'Omega-3 (EPA/DHA)': ['fish oil', 'omega-3', 'omega 3'],
  'Testosterone Cypionate': ['test cyp'],
  'Testosterone Enanthate': ['test e', 'test enanthate'],
  'Trenbolone Acetate': ['tren a', 'tren ace'],
  'Trenbolone Enanthate': ['tren e'],
  'Nandrolone Decanoate (Deca)': ['deca durabolin'],
  'Anavar (Oxandrolone)': ['var'],
  'Zinc Picolinate': ['zinc'],
};
// Gym slang for a whole family (bare "tren" = every trenbolone row).
const FAMILY_SLANG = { tren: 'trenbolone', test: 'testosterone' };
// First words that name a family, not one compound ("testosterone" = every testosterone row).
const FAMILY_STOP = new Set(['alpha', 'vitamin', 'folate']);

const ranges = {}; // key → [{dim,min,max}]
const aliases = {}; // alias → key (a compound) or 'family:<word>'
const skipped = [];
const addAlias = (alias, key) => {
  const a = alias.toLowerCase().trim();
  if (a.length < 3) return;
  if (!(a in aliases) || aliases[a].startsWith('family:')) aliases[a] = key;
};

for (const name of catalogue) ranges[name] ??= [];
for (const [name, entry] of Object.entries(STUDY_DOSING)) {
  ranges[name] = [];
  for (const row of entry.rows) {
    const r = parseStudyDose(row.dose);
    // "300 mg twice daily": 600 mg is the same study's day total, so Kuma may say either.
    const perDay = /\b(?:3|three) times (?:a day|daily)\b/i.test(row.per ?? '') ? 3 : /\btwice (?:a day|daily)\b/i.test(row.per ?? '') ? 2 : 1;
    // "every 10 weeks": a long-interval row stays with its own compound but never speaks for a
    // family, or "1 g of test a week" would sit in range thanks to the undecanoate shot.
    const sparse = /\bevery\s+(?:\d+(?:[–-]\d+)?\s*(?:weeks|months)|\d{2,}\s*days)\b/i.test(row.per ?? '');
    if (r) ranges[name].push(sparse ? { ...r, max: r.max * perDay, sparse: true } : { ...r, max: r.max * perDay });
    else skipped.push(`${name}: "${row.dose}"`);
  }
}
const names = Object.keys(ranges).sort();
for (const name of names) {
  addAlias(name, name);
  const outer = name.replace(/\s*\(.*\)\s*$/, '');
  if (outer !== name) addAlias(outer, name);
  const inner = name.match(/\(([^)]+)\)/)?.[1];
  if (inner && !/\//.test(inner)) addAlias(inner, name);
  for (const x of EXTRA[name] ?? []) addAlias(x, name);
}
// Families: a first word shared by several compounds, or the head of a two-word name
// ("Creatine Monohydrate" → creatine). Each family gets every member's ranges.
const families = {};
for (const name of names) {
  const first = name.split(/\s+/)[0].toLowerCase();
  if (first.length < 5 || FAMILY_STOP.has(first) || first === name.toLowerCase()) continue;
  (families[first] ??= []).push(name);
}
for (const [word, members] of Object.entries(families)) {
  if (members.length === 1) {
    addAlias(word, members[0]);
  } else {
    ranges[`family:${word}`] = members.flatMap((m) => ranges[m].filter((r) => !r.sparse));
    addAlias(word, `family:${word}`);
  }
}

for (const [slang, word] of Object.entries(FAMILY_SLANG)) addAlias(slang, `family:${word}`);

// The catalogue nutrients that ordinary food carries, so "salmon gives 1,500 mg omega-3" can be a
// nutrition fact, not a dose (E2). Herbs and boosters (Tongkat Ali, Turkesterone, NMN, Berberine…)
// are not on it: food doesn't carry them, so an amount of one is always range-checked.
const FOOD_NUTRIENTS = ['Omega-3 (EPA/DHA)', 'Vitamin D3', 'Vitamin B12', 'Vitamin B6', 'Vitamin C', 'Vitamin K2 (MK-7)',
  'Folate (Methylated)', 'Magnesium Glycinate', 'Zinc Picolinate', 'Taurine', 'Creatine Monohydrate', 'Glycine', 'L-Carnitine'];
const missingNutrient = FOOD_NUTRIENTS.filter((n) => !(n in ranges));
if (missingNutrient.length) {
  console.error(`food nutrients not in the catalogue (renamed?): ${missingNutrient.join(', ')}`);
  process.exit(1);
}
const nutrients = [...FOOD_NUTRIENTS];

const sortObj = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
const out =
  `// GENERATED by scripts/build-kuma-dose-ranges.mjs from lib/studyDosing.ts + lib/compounds.ts. Do not edit.\n` +
  `// The amounts "What studies used" lists per compound, for Kuma's dose check (coach-reply/doseGuard.ts).\n` +
  `// dim: mass (µg), iu, unit, nmol, each optionally per kg or per ml. An empty list = no study data.\n\n` +
  `export type DoseRange = { dim: string; min: number; max: number; sparse?: boolean };\n\n` +
  `export const STUDY_DOSE_RANGES: Record<string, DoseRange[]> = ${JSON.stringify(sortObj(ranges), null, 1)};\n\n` +
  `export const COMPOUND_ALIASES: Record<string, string> = ${JSON.stringify(sortObj(aliases), null, 1)};\n\n` +
  `/** Nutrients ordinary food carries: in a food-fact sentence, an amount of one is nutrition. */\n` +
  `export const NUTRIENT_COMPOUNDS: string[] = ${JSON.stringify(nutrients.sort(), null, 1)};\n`;

if (process.argv.includes('--check')) {
  let cur = '';
  try { cur = readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n'); } catch { /* missing = stale */ }
  if (cur !== out) {
    console.error('supabase/functions/_shared/studyDoseRanges.ts is out of date: run node scripts/build-kuma-dose-ranges.mjs');
    process.exit(1);
  }
  console.log('studyDoseRanges.ts is up to date');
} else {
  writeFileSync(OUT, out);
  console.log(`wrote ${Object.keys(ranges).length} compounds/families, ${Object.keys(aliases).length} names`);
}
if (skipped.length) console.log(`not a plain amount, left out of the check (${skipped.length}): ${skipped.join(' · ')}`);
