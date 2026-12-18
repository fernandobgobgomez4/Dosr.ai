// Activation rules (D7, his C119, 12-17): run with `npx sucrase-node lib/activation.check.ts`.
import { dueActivations, dayGap, installAtOf, madeDay } from './activationRules';
let failed = 0;
const ok = (name: string, cond: boolean, got: unknown = '') => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${name} ${cond ? '' : `(got ${got})`}`); if (!cond) failed++; };
const at = (day: string, hh = 9) => new Date(`${day}T${String(hh).padStart(2, '0')}:00:00`).getTime();
const H = 3_600_000;
const install = at('2026-12-17', 20); // 8 pm install
const run = (logDays: string[], nowDay: string, reminderAt: number | null = null, fired = {}) =>
  dueActivations({ installAt: install, logDays, reminderAt, now: at(nowDay, 12), fired });

ok('dayGap across a month end', dayGap('2026-12-30', '2027-01-02') === 3, dayGap('2026-12-30', '2027-01-02'));
ok('one day only: nothing', run(['2026-12-17'], '2026-12-17').length === 0);
ok('same day twice: not two days', !run(['2026-12-17', '2026-12-17'], '2026-12-17').includes('activated_two_day'));
ok('day 0 + day 2: two_day', run(['2026-12-17', '2026-12-19'], '2026-12-19').includes('activated_two_day'));
ok('day 0 + day 3: not two_day (outside 3 days)', !run(['2026-12-17', '2026-12-20'], '2026-12-20').includes('activated_two_day'));
ok('two_day not sent twice', !run(['2026-12-17', '2026-12-18'], '2026-12-18', null, { activated_two_day: true }).includes('activated_two_day'));
ok('logs before install day ignored', !run(['2026-12-10', '2026-12-17'], '2026-12-17').includes('activated_two_day'));
ok('3 of first 7 days: 3of7', run(['2026-12-17', '2026-12-20', '2026-12-23'], '2026-12-23').includes('activated_3of7'));
ok('3rd day on day 7: not 3of7', !run(['2026-12-17', '2026-12-20', '2026-12-24'], '2026-12-24').includes('activated_3of7'));
ok('window long closed (old account): nothing', run(['2026-12-17', '2026-12-18', '2026-12-19'], '2027-01-20').length === 0);
ok('late open, 1 day of grace: still sent', run(['2026-12-17', '2026-12-18'], '2026-12-20').includes('activated_two_day'));
ok('setup: log + reminder within 24h', run(['2026-12-17'], '2026-12-17', install + 2 * H).includes('activated_setup'));
ok('setup: next-morning log inside 24h counts', run(['2026-12-18'], '2026-12-18', install + H).includes('activated_setup'));
ok('setup: reminder after 24h does not', !run(['2026-12-17'], '2026-12-18', install + 25 * H).includes('activated_setup'));
ok('setup: no log, no setup', !run([], '2026-12-17', install + H).includes('activated_setup'));
ok('setup: first log 2 days later does not', !run(['2026-12-19'], '2026-12-19', install + H).includes('activated_setup'));
ok('install ignores log dates: min of account, onboarding, first seen', installAtOf(install + 5 * H, install, NaN) === install);
ok('install with no account date: first seen', installAtOf(install, NaN, NaN) === install);
ok('a back-dated dose counts on the day it was made', madeDay(at('2026-12-18', 10), '2026-12-11') === '2026-12-18');
ok('a log with no stamp in its id uses its date', madeDay('abc', '2026-12-18') === '2026-12-18');
ok('setup: reminder 13h after an 8 pm install counts', run(['2026-12-18'], '2026-12-18', install + 13 * H).includes('activated_setup'));
if (failed) { console.log(`\n${failed} failed`); process.exit(1); } else console.log('\nall activation checks pass');
