#!/usr/bin/env node
// The Learn tab's home test: every lesson, checked the way the phone would read it, with no phone.
//   node scripts/learn-check.mjs          exit 0 = clean, 1 = something a user would hit
//
// Why it exists: lib/learn/content.ts runs every lesson through isLesson() and silently DROPS one
// that fails, so a typo in a JSON file makes a lesson vanish from the app with no error anywhere.
// This script fails loudly instead. It also catches what isLesson can't see: a lesson file nobody
// imported, a [[term]] with no glossary entry, a button that opens a screen that doesn't exist, a
// slider whose bands leave a gap, a quiz with no right answer, dose-like numbers in lesson copy, a home
// (families.json) whose guided path names a missing or misfiled lesson, and a glossary meaning with no source.
//
// Reads files only; never connects to anything.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const learn = join(root, 'content', 'learn');
const lessonDir = join(learn, 'lessons');
const read = (p) => readFileSync(p, 'utf8');

const errors = [];
const warns = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);
const warn = (where, msg) => warns.push(`${where}: ${msg}`);

const isStr = (v) => typeof v === 'string' && v.length > 0;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

const paths = JSON.parse(read(join(learn, 'paths.json')));
const terms = JSON.parse(read(join(learn, 'terms.json')));
const families = JSON.parse(read(join(learn, 'families.json')));
const pathIds = new Set(paths.map((p) => p.id));
const byId = new Map();
// Like familyOf() in lib/learn/families.ts: the lesson's own family, else its path's. (The app also
// falls back to 'lift' for an invalid one; an invalid family is an error here instead.)
const familyOf = (l) => l.family ?? paths.find((p) => p.id === l.path)?.family;
const contentTs = read(join(root, 'lib', 'learn', 'content.ts'));

// --- Routes the app actually has (expo-router: files under app/, groups like (tabs) don't count).
function routeExists(route) {
  const clean = route.split('?')[0].replace(/\/+$/, '') || '/';
  const parts = clean.split('/').filter(Boolean);
  const tryDirs = [join(root, 'app')];
  for (const d of readdirSync(join(root, 'app'), { withFileTypes: true })) {
    if (d.isDirectory() && /^\(.*\)$/.test(d.name)) tryDirs.push(join(root, 'app', d.name));
  }
  for (const base of tryDirs) {
    const p = join(base, ...parts);
    if (['.tsx', '.ts'].some((x) => existsSync(p + x))) return true;
    if (['index.tsx', 'index.ts'].some((x) => existsSync(join(p, x)))) return true;
  }
  return false;
}

// lift-guide?id=... must name a real lift.
const liftsTs = existsSync(join(root, 'lib', 'lifts.ts')) ? read(join(root, 'lib', 'lifts.ts')) : '';
const liftIdExists = (id) => new RegExp(`id:\\s*['"]${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]`).test(liftsTs);

// --- Text checks shared by every string a user reads.
const TERM_RE = /\[\[([^\]]+)\]\]/g;
// Scope rule (types.ts): no dosing, no amounts. A number next to a drug unit is a dose.
const DOSE_RE = /\b\d[\d.,]*\s?(mg|mcg|µg|ug|iu|IU|units?|ml|mL|cc)\b(?!\s*\/\s*(kg|lb|day))/;
const usedTerms = new Set();
function checkText(where, s, pathId) {
  if (typeof s !== 'string') return;
  for (const m of s.matchAll(TERM_RE)) {
    usedTerms.add(m[1]);
    if (!terms[m[1]]) err(where, `[[${m[1]}]] has no entry in terms.json (it would show as plain text, never explained)`);
  }
  if (/\[\[|\]\]/.test(s.replace(TERM_RE, ''))) err(where, 'unbalanced [[ ]] markup');
  if (/DOSR\.ai/i.test(s)) err(where, 'brand is spelled DOSR-AI, never DOSR.ai');
  if (/\bpeptides?\b/i.test(s)) warn(where, 'says "peptide"; the UI word is "compounds"');
  if (/  /.test(s)) warn(where, 'double space');
  if (/\s[,.;:!?]/.test(s)) warn(where, 'space before punctuation');
  if (/—/.test(s)) warn(where, 'em dash; app copy uses commas, colons or periods');
  // Injection/how-to lessons legitimately talk about mL on a syringe; flag elsewhere only.
  const m = s.match(DOSE_RE);
  if (m && !['peptides'].includes(pathId)) warn(where, `"${m[0]}" reads like a dose; scope rule = no amounts`);
}

