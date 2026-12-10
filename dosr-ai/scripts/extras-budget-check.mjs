// Simulation check for the "2 extras a day" budget (lib/notifyBudget.ts, C9 #4). A fake phone (its
// scheduled list, what it has delivered, a clock) runs the real scheduleExtra. Water is logged 5
// times in one day; each log re-plans the water nudges the way lib/waterNudges.ts does (cancel the
// pending water-*, schedule 2 ahead), the clock moves on so earlier nudges fire, and the 20:00
// streak saver asks for its slot at the end. The day must never reach more than 2 extras.
// Run: node scripts/extras-budget-check.mjs (Node 22.6+ strips the .ts types; no install).
// Exits 1 on failure.
import { registerHooks } from 'node:module';

const phone = { now: 0, pending: new Map(), delivered: [], store: new Map() };
globalThis.__phone = phone;

const MOCKS = {
  'expo-notifications': `
    const p = globalThis.__phone;
    export const SchedulableTriggerInputTypes = { DATE: 'date' };
    export async function getAllScheduledNotificationsAsync() { return [...p.pending.values()]; }
    export async function scheduleNotificationAsync(r) { p.pending.set(r.identifier, { identifier: r.identifier, at: r.trigger.date.getTime() }); return r.identifier; }
    export async function cancelScheduledNotificationAsync(id) { p.pending.delete(id); }
    export async function cancelAllScheduledNotificationsAsync() { p.pending.clear(); }
  `,
  '@react-native-async-storage/async-storage': `
    const s = globalThis.__phone.store;
    export default {
      async getItem(k) { return s.has(k) ? s.get(k) : null; },
      async setItem(k, v) { s.set(k, v); },
      async removeItem(k) { s.delete(k); },
    };
  `,
};

registerHooks({
  resolve(spec, ctx, next) {
    if (MOCKS[spec]) return { url: `mock:${spec}`, shortCircuit: true };
    if (spec.startsWith('.') && !/\.[cm]?[jt]s$/.test(spec)) {
      try {
        return next(`${spec}.ts`, ctx);
      } catch {
        /* fall through */
      }
    }
    return next(spec, ctx);
  },
  load(url, ctx, next) {
    if (url.startsWith('mock:')) return { format: 'module', source: MOCKS[url.slice(5)], shortCircuit: true };
    return next(url, ctx);
  },
});

const realNow = Date.now;
Date.now = () => phone.now;
const { scheduleExtra, EXTRAS_PER_DAY } = await import('../lib/notifyBudget.ts');

const DAY = '2026-11-27';
const at = (h, m = 0) => new Date(2026, 10, 27, h, m).getTime();
const fmt = (ms) => new Date(ms).toTimeString().slice(0, 5);
const localKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// The phone fires everything whose time has come.
function advanceTo(ms) {
  phone.now = ms;
  for (const [id, n] of [...phone.pending]) {
    if (n.at <= ms) {
      phone.pending.delete(id);
      phone.delivered.push({ id, at: n.at });
    }
  }
}
const extrasToday = () =>
  phone.delivered.filter((d) => d.id.includes(DAY)).length + [...phone.pending.keys()].filter((id) => id.includes(DAY)).length;

async function logWater(n) {
  // lib/waterNudges.ts: cancel the pending water nudges, then plan 2 ahead.
  for (const id of [...phone.pending.keys()]) if (id.startsWith('water-')) phone.pending.delete(id);
  const slots = [phone.now + 60 * 60_000, phone.now + 3 * 60 * 60_000];
  const got = [];
  for (const [i, ms] of slots.entries()) {
    const ok = await scheduleExtra(DAY, {
      identifier: `water-${DAY}-${i}`,
      content: { title: 'Water', body: 'behind' },
      trigger: { type: 'date', date: new Date(ms) },
    });
    got.push(`${fmt(ms)} ${ok ? 'scheduled' : 'refused'}`);
  }
  console.log(`log ${n} at ${fmt(phone.now)}: ${got.join(', ')} -> extras today ${extrasToday()}`);
}

