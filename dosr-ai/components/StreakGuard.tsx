// Streak guard (walkthrough #06, 11-05). Two things a streak app owes its users:
//   1. A warning before a streak ends. With dose reminders on, one 8 PM nudge on
//      any day nothing is logged yet. Local notifications can't check "did they
//      log today?" when they fire, so the next three evenings are scheduled
//      ahead and re-planned on every launch and every log: logging today cancels
//      today's. Honest copy: "ends at midnight" only when no freeze is left.
//   2. Credit when a freeze saves it: a quiet toast the next time they open the
//      app, once per freeze.
// Only after they've turned reminders on (ReminderAsk / Settings); never asks for
// permission itself.
import { useEffect, useMemo, useState } from 'react';
import * as Notifications from 'expo-notifications';
import { useWaterCount, useLiftSessions, useFoodLogs, useDoses, useBodyLogs, usePrefs } from '../lib/AppDataContext';
import { useCheckIns } from '../lib/progress/checkins';
import { useStreak } from '../lib/useStreak';
import { useLessonReadDates } from '../lib/learn/progress';
import { localDateStr, parseLocalDate } from '../lib/dates';
import { usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { PREFIX, isQuietHour, scheduleExtra } from '../lib/notifyBudget';
import { ANDROID_CHANNEL_ID, ensureAndroidChannel, hasNotificationPermission } from '../lib/notifications';
import { useCelebrate } from './Celebration';
import { useReminderSetting } from '../lib/reminderSettings';
import { photoAddedDay } from '../lib/lifts';

const NUDGE_HOUR = 20;
const AHEAD_DAYS = 3;
const SETTLE_MS = 4000;

async function cancelStreakNudges() {
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      all.filter((n) => n.identifier.startsWith(PREFIX.streak)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
  } catch {
    // fail-soft
  }
}

export function StreakGuard() {
  const { doses, siteLogs } = useDoses();
  const { weights, symptomEntries, progressPhotos } = useBodyLogs();
  const { hydrated } = usePrefs();
  const { checkins } = useCheckIns();
  const { nutritionLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
  const { water, waterDate } = useWaterCount();
  const { streak, detail } = useStreak();
  const { userId, hydrated: userHydrated } = useLocalUserId();
  const [enabled, , enabledHydrated] = useReminderSetting('reminderEnabled', userId, userHydrated);
  const celebrate = useCelebrate();
  const [freezeSeen, setFreezeSeen, freezeSeenHydrated] = usePersistentState<string>(scopedKey('freezeSeen', userId), '');

  const today = localDateStr();
  const lessonDays = useLessonReadDates(); // a finished lesson keeps the day too (F1, 12-05)
  // Anything that keeps the streak (the same sources lib/useStreak.ts counts).
  const loggedToday = useMemo(() => {
    const days = [
      ...(doses || []).map((d) => d.date),
      ...(nutritionLogs || []).map((l) => l.date),
      ...(liftSessions || []).map((l) => l.date),
      ...(weights || []).map((l) => l.date),
      ...(symptomEntries || []).map((l) => l.date),
      ...(siteLogs || []).map((l) => l.date),
      ...(progressPhotos || []).map(photoAddedDay), // a photo (the day it was added, C25) or check-in keeps the day too
      ...(checkins || []).map((c) => c.date),
    ];
    return days.some((d) => (d || '').slice(0, 10) === today) || (water > 0 && waterDate === today) || lessonDays.includes(today);
  }, [doses, nutritionLogs, liftSessions, weights, symptomEntries, siteLogs, progressPhotos, checkins, water, waterDate, lessonDays, today]);

  // 1. The evening nudges.
  useEffect(() => {
    if (!hydrated || !enabledHydrated) return;
    let live = true;
    void (async () => {
      await cancelStreakNudges();
      if (!live || !enabled || streak < 1 || !(await hasNotificationPermission())) return;
      await ensureAndroidChannel();
      const now = new Date();
      for (let d = 0; d < AHEAD_DAYS; d++) {
        if (d === 0 && loggedToday) continue;
        const at = new Date(now);
        at.setDate(at.getDate() + d);
        at.setHours(NUDGE_HOUR, 0, 0, 0);
        if (at.getTime() <= now.getTime() + 60_000 || isQuietHour(at)) continue;
        // Day 2 (queue #61): a one-day streak gets its own line, since "keep your 1-day streak" reads odd.
        const body =
          d === 0 && streak === 1
            ? 'Day 1 is in. One log today makes it two.'
            : d === 0
            ? detail.freezes > 0
              ? `Keep your ${streak}-day streak going. One log does it.`
              : `Your ${streak}-day streak ends at midnight. One log keeps it.`
            : 'Keep your streak going. One log does it.';
        try {
          // Counts toward the day's 2 extras (lib/notifyBudget.ts).
          await scheduleExtra(localDateStr(at), {
            identifier: `${PREFIX.streak}${localDateStr(at)}`,
            content: { title: 'Your streak', body },
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: ANDROID_CHANNEL_ID },
          });
        } catch {
          // fail-soft
        }
      }
    })();
    return () => {
      live = false;
    };
  }, [hydrated, enabledHydrated, enabled, streak, detail.freezes, loggedToday]);

  // 2. A freeze saved it: say so once, a beat after launch.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSettled(true), SETTLE_MS);
    return () => clearTimeout(t);
  }, []);
  const lastFrozen = detail.frozen[detail.frozen.length - 1] ?? '';
  useEffect(() => {
    if (!settled || !userHydrated || !freezeSeenHydrated || !lastFrozen || lastFrozen <= freezeSeen) return;
    setFreezeSeen(lastFrozen);
    // Only fresh news (the last two days), not an old freeze found on a reinstall.
    const ageDays = Math.round((parseLocalDate(today).getTime() - parseLocalDate(lastFrozen).getTime()) / 86_400_000);
    if (ageDays > 2) return;
    const day = parseLocalDate(lastFrozen).toLocaleDateString(undefined, { weekday: 'long' });
    celebrate({
      level: 'toast',
      title: 'A freeze saved your streak',
      body: `You missed ${day}, so your ${streak}-day streak used a freeze. ${detail.freezes === 0 ? 'No freezes left.' : `${detail.freezes} left.`}`,
      icon: 'flame',
    });
  }, [settled, userHydrated, freezeSeenHydrated, lastFrozen, freezeSeen, setFreezeSeen, today, streak, detail.freezes, celebrate]);

  return null;
}
