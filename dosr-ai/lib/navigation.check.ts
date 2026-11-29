// goTab's branch choice on mocked navigation states (sweep 11-29 #1). Run: npx sucrase-node lib/navigation.check.ts
// Run by scripts/gate.mjs. Not shipped (no screen imports it).
// Shapes follow expo-router 6.0.24: the container state wraps the app's root Stack in '__root'.
import { appRootState, tabMove, topIsTabs } from './navState';

let fails = 0;
const ok = (cond: boolean, msg: string) => { if (!cond) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };

const tabs = { name: '(tabs)', state: { index: 1, routes: [{ name: 'index' }, { name: 'library' }] } };
const more = { name: 'more', state: { index: 0, routes: [{ name: 'food' }] } };
const lesson = { name: 'learn/[id]' };
const stack = (...routes: { name: string; state?: never | object }[]) => ({ index: routes.length - 1, routes }) as never;
const wrapped = (s: object) => ({ index: 0, routes: [{ name: '__root', state: s }] }) as never;

// With the __root wrapper (what getRootState() really returns)
ok(tabMove(wrapped(stack(tabs))) === 'navigate', '__root > [(tabs)]: on a tab → navigate (a TabRouter POP_TO would do nothing)');
ok(tabMove(wrapped(stack(tabs, more))) === 'dismissTo', '__root > [(tabs), more]: on a tool → dismissTo');
ok(tabMove(wrapped(stack(tabs, lesson))) === 'dismissTo', '__root > [(tabs), learn/[id]]: on a lesson → dismissTo');
ok(tabMove(wrapped(stack(tabs, more, lesson))) === 'dismissTo', '__root > [(tabs), more, learn/[id]] → dismissTo');
ok(tabMove(wrapped(stack({ name: 'sign-in' }))) === 'dismissTo', '__root > [sign-in] → dismissTo (falls back to a replace, no tabs below)');
ok(appRootState(wrapped(stack(tabs, more)))?.routes.length === 2, 'appRootState steps past __root');
ok(topIsTabs(wrapped(stack(tabs))) && !topIsTabs(wrapped(stack(tabs, more))), 'exitToSignIn: pops only when a tool is on top');

// Without the wrapper (a future expo-router, or a bare stack state)
ok(tabMove(stack(tabs)) === 'navigate', '[(tabs)] → navigate');
ok(tabMove(stack(tabs, more)) === 'dismissTo', '[(tabs), more] → dismissTo');

// The root Stack's state can be partial (no index) right after mount: top = last route
ok(tabMove(wrapped({ routes: [tabs] })) === 'navigate', 'partial state, only (tabs) → navigate');
ok(tabMove(wrapped({ routes: [tabs, more] })) === 'dismissTo', 'partial state, tool on top → dismissTo');

// Not ready yet (no container state, or __root without a child state): treat as on the tabs
ok(tabMove(undefined) === 'navigate' && tabMove({ index: 0, routes: [{ name: '__root' }] } as never) === 'navigate', 'not mounted → navigate');

if (fails) { console.log(`\n${fails} failed`); process.exit(1); }
console.log('\nall passed');
