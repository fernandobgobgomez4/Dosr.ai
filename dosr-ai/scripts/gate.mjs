#!/usr/bin/env node
// The mechanical half of the verifier (CLAUDE.md rule 11). Same answer every run, no judgment:
//   node scripts/gate.mjs [base]        base defaults to origin/integration
// Checks the diff base...HEAD plus uncommitted changes. Exit 0 = clean, 1 = blocking findings,
// 2 = the gate itself couldn't run (treat as FAIL, never as pass).
import { execSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const base = process.argv[2] || 'origin/integration';
const sh = (cmd) => execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 << 20 });
const out = [];
let blocking = 0;
const fail = (msg) => { out.push(msg); console.log(out.join('\n')); process.exit(2); };

// 0. Preconditions: a gate that silently checks nothing is worse than no gate.
try { sh(`git rev-parse --verify ${base}`); } catch { fail(`GATE ERROR: base "${base}" not found (git fetch?)`); }
if (!existsSync('node_modules/.bin')) fail('GATE ERROR: no node_modules here (worktree? junction node_modules from the main checkout)');
if (!existsSync('expo-env.d.ts')) fail('GATE ERROR: expo-env.d.ts missing (copy it + .expo/ from the main checkout, else tsc gives false errors)');

// Changed files, relative to the app root, committed + uncommitted + untracked.
const rel = (p) => p.replace(/^dosr-ai\//, '');
// merge-base vs the working tree = committed + uncommitted, each line once.
const mb = sh(`git merge-base ${base} HEAD`).trim();
const names = new Set([
  ...sh(`git diff --name-only --diff-filter=ACMR ${mb}`).split('\n'),
  ...sh('git ls-files --others --exclude-standard --full-name').split('\n'),
].filter(Boolean).filter((p) => p.startsWith('dosr-ai/')).map(rel));
const code = [...names].filter((f) => /\.(tsx?|jsx?)$/.test(f) && existsSync(f));
out.push(`base ${base} · ${names.size} changed files · ${code.length} code files`);
if (names.size === 0) { out.push('NOTHING TO CHECK: empty diff. Wrong base or wrong folder?'); console.log(out.join('\n')); process.exit(2); }

// 1. Typecheck the whole app (a change can break a file it didn't touch).
const tsc = spawnSync('npx', ['tsc', '--noEmit'], { encoding: 'utf8', shell: true, maxBuffer: 64 << 20 });
const tscErr = (tsc.stdout + tsc.stderr).split('\n').filter((l) => /error TS\d+/.test(l));
if (tsc.status !== 0 && tscErr.length === 0) fail(`GATE ERROR: tsc exited ${tsc.status} with no TS errors:\n${(tsc.stdout + tsc.stderr).slice(0, 800)}`);
out.push(`\n[tsc] ${tscErr.length ? `${tscErr.length} error(s)` : 'clean'}`);
tscErr.slice(0, 40).forEach((l) => out.push('  ' + l.trim()));
blocking += tscErr.length;

// 2. ESLint on changed code files only (26 old hook errors in social/message stay out of the way).
if (code.length) {
  const es = spawnSync('npx', ['eslint', '-f', 'json', ...code], { encoding: 'utf8', shell: true, maxBuffer: 64 << 20 });
  let report;
  try { report = JSON.parse(es.stdout); } catch { fail(`GATE ERROR: eslint crashed (exit ${es.status}):\n${(es.stdout + es.stderr).slice(0, 800)}`); }
  const lines = [], errs = [];
  for (const r of report) for (const m of r.messages) {
    const l = `${rel(r.filePath.replace(/\\/g, '/').replace(/^.*?\/dosr-ai\//, 'dosr-ai/'))}:${m.line}:${m.column} [${m.severity === 2 ? 'Error' : 'Warn'}] ${m.message} (${m.ruleId})`;
    lines.push(l); if (m.severity === 2) errs.push(l);
  }
  out.push(`\n[eslint] ${errs.length} error(s), ${lines.length - errs.length} warning(s)`);
  lines.slice(0, 40).forEach((l) => out.push('  ' + l.trim()));
  blocking += errs.length;
}

// 3. Pattern checks on ADDED lines only (old code isn't this change's fault).
const RULES = [
  { id: 'raw-textinput', block: true, re: /<TextInput\b/, why: 'every field goes through AppTextInput (components/Input.tsx)', skip: /components\/Input\.tsx$/ },
  // Pure black/white on accent fills is an app-wide convention (122 uses, no theme token): hint only.
  { id: 'hex-colour', block: true, re: /['"`]#(?!(?:000|fff|000000|ffffff)['"`])[0-9a-fA-F]{3,8}['"`]/i, why: 'colours come from lib/theme.ts C (no new greys)', skip: /lib\/theme\.ts$|targets\/|\.json$/ },
  { id: 'black-white', block: false, re: /['"`]#(?:000|fff|000000|ffffff)['"`]/i, why: 'ok on an accent fill; anywhere else use C.white / C.bg' , skip: /lib\/theme\.ts$|targets\/|\.json$/ },
  { id: 'rgba-colour', block: false, re: /rgba?\(\s*\d/, why: 'colours come from lib/theme.ts C (check it is not a one-off)', skip: /lib\/theme\.ts$/ },
  { id: 'alert-alert', block: false, re: /Alert\.alert\(/, why: 'grey iOS alert; the confirm-sheet pass is replacing these' },
  { id: 'spinner', block: false, re: /ActivityIndicator/, why: 'raw spinner; branded loader pass is replacing these' },
  { id: 'font-family', block: true, re: /fontFamily:\s*['"`](?!Geist)/, why: 'Geist / Geist Mono only' },
  { id: 'console-log', block: false, re: /console\.log\(/, why: 'debug log left in' },
  { id: 'doctor-word', block: true, re: /\b(doc|doctor)\b/i, why: 'the coach never says doc/doctor (check it is user-facing copy)', only: /\.(tsx|ts)$/, skip: /docs\// },
  { id: 'social-flag', block: true, re: /SOCIAL_ENABLED\s*=\s*true/, why: 'SOCIAL_ENABLED stays false (Apple 1.2)' },
];
const diff = sh(`git diff -U0 ${mb} -- .`);
const hits = [];
let file = '', ln = 0;
for (const l of diff.split('\n')) {
  if (l.startsWith('+++ ')) { file = rel(l.slice(6)); continue; }
  const h = l.match(/^@@ -\d+(?:,\d+)? \+(\d+)/); if (h) { ln = +h[1]; continue; }
  if (!l.startsWith('+') || l.startsWith('+++')) { continue; }
  const text = l.slice(1);
  if (/scripts\/gate\.mjs$/.test(file)) { ln++; continue; }
  if (/scripts\/gate\.mjs$/.test(file)) { ln++; continue; }
  for (const r of RULES) {
    if (r.skip?.test(file) || (r.only && !r.only.test(file))) continue;
    if (r.re.test(text)) hits.push({ r, at: `${file}:${ln}`, text: text.trim().slice(0, 110) });
  }
  ln++;
}
// Untracked files don't show in git diff: scan them whole.
for (const f of sh('git ls-files --others --exclude-standard').split('\n').filter((p) => /\.(tsx?|jsx?)$/.test(p) && !/gate\.mjs$/.test(p))) {
  const lines = readFileSync(f, 'utf8').split('\n');
  lines.forEach((text, i) => { for (const r of RULES) if (!r.skip?.test(f) && r.re.test(text)) hits.push({ r, at: `${f}:${i + 1}`, text: text.trim().slice(0, 110) }); });
}
// A hex that already lives elsewhere in the app at the base is an existing colour, not a new grey: hint only.
const seen = new Map();
for (const h of hits.filter((x) => x.r.id === 'hex-colour')) {
  const hex = h.text.match(/#[0-9a-fA-F]{3,8}/)[0];
  if (!seen.has(hex)) {
    let n = 0;
    try { n = sh(`git grep -c -i -F "${hex}" ${mb} -- app components`).split('\n').filter(Boolean).length; } catch { /* exit 1 = no match */ }
    seen.set(hex, n);
  }
  if (seen.get(hex) > 0) h.r = { ...h.r, id: 'hex-existing', block: false, why: `${hex} already used in ${seen.get(hex)} file(s) at base; fine if it matches that pattern` };
}
const blockHits = hits.filter((h) => h.r.block);
out.push(`\n[patterns] ${blockHits.length} blocking, ${hits.length - blockHits.length} to review`);
hits.forEach((h) => out.push(`  ${h.r.block ? 'BLOCK' : 'look '} ${h.r.id} ${h.at}  ${h.text}  (${h.r.why})`));
blocking += blockHits.length;

out.push(`\nGATE ${blocking ? 'FAIL' : 'PASS'} (${blocking} blocking). Patterns are hints: the agent confirms each one.`);
console.log(out.join('\n'));
process.exit(blocking ? 1 : 0);