// --- Each lesson file.
// The app's run-through (D38) lives in content/learn/intro, outside every path: it gets the same
// per-file checks (scope, banned words, card shapes) as the lessons.
const introDir = join(learn, 'intro');
const files = [
  ...readdirSync(lessonDir).filter((f) => f.endsWith('.json')),
  ...readdirSync(introDir).filter((f) => f.endsWith('.json')).map((f) => `../intro/${f}`),
];
const ids = new Set();
const orderKey = new Map();
let lessons = 0;
for (const f of files) {
  const intro = f.startsWith('../intro/');
  const base = intro ? f.slice('../intro/'.length) : f;
  const at = intro ? `intro/${base}` : `lessons/${f}`;
  let x;
  try { x = JSON.parse(read(join(lessonDir, f))); } catch (e) { err(at, `not valid JSON (${e.message})`); continue; }
  lessons++;

  // Same rules as isLesson() in lib/learn/content.ts: a miss here = the lesson silently disappears.
  if (!isStr(x.id)) err(at, 'missing id');
  else if (`${x.id}.json` !== base) err(at, `id "${x.id}" doesn't match the file name`);
  if (ids.has(x.id)) err(at, `duplicate id ${x.id}`);
  ids.add(x.id);
  if (isStr(x.id)) byId.set(x.id, x);
  for (const k of ['path', 'title', 'source', 'summary']) if (!isStr(x[k])) err(at, `missing ${k}`);
  if (!isNum(x.order) || !isNum(x.minutes)) err(at, 'order and minutes must be numbers');
  if (!['Strong', 'Mixed', 'Early'].includes(x.evidence)) err(at, `evidence "${x.evidence}" must be Strong, Mixed or Early`);
  if (!intro && isStr(x.path) && !pathIds.has(x.path)) err(at, `path "${x.path}" isn't in paths.json (no screen would list it)`);
  const ok = `${x.path}#${x.order}`;
  if (orderKey.has(ok)) warn(at, `same path+order as ${orderKey.get(ok)}; their order is a coin flip`);
  orderKey.set(ok, f);
  if (isNum(x.minutes) && (x.minutes < 1 || x.minutes > 10)) warn(at, `${x.minutes} minutes is outside 1 to 10`);

  // Shipped with the app? A file not imported in content.ts never reaches a phone.
  // The run-through is imported on its own (INTRO_LESSON), outside BUNDLED_RAW on purpose.
  const importRe = new RegExp(`from '\\.\\./\\.\\./content/learn/${intro ? 'intro' : 'lessons'}/${base.replace('.', '\\.')}'`);
  const imp = contentTs.match(new RegExp(`import (\\w+) ${importRe.source}`));
  if (!imp) err(at, 'not imported in lib/learn/content.ts (it will never be bundled)');
  else if (!intro && !new RegExp(`\\n\\s+${imp[1]},`).test(contentTs.split('BUNDLED_RAW')[1] || '')) err(at, `imported as ${imp[1]} but not listed in BUNDLED_RAW`);

  checkText(`${at} title`, x.title, x.path);
  checkText(`${at} summary`, x.summary, x.path);
  if (!/\d{4}/.test(x.source || '')) warn(at, 'source has no year; name the paper or guideline');

  if (!Array.isArray(x.cards) || !x.cards.length) { err(at, 'no cards'); continue; }
  x.cards.forEach((c, i) => {
    const cw = `${at} card ${i + 1}${c && c.title ? ` "${c.title}"` : ''}`;
    if (!c || typeof c !== 'object' || !isStr(c.type)) return err(cw, 'card has no type');
    checkText(`${cw} title`, c.title, x.path);
    if (c.type === 'text') {
      if (!isStr(c.body)) err(cw, 'text card needs a body');
      if (c.panda !== undefined && !isStr(c.panda)) err(cw, 'panda line must be text');
      checkText(cw, c.body, x.path);
      checkText(`${cw} panda`, c.panda, x.path);
      if (isStr(c.body) && c.body.length > 360) warn(cw, `body is ${c.body.length} chars; over ~360 reads as a wall on a phone`);
    } else if (c.type === 'slider') {
      if (!isStr(c.title) || !isNum(c.min) || !isNum(c.max) || !isNum(c.start) || !(c.max > c.min)) err(cw, 'slider needs title, min < max, start');
      if (!isStr(c.unit)) err(cw, 'slider needs a unit');
      if (!Array.isArray(c.zones) || !c.zones.length) { err(cw, 'slider needs zones'); return; }
      if (isNum(c.start) && (c.start < c.min || c.start > c.max)) err(cw, `start ${c.start} is outside ${c.min} to ${c.max}`);
      if (isNum(c.step) && isNum(c.start) && Math.abs(((c.start - c.min) / c.step) - Math.round((c.start - c.min) / c.step)) > 1e-9) warn(cw, `start ${c.start} isn't on a ${c.step} step`);
      let prev = -Infinity;
      c.zones.forEach((z, j) => {
        if (!z || !isNum(z.upTo) || !isStr(z.label) || !isStr(z.title) || !isStr(z.body)) return err(cw, `zone ${j + 1} needs upTo, label, title, body`);
        if (z.upTo <= prev) err(cw, `zone ${j + 1} upTo ${z.upTo} isn't above the one before (bands overlap)`);
        prev = z.upTo;
        checkText(`${cw} zone "${z.label}"`, z.body, x.path);
        checkText(`${cw} zone "${z.label}"`, z.title, x.path);
      });
      if (prev < c.max) err(cw, `last zone ends at ${prev} but the slider goes to ${c.max} (the top shows no text)`);
      if (c.zones[0] && isNum(c.zones[0].upTo) && c.zones[0].upTo < c.min) warn(cw, 'first zone ends below the slider minimum (never shown)');
    } else if (c.type === 'scale') {
      if (!isStr(c.title) || !Array.isArray(c.options) || c.options.length < 2) { err(cw, 'scale needs a title and 2+ options'); return; }
      c.options.forEach((o, j) => {
        if (!o || !isStr(o.label) || !isStr(o.title) || !isStr(o.body)) return err(cw, `option ${j + 1} needs label, title, body`);
        checkText(`${cw} option "${o.label}"`, o.body, x.path);
        checkText(`${cw} option "${o.label}"`, o.title, x.path);
      });
      const sweet = c.options.filter((o) => o && o.sweet).length;
      if (sweet === 0) warn(cw, "no option is marked right (sweet), so the question has no answer");
      checkText(`${cw} intro`, c.intro, x.path);
      checkText(`${cw} hint`, c.hint, x.path);
    } else if (c.type !== 'figure') {
      warn(cw, `unknown card type "${c.type}" (the player skips it)`);
    }
  });

  if (x.action != null) {
    const a = x.action;
    if (a.kind !== 'open' || !isStr(a.label) || !isStr(a.route) || !isStr(a.done)) err(`${at} action`, 'needs kind open, label, route, done');
    else if (!a.route.startsWith('/')) err(`${at} action`, 'route must start with / (stays inside the app)');
    else if (!routeExists(a.route)) err(`${at} action`, `button opens ${a.route}, which isn't a screen in app/`);
    else {
      const lid = a.route.match(/lift-guide\?id=([^&]+)/);
      if (lid && !liftIdExists(lid[1])) err(`${at} action`, `lift "${lid[1]}" isn't in lib/lifts.ts`);
    }
  }
  for (const k of ['trigger', 'doneWhen']) {
    const t = x[k];
    if (t == null) continue;
    const good =
      (t.kind === 'sessions' && isNum(t.atLeast)) || (t.kind === 'pr' && isNum(t.withinDays)) || (t.kind === 'noPr' && isNum(t.weeks));
    if (!good) err(`${at} ${k}`, `unknown condition ${JSON.stringify(t)}`);
    if (k === 'trigger' && !isStr(t.why)) err(`${at} trigger`, 'needs a why line');
  }
}

