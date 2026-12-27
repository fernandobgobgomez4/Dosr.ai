// node scripts/live.check.mjs: the docs check catches what really went wrong on 12-27, and leaves true lines alone.
import assert from 'node:assert/strict';
import { staleClaims } from './live.mjs';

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
console.log('live.check: all good');
