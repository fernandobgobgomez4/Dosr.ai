#!/usr/bin/env node
// The Learn tab's home test: every lesson, checked the way the phone would read it, with no phone.
//   node scripts/learn-check.mjs          exit 0 = clean, 1 = something a user would hit
//
// Why it exists: lib/learn/content.ts runs every lesson through isLesson() and silently DROPS one
// that fails, so a typo in a JSON file makes a lesson vanish from the app with no error anywhere.
// This script fails loudly instead. It also catches what isLesson can't see: a lesson file nobody
// imported, a [[term]] with no glossary entry, a button that opens a screen that doesn't exist, a
// slider whose bands leave a gap, a quiz with no right answer, and dose-like numbers in lesson copy.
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
const pathIds = new Set(paths.map((p) => p.id));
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
const files = readdirSync(lessonDir).filter((f) => f.endsWith('.json'));
const ids = new Set();
const orderKey = new Map();
let lessons = 0;
for (const f of files) {
  const at = `lessons/${f}`;
  let x;
  try { x = JSON.parse(read(join(lessonDir, f))); } catch (e) { err(at, `not valid JSON (${e.message})`); continue; }
  lessons++;

  // Same rules as isLesson() in lib/learn/content.ts: a miss here = the lesson silently disappears.
  if (!isStr(x.id)) err(at, 'missing id');
  else if (`${x.id}.json` !== f) err(at, `id "${x.id}" doesn't match the file name`);
  if (ids.has(x.id)) err(at, `duplicate id ${x.id}`);
  ids.add(x.id);
  for (const k of ['path', 'title', 'source', 'summary']) if (!isStr(x[k])) err(at, `missing ${k}`);
  if (!isNum(x.order) || !isNum(x.minutes)) err(at, 'order and minutes must be numbers');
  if (!['Strong', 'Mixed', 'Early'].includes(x.evidence)) err(at, `evidence "${x.evidence}" must be Strong, Mixed or Early`);
  if (isStr(x.path) && !pathIds.has(x.path)) err(at, `path "${x.path}" isn't in paths.json (no screen would list it)`);
  const ok = `${x.path}#${x.order}`;
  if (orderKey.has(ok)) warn(at, `same path+order as ${orderKey.get(ok)}; their order is a coin flip`);
  orderKey.set(ok, f);
  if (isNum(x.minutes) && (x.minutes < 1 || x.minutes > 10)) warn(at, `${x.minutes} minutes is outside 1 to 10`);

  // Shipped with the app? A file not imported in content.ts never reaches a phone.
  const importRe = new RegExp(`from '\\.\\./\\.\\./content/learn/lessons/${f.replace('.', '\\.')}'`);
  const imp = contentTs.match(new RegExp(`import (\\w+) ${importRe.source}`));
  if (!imp) err(at, 'not imported in lib/learn/content.ts (it will never be bundled)');
  else if (!new RegExp(`\\n\\s+${imp[1]},`).test(contentTs.split('BUNDLED_RAW')[1] || '')) err(at, `imported as ${imp[1]} but not listed in BUNDLED_RAW`);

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

// --- Glossary: every term's "learn more" lesson must exist.
for (const [k, t] of Object.entries(terms)) {
  if (!isStr(t.meaning)) err(`terms.json "${k}"`, 'no meaning');
  if (t.lesson && !ids.has(t.lesson)) err(`terms.json "${k}"`, `links to lesson "${t.lesson}", which doesn't exist`);
  checkText(`terms.json "${k}"`, t.meaning, '');
  if (!usedTerms.has(k)) warn(`terms.json "${k}"`, 'no lesson uses this term');
}
// --- Paths: an open path with no lessons is an empty screen.
for (const p of paths) {
  const n = [...orderKey.keys()].filter((k) => k.startsWith(`${p.id}#`)).length;
  if (!n && !p.held) warn(`paths.json "${p.id}"`, 'open path with no lessons (empty screen)');
}

console.log(`Learn check · ${lessons} lessons · ${Object.keys(terms).length} terms · ${paths.length} paths`);
if (errors.length) console.log(`\n${errors.length} problem(s) a user would hit:\n` + errors.map((e) => '  ✗ ' + e).join('\n'));
if (warns.length) console.log(`\n${warns.length} to look at:\n` + warns.map((w) => '  · ' + w).join('\n'));
console.log(errors.length ? '\nLEARN CHECK FAIL' : '\nLEARN CHECK PASS');
process.exit(errors.length ? 1 : 0);