// --- Families (the four Learn homes): a guided id that isn't a lesson, or a lesson that lives in another
// home or on a held path, silently drops off that home's guided path (lib/learn/families.ts).
const famIds = new Set();
for (const fam of families) {
  const fw = `families.json "${fam.id}"`;
  if (!isStr(fam.id) || !isStr(fam.title) || !Array.isArray(fam.guided)) { err(fw, 'needs id, title, guided'); continue; }
  if (famIds.has(fam.id)) err(fw, 'duplicate family id');
  famIds.add(fam.id);
  if (new Set(fam.guided).size !== fam.guided.length) err(fw, 'a guided lesson is listed twice (it would show twice on the path)');
  for (const id of fam.guided) {
    const l = byId.get(id);
    if (!l) { err(fw, `guided lesson "${id}" doesn't exist (the path skips it)`); continue; }
    const home = familyOf(l);
    if (home !== fam.id) err(fw, `guided lesson "${id}" lives in "${home}" (the path skips it)`);
    if (paths.find((p) => p.id === l.path)?.held) err(fw, `guided lesson "${id}" is on held path "${l.path}" (the path skips it)`);
  }
}
for (const p of paths) if (!famIds.has(p.family)) err(`paths.json "${p.id}"`, `family "${p.family}" isn't in families.json`);
for (const l of byId.values()) {
  if (l.family != null && !famIds.has(l.family)) err(`lessons/${l.id}.json`, `family "${l.family}" isn't in families.json (it falls back to its path's home)`);
}