let failed = false;
advanceTo(at(8));
for (let n = 1; n <= 5; n++) {
  await logWater(n);
  if (extrasToday() > EXTRAS_PER_DAY) failed = true;
  advanceTo(phone.now + 2.5 * 60 * 60_000); // earlier nudges fire meanwhile
}
const streakOk = await scheduleExtra(DAY, {
  identifier: `streak-${DAY}`,
  content: { title: 'Your streak', body: 'one log' },
  trigger: { type: 'date', date: new Date(at(20)) },
});
console.log(`streak saver for 20:00: ${streakOk ? 'scheduled' : 'refused'}`);
advanceTo(at(23, 59));
const total = extrasToday();
console.log(`delivered on ${DAY}: ${phone.delivered.map((d) => `${d.id} @ ${fmt(d.at)}`).join(', ') || 'none'}`);
console.log(`total extras on ${DAY}: ${total} (budget ${EXTRAS_PER_DAY})`);
if (total > EXTRAS_PER_DAY) failed = true;

// Queue #61: a lifter with water nudges on. The reminder they asked for (the real planReminders,
// naming the King) is scheduled the way scheduleReminderPlan does, outside the budget; water and the
// streak saver go through scheduleExtra. The day still gets at most 1 asked reminder + 2 extras.
const { planReminders, cardPlanFrom } = await import('../lib/reminderPlan.ts');
const { defaultPlan } = await import('../lib/gymPlan.ts');
const DAY2 = '2026-11-30'; // a Monday
const at2 = (h, m = 0) => new Date(2026, 10, 30, h, m).getTime();
phone.pending.clear();
phone.delivered = [];
advanceTo(at2(7));
const lifter = cardPlanFrom({
  focus: ['lift'],
  openedAt: new Date(2026, 10, 29, 9).toISOString(),
  gymPlan: { ...defaultPlan(), split: 'fb', days: [true, false, true, false, true, false, false], daysChosen: true, updatedAt: new Date(1).toISOString() },
  has: { lift: true, food: false, water: true },
  doneToday: { lift: false, food: false, water: false },
  lessons: [],
  heldPaths: [],
});
const asked = planReminders([], [], { hour: 18, minute: 30, discreet: false, cards: lifter, now: new Date(phone.now) });
for (const r of asked) phone.pending.set(r.id, { identifier: r.id, at: r.at.getTime() });
const askedToday = asked.filter((r) => localKey(r.at) === DAY2);
console.log(`lifter's reminder on ${DAY2}: ${askedToday.map((r) => `${r.title} / ${r.body} @ ${fmt(r.at.getTime())}`).join('; ') || 'none'}`);
if (askedToday.length !== 1 || askedToday[0].card !== 'lift') failed = true;
const perDay = new Map();
for (const r of asked) perDay.set(localKey(r.at), (perDay.get(localKey(r.at)) ?? 0) + 1);
if ([...perDay.values()].some((n) => n > 1)) {
  console.log('FAIL: more than one asked reminder on a day');
  failed = true;
}
for (let n = 1; n <= 3; n++) {
  for (const id of [...phone.pending.keys()]) if (id.startsWith('water-')) phone.pending.delete(id);
  for (const [i, ms] of [phone.now + 60 * 60_000, phone.now + 3 * 60 * 60_000].entries()) {
    await scheduleExtra(DAY2, { identifier: `water-${DAY2}-${i}`, content: { title: 'Water', body: 'behind' }, trigger: { type: 'date', date: new Date(ms) } });
  }
  advanceTo(phone.now + 3 * 60 * 60_000);
}
await scheduleExtra(DAY2, { identifier: `streak-${DAY2}`, content: { title: 'Your streak', body: 'one log' }, trigger: { type: 'date', date: new Date(at2(20)) } });
advanceTo(at2(23, 59));
const extras2 = phone.delivered.filter((d) => d.id.includes(DAY2) && !d.id.startsWith('dose-')).length;
console.log(`lifter + water nudges on ${DAY2}: ${extras2} extras (budget ${EXTRAS_PER_DAY}), ${askedToday.length} asked reminder`);
if (extras2 > EXTRAS_PER_DAY) failed = true;

