#!/usr/bin/env node
// The mechanical half of the verifier (CLAUDE.md rule 11). Same answer every run, no judgment:
//   node scripts/gate.mjs [base]                 base defaults to origin/integration
//   node scripts/gate.mjs --audit <path> [...]   section audit: whole files under the paths, not a diff
// Diff mode checks merge-base(base, HEAD) vs the working tree (committed + uncommitted + untracked).
// Exit 0 = clean, 1 = blocking findings, 2 = the gate itself couldn't run (treat as FAIL, never as pass).
import { execSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const audit = args[0] === '--audit';
const auditPaths = audit ? args.slice(1) : [];
const base = audit ? 'HEAD' : args[0] || 'origin/integration';
const sh = (cmd) => execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 << 20 });
const out = [];
let blocking = 0;
const fail = (msg) => { out.push(msg); console.log(out.join('\n')); process.exit(2); };
// A crash in the gate must never read as "findings" (1) or "pass" (0).
process.on('uncaughtException', (e) => fail(`GATE ERROR: the gate crashed: ${e?.stack || e}`));

// 0. Preconditions: a gate that silently checks nothing is worse than no gate.
try { sh(`git rev-parse --verify ${base}`); } catch { fail(`GATE ERROR: base "${base}" not found (git fetch?)`); }
if (!existsSync('node_modules/.bin')) fail('GATE ERROR: no node_modules here (worktree? junction node_modules from the main checkout)');
if (!existsSync('expo-env.d.ts')) fail('GATE ERROR: expo-env.d.ts missing (copy it + .expo/ from the main checkout, else tsc gives false errors)');
if (audit && !auditPaths.length) fail('GATE ERROR: --audit needs at least one path, e.g. --audit lib components/gym');
for (const p of auditPaths) if (!existsSync(p)) fail(`GATE ERROR: audit path "${p}" does not exist (paths are relative to the app folder)`);