// --- Glossary (one list for the whole app, E12): every meaning is sourced, by a lesson or a `source`, and a
// "learn more" lesson must exist. Terms are used by lessons ([[term]]) and by screens (a terms prop or list).
const screenCode = ['app', 'components']
  .flatMap((d) => readdirSync(join(root, d), { recursive: true }).filter((f) => /\.tsx?$/.test(f)).map((f) => read(join(root, d, f))))
  .join('\n');
for (const [k, t] of Object.entries(terms)) {
  const tw = `terms.json "${k}"`;
  if (!isStr(t.meaning)) err(tw, 'no meaning');
  if (t.lesson && !ids.has(t.lesson)) err(tw, `links to lesson "${t.lesson}", which doesn't exist`);
  else if (t.lesson && paths.find((p) => p.id === byId.get(t.lesson)?.path)?.held) warn(tw, `"Learn more" opens "${t.lesson}", which sits on a held path`);
  if (t.source !== undefined && !isStr(t.source)) err(tw, 'source must be text');
  if (!t.lesson && !isStr(t.source)) err(tw, 'no lesson and no source (glossary meanings are sourced, never advice)');
  checkText(tw, t.meaning, '');
  if (!usedTerms.has(k) && !screenCode.includes(`'${k}'`)) warn(tw, 'no lesson or screen uses this term');
}
// --- Paths: an open path with no lessons is an empty screen.
for (const p of paths) {
  const n = [...orderKey.keys()].filter((k) => k.startsWith(`${p.id}#`)).length;
  if (!n && !p.held) warn(`paths.json "${p.id}"`, 'open path with no lessons (empty screen)');
}

console.log(`Learn check · ${lessons} lessons · ${Object.keys(terms).length} terms · ${paths.length} paths · ${families.length} homes`);
if (errors.length) console.log(`\n${errors.length} problem(s) a user would hit:\n` + errors.map((e) => '  ✗ ' + e).join('\n'));
if (warns.length) console.log(`\n${warns.length} to look at:\n` + warns.map((w) => '  · ' + w).join('\n'));
console.log(errors.length ? '\nLEARN CHECK FAIL' : '\nLEARN CHECK PASS');
process.exit(errors.length ? 1 : 0);
