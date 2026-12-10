// History's hook (E27 step 2): AppData + today's water folded into days by lib/history.ts.
// Every log type in one read: doses, lifts, cardio, food, water. The screen's layout comes after
// Fernando's pick in the E27 lab; this is the data underneath either layout.
import { useCallback, useMemo } from 'react';
import { useAppData, useLiftSessions, useFoodLogs } from './AppDataContext';
import { useWater } from './water';
import { FOOD_DB } from './foods';
import { LIFT_EXERCISES } from './lifts';
import { historyDays } from './history';

export function useHistory() {
  const { doses, nutritionCustomFoods, customExercises, unitSystem } = useAppData();
  const { nutritionLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
  const w = useWater();
  const byId = useMemo(() => new Map([...FOOD_DB, ...nutritionCustomFoods].map((f) => [f.id, f])), [nutritionCustomFoods]);
  const findFood = useCallback((id: string) => byId.get(id), [byId]);
  const days = useMemo(
    () =>
      historyDays({
        doses,
        liftSessions,
        nutritionLogs,
        findFood,
        waterHistory: w.history,
        waterToday: { date: w.today, entries: w.entries, totalOz: w.totalOz },
      }),
    [doses, liftSessions, nutritionLogs, findFood, w.history, w.today, w.entries, w.totalOz],
  );
  const exerciseName = useMemo(() => {
    const m = new Map([...LIFT_EXERCISES, ...customExercises].map((e) => [e.id, e.l]));
    return (id: string) => m.get(id) ?? id;
  }, [customExercises]);
  return { days, exerciseName, imperial: unitSystem === 'imperial', waterUnits: w.plan.units, waterGoalFor: w.goalFor };
}
