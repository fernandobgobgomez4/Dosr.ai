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

Date.now = realNow;
console.log(failed ? 'FAIL: the day went over budget' : 'PASS');
process.exit(failed ? 1 : 0);