// Files to check, relative to the app root.
const rel = (p) => p.replace(/^dosr-ai\//, '');
const mb = sh(`git merge-base ${base} HEAD`).trim();
const names = new Set(audit
  ? sh(`git ls-files -- ${auditPaths.map((p) => `"${p}"`).join(' ')}`).split('\n').filter(Boolean)
  : [
    ...sh(`git diff --name-only --diff-filter=ACMR ${mb}`).split('\n'),
    ...sh('git ls-files --others --exclude-standard --full-name').split('\n'),
  ].filter(Boolean).filter((p) => p.startsWith('dosr-ai/')).map(rel));
const code = [...names].filter((f) => /\.(tsx?|jsx?)$/.test(f) && existsSync(f) && !/scripts\/gate\.mjs$/.test(f));
out.push(audit ? `AUDIT ${auditPaths.join(' ')} · ${code.length} code files` : `base ${base} · ${names.size} changed files · ${code.length} code files`);
if (names.size === 0) {
  out.push(audit ? 'NOTHING TO CHECK: no tracked files under those paths.' : 'NOTHING TO CHECK: empty diff. Wrong base or wrong folder?');
  console.log(out.join('\n'));
  process.exit(2);
}

// 1. Typecheck the whole app (a change can break a file it didn't touch).
const tsc = spawnSync('npx', ['tsc', '--noEmit'], { encoding: 'utf8', shell: true, maxBuffer: 64 << 20 });
const tscErr = (tsc.stdout + tsc.stderr).split('\n').filter((l) => /error TS\d+/.test(l));
if (tsc.status !== 0 && tscErr.length === 0) fail(`GATE ERROR: tsc exited ${tsc.status} with no TS errors:\n${(tsc.stdout + tsc.stderr).slice(0, 800)}`);
out.push(`\n[tsc] ${tscErr.length ? `${tscErr.length} error(s)` : 'clean'}`);
tscErr.slice(0, 40).forEach((l) => out.push('  ' + l.trim()));
blocking += tscErr.length;

// 2. ESLint on the checked code files only (26 old hook errors in social/message stay out of a diff's way).
if (code.length) {
  // In chunks: Windows caps a command line near 8 KB, and a whole-app audit lists 300+ files.
  let report = [];
  for (let i = 0; i < code.length; i += 60) {
    const es = spawnSync('npx', ['eslint', '-f', 'json', ...code.slice(i, i + 60)], { encoding: 'utf8', shell: true, maxBuffer: 64 << 20 });
    try { report = report.concat(JSON.parse(es.stdout)); } catch { fail(`GATE ERROR: eslint crashed (exit ${es.status}):\n${(es.stdout + es.stderr).slice(0, 800)}`); }
  }
  const lines = [], errs = [];
  for (const r of report) for (const m of r.messages) {
    const f = rel(r.filePath.replace(/\\/g, '/').replace(/^.*?\/dosr-ai\//, 'dosr-ai/'));
    const l = `${f}:${m.line}:${m.column} [${m.severity === 2 ? 'Error' : 'Warn'}] ${m.message} (${m.ruleId})`;
    lines.push(l); if (m.severity === 2) errs.push(l);
  }
  out.push(`\n[eslint] ${errs.length} error(s), ${lines.length - errs.length} warning(s)`);
  [...errs, ...lines.filter((l) => !errs.includes(l))].slice(0, 60).forEach((l) => out.push('  ' + l.trim()));
  if (lines.length > 60) out.push(`  ... ${lines.length - 60} more not listed`);
  blocking += errs.length;
}

// 2b. Logic checks: plain-node scripts on mocked data, same answer every run. A FAIL line blocks.
// (navigation = goTab's branch choice, sweep 11-29 #1; interactions = the safety lines, sweep #2; kumaChat = consent, daily limit, account switch, E5; foodAi = nothing sent before the yes, D7; syncMarks = two phones, deletes and offline edits, D10.)
const CHECKS = ['lib/navigation.check.ts', 'lib/interactions.check.ts', 'lib/theme.check.ts', 'lib/activation.check.ts', 'lib/readAll.check.ts', 'lib/gymPlan.check.ts', 'lib/progress/gains.check.ts', 'lib/stackRows.check.ts', 'lib/stackMerge.check.ts', 'lib/syncMarks.check.ts', 'lib/kumaChat.check.ts', 'lib/foodAi.check.ts', 'lib/vialMath.check.ts', 'lib/vialShelf.check.ts', 'lib/liftStats.check.ts'];
for (const f of CHECKS) {
  if (!existsSync(f)) fail(`GATE ERROR: check script ${f} missing`);
  const r = spawnSync('npx', ['sucrase-node', f], { encoding: 'utf8', shell: true, maxBuffer: 64 << 20 });
  const outp = r.stdout + r.stderr;
  const failed = outp.split(/\r?\n/).filter((l) => l.startsWith('FAIL'));
  if (r.status !== 0 && failed.length === 0) fail(`GATE ERROR: ${f} crashed (exit ${r.status}):\n${outp.slice(0, 800)}`);
  out.push(`\n[check] ${f}: ${failed.length ? `${failed.length} failed` : 'all passed'}`);
  failed.slice(0, 20).forEach((l) => out.push('  ' + l));
  blocking += failed.length;
}

// 3. Pattern checks. Diff mode: ADDED lines only (old code isn't this change's fault). Audit: whole files.
const RULES = [
  { id: 'raw-textinput', block: true, re: /<TextInput\b/, why: 'every field goes through AppTextInput (components/Input.tsx)', skip: /components\/Input\.tsx$/ },
  // Pure black/white: wrong on Paper, so a new one blocks (D5); fills use colors.onAccent, shadows are exempt.
  { id: 'hex-colour', block: true, re: /['"`]#(?!(?:000|fff|000000|ffffff)['"`])[0-9a-fA-F]{3,8}['"`]/i, why: 'colours come from lib/theme.ts C (no new greys)', skip: /lib\/theme(\.check)?\.ts$|targets\/|scripts\/sync-rig\/|\.json$/ },
  // D5 batch 1 (12-17): white/black written out is wrong on Paper. On a fill, use colors.onAccent, or mark it `// on-fill`.
  { id: 'black-white', block: true, re: /['"`]#(?:000|fff|000000|ffffff)['"`]/i, test: (m) => !/onAccent|inkOn|shadow|\/\/ on-fill/i.test(m.input), why: 'use colors.ink / colors.bg, or colors.onAccent on a fill (a real fill-only literal ends `// on-fill`)', skip: /lib\/theme(\.check)?\.ts$|targets\/|\.json$/ },
  { id: 'colors-white', block: true, re: /\bcolors\.white\b/, why: 'colors.white is the old name: colors.ink for text, colors.onAccent for text on a fill (D5)' },
  { id: 'direct-C', block: true, re: /(?<![\w.])C\.(?:[a-z][A-Za-z]*)\b/, why: 'read colours from useTheme().colors (outside React: livePalette()); C is fixed at Dark. Something that stays dark on every look reads DARK_PALETTE (E9 batch 3)', only: /(^|\/)(app|components)\// },
  { id: 'rgba-colour', block: false, re: /rgba?\(\s*\d/, why: 'colours come from lib/theme.ts C (check it is not a one-off)', skip: /lib\/theme\.ts$/ },
  { id: 'alert-alert', block: false, re: /Alert\.alert\(/, why: 'grey iOS alert; the confirm-sheet pass is replacing these' },
  { id: 'spinner', block: false, re: /ActivityIndicator/, why: 'raw spinner; branded loader pass is replacing these' },
  { id: 'font-family', block: true, re: /fontFamily:\s*['"`](?!Geist)/, why: 'Geist / Geist Mono only' },
  { id: 'console-log', block: false, re: /console\.log\(/, why: 'debug log left in' },
  { id: 'doctor-word', block: true, re: /\b(doc|doctor)\b/i, why: 'the coach never says doc/doctor (check it is user-facing copy)', only: /\.(tsx|ts)$/, test: (m) => !/\/\/ safety line, his call 11-18/.test(m.input), skip: /docs\/|components\/home\/(AASFocusCard|WeekRecapCard)\.tsx$/ }, // his call 11-18: those two cards keep their safety lines; a line written elsewhere for them ends `// safety line, his call 11-18`
  { id: 'social-flag', block: true, re: /SOCIAL_ENABLED\s*=\s*true/, why: 'SOCIAL_ENABLED stays false (Apple 1.2)' },
  // Tokens (Fernando 11-18: motion now, corners/spacing/type swept in 1.0.7). NEW code uses them.
  // Any spring number written outside lib/motion*: an inline config, a local const, a builder call
  // (.damping(12)), or Reanimated 4's dampingRatio. 'mass' needs a number so data like { mass: kg } passes.
  { id: 'inline-spring', block: true, re: /\b(?:damping|stiffness|dampingRatio)\s*[:(]\s*[\d.]|\bmass\s*[:(]\s*0?\.\d/, why: 'springs come from lib/motion.ts MOTION.spring.* (or a named MOTION.character.*); builders via lib/motionAnims sprung()', skip: /lib\/motion/ },
  // A plain number only (12 * scale or size / 2 is geometry, not a corner choice). 999 = pill.
  { id: 'radius', block: true, re: /[bB]order(?:Top|Bottom)?(?:Left|Right|Start|End)?Radius:\s*(\d+(?:\.\d+)?)\s*(?=[,}\n]|$)/, test: (m) => { const v = +m[1]; return v > 5 && v !== 999 && ![6, 11, 16, 22].includes(v); }, why: 'corners are RADIUS.sm 6 · md 11 · lg 16 · sheet 22 · pill 999 (lib/theme.ts); under 6 is bar/dot geometry' },
  { id: 'fade-ms', block: true, re: /\.duration\((\d+)\)/, test: (m) => !/Keyframe/.test(m.input) && ![160, 230, 320, 380, 520, 600].includes(+m[1]), why: 'enter/exit animations use MOTION.duration (fast 160 · nav 230 · base 320 · page 380 · slow 520)' },
  // Spacing (swept 12-05, #60): blocks now. Every padding/margin side (Start/End too), gap, rowGap, columnGap,
  // negatives by size (bleeds). Under 3 is a hairline nudge (like radius under 6). A deliberate exception carries
  // its own comment right after the value: `gap: 6 /* own geometry: four 23.5% pills */` or `margin: 36, // own geometry: why`.
  // The comment covers that one value, not the rest of the line. `{ gap: 7, offsets: [...] }` is a dose schedule
  // (lib/streak.ts: days between doses), not layout. A plain number only: `-6 * k` is scaled geometry (as with radius); any other comment after a value still blocks.
  // Not seen (none in the app today): ternaries (gap: x ? 6 : 8), named constants (gap: GAP), paddingBlock/marginInline.
  { id: 'spacing', block: true, re: /\b(?:(?:padding|margin)(?:Horizontal|Vertical|Top|Bottom|Left|Right|Start|End)?|gap|rowGap|columnGap):\s*(-?\d+(?:\.\d+)?)\b/, test: (m) => { const v = Math.abs(+m[1]); const after = m.input.slice(m.index + m[0].length); return v >= 3 && ![4, 8, 12, 16, 24].includes(v) && !/^\s*,?\s*(?:\/\*|\/\/)\s*own geometry:\s*[A-Za-z0-9]/.test(after) && !/^\s*,\s*offsets\s*:/.test(after) && !/^\s*(?:[*+-]|\/(?![/*]))/.test(after); }, why: 'spacing is SPACE xs 4 · sm 8 · md 12 · lg 16 · xl 24 (lib/theme.ts); under 3 is a hairline; a deliberate exception puts "/* own geometry: <why> */" right after that value' },
  // Type ladder B (Fernando 11-26): 11 · 13 · 15 · 18 · 22 · 28 · 40. Off-ladder sizes are the sweep's to fix.
  { id: 'font-size-off-ladder', block: false, re: /\bfontSize:\s*(\d+(?:\.\d+)?)\b/, test: (m) => ![11, 13, 15, 18, 22, 28, 40].includes(+m[1]), why: 'not on ladder B (SIZE xs 11 · sm 13 · md 15 · lg 18 · xl 22 · xxl 28 · display 40); own-geometry pieces (card ranks, dial) may keep theirs' },
  { id: 'font-size', block: false, re: /\bfontSize:\s*(\d+(?:\.\d+)?)\b/, test: (m) => [11, 13, 15, 18, 22, 28, 40].includes(+m[1]), why: 'on the ladder: write SIZE.* or a TYPE role (lib/theme.ts), not the number' },
  // One scrim (Fernando 11-26: Medium 0.7). Any other dark black overlay is one of the 8 old ones.
  { id: 'scrim', block: false, re: /rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*(0?\.\d+)\s*\)/, test: (m) => +m[1] >= 0.3 && +m[1] !== 0.7 && !/shadow/i.test(m.input), why: 'sheet/modal overlays use SCRIM (0,0,0,0.7) from lib/theme.ts', skip: /lib\/theme\.ts$/ },
];
const hits = [];
const scanLine = (f, n, text) => {
  for (const r of RULES) {
    if (r.skip?.test(f) || (r.only && !r.only.test(f))) continue;
    // Every value on the line, not just the first ("padding: 16, gap: 18").
    const re = new RegExp(r.re.source, r.re.flags.includes('g') ? r.re.flags : r.re.flags + 'g');
    for (const m of text.matchAll(re)) {
      if (r.test && !r.test(m)) continue;
      hits.push({ r, at: `${f}:${n}`, text: text.trim().slice(0, 110), match: m[0] });
      break;
    }
  }
};
if (!audit) {
  let file = '', ln = 0;
  for (const l of sh(`git diff -U0 ${mb} -- .`).split('\n')) {
    if (l.startsWith('+++ ')) { file = rel(l.slice(6)); continue; }
    const h = l.match(/^@@ -\d+(?:,\d+)? \+(\d+)/); if (h) { ln = +h[1]; continue; }
    if (!l.startsWith('+')) continue;
    if (!/scripts\/gate\.mjs$/.test(file)) scanLine(file, ln, l.slice(1));
    ln++;
  }
}
// Audit: every file whole. Diff mode: untracked files don't show in git diff, so scan them whole.
const wholeFiles = audit ? code : sh('git ls-files --others --exclude-standard').split('\n').filter((p) => /\.(tsx?|jsx?)$/.test(p) && !/gate\.mjs$/.test(p));
for (const f of wholeFiles) readFileSync(f, 'utf8').split('\n').forEach((text, i) => scanLine(f, i + 1, text));

// A hex already used in other files is an existing colour, not a new grey: hint only.
// Diff mode: used anywhere at the base counts. Audit: the file itself counts, so it needs a 2nd file.
const seen = new Map();
for (const h of hits.filter((x) => x.r.id === 'hex-colour')) {
  const hex = h.match.replace(/['"`]/g, '');
  if (!seen.has(hex)) {
    let n = 0;
    try { n = sh(`git grep -l -i -F "${hex}" ${mb} -- app components`).split('\n').filter(Boolean).length; } catch { /* exit 1 = no match */ }
    seen.set(hex, n);
  }
  if (seen.get(hex) > (audit ? 1 : 0)) h.r = { ...h.r, id: 'hex-existing', block: false, why: `${hex} used in ${seen.get(hex)} file(s); fine if it matches that pattern` };
}
const blockHits = hits.filter((h) => h.r.block);
out.push(`\n[patterns] ${blockHits.length} blocking, ${hits.length - blockHits.length} to review`);
const byRule = {};
for (const h of hits) byRule[h.r.id] = (byRule[h.r.id] || 0) + 1;
if (hits.length) out.push('  by rule: ' + Object.entries(byRule).map(([k, v]) => `${k} ${v}`).join(' · '));
// Blocking first; an audit can hit hundreds of lines, so cap the listing (the counts above are complete).
const CAP = audit ? 120 : 400;
[...blockHits, ...hits.filter((h) => !h.r.block)].slice(0, CAP)
  .forEach((h) => out.push(`  ${h.r.block ? 'BLOCK' : 'look '} ${h.r.id} ${h.at}  ${h.text}  (${h.r.why})`));
if (hits.length > CAP) out.push(`  ... ${hits.length - CAP} more not listed`);
blocking += blockHits.length;

// 4. Learn content: a lesson that fails isLesson() silently vanishes from the app, so any change
// under content/learn (or lib/learn, or the check itself) runs the full lesson check. Its errors block; its notes don't.
if ([...names].some((f) => /^(content\/learn|lib\/learn)\/|^scripts\/learn-check\.mjs$/.test(f))) {
  const lc = spawnSync('node', ['scripts/learn-check.mjs'], { encoding: 'utf8', maxBuffer: 16 << 20 });
  const lcOut = (lc.stdout || '') + (lc.stderr || '');
  if (lc.status !== 0 && lc.status !== 1) fail(`GATE ERROR: learn-check exited ${lc.status}:\n${lcOut.slice(0, 800)}`);
  const lcErr = lcOut.split('\n').filter((l) => l.includes('✗'));
  out.push(`\n[learn] ${lcErr.length ? `${lcErr.length} lesson problem(s)` : 'clean'}`);
  lcErr.forEach((l) => out.push('  BLOCK ' + l.trim().replace(/^✗\s*/, '')));
  blocking += lcErr.length;
}

if (audit) {
  out.push(`\nAUDIT ${blocking ? 'FINDINGS' : 'CLEAN'} (${blocking} blocking). tsc covers the whole app; eslint + patterns cover only the audited paths.`);
} else {
  out.push(`\nGATE ${blocking ? 'FAIL' : 'PASS'} (${blocking} blocking). Patterns are hints: the agent confirms each one.`);
}
console.log(out.join('\n'));
process.exit(blocking ? 1 : 0);
