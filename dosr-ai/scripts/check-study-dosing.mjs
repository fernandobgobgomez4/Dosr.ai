#!/usr/bin/env node
// "What studies used" guardrails (D20): every catalogue compound's dosing rows, checked with no phone.
//   node scripts/check-study-dosing.mjs           exit 0 = clean, 1 = a row breaks a rule
//   node scripts/check-study-dosing.mjs --list    also prints every compound with its row count
//
// Rules (lib/studyDosing.ts): 0-3 rows; every row has a source (a PubMed PMID, an FDA label,
// the NIH, or a federal regulation); a non-human row is marked model: 'animal' | 'lab'; a
// compound with no human row says humanStudy: false; no imperative or protocol wording
// anywhere a user reads. Benefits / Side effects in lib/compoundDetails.ts get the protocol-word
// check too (C54).
//
// Reads files only; never connects to anything.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8').replace(/\r\n/g, '\n'); // a Windows (CRLF) checkout must not make every check pass vacuously

// Words that turn a record into instructions. "dose" alone is fine; "titrate up to" is not.
const PROTOCOL = /\b(?<!methylation |hair-)(cycles?|cycling|stack(?:ed|ing|s)?|blast|cruise|PCT|titrat\w*|loading phase|run (?:it|with)|users run|protocol|requir\w* (?:an )?AI|(?<!NAD\+ is |NAD\+ )(?:may be |is )?required for|management needed|flag (?:this|it) to|mitigat\w*|on standby|donate blood|start at|switch to|kickstart\w*)\b/i;
const IMPERATIVE = /^(take|inject|use|start|stop|run|add|split|dose|pin|stack|cycle|titrate|avoid|keep)\b/i;

const errors = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);

// --- the catalogue: every compound name in lib/compounds.ts ---
const names = [...read('lib/compounds.ts').matchAll(/\{ id: \d+, name: '([^']+)'/g)].map((m) => m[1]);
if (names.length < 100) err('lib/compounds.ts', `only ${names.length} catalogue names parsed; the pattern broke`);

// --- the rows: lib/studyDosing.ts, read as TS source (no build step) ---
const src = read('lib/studyDosing.ts');
const body = src.slice(src.indexOf('export const STUDY_DOSING'));
const entries = new Map();
for (const m of body.matchAll(/^ {2}'((?:[^'\\]|\\.)+)': \{\n([\s\S]*?)^ {2}\},$/gm)) entries.set(m[1].replace(/\\'/g, "'"), m[2]);

for (const name of entries.keys()) if (!names.includes(name)) err(name, 'not a catalogue compound name (typo?)');

const counts = { human: 0, noDose: 0, animalOnly: 0, none: 0, missing: 0 };
const list = [];
for (const name of names) {
  const e = entries.get(name);
  if (!e) { counts.missing++; list.push(`${name}\t—`); continue; }
  const human = /humanStudy: true/.test(e);
  if (!/humanStudy: (true|false)/.test(e)) err(name, 'humanStudy must be true or false');
  const rows = [...e.matchAll(/^ {6}\{\n([\s\S]*?)^ {6}\},$/gm)].map((r) => r[1]);
  if (rows.length > 3) err(name, `${rows.length} rows; at most 3`);
  let humanRows = 0;
  rows.forEach((r, i) => {
    const at = `${name} row ${i + 1}`;
    if (!/dose: '/.test(r)) err(at, 'no dose');
    if (!/who: '/.test(r)) err(at, 'no who');
    const kind = r.match(/kind: '(\w+)'/)?.[1];
    if (!kind) err(at, 'no source');
    if (kind === 'pubmed') {
      if (!/pmid: '\d{6,8}'/.test(r)) err(at, 'PubMed source needs a numeric PMID');
      if (!/year: (19|20)\d\d/.test(r)) err(at, 'PubMed source needs a year');
    }
    if ((kind === 'label' || kind === 'nih' || kind === 'cfr') && !/url: 'https:\/\//.test(r)) err(at, `${kind} source needs an https url`);
    const model = /model: '(animal|lab)'/.test(r);
    if (!model) humanRows++;
    if (kind === 'cfr' && !model) err(at, 'a veterinary regulation row must be marked model: animal');
    for (const t of r.matchAll(/(?:dose|per|who|length|result): '((?:[^'\\]|\\.)*)'/g)) {
      if (PROTOCOL.test(t[1])) err(at, `protocol wording: "${t[1]}"`);
      if (IMPERATIVE.test(t[1])) err(at, `reads as an instruction: "${t[1]}"`);
    }
  });
  if (human && humanRows === 0 && rows.length) err(name, 'humanStudy: true but every row is animal/lab');
  if (!human && humanRows > 0) err(name, 'humanStudy: false but a row has no model mark');
  const kind = human ? (rows.length ? 'human' : 'noDose') : rows.length ? 'animalOnly' : 'none';
  counts[kind]++;
  list.push(`${name}\t${kind}\t${rows.length}`);
}

// --- C54: Benefits / Side effects stay free of protocol advice ---
const det = read('lib/compoundDetails.ts').split('\n');
let cur = '', sec = '';
det.forEach((l, i) => {
  const c = l.match(/^ {2}['"]?([^'":]+)['"]?: \{/); if (c) cur = c[1];
  const s = l.match(/^ {4}(benefits|sideEffects|studies|mechanism):/); if (s) sec = s[1];
  const t = l.match(/^ {6}(['"])(.*)\1,$/);
  if (t && (sec === 'benefits' || sec === 'sideEffects') && PROTOCOL.test(t[2])) err(`compoundDetails.ts:${i + 1} ${cur}`, `protocol wording in ${sec}: "${t[2]}"`);
});

// lib/compounds.ts desc / mech (D21): the same protocol words, plus scene words that
// frame a compound by how people run it rather than what it is.
const SCENE = /\b(bodybuild\w*|bulking|on cycle|cycle users|stage prep|PCT|EOD|dial (?:it )?in|is preferred|preferred over|useful where|better than \w+ for|better tolerated for|more frequent injection|injection required|physique sport|useful for|where \w+ has failed|(?:is )?the preferred)\b/i;
read('lib/compounds.ts').split('\n').forEach((l, i) => {
  const f = l.match(/^\s*(desc|mech): (['"])(.*)\2/); if (!f) return;
  const m = f[3].match(PROTOCOL) || f[3].match(SCENE);
  if (m) err(`compounds.ts:${i + 1}`, `protocol wording in ${f[1]} ("${m[0]}"): "${f[3].slice(0, 90)}…"`);
});

// Kuma's dose check reads a generated copy of these rows (E1): it must match them.
{
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync(process.execPath, ['--no-warnings', join(root, 'scripts/build-kuma-dose-ranges.mjs'), '--check'], { encoding: 'utf8' });
  if (r.status !== 0) err('supabase/functions/_shared/studyDoseRanges.ts', 'out of date with lib/studyDosing.ts: run node scripts/build-kuma-dose-ranges.mjs');
}

if (process.argv.includes('--list')) console.log(list.join('\n'));
console.log(`study dosing: ${names.length} compounds · ${counts.human} with human rows · ${counts.noDose} human studies without a stated dose · ${counts.animalOnly} animal/lab only · ${counts.none} no study · ${counts.missing} not yet sourced`);
if (errors.length) {
  console.error(`\n${errors.length} problem(s):\n  ${errors.join('\n  ')}`);
  process.exit(1);
}
