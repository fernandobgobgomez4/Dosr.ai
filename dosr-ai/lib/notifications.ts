// Dose reminders — a thin wrapper around expo-notifications. Since 11-03 the
// reminder is a planned set (lib/reminderPlan.ts) that names what's due; the
// rules shared by every notification feature live in lib/notifyBudget.ts.
//
// Design notes:
//   - Local notifications only (no push / no remote / no Anthropic). Nothing
//     leaves the device.
//   - Every function is FAIL-SOFT: it catches its own errors and returns a
//     neutral value (false / void) rather than throwing, so a notifications
//     hiccup can never crash a screen.
//   - The daily trigger uses the typed form required by expo-notifications
//     ~0.32 (SDK 54): { type: SchedulableTriggerInputTypes.DAILY, hour, minute }.
//     There is intentionally no `repeats` flag — the DAILY trigger type repeats
//     by design (the old bare-object `{ hour, minute, repeats: true }` form is
//     not valid in this version).
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { PREFIX, cancelRoyalNear, look } from './notifyBudget';
import { NO_STACK_COPY, type PlannedReminder } from './reminderPlan';

// Neutral, emoji-free copy kept as top-level constants so it's trivial to tweak.
export const REMINDER_TITLE = 'Your Ace is due';
export const REMINDER_BODY = 'Flip it from Home when it\'s done.';

// The reminder's buttons (11-03): "Log it" logs the next dose in one tap, "Snooze" brings the
// reminder back in 30 minutes. Both open the app for a moment: there's no background task module
// in the build, and the app's JS is what knows the dose, the vial and the next site.
export const DOSE_CATEGORY = 'dose-reminder';
export const ACTION_LOG = 'log-it';
export const ACTION_SNOOZE = 'snooze';
export const SNOOZE_MIN = 30;

async function ensureDoseCategory() {
  try {
    await Notifications.setNotificationCategoryAsync(DOSE_CATEGORY, [
      { identifier: ACTION_LOG, buttonTitle: 'Log it', options: { opensAppToForeground: true } },
      { identifier: ACTION_SNOOZE, buttonTitle: `Snooze ${SNOOZE_MIN} min`, options: { opensAppToForeground: true } },
    ]);
  } catch {
    // fail-soft: the reminder still fires, just without buttons
  }
}

/** The reminder again in SNOOZE_MIN minutes. Returns when it will fire. */
export async function snoozeReminder(): Promise<Date | null> {
  try {
    await ensureDoseCategory();
    await ensureAndroidChannel();
    const at = new Date(Date.now() + SNOOZE_MIN * 60_000);
    await Notifications.scheduleNotificationAsync({
      identifier: PREFIX.snooze,
      content: look({ title: REMINDER_TITLE, body: REMINDER_BODY, categoryIdentifier: DOSE_CATEGORY }),
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: ANDROID_CHANNEL_ID },
    });
    await cancelRoyalNear(at); // never stacked with tonight's Royal nudge (D37)
    return at;
  } catch {
    return null;
  }
}

// Android notification channel id (required on Android; ignored on iOS).
export const ANDROID_CHANNEL_ID = 'daily-reminder';

/**
 * Ask for notification permission. Returns true only when granted. Checks the
 * current status first and only shows the OS prompt when it can actually be
 * shown (status undetermined / can ask again) — never re-prompts when already
 * granted or when the OS won't surface a prompt. Fail-soft → false on error.
 */
export async function requestNotificationPermission(): Promise<boolean> {
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true; // already granted — no prompt needed
    if (!current.canAskAgain) return false; // determined & OS won't prompt again
    // Android 13+ shows the prompt only once a channel exists (Expo's docs); it was made only when scheduling.
    await ensureAndroidChannel();
    const req = await Notifications.requestPermissionsAsync();
    return req.granted;
  } catch {
    return false;
  }
}

// The Pro sheet asks for notifications where it promises the trial reminder. A yes there used to
// leave the daily reminder off (queue #61): nothing came back the next day. It notes the yes here,
// and ReminderAsk turns the one reminder on once the sheet closes (never over it).
let paywallGrantAt: number | null = null;
export const notePaywallGrant = () => {
  paywallGrantAt = Date.now();
};
/** The moment the Pro sheet got a yes, once; null when it didn't. */
export const takePaywallGrant = () => {
  const at = paywallGrantAt;
  paywallGrantAt = null;
  return at;
};

