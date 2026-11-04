// useStreak — the one place the streak is read from app data, so Home, Profile
// and the coach can never disagree. The rule itself lives in streak.ts
// (computeStreak): any log keeps a day alive, an overdue scheduled dose breaks it.
import { useCallback, useMemo } from 'react';
import { useAppData } from './AppDataContext';
import { localDateStr } from './dates';
import { computeStreak, computeStreakDetail, type Dose, type StreakDetail, type StreakExtras } from './streak';

export function useStreak(): { streak: number; detail: StreakDetail; streakWith: (dose: Dose) => number } {
  const { doses, protocols, nutritionLogs, liftSessions, weights, symptomEntries, siteLogs, water, waterDate } =
    useAppData();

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
      ],
    }),
    [protocols, nutritionLogs, liftSessions, weights, symptomEntries, siteLogs, water, waterDate],
  );

  const detail = useMemo(() => computeStreakDetail(doses || [], extras), [doses, extras]);
  const streak = detail.streak;
  // The streak as it will be once this dose is saved (for milestone checks).
  const streakWith = useCallback((dose: Dose) => computeStreak([...(doses || []), dose], extras), [doses, extras]);
  return { streak, detail, streakWith };
}
