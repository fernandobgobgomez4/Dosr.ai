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
export const PREFIX = { dose: 'dose-', snooze: 'dose-snooze', water: 'water-', vial: 'vial-', bp: 'bp-', trial: 'trial-', streak: 'streak-' } as const;

/** App-wide quiet hours: 22:00 → 07:00. Water has its own (user-set) window on top. */
export const QUIET_FROM = 22;
export const QUIET_TO = 7;
export const isQuietHour = (at: Date) => {
  const h = at.getHours() + at.getMinutes() / 60;
  return QUIET_FROM < QUIET_TO ? h >= QUIET_FROM && h < QUIET_TO : h >= QUIET_FROM || h < QUIET_TO;
};

/** At most this many water nudges in a day, however far behind pace. */
export const WATER_NUDGES_PER_DAY = 4;

/** Keep `max` of the given slots, spread across the day instead of bunched at the start. */
export function spread<T>(slots: T[], max: number): T[] {
  if (slots.length <= max) return slots;
  if (max <= 0) return [];
  if (max === 1) return [slots[0]];
  const step = (slots.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => slots[Math.round(i * step)]);
}
