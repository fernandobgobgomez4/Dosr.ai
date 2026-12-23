// Kuma's suit vault rules (E35): run with `npx tsx lib/kuma.check.ts`.
import { closetNow, closetOf, earnedNow, EMPTY_CLOSET, openWelcome, OUTFITS, withUnlocks, type Closet } from './kuma';
let failed = 0;
const ok = (name: string, cond: boolean) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}`); if (!cond) failed++; };
const zero = { joined: 0, logs: 0, plan: 0, photos: 0, streak: 0, prs: 0 };

ok('twelve outfits: six earned, six Pro', OUTFITS.length === 12 && OUTFITS.filter((o) => o.rule === 'pro').length === 6);
ok('ids are unique', new Set(OUTFITS.map((o) => o.id)).size === 12);
ok('nothing earned at zero', earnedNow(zero).length === 0);
ok('joining earns Rookie', earnedNow({ ...zero, joined: 1 }).join() === 'rookie');
ok('6 days of flame is not Iron Week, 7 is', !earnedNow({ ...zero, streak: 6 }).includes('iron') && earnedNow({ ...zero, streak: 7 }).includes('iron'));
ok('Pro outfits never open by numbers', !earnedNow({ joined: 1, logs: 99, plan: 1, photos: 9, streak: 99, prs: 9 }).some((id) => ['lab', 'midnight', 'dojo', 'astro', 'nightshift', 'caped'].includes(id)));
ok('every rule met = the six earned', earnedNow({ joined: 1, logs: 1, plan: 1, photos: 1, streak: 7, prs: 1 }).length === 6);
ok('paid opens all twelve', withUnlocks(EMPTY_CLOSET, zero, true).closet.unlocked.length === 12);
const kept = withUnlocks({ unlocked: ['iron', 'lab'], wearing: 'lab' }, zero, false);
ok('earned stays earned (streak broke, subscription ended)', kept.closet.unlocked.join() === 'iron,lab' && kept.fresh.length === 0);
ok('welcome puts Rookie on', openWelcome(EMPTY_CLOSET).wearing === 'rookie');
ok('quiet welcome keeps what he wears', openWelcome({ unlocked: ['field'], wearing: 'field' }, true).wearing === 'field');
const old = closetOf({ unlocked: ['hoodie', 'belt', 'nonsense'], wearing: 'belt' } as unknown as Closet);
ok('E30 ids map to the new ones; unknown dropped', old.unlocked.join() === 'rookie,iron' && old.wearing === 'iron');
const same: Closet = { unlocked: ['rookie'], wearing: null };
ok('a clean closet comes back as the same object', closetOf(same) === same);
ok('a null closet reads as empty', closetOf(null).unlocked.length === 0);
// C33: the free trial borrows the six Pro outfits; they're never stored and come off when it ends.
const lent = closetNow({ unlocked: ['rookie'], wearing: 'rookie' }, true);
ok('trial: all six Pro outfits open', ['lab', 'midnight', 'dojo', 'astro', 'nightshift', 'caped'].every((id) => lent.unlocked.includes(id as never)));
ok('trial over: a borrowed outfit comes off to Rookie', closetNow({ unlocked: ['rookie', 'iron'], wearing: 'lab' }, false).wearing === 'rookie');
ok('trial over before the welcome gift: no outfit', closetNow({ unlocked: [], wearing: 'dojo' }, false).wearing === null);
ok('an earned outfit stays on', closetNow({ unlocked: ['rookie', 'iron'], wearing: 'iron' }, false).wearing === 'iron');
const paidC: Closet = withUnlocks(EMPTY_CLOSET, zero, true).closet;
ok('paid keeps a Pro outfit on with no loan', closetNow({ ...paidC, wearing: 'caped' }, false).wearing === 'caped');
const loading: Closet = { unlocked: ['rookie'], wearing: 'lab' };
ok('entitlements loading: stored closet unchanged', closetNow(loading, false, false) === loading);
console.log(failed ? `\n${failed} failed` : '\nall passed');
if (failed) process.exit(1);
