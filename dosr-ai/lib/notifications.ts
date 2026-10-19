// Daily reminder — a thin wrapper around expo-notifications for a SINGLE local
// "time to log your doses" reminder at a user-picked time.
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
import { NO_STACK_COPY, type PlannedReminder } from './reminderPlan';

// Neutral, emoji-free copy kept as top-level constants so it's trivial to tweak.
export const REMINDER_TITLE = 'DOSR-AI';
export const REMINDER_BODY = 'Time to log your doses.';

// Android notification channel id (required on Android; ignored on iOS).
const ANDROID_CHANNEL_ID = 'daily-reminder';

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
    const req = await Notifications.requestPermissionsAsync();
    return req.granted;
  } catch {
    return false;
  }
}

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
 * Replace every scheduled reminder with a planned set (lib/reminderPlan.ts):
 * one-shot reminders, each worded for its own day. With no plan (no stacks
 * yet) it falls back to one repeating daily check-in. Cancel-then-schedule, so
 * reminders never stack. Returns true on success (fail-soft).
 */
export async function scheduleReminderPlan(
  plan: PlannedReminder[],
  fallback: { hour: number; minute: number },
): Promise<boolean> {
  try {
    await cancelDailyReminder();
    await ensureAndroidChannel();
    if (!plan.length) {
      await Notifications.scheduleNotificationAsync({
        content: { title: NO_STACK_COPY.title, body: NO_STACK_COPY.body },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: fallback.hour,
          minute: fallback.minute,
          channelId: ANDROID_CHANNEL_ID,
        },
      });
      return true;
    }
    for (const r of plan) {
      await Notifications.scheduleNotificationAsync({
        identifier: r.id,
        content: { title: r.title, subtitle: r.subtitle, body: r.body },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: r.at,
          channelId: ANDROID_CHANNEL_ID,
        },
      });
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Schedule the single daily reminder at the given local time. Cancel-then-
 * schedule so reminders never stack into duplicates. Returns true on success,
 * false on failure (fail-soft).
 */
export async function scheduleDailyReminder(
  hour: number,
  minute: number,
): Promise<boolean> {
  try {
    await cancelDailyReminder(); // clear any prior reminder so we never stack
    await ensureAndroidChannel(); // Android: channel must exist before scheduling
    await Notifications.scheduleNotificationAsync({
      content: { title: REMINDER_TITLE, body: REMINDER_BODY },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
        channelId: ANDROID_CHANNEL_ID, // binds to our channel on Android; ignored on iOS
      },
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Cancel the daily reminder.
 *
 * Uses cancelAll because the reminders (the planned set, or the no-stack daily
 * check-in) are the app's only scheduled notifications. This is SAFE ONLY while
 * that holds (verified: no other scheduleNotificationAsync callers). If a
 * second notification feature is ever added, switch this to cancel a tracked
 * notification id instead, or cancel-all here will clobber the other feature's
 * notifications. cancel-all (vs an in-memory id) is deliberate: a scheduled
 * notification survives app restarts but an in-memory id would not, so id-only
 * tracking could fail to cancel after a restart and let reminders stack.
 */
export async function cancelDailyReminder(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // Fail-soft — nothing to do if cancellation fails.
  }
}