// D37 never stacked: a 19:30 water nudge is pending; the 19:00 Royal nudge outranks it and takes the
// hour, so water gives up its slot. A second water nudge inside the hour is refused.
const DAY3 = '2026-12-02';
const at3 = (h, m = 0) => new Date(2026, 11, 2, h, m).getTime();
phone.pending.clear();
phone.delivered = [];
advanceTo(at3(12));
const ex = (id, ms) => scheduleExtra(DAY3, { identifier: id, content: { title: 't', body: 'b' }, trigger: { type: 'date', date: new Date(ms) } });
const w1 = await ex(`water-${DAY3}-0`, at3(19, 30));
const r1 = await ex(`royal-${DAY3}`, at3(19));
const w2 = await ex(`water-${DAY3}-1`, at3(19, 45));
const gapOk = w1 && r1 && !w2 && phone.pending.has(`royal-${DAY3}`) && !phone.pending.has(`water-${DAY3}-0`);
console.log(`never stacked on ${DAY3}: water 19:30 ${w1 ? 'in' : 'refused'}, Royal 19:00 ${r1 ? 'in (water bumped)' : 'refused'}, water 19:45 ${w2 ? 'in' : 'refused'} -> ${gapOk ? 'ok' : 'FAIL'}`);
if (!gapOk) failed = true;

// A weaker extra that already fired doesn't cost a stronger one its slot: water fired at 19:30,
// the app reopens at 19:45 and the 20:00 streak saver still goes in.
advanceTo(at3(19, 30));
phone.pending.clear();
const DAY4 = '2026-12-03';
const at4 = (h, m = 0) => new Date(2026, 11, 3, h, m).getTime();
phone.delivered = [];
advanceTo(at4(12));
const ex4 = (id, ms) => scheduleExtra(DAY4, { identifier: id, content: { title: 't', body: 'b' }, trigger: { type: 'date', date: new Date(ms) } });
await ex4(`water-${DAY4}-0`, at4(19, 30));
advanceTo(at4(19, 45));
const s4 = await ex4(`streak-${DAY4}`, at4(20));
const w4 = await ex4(`water-${DAY4}-1`, at4(20, 15));
console.log(`fired water 19:30, then streak 20:00 ${s4 ? 'in' : 'refused'}, water 20:15 ${w4 ? 'in' : 'refused'} -> ${s4 && !w4 ? 'ok' : 'FAIL'}`);
if (!s4 || w4) failed = true;

// Two vials running out the same day: both restocks (10:00) go out; the gap is across features only.
const DAY5 = '2026-12-04';
const at5 = (h, m = 0) => new Date(2026, 11, 4, h, m).getTime();
phone.pending.clear();
phone.delivered = [];
advanceTo(at5(8));
const ex5 = (id, ms) => scheduleExtra(DAY5, { identifier: id, content: { title: 't', body: 'b' }, trigger: { type: 'date', date: new Date(ms) } });
const v1 = await ex5(`vial-${DAY5}-bpc`, at5(10));
const v2 = await ex5(`vial-${DAY5}-tb`, at5(10));
console.log(`two restocks at 10:00 on ${DAY5}: ${v1 ? 'in' : 'refused'}, ${v2 ? 'in' : 'refused'} -> ${v1 && v2 ? 'ok' : 'FAIL'}`);
if (!v1 || !v2) failed = true;

Date.now = realNow;
console.log(failed ? 'FAIL: the day went over budget' : 'PASS');
process.exit(failed ? 1 : 0);
