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
import { PREFIX, WATER_NUDGES_PER_DAY, spread } from './notifyBudget';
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

export async function rescheduleWaterNudges({
  totalOz,
  goalOz,
  plan,
}: {
  totalOz: number;
  goalOz: number;
  plan: WaterPlan;
}) {
  const mine = ++generation;
  await cancelWaterNudges();
  if (!plan.nudge || totalOz >= goalOz) return;
  if (!(await hasNotificationPermission()) || mine !== generation) return;
  try {
    await ensureAndroidChannel();
    const slots = planNudges(totalOz, goalOz, plan);
    for (const [i, s] of slots.entries()) {
      if (mine !== generation) return;
      await Notifications.scheduleNotificationAsync({
        identifier: `${WATER_ID_PREFIX}${i}`,
        content: { title: 'Water', body: `You're about ${fmt(s.behindOz, plan.units)} behind today's pace.` },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: s.at, channelId: ANDROID_CHANNEL_ID },
      });
    }
  } catch {
    // fail-soft
  }
}
