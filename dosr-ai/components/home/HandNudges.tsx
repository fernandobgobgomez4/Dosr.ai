// The evening Royal-at-risk nudge (D37, his 11-09 spec): one card from a Royal hand, one line at
// 7 PM — "3 of 4 face-up. Flip the Queen to seal the day." Renders nothing.
//
// Local notifications can't look at the Hand when they fire, so this re-plans on every change the
// way StreakGuard does: the Hand moves (a log, a flip, a new day), today's nudge is cancelled and,
// if exactly one live card is still face-down, planned again. Sealing the day cancels it and never
// sends anything of its own. Rules it keeps:
//   - it's an extra: inside the day's budget and the hour gap (lib/notifyBudget.ts scheduleExtra);
//   - only for people who turned reminders on (like the streak saver), never asks for permission;
//   - out of quiet hours; never while Gym Mode runs (ending the workout re-plans);
//   - never stacked with the reminder they asked for: not within an hour of their reminder time or
//     its follow-up an hour later, and not while a snoozed reminder is waiting;
//   - never on a day already sealed (a meal added after the Royal doesn't un-seal it);
//   - a goal-0 card (a rest-day Ace or King) neither counts nor blocks, as on the Hand's banner.
import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { EXTRA_GAP_MS, PREFIX, ROYAL_NUDGE_HOUR, isQuietHour, scheduleExtra } from '../../lib/notifyBudget';
import { ANDROID_CHANNEL_ID, SNOOZE_MIN, ensureAndroidChannel, hasNotificationPermission } from '../../lib/notifications';
import { useReminderSetting } from '../../lib/reminderSettings';
import { useLocalUserId } from '../../lib/localUserId';
import { localDateStr } from '../../lib/dates';
import type { HandKey, HandPart } from './TodayHand';

const ROYAL_HOUR = ROYAL_NUDGE_HOUR;
const FOLLOW_UP_MS = 60 * 60_000; // lib/reminderPlan.ts FOLLOW_UP_MIN

// One plan at a time, start to finish (cancel, then maybe schedule): a stale plan that started first
// can't land its schedule after a newer plan's cancel.
let chain: Promise<unknown> = Promise.resolve();
const CARD_NAME: Record<HandKey, string> = { dose: 'Ace', lift: 'King', food: 'Queen', water: 'Jack' };

async function cancelRoyalNudges() {
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(all.filter((n) => n.identifier.startsWith(PREFIX.royal)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  } catch {
    // fail-soft
  }
}

/** "up|total|missing" when exactly one live card of three or more is face-down; '' otherwise. */
export function royalAtRisk(parts: Pick<HandPart, 'key' | 'n' | 'goal' | 'done'>[]): string {
  const live = parts.filter((p) => p.goal > 0);
  const down = live.filter((p) => !(p.done ?? p.n >= p.goal));
  if (live.length < 3 || down.length !== 1) return '';
  return `${live.length - 1}|${live.length}|${down[0].key}`;
}

export function HandNudges({ parts, gymLive, sealed }: { parts: HandPart[]; gymLive: boolean; sealed: boolean }) {
  const { userId, hydrated: userHydrated } = useLocalUserId();
  const [enabled, , enabledHydrated] = useReminderSetting('reminderEnabled', userId, userHydrated);
  const [reminderTime, , timeHydrated] = useReminderSetting('reminderTime', userId, userHydrated);
  const want = royalAtRisk(parts);
  const today = localDateStr();

  useEffect(() => {
    if (!enabledHydrated || !timeHydrated) return;
    let live = true;
    const plan = async () => {
      if (!live) return; // a newer plan is queued behind this one
      await cancelRoyalNudges();
      if (!enabled || !want || sealed || gymLive || !(await hasNotificationPermission())) return;
      const at = new Date();
      at.setHours(ROYAL_HOUR, 0, 0, 0);
      if (at.getTime() <= Date.now() + 60_000 || isQuietHour(at)) return;
      const [h, m] = (reminderTime || '09:00').split(':').map(Number);
      const asked = new Date(at);
      asked.setHours(h || 0, m || 0, 0, 0);
      const near = (t: number) => Math.abs(t - at.getTime()) < EXTRA_GAP_MS;
      if (near(asked.getTime()) || near(asked.getTime() + FOLLOW_UP_MS)) return;
      // A snoozed reminder fires within SNOOZE_MIN of now: it can only crowd 19:00 if now is that close.
      // (Snoozing later cancels a Royal it would land next to: lib/notifications.ts snoozeReminder.)
      if (Math.abs(Date.now() - at.getTime()) < EXTRA_GAP_MS + SNOOZE_MIN * 60_000) {
        try {
          const all = await Notifications.getAllScheduledNotificationsAsync();
          if (all.some((n) => n.identifier === PREFIX.snooze)) return;
        } catch {
          return;
        }
      }
      const [up, total, key] = want.split('|');
      try {
        await ensureAndroidChannel();
        if (!live) return;
        await scheduleExtra(today, {
          identifier: `${PREFIX.royal}${today}`,
          content: { title: `${up} of ${total} face-up`, body: `Flip the ${CARD_NAME[key as HandKey]} to seal the day.` },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: ANDROID_CHANNEL_ID },
        });
      } catch {
        // fail-soft
      }
    };
    const p = chain.then(plan, plan);
    chain = p.catch(() => undefined);
    return () => {
      live = false;
    };
  }, [enabledHydrated, timeHydrated, enabled, reminderTime, want, sealed, gymLive, today]);

  return null;
}
