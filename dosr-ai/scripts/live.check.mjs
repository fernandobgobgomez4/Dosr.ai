// node scripts/live.check.mjs: the docs check catches what really went wrong on 12-27, and leaves true lines alone.
import assert from 'node:assert/strict';
import { running, staleClaims } from './live.mjs';

const real = { ios: '1.1.1', android: '1.1.0', prices: ['49.99', '12.99'] };
const day = new Date('2026-12-27');
const n = (t, r = real) => staleClaims(t, r, day).length;

assert.equal(n('| iOS | **1.0.6 live** (build 34)'), 1);
assert.equal(n('| iOS | **1.1.1 live**'), 0);
assert.equal(n('| Android | **1.1.1 live**'), 1, 'the iPhone version is not true for Android');
assert.equal(n('| Android | **1.1.0 live**'), 0);
assert.equal(n('pricing $9.99/mo, $79.99/yr'), 2);
assert.equal(n('pricing $12.99/mo, $49.99/yr (US)'), 0);
assert.equal(n('The price was $9.99/mo until December'), 0, 'history may be old');
assert.equal(n('Trunk is `main`'), 1);
assert.equal(n('Trunk is **`integration`**'), 0);
assert.equal(n('_Last updated **2026-11-26**'), 1);
assert.equal(n('_Last updated **2026-12-20**'), 0);
assert.equal(n('**1.0.6 live** $9.99/mo', { ios: undefined, android: undefined, prices: [] }), 0, 'nothing to check against: say nothing, never guess');
for (const t of ['**1.0.2 is live on both stores**', 'iOS live: 1.0.6', 'live version is 1.0.6', '1.0.6 (live)', '$9.99 per month', '$9.99 a month', "The $9.99/mo price is what new users pay, unlike the old one"]) assert.equal(n(t), 1, t);
assert.equal(n('## Pricing (history)\n$9.99/mo\n## Now\n$9.99/mo'), 1, 'only the section marked history may be old');

const build = { commit: 'B', started: '2026-12-27T02:55' };
const up = { commit: 'U', created: '2026-12-27T04:00', message: 'fix' };
const got = (...a) => { const { commit, sure } = running(...a); return [commit, sure]; };
assert.deepEqual(got(build, [up], up), ['U', true]);
assert.deepEqual(got(build, [up], { ...up, created: '2026-12-27T02:52' }), ['B', true], 'an update older than the build does not reach it');
assert.deepEqual(got(build, [up], { ...up, commit: null, rollback: true }), ['B', true], 'a rollback puts phones back on the build');
assert.deepEqual(got(build, [], undefined), ['B', true]);
const full = Array(30).fill(up);
assert.deepEqual(got(build, full, undefined, '2026-12-01'), ['B', true], 'the list reaches back past the build');
assert.deepEqual(got(build, full, undefined, '2026-12-28'), ['B', false], 'the list is full and stops short of the build');
assert.deepEqual(got(build, null, undefined), ['B', false], 'updates unreachable: not sure');
assert.deepEqual(got(build, [up], { ...up, commit: null }), ['B', false], 'update found but not readable: not sure');
assert.deepEqual(got(null, [up], undefined), [null, false]);
console.log('live.check: all good');
