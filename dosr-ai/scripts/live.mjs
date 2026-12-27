#!/usr/bin/env node
// What is actually live? Read-only: it looks, it never ships or edits anything.
//   node scripts/live.mjs                 the whole picture
//   node scripts/live.mjs <branch|commit> how far that one change has got
//   node scripts/live.mjs docs            what the agent docs get wrong (exit 1 if anything is out of date)
// Every line comes from git, EAS or the public store pages. Anything it can't reach says "not checked", never a guess.
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(APP, '..');
const TRUNK = 'origin/integration';
const IOS_ID = '6789022725';
const ANDROID_ID = 'com.dosrai.app';

const run = (cmd, args, cwd = REPO, timeout = 60_000) =>
  new Promise((res) => execFile(cmd, args, { cwd, timeout, maxBuffer: 32e6, windowsHide: true }, (e, out) => res(e ? null : out.trim())));
const git = (...a) => run('git', a);

// `npx eas-cli` hangs on this PC, so use the copy npx already downloaded.
function easBin() {
  const base = join(process.env.LOCALAPPDATA || '', 'npm-cache', '_npx');
  if (!existsSync(base)) return null;
  return readdirSync(base).map((d) => join(base, d, 'node_modules', 'eas-cli', 'bin', 'run'))
    .filter(existsSync).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0] ?? null;
}
// EAS reads the app config, which needs node_modules; a bare worktree borrows the main checkout.
const easHome = (async () => {
  if (existsSync(join(APP, 'node_modules', 'expo'))) return APP;
  const all = ((await git('worktree', 'list', '--porcelain')) ?? '').split('\n').filter((l) => l.startsWith('worktree ')).map((l) => join(l.slice(9), 'dosr-ai'));
  return all.find((d) => existsSync(join(d, 'node_modules', 'expo'))) ?? APP;
})();
async function eas(...args) {
  const bin = easBin();
  const out = bin && (await run(process.execPath, [bin, ...args, '--json', '--non-interactive'], await easHome));
  try { return JSON.parse(out); } catch { return null; }
}
const page = async (url) => {
  try { const r = await fetch(url, { signal: AbortSignal.timeout(15_000) }); return r.ok ? await r.text() : null; } catch { return null; }
};

