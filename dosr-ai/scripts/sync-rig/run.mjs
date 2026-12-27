// node scripts/sync-rig/run.mjs [--seeds 20] [--from 1] [--jobs 3] [--only fuzz]     See README.md.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (name, or) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? or : process.argv[i + 1];
};
const here = dirname(fileURLToPath(import.meta.url));
const seeds = Number(arg('seeds', 20)), from = Number(arg('from', 1)), jobs = Number(arg('jobs', 3)), only = arg('only', '');

// Two packages the app doesn't use, kept out of its package.json (and so out of every build).
const deps = join(tmpdir(), 'dosr-sync-rig');
if (!existsSync(join(deps, 'node_modules', 'react-test-renderer')) || !existsSync(join(deps, 'node_modules', '@electric-sql'))) {
  mkdirSync(deps, { recursive: true });
  console.log(`First run: installing the test packages in ${deps}`);
  const npm = spawnSync('npm install --no-audit --no-fund --no-save react-test-renderer@19.1.0 @electric-sql/pglite@0.6.4', { cwd: deps, shell: true, stdio: 'inherit' });
  if (npm.status) process.exit(1);
}

const all = [];
const add = (file, seed) => (!only || only === file) && all.push({ file, seed });
for (const f of ['migration', 'lane-alone', 'lanes']) add(f, 0); // these set their own times
for (const f of ['phones', 'storage', 'onboarding', 'lost-answers', 'checkins']) for (let s = 0; s < Math.min(seeds, 10); s++) add(f, s ? from + s - 1 : 0);
for (let s = 0; s < seeds; s++) add('fuzz', from + s);

let bad = 0, done = 0;
const total = all.length;
const one = ({ file, seed }) =>
  new Promise((next) => {
    const p = spawn(process.execPath, [join(here, `${file}.js`)], { env: { ...process.env, SEED: String(seed), NODE_PATH: join(deps, 'node_modules') } });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    const cap = setTimeout(() => p.kill(), 180_000);
    p.on('close', (code) => {
      clearTimeout(cap);
      done += 1;
      if (code) {
        bad += 1;
        console.log(`\nFAIL ${file} seed ${seed}${code === null ? ' (no answer in 3 minutes)' : ''}`);
        const told = out.split('\n').filter((l) => /^(FAIL|THROWN|UNCAUGHT|steps:)|failed/.test(l));
        console.log(told.length ? told.join('\n') : out.slice(-1500));
      } else if (done % 20 === 0) console.log(`${done} of ${total}`);
      next();
    });
  });
await Promise.all(Array.from({ length: jobs }, async () => { while (all.length) await one(all.shift()); }));
console.log(`\n${total - bad} of ${total} runs clean${bad ? `, ${bad} FAILED` : ''} (seeds ${from} to ${from + seeds - 1})`);
process.exit(bad ? 1 : 0);
