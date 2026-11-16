// Notification rules in one place (queue #40, 11-03). Every local notification
// in the app belongs to one feature, and each feature's ids start with its own
// prefix, so cancelling one feature never touches another's:
//
//   dose-        the dose reminder plan (lib/reminderPlan.ts) and its follow-ups
//   dose-snooze  the reminder's Snooze button (kept when the plan re-plans)
//   water-       water nudges (lib/waterNudges.ts)
//   vial-        7-day restock reminders (lib/useVials.ts)
//   bp-          the weekly blood-pressure reminder (Settings, anyone can turn it on)
//
// Quiet hours and the daily budget live here too, so features don't each
// invent their own. The dose reminder itself fires at the time the user picked,
// even inside quiet hours (they chose it); anything extra the app adds (follow-
// ups, nudges) stays out of quiet hours and inside the budget.
import * as Notifications from 'expo-notifications';

// Every notification wears the user's accent (11-10). Android tints the small icon and the app name
// with `color`; iOS always shows the app icon, which already follows the accent (lib/appIcon.ts).
// ThemeContext keeps this in step with the accent; anything scheduled after a change picks it up.
let accentHex = '#34d399';
export const setNotifyAccent = (hex: string) => {
  accentHex = hex;
};
export const notifyAccent = () => accentHex;
export const look = <T extends Notifications.NotificationContentInput>(content: T): T => ({ ...content, color: accentHex });

export const PREFIX = { dose: 'dose-', snooze: 'dose-snooze', water: 'water-', vial: 'vial-', bp: 'bp-', trial: 'trial-', streak: 'streak-', rest: 'rest-' } as const;

/** App-wide quiet hours: 22:00 → 07:00. Water has its own (user-set) window on top. */
export const QUIET_FROM = 22;
export const QUIET_TO = 7;
export const isQuietHour = (at: Date) => {
  const h = at.getHours() + at.getMinutes() / 60;
  return QUIET_FROM < QUIET_TO ? h >= QUIET_FROM && h < QUIET_TO : h >= QUIET_FROM || h < QUIET_TO;
};

/** At most this many water nudges in a day, however far behind pace. */
// 2 (11-09): the whole day only has 2 extras (EXTRAS_PER_DAY below), so pick 2 spread out
// (morning + afternoon) rather than 4 where only the first 2 would get a slot.
export const WATER_NUDGES_PER_DAY = 2;

/** Keep `max` of the given slots, spread across the day instead of bunched at the start. */
export function spread<T>(slots: T[], max: number): T[] {
  if (slots.length <= max) return slots;
  if (max <= 0) return [];
  if (max === 1) return [slots[0]];
  const step = (slots.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => slots[Math.round(i * step)]);
}

// ── The daily budget for extras (11-09, his call: "two extras a day, I
// wouldn't want more than that") ──────────────────────────────────────────
// Extras = anything the app adds on its own: the streak saver, vial restock,
// water nudges. The dose reminder and its follow-up, the weekly BP check and
// the trial-ending notice are never counted (they asked for them, or it's
// about their money). Every extra's id carries its local date (YYYY-MM-DD) so
// the phone's own scheduled list can be counted per day. When a day is full,
// a more useful extra bumps a less useful one: restock > streak > water.
export const EXTRAS_PER_DAY = 2;
const EXTRA_RANK: Record<string, number> = { [PREFIX.vial]: 3, [PREFIX.streak]: 2, [PREFIX.water]: 1 };
const extraPrefix = (id: string) => Object.keys(EXTRA_RANK).find((p) => id.startsWith(p));
const dayOfId = (id: string) => /\d{4}-\d{2}-\d{2}/.exec(id)?.[0] ?? null;

// One at a time: two features planning at once must not both see a free slot.
let queue: Promise<unknown> = Promise.resolve();

/**
 * Schedule an extra if its day has room (or it outranks one already there,
 * which is then cancelled). `day` is the local date it fires (YYYY-MM-DD) and
 * must also appear in `request.identifier`. Returns whether it was scheduled.
 * Fail-soft: any error means it isn't scheduled.
 */
export function scheduleExtra(day: string, request: Notifications.NotificationRequestInput): Promise<boolean> {
  const run = async () => {
    try {
      const id = request.identifier ?? '';
      const mine = extraPrefix(id);
      if (!mine || dayOfId(id) !== day) return false;
      const all = await Notifications.getAllScheduledNotificationsAsync();
      const sameDay = all.filter((n) => n.identifier !== id && extraPrefix(n.identifier) && dayOfId(n.identifier) === day);
      if (sameDay.length >= EXTRAS_PER_DAY) {
        const weakest = [...sameDay].sort((a, b) => EXTRA_RANK[extraPrefix(a.identifier)!] - EXTRA_RANK[extraPrefix(b.identifier)!])[0];
        if (EXTRA_RANK[extraPrefix(weakest.identifier)!] >= EXTRA_RANK[mine]) return false;
        await Notifications.cancelScheduledNotificationAsync(weakest.identifier);
      }
      await Notifications.scheduleNotificationAsync({ ...request, content: look(request.content) });
      return true;
    } catch {
      return false;
    }
  };
  const p = queue.then(run, run);
  queue = p.catch(() => undefined);
  return p;
}
