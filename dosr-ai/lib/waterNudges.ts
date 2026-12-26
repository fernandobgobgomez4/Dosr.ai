// Water nudges — local notifications for the rest of the waking day, only at the times
// you'd be behind pace if you drank nothing more. Every log re-plans them, so
// drinking enough quietly cancels the ones that no longer apply.
//
// Local notifications can't check your intake when they fire, which is why the
// plan is rebuilt on every change instead. Nothing is scheduled past bedtime or
// inside quiet hours (plan.quietFrom → quietTo, wrapping midnight); the next
// time the app opens, the next day's plan is made.
//
// Every id starts with WATER_ID_PREFIX so the dose reminder's cancel
// (lib/notifications.ts → cancelDailyReminder) leaves these alone, and these
// never touch the dose reminders.
import * as Notifications from 'expo-notifications';
import { ensureAndroidChannel, hasNotificationPermission, ANDROID_CHANNEL_ID } from './notifications';
import { PREFIX, WATER_NUDGES_PER_DAY, scheduleExtra, spread } from './notifyBudget';
import { localDateStr } from './dates';
import { DEFAULT_QUIET_FROM, DEFAULT_QUIET_TO, expectedBy, fmt, hours, wakingDay, type WaterPlan } from './water';

export const WATER_ID_PREFIX = PREFIX.water;
const MIN_BEHIND_OZ = 8; // under a cup behind isn't worth a buzz

export async function cancelWaterNudges() {
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      all
        .filter((n) => n.identifier.startsWith(WATER_ID_PREFIX))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
  } catch {
    // fail-soft
  }
}

/** True inside the plan's quiet hours (a window that may wrap midnight). */
export function isQuiet(at: Date, plan: Pick<WaterPlan, 'quietFrom' | 'quietTo'>) {
  const from = hours(plan.quietFrom, DEFAULT_QUIET_FROM);
  const to = hours(plan.quietTo, DEFAULT_QUIET_TO);
  const h = at.getHours() + at.getMinutes() / 60;
  if (from === to) return false;
  return from < to ? h >= from && h < to : h >= from || h < to;
}

/** The smallest button they drink in, as Home's Jack card counts it, and its own name ("cup"). */
export function waterStep(plan: WaterPlan): { oz: number; name: string } {
  const b = (plan.buttons ?? []).filter((x) => x.oz > 0).sort((x, y) => x.oz - y.oz)[0];
  return b ? { oz: b.oz, name: (b.label || 'glass').toLowerCase() } : { oz: 8, name: 'glass' };
}

/** "One away": the next interval slot that's awake and out of quiet hours, not gated on pace. */
export function oneAwaySlot(plan: WaterPlan, now = new Date()): Date | null {
  const everyMin = Math.max(5, plan.nudgeEveryMin || 90);
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  const end = day.getTime() + wakingDay(plan, now).end * 3_600_000;
  for (let t = now.getTime() + everyMin * 60_000; t <= end; t += everyMin * 60_000) {
    if (!isQuiet(new Date(t), plan)) return new Date(t);
  }
  return null;
}

/** The times later today a nudge would fire, and how far behind you'd be at each. */
export function planNudges(totalOz: number, goalOz: number, plan: WaterPlan, now = new Date()) {
  const everyMin = Math.max(5, plan.nudgeEveryMin || 90);
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  const end = new Date(day.getTime() + wakingDay(plan, now).end * 3_600_000);
  const out: { at: Date; behindOz: number }[] = [];
  for (let t = now.getTime() + everyMin * 60_000; t <= end.getTime(); t += everyMin * 60_000) {
    const at = new Date(t);
    if (isQuiet(at, plan)) continue;
    const behindOz = expectedBy(at, goalOz, plan) - totalOz;
    if (behindOz >= MIN_BEHIND_OZ) out.push({ at, behindOz });
  }
  // The daily budget (lib/notifyBudget.ts): a few well-spaced nudges, never one every interval.
  return spread(out, WATER_NUDGES_PER_DAY);
}

// Each reschedule takes a number; an older one still awaiting stops once a newer one has started,
// so two quick logs can't leave the first one's stale "behind" nudges scheduled.
let generation = 0;

// Rotating wording (11-09): the same sentence four times a day is the one that gets switched off.
const WATER_LINES = [
  (behind: string) => `You're about ${behind} behind today's pace.`,
  (behind: string) => `About ${behind} to catch up on. A glass now gets you back on pace.`,
  (behind: string) => `${behind} behind for today. Grab a glass when you can.`,
];
const waterLine = (behind: string, i: number) => WATER_LINES[i % WATER_LINES.length](behind);

export async function rescheduleWaterNudges({
  totalOz,
  goalOz,
  plan,
  paused = false,
  paced = true,
}: {
  totalOz: number;
  goalOz: number;
  plan: WaterPlan;
  /** Gym Mode is running: nothing until it ends (D37). */
  paused?: boolean;
  /** False on their first day of water: the nudge still comes, but never says behind (E2). */
  paced?: boolean;
}) {
  const mine = ++generation;
  await cancelWaterNudges();
  if (!plan.nudge || totalOz >= goalOz || paused) return;
  if (!(await hasNotificationPermission()) || mine !== generation) return;
  try {
    await ensureAndroidChannel();
    // "One away" (D37, his 11-09 spec): one glass (or bottle) from the goal flips the Jack on
    // Home, so say exactly that, once, the first time they'd be that far behind pace.
    const step = waterStep(plan);
    const left = goalOz - totalOz;
    const oneAway = left > 0 && left <= step.oz;
    const oneSlot = oneAway ? oneAwaySlot(plan) : null;
    const slots = oneAway ? (oneSlot ? [{ at: oneSlot, behindOz: left }] : []) : planNudges(totalOz, goalOz, plan);
    for (const [i, s] of slots.entries()) {
      if (mine !== generation) return;
      // Shares the day's budget of extras with the streak saver and restock (lib/notifyBudget.ts).
      const day = localDateStr(s.at);
      await scheduleExtra(day, {
        identifier: `${WATER_ID_PREFIX}${day}-${i}`,
        content: oneAway
          ? { title: `Your Jack is one ${step.name} from flipping`, body: 'One more and the card turns.' }
          : { title: 'Water', body: paced ? waterLine(fmt(s.behindOz, plan.units), i) : 'Time for a glass.' },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: s.at, channelId: ANDROID_CHANNEL_ID },
      });
    }
  } catch {
    // fail-soft
  }
}
