// useStreak — the one place the streak is read from app data, so Home, Profile
// and the coach can never disagree. The rule itself lives in streak.ts
// (computeStreak): any log keeps a day alive, an overdue scheduled dose breaks it.
// A finished Learn lesson is a log too (F1, his 12-05 pick): it keeps its day alive, and since
// days are counted once, two lessons in a day still count once. No separate lesson streak.
// A progress photo or a weekly check-in is a log too (E27, 12-10): it keeps its day alive, the day it's dated.
import { useCallback, useMemo } from 'react';
import { useWaterCount, useLiftSessions, useFoodLogs, useDoses, useStack, useBodyLogs } from './AppDataContext';
import { localDateStr } from './dates';
import { useToday } from './useToday';
import { useLessonReadDates } from './learn/progress';
import { useCheckIns } from './progress/checkins';
import { computeStreak, computeStreakDetail, type Dose, type StreakDetail, type StreakExtras } from './streak';
import { photoAddedDay } from './lifts';

export function useStreak(): { streak: number; detail: StreakDetail; streakWith: (dose: Dose) => number } {
  const { doses, siteLogs } = useDoses();
  const { protocols } = useStack();
  const { weights, symptomEntries, progressPhotos } = useBodyLogs();
  const { nutritionLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
  const { water, waterDate } = useWaterCount();
  // A new day re-reads the streak even when no data changed (Home audit 11-21 #1).
  const today = useToday();
  const lessonDays = useLessonReadDates();
  const { checkins } = useCheckIns();

  const extras = useMemo<StreakExtras>(
    () => ({
      protocols,
      activity: [
        ...(nutritionLogs || []).map((l) => l.date),
        ...(liftSessions || []).map((l) => l.date),
        ...(weights || []).map((l) => l.date),
        ...(symptomEntries || []).map((l) => l.date),
        ...(siteLogs || []).map((l) => l.date),
        // Water keeps only today's count, so it can only keep today alive.
        ...(water > 0 && waterDate === localDateStr() ? [waterDate] : []),
        ...lessonDays,
        ...(progressPhotos || []).map(photoAddedDay), // the day it was ADDED (C25), not the day in the photo
        ...(checkins || []).map((c) => c.date),
      ],
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- today re-runs it on a new day
    [protocols, nutritionLogs, liftSessions, weights, symptomEntries, siteLogs, water, waterDate, lessonDays, progressPhotos, checkins, today],
  );

  const detail = useMemo(() => computeStreakDetail(doses || [], extras), [doses, extras]);
  const streak = detail.streak;
  // The streak as it will be once this dose is saved (for milestone checks).
  const streakWith = useCallback((dose: Dose) => computeStreak([...(doses || []), dose], extras), [doses, extras]);
  return { streak, detail, streakWith };
}