/**
 * Non-prompting permission check — returns whether notifications are currently
 * granted WITHOUT ever showing the OS prompt. Use this in launch / background
 * paths (e.g. re-arming a reminder) where prompting the user unbidden would be
 * wrong. Fail-soft → false on error.
 */
export async function hasNotificationPermission(): Promise<boolean> {
  try {
    const current = await Notifications.getPermissionsAsync();
    return current.granted;
  } catch {
    return false;
  }
}

/**
 * Create the Android notification channel. MUST run before scheduling on Android
 * or the notification silently never appears. No-op on iOS. Fail-soft.
 */
export async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
      name: 'Daily Reminders',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  } catch {
    // Fail-soft — scheduling will still be attempted; worst case the OS uses a
    // default channel.
  }
}

/**
 * Replace the scheduled dose reminders with a planned set (lib/reminderPlan.ts):
 * one-shot reminders, each worded for its own day, carrying the Log it / Snooze
 * buttons. With no plan (no stacks yet) it falls back to one repeating daily
 * check-in. Cancel-then-schedule, so reminders never stack. Fail-soft.
 */
export async function scheduleReminderPlan(
  plan: PlannedReminder[],
  fallback: { hour: number; minute: number; copy?: { title: string; body: string } },
): Promise<boolean> {
  try {
    await cancelDailyReminder();
    await ensureAndroidChannel();
    await ensureDoseCategory();
    if (!plan.length) {
      await Notifications.scheduleNotificationAsync({
        identifier: `${PREFIX.dose}daily`,
        content: look({ title: (fallback.copy ?? NO_STACK_COPY).title, body: (fallback.copy ?? NO_STACK_COPY).body }),
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: fallback.hour, minute: fallback.minute, channelId: ANDROID_CHANNEL_ID },
      });
      return true;
    }
    for (const r of plan) {
      await Notifications.scheduleNotificationAsync({
        identifier: r.id,
        // data.compound: the tap opens Log Dose on the dose this reminder named. A card reminder
        // (data.card) plays that card on Home or opens the lesson; Log it / Snooze are dose-only.
        content: r.card
          ? look({ title: r.title, body: r.body, data: { card: r.card, ...(r.lesson ? { lesson: r.lesson } : {}) } })
          : look({ title: r.title, subtitle: r.subtitle, body: r.body, categoryIdentifier: DOSE_CATEGORY, data: r.compound ? { compound: r.compound } : {} }),
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: ANDROID_CHANNEL_ID },
      });
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Cancel the dose reminders (the plan, its follow-ups, and the legacy
 * unprefixed daily reminder older builds scheduled). Other features' ids
 * (lib/notifyBudget.ts PREFIX: water-, vial-) are never touched, and neither is
 * a pending Snooze unless `withSnooze`. Read from the OS's scheduled list rather
 * than an in-memory id on purpose: scheduled notifications survive restarts.
 */
export async function cancelDailyReminder(withSnooze = false): Promise<void> {
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    // PREFIX.royal (E2): the 19:00 Hand nudge is HandNudges' own; this rebuild runs after every dose
    // change and used to wipe it right after it was scheduled.
    const others = [PREFIX.water, PREFIX.vial, PREFIX.bp, PREFIX.trial, PREFIX.streak, PREFIX.rest, PREFIX.royal];
    await Promise.all(
      all
        .filter((n) => !others.some((p) => n.identifier.startsWith(p)))
        .filter((n) => withSnooze || n.identifier !== PREFIX.snooze)
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
  } catch {
    // Fail-soft — nothing to do if cancellation fails.
  }
}

/** The weekly blood-pressure reminder (Sundays at the given time). Anyone can turn it on in Settings. */
export const BP_REMINDER_ID = `${PREFIX.bp}weekly`;
export async function scheduleBpReminder(hour: number, minute: number): Promise<boolean> {
  try {
    await cancelBpReminder();
    await ensureAndroidChannel();
    await Notifications.scheduleNotificationAsync({
      identifier: BP_REMINDER_ID,
      content: look({ title: 'Blood pressure check', body: 'Sit for two minutes, then take your reading. Tap to log it.' }),
      trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: 1, hour, minute, channelId: ANDROID_CHANNEL_ID },
    });
    return true;
  } catch {
    return false;
  }
}
export async function cancelBpReminder(): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(BP_REMINDER_ID);
  } catch {
    // fail-soft
  }
}

/** Drop a pending Snooze (nothing left to remind about). */
export async function cancelSnooze(): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(PREFIX.snooze);
  } catch {
    // fail-soft
  }
}
