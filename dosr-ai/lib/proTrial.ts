// The reverse trial (D20, his C3): every account gets Pro free for 7 days from the moment it was
// created. No payment, no store trial, nothing to cancel. When it ends the account drops to free and
// nothing is deleted. RevenueCat purchases always win.
//
// One rule, two copies that must agree: the server decides in supabase/functions/_shared/entitlements.ts
// (proTrialEndsAt) from auth.users.created_at; the app reads the same created_at from its session.
// Accounts older than 7 days on the day this ships get no window (the simple, safe choice).
export const PRO_TRIAL_DAYS = 7;
const DAY = 86_400_000;

export type ProTrial = { endsAt: number; daysLeft: number };

/** The trial still running for an account created at `createdAt`, or null. */
export function proTrial(createdAt: string | null | undefined, now = Date.now()): ProTrial | null {
  const t = createdAt ? Date.parse(createdAt) : NaN;
  if (!Number.isFinite(t)) return null;
  const endsAt = t + PRO_TRIAL_DAYS * DAY;
  if (now >= endsAt || now < t - DAY) return null; // a clock set far back doesn't stretch it
  return { endsAt, daysLeft: Math.max(1, Math.ceil((endsAt - now) / DAY)) };
}

/** "Thursday": the weekday the trial ends, in the phone's language. */
export function trialEndDay(t: ProTrial): string {
  try {
    return new Date(t.endsAt).toLocaleDateString(undefined, { weekday: 'long' });
  } catch {
    return 'soon';
  }
}
