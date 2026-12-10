// History's hook (E27 step 2): AppData + today's water folded into days by lib/history.ts.
// Every log type in one read: doses, lifts, cardio, food, water. The screen's layout comes after
// Fernando's pick in the E27 lab; this is the data underneath either layout.
import { useCallback, useMemo } from 'react';
import { useLiftSessions, useFoodLogs, useDoses, useGymSetup, usePrefs, useFoodSetup } from './AppDataContext';
import { useWater } from './water';
import { FOOD_DB } from './foods';
import { LIFT_EXERCISES } from './lifts';
import { historyDays, withTodayWater } from './history';

export function useHistory() {
  const { doses } = useDoses();
  const { customExercises } = useGymSetup();
  const { unitSystem } = usePrefs();
  const { nutritionCustomFoods } = useFoodSetup();
  const { nutritionLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
  const w = useWater();
  const byId = useMemo(() => new Map([...FOOD_DB, ...nutritionCustomFoods].map((f) => [f.id, f])), [nutritionCustomFoods]);
  const findFood = useCallback((id: string) => byId.get(id), [byId]);
  // Two steps: every log once, then today's sips on top, so logging water copies one day, not all of them.
  const base = useMemo(
    () => historyDays({ doses, liftSessions, nutritionLogs, findFood, waterHistory: w.history }),
    [doses, liftSessions, nutritionLogs, findFood, w.history],
  );
  const days = useMemo(
    () => withTodayWater(base, { date: w.today, entries: w.entries, totalOz: w.totalOz }),
    [base, w.today, w.entries, w.totalOz],
  );
  const exerciseName = useMemo(() => {
    const m = new Map([...LIFT_EXERCISES, ...customExercises].map((e) => [e.id, e.l]));
    return (id: string) => m.get(id) ?? id;
  }, [customExercises]);
  return { days, exerciseName, imperial: unitSystem === 'imperial', waterUnits: w.plan.units, waterGoalFor: w.goalFor };
}