async function stores() {
  const [ios, play] = await Promise.all([
    page(`https://itunes.apple.com/lookup?id=${IOS_ID}&country=us&t=${Date.now()}`),
    page(`https://play.google.com/store/apps/details?id=${ANDROID_ID}&hl=en&gl=US`),
  ]);
  let a = null;
  try { const r = JSON.parse(ios).results[0]; a = { version: r.version, date: r.currentVersionReleaseDate.slice(0, 10) }; } catch { /* not checked */ }
  const v = play?.match(/\[\[\["(\d+\.\d+(?:\.\d+)?)"\]\]/)?.[1];
  return { ios: a, android: v ? { version: v } : null };
}

const newest = (list) => [...(list ?? [])].sort((a, b) => String(b.completedAt).localeCompare(String(a.completedAt)));
async function builds(platform) {
  const l = await eas('build:list', '--platform', platform, '--status', 'finished', '--build-profile', 'production', '--limit', '30');
  return l && newest(l).map((b) => ({
    version: b.appVersion, build: b.appBuildVersion, commit: b.gitCommitHash, date: b.completedAt?.slice(0, 10),
    runtime: b.runtime?.version ?? b.runtimeVersion ?? null,
  }));
}
async function otas() {
  const l = await eas('update:list', '--branch', 'production', '--limit', '15');
  if (!l) return null;
  return Promise.all((l.currentPage ?? []).slice(0, 8).map(async (u) => {
    const d = (await eas('update:view', u.group))?.[0];
    return { group: u.group.slice(0, 8), platforms: u.platforms, runtime: u.runtimeVersion, commit: d?.gitCommitHash ?? null, date: d?.createdAt?.slice(0, 10) ?? '?', message: u.message.replace(/^"|" \(.*$/g, '') };
  }));
}
const reaches = (o, p) => o.platforms.includes(p) && !!o.commit;
const has = async (commit, inside) => !!inside && (await git('merge-base', '--is-ancestor', commit, inside)) !== null;

/** The build people download today: the newest finished build of the version the store shows. */
const liveBuild = (list, store) => (store && list?.find((b) => b.version === store.version)) || null;

const NAMES = { ios: 'iPhone', android: 'Android' };
async function facts() {
  await git('fetch', '-q', 'origin');
  const [store, ios, android, ota] = await Promise.all([stores(), builds('ios'), builds('android'), otas()]);
  return { store, list: { ios, android }, ota };
}
/** Everything a phone on the live store version can be running: that build, plus the newest update made for it. */
function onPhones(f, p) {
  const build = liveBuild(f.list[p], f.store[p]);
  const update = build && f.ota?.find((o) => reaches(o, p) && o.runtime === build.runtime);
  return { build, update, commit: update?.commit ?? build?.commit ?? null };
}

async function overview() {
  const f = await facts();
  const head = await git('log', '-1', '--format=%h %ad %s', '--date=short', TRUNK);
  console.log(`Trunk (integration): ${head ?? 'not checked'}\n`);
  for (const p of ['ios', 'android']) {
    const s = f.store[p], { build, update, commit } = onPhones(f, p), top = f.list[p]?.[0];
    console.log(NAMES[p]);
    console.log(`  Live in the store:  ${s ? s.version + (s.date ? ` (since ${s.date})` : '') : 'not checked'}${build ? `, build ${build.build} from ${build.commit.slice(0, 8)}` : ''}`);
    console.log(`  Update on top:      ${!f.ota ? 'not checked' : update ? `${update.date} "${update.message}"` : build ? 'none in the last 8' : 'not checked'}`);
    console.log(`  Newest store build: ${top ? `${top.version} build ${top.build} from ${top.commit.slice(0, 8)} (${top.date})` : 'not checked'}`);
    if (top && s && top.version !== s.version) console.log(`  ${top.version} is not in the store yet. In review or not sent? Not checked: only App Store Connect / Play Console know.`);
    if (commit) {
      const n = await git('rev-list', '--count', '--no-merges', `${commit}..${TRUNK}`, '--', 'dosr-ai');
      console.log(`  Built, not on phones: ${n ?? '?'} app changes in integration`);
      for (const l of ((await git('log', '--merges', '--first-parent', '-12', '--format=    %ad %s', '--date=short', `${commit}..${TRUNK}`)) || '').split('\n').filter(Boolean)) console.log(`    ${l.trim().slice(0, 126)}`);
    }
    console.log('');
  }
  const open = ((await git('for-each-ref', '--sort=-committerdate', '--count=40', '--no-merged', TRUNK, '--format=%(committerdate:short) %(refname:short)', 'refs/remotes/origin')) || '').split('\n').filter(Boolean);
  const since = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
  const recent = open.filter((l) => l.slice(0, 10) >= since);
  console.log(`Branches not merged, last 14 days (${recent.length}):`);
  recent.forEach((l) => console.log('  ' + l));
}

async function one(ref) {
  await git('fetch', '-q', 'origin');
  const commit = (await git('rev-parse', '--verify', '-q', `origin/${ref}^{commit}`)) ?? (await git('rev-parse', '--verify', '-q', `${ref}^{commit}`));
  if (!commit) { console.log(`No branch or commit called ${ref}.`); process.exitCode = 2; return; }
  const f = await facts();
  console.log(`${ref} = ${await git('log', '-1', '--format=%h %ad %s', '--date=short', commit)}`);
  console.log(`  Pushed:  ${(await git('branch', '-r', '--contains', commit)) ? 'yes' : 'NO, only on this PC'}`);
  console.log(`  Merged into integration: ${(await has(commit, TRUNK)) ? 'yes' : 'NO'}`);
  for (const p of ['ios', 'android']) {
    const { build, commit: live } = onPhones(f, p);
    let first = null;
    for (const b of [...(f.list[p] ?? [])].reverse()) if (await has(commit, b.commit)) { first = b; break; }
    console.log(`  ${NAMES[p]}: ${first ? `in store build ${first.version} (${first.build})` : f.list[p] ? 'in no store build' : 'builds not checked'}; ${!build ? 'on phones: not checked' : (await has(commit, live)) ? 'LIVE on phones' : 'not on phones'}`);
  }
  console.log('  (A squash merge makes a new commit, so check the merge commit if a branch looks unmerged.)');
}

/* ---------- docs ---------- */
const DOCS = ['CLAUDE.md', 'docs/workflow.md', 'docs/roadmap.md', 'docs/open-bugs.md', 'docs/engineering-conventions.md', 'docs/fingerprint-and-runtimes.md'];
/** Pure, so live.check.mjs can test it. real = { ios, android, prices: string[] } ; missing values are skipped, never guessed. */
export function staleClaims(text, real, today = new Date()) {
  const out = [];
  text.split('\n').forEach((line, i) => {
    const say = (why) => out.push({ line: i + 1, why, text: line.trim().slice(0, 110) });
    if (/\bwas\b|\bold\b|superseded|retired|used to/i.test(line) && !/live/i.test(line)) return; // history is allowed to be old
    for (const m of line.matchAll(/(\d+\.\d+(?:\.\d+)?)\*{0,2} live\b/g)) {
      const want = /android|play/i.test(line) ? [real.android] : /\bios\b|iphone/i.test(line) ? [real.ios] : [real.ios, real.android];
      if (want.every(Boolean) && !want.includes(m[1])) say(`says ${m[1]} is live; the store has ${[...new Set(want)].join(' / ')}`);
    }
    if (real.prices?.length) for (const m of line.matchAll(/\$(\d+\.\d\d) ?\/ ?(mo|month|yr|year)/g)) if (!real.prices.includes(m[1])) say(`says $${m[1]}; the live prices are ${real.prices.map((p) => '$' + p).join(' and ')} (US)`);
    if (/trunk (is|=|branch:?) *[*`]*(main|master)\b/i.test(line)) say('the trunk is integration');
    const d = line.match(/last updated \**(\d{4}-\d\d-\d\d)/i);
    if (d && (today - new Date(d[1])) / 864e5 > 21) say(`last updated ${d[1]}, ${Math.floor((today - new Date(d[1])) / 864e5)} days ago`);
  });
  return out;
}
async function docs() {
  const [s, site] = await Promise.all([stores(), page('https://dosrai.com/llms.txt')]);
  const prices = [...(site ?? '').matchAll(/\$(\d+\.\d\d)\/(?:mo|month|yr|year)/g)].map((m) => m[1]);
  const real = { ios: s.ios?.version, android: s.android?.version, prices };
  console.log(`Checked against: App Store ${real.ios ?? 'not checked'}, Google Play ${real.android ?? 'not checked'}, US prices on dosrai.com ${prices.join(' / ') || 'not checked'}\n`);
  let n = 0;
  for (const f of DOCS.filter((f) => existsSync(join(REPO, f)))) {
    for (const c of staleClaims(readFileSync(join(REPO, f), 'utf8'), real)) { n++; console.log(`${f}:${c.line}  ${c.why}\n    ${c.text}`); }
  }
  console.log(n ? `\n${n} out of date.` : 'Nothing out of date in what it can check (live versions, prices, trunk name, last-updated age).');
  if (!real.ios || !real.android || !prices.length) { console.log('Some facts could not be reached, so this is not a full pass.'); process.exitCode = 2; }
  if (n) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const arg = process.argv[2];
  await (arg === 'docs' ? docs() : arg ? one(arg) : overview());
}
