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

// Neutral, emoji-free copy kept as top-level constants so it's trivial to tweak.
export const REMINDER_TITLE = 'DOSR-AI';
export const REMINDER_BODY = 'Time to log your doses.';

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
      identifier: 'dose-snooze',
      content: { title: REMINDER_TITLE, body: REMINDER_BODY, categoryIdentifier: DOSE_CATEGORY },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: ANDROID_CHANNEL_ID },
    });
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
    await ensureDoseCategory();
    await Notifications.scheduleNotificationAsync({
      content: { title: REMINDER_TITLE, body: REMINDER_BODY, categoryIdentifier: DOSE_CATEGORY },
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
 * Cancels every scheduled notification EXCEPT the water nudges (ids starting
 * `water-`, lib/waterNudges.ts), which the water screen plans on its own. Read
 * from the OS's scheduled list rather than an in-memory id on purpose: a
 * scheduled notification survives app restarts but an in-memory id would not,
 * so id-only tracking could fail to cancel after a restart and let reminders
 * stack. A new notification feature gets its own id prefix and is skipped here.
 */
export async function cancelDailyReminder(): Promise<void> {
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      all
        .filter((n) => !n.identifier.startsWith('water-') && !n.identifier.startsWith('vial-'))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
  } catch {
    // Fail-soft — nothing to do if cancellation fails.
  }
}
