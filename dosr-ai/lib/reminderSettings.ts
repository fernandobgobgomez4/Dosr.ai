// Reminder settings, per account (C9 #3). They used to be device-level keys (`dosr_reminderEnabled`
// etc.), so after a sign-out the phone kept re-planning "Today's check-in" for nobody, and a second
// account on the same phone inherited the first one's time, anchor and Discreet setting. Now each
// lives under `<key>:<userId>` (lib/localUserId scopedKey); signed out reads the `_none` bucket,
// which is off.
//
// The old flat keys are claimed once, by whichever account is signed in when this build first
// runs (ReminderRearm calls useClaimFlatReminderKeys), then removed, so no later account can claim
// them too. Same idea as lib/dataMigration.ts, but a move rather than a copy: these are settings,
// not logs, and a leftover flat key would be read by nobody.
import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { STORAGE_PREFIX, revive, updatePersistentValue, usePersistentState } from './storage';
import { scopedKey } from './localUserId';
import { PREFIX, clearExtrasLedger } from './notifyBudget';

export const REMINDER_DEFAULTS = {
  reminderEnabled: false as boolean,
  reminderTime: '09:00' as string,
  reminderDiscreet: false as boolean,
  /** "Tie it to" left the app 12-26: nothing sets or reads it now, what people saved stays. */
  reminderAnchor: null as string | null,
  bpReminder: false as boolean,
};
export type ReminderKey = keyof typeof REMINDER_DEFAULTS;

/**
 * One reminder setting for the signed-in account. The caller reads useLocalUserId() once and passes
 * it in (one auth listener per component, not one per setting). `hydrated` also waits for the id.
 */
export function useReminderSetting<K extends ReminderKey>(
  key: K,
  userId: string,
  idReady = true,
): [(typeof REMINDER_DEFAULTS)[K], Dispatch<SetStateAction<(typeof REMINDER_DEFAULTS)[K]>>, boolean] {
  const [value, setValue, hydrated] = usePersistentState<(typeof REMINDER_DEFAULTS)[K]>(
    scopedKey(key, userId),
    REMINDER_DEFAULTS[key],
  );
  return [value, setValue, hydrated && idReady];
}

/** One-time move of the old device-level keys into the signed-in account's own. */
export function useClaimFlatReminderKeys(userId: string, hydrated: boolean) {
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current || !hydrated || !userId) return;
    ran.current = true;
    (async () => {
      try {
        for (const key of Object.keys(REMINDER_DEFAULTS) as ReminderKey[]) {
          const flat = STORAGE_PREFIX + key;
          const raw = await AsyncStorage.getItem(flat);
          if (raw == null) continue;
          // The account's own key wins if it already exists (it was set on this build).
          const own = await AsyncStorage.getItem(STORAGE_PREFIX + scopedKey(key, userId));
          if (own == null) {
            let value: unknown;
            try {
              value = revive(JSON.parse(raw));
            } catch {
              value = undefined;
            }
            if (value !== undefined) {
              // On disk first, awaited, so an app kill between here and the removeItem below can't
              // lose the setting (the cache write alone is coalesced, 400 ms later).
              await AsyncStorage.setItem(STORAGE_PREFIX + scopedKey(key, userId), raw);
              // Then through the shared cache, so every mounted reader updates now.
              updatePersistentValue(scopedKey(key, userId), () => value, REMINDER_DEFAULTS[key]);
            }
          }
          await AsyncStorage.removeItem(flat);
        }
      } catch {
        // Best effort: on failure the flat keys stay and the next launch tries again.
        ran.current = false;
      }
    })();
  }, [hydrated, userId]);
}

/**
 * Sign-out and delete account: nothing this phone has scheduled may keep firing for an account
 * that is gone. Cancels every scheduled local notification except the trial-ending notice, clears the extras ledger, and makes
 * sure the signed-out bucket's reminders are off. The account's own settings stay with the account
 * (they come back when it signs in again; delete account wipes them with the rest of its keys).
 * Fail-soft: never blocks the sign-out.
 */
export async function stopNotificationsForSignOut() {
  for (const key of ['reminderEnabled', 'bpReminder'] as const) {
    updatePersistentValue(scopedKey(key, ''), () => false, false);
  }
  try {
    // Everything except the trial-ending notice: billing goes on after a sign-out (and a
    // delete), so that one is about their money and stays.
    const all = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      all
        .filter((n) => !n.identifier.startsWith(PREFIX.trial))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => undefined)),
    );
  } catch {
    // nothing scheduled, or the module is unavailable
  }
  await clearExtrasLedger();
}

// What to say when the phone has notifications off for the app (D9, 12-09). "Settings" alone
// read as a loop from inside the app's own Settings, so it names the phone's and the path.
// Linking.openSettings() lands on DOSR-AI's own page in the phone's Settings on both platforms.
export const NOTIFICATIONS_OFF = {
  title: 'Turn on notifications first',
  body:
    Platform.OS === 'android'
      ? "Your phone has notifications off for DOSR-AI. Tap Open phone settings, then Notifications, and turn them on, then come back and flip this on."
      : "Your phone has notifications off for DOSR-AI. Tap Open phone settings, then Notifications, and switch on Allow Notifications, then come back and flip this on.",
  button: 'Open phone settings',
} as const;
