// The free-trial reminder (3-step paywall, Fernando 11-05). Step 2 of the
// paywall promises one notification two days before billing; this is the code
// that keeps that promise. Scheduled from the trial's own end date (RevenueCat
// `expirationDate` on the Pro entitlement while `periodType` is TRIAL), and
// cancelled the moment it no longer applies: they cancelled (willRenew false),
// the trial converted, or Pro went away.
import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { ENTITLEMENT_ID, useRevenueCat } from './RevenueCatContext';
import { PREFIX } from './notifyBudget';
import { ANDROID_CHANNEL_ID, ensureAndroidChannel, hasNotificationPermission, requestNotificationPermission } from './notifications';

export const TRIAL_REMINDER_ID = `${PREFIX.trial}end`;
export const TRIAL_REMINDER_TITLE = 'Your Pro trial ends in 2 days';
export const trialReminderBody = (chargeDay: string) =>
  `Keep Pro, or cancel in Settings by ${chargeDay}. Nothing is charged until then.`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 9:00 AM local, two days before the trial ends. Null when that's already past. */
export function trialReminderTime(trialEnd: Date, now = new Date()): Date | null {
  const at = new Date(trialEnd);
  at.setDate(at.getDate() - 2);
  at.setHours(9, 0, 0, 0);
  // A trial ending early in the morning: 9 AM two days before can still be > 48 h out; fine.
  if (at.getTime() <= now.getTime() + 60_000) return null;
  return at;
}

export async function scheduleTrialReminder(trialEnd: Date): Promise<boolean> {
  try {
    const at = trialReminderTime(trialEnd);
    await cancelTrialReminder();
    if (!at) return false;
    // We promised this reminder, so this is the moment to ask (once) if we can't notify yet.
    if (!(await hasNotificationPermission()) && !(await requestNotificationPermission())) return false;
    await ensureAndroidChannel();
    const chargeDay = `${MONTHS[trialEnd.getMonth()]} ${trialEnd.getDate()}`;
    await Notifications.scheduleNotificationAsync({
      identifier: TRIAL_REMINDER_ID,
      content: { title: TRIAL_REMINDER_TITLE, body: trialReminderBody(chargeDay) },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: ANDROID_CHANNEL_ID },
    });
    return true;
  } catch {
    return false;
  }
}

export async function cancelTrialReminder(): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(TRIAL_REMINDER_ID);
  } catch {
    // fail-soft
  }
}

// ── The watcher ─────────────────────────────────────────────────────────────
// Mounted once at the root. Every time RevenueCat reports the customer, the
// reminder is (re)scheduled or cancelled to match: on a live trial that will
// renew, one notification two days before it ends; anything else, none.

export function TrialReminderWatcher() {
  const { customerInfo } = useRevenueCat();
  const ent = customerInfo?.entitlements.active[ENTITLEMENT_ID];
  const onTrial = !!ent && ent.periodType === 'TRIAL' && ent.willRenew && !!ent.expirationDate;
  const end = onTrial ? ent!.expirationDate : null;
  const known = !!customerInfo;
  useEffect(() => {
    if (!known) return; // not known yet: leave whatever is scheduled alone
    if (end) void scheduleTrialReminder(new Date(end));
    else void cancelTrialReminder();
  }, [known, end]);
  return null;
}
