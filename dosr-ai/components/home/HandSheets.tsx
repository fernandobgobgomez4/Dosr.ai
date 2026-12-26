// The full sheet the Hand hands off to (11-09): Log a lift, compact from the K card
// ("Log one lift") or full for a first lift with no split yet, plus currentMeal, the meal a
// food log belongs to now. Food logs open the one Quick log sheet
// (components/nutrition/QuickLogSheet.tsx).
import React from 'react';
import { LogLiftSheet } from '../lifts/LogLiftSheet';
import { useWinFeedback } from '../winFeedback';
import { PartScope } from '../../lib/ThemeContext';
import { toMinutes, type MealState } from '../../lib/nutritionPlan';
import { useLiftSessions, useGymSetup, usePrefs } from '../../lib/AppDataContext';
import { LIFT_EXERCISES, type LiftSession } from '../../lib/lifts';

/** The meal a food log belongs to right now, by the clock (see below). */
export function currentMeal(meals: MealState[], isToday = true): MealState | undefined {
  // Backfilling a past day: the first meal not done, else the first meal (no meal is "now" there).
  if (!isToday) return meals.find((m) => m.status !== 'done') ?? meals[0];
  // By the clock (12-07): each meal owns the hour before its time to two hours after (Dinner 18:30 =
  // 17:30-20:30), logged or not, so a second plate at lunch stays on Lunch. The latest open window
  // wins. Before the day's first window it's that first meal; between windows, and after the last,
  // it's the snack. The old pick went by status, and a Snacks slot at 15:30 is "due" from 14:30, so
  // anything from mid-afternoon to 17:30, or after a logged dinner, landed on Snacks.
  const now = new Date().getHours() * 60 + new Date().getMinutes();
  const timed = meals.filter((m) => m.kind !== 'snack');
  const open = timed.filter((m) => now >= toMinutes(m.time) - 60 && now <= toMinutes(m.time) + 120);
  if (open.length) return open[open.length - 1];
  if (timed[0] && now < toMinutes(timed[0].time) - 60) return timed[0];
  // The snack nearest now (a plan can have Snacks 15:30 and a Snack 20:30).
  const snacks = meals.filter((m) => m.kind === 'snack');
  if (snacks.length) return snacks.reduce((a, b) => (Math.abs(toMinutes(b.time) - now) < Math.abs(toMinutes(a.time) - now) ? b : a));
  return mealByStatus(meals);
}

/** The meal that's on now by the plan's status (the Food page's "Now / Up next" card): the current
 *  one, else the next, else a snack still open, else the last. Never the earliest unfinished one,
 *  which put a 9 pm snack on Breakfast (audit 11-18 #2). */
export function mealByStatus(meals: MealState[]): MealState | undefined {
  return (
    meals.find((m) => m.status === 'now') ??
    meals.find((m) => m.status === 'next') ??
    meals.find((m) => m.kind === 'snack' && m.status !== 'done') ??
    meals[meals.length - 1]
  );
}

export function LiftLogSheet({ startExerciseId, onClose, compact, subtitle, above }: { startExerciseId?: string; onClose: () => void; compact?: boolean; subtitle?: string; above?: React.ReactNode }) {
  const win = useWinFeedback();
  const { customExercises, setCustomExercises } = useGymSetup();
  const { unitSystem } = usePrefs();
  const { liftSessions } = useLiftSessions();
  const all = [...LIFT_EXERCISES, ...customExercises];
  const show = (kg: number) => Math.round(unitSystem === 'imperial' ? kg * 2.20462 : kg);
  const unit = unitSystem === 'imperial' ? 'lb' : 'kg';
  // A new log: the sheet already saved every set as it was added; this only says so.
  const save = (session: Omit<LiftSession, 'id'>, done: { pr: boolean; best1RM: number }) => {
    onClose();
    const name = all.find((e) => e.id === session.exerciseId)?.l ?? 'Lift';
    // A lift's first session is a PR too (lib/lifts sessionIsPR); bodyweight-only has no 1RM to show.
    if (done.pr) win.milestone({ title: 'New PR', body: done.best1RM > 0 ? `${name} · est. 1RM ${show(done.best1RM)} ${unit}` : `${name} · first session`, pose: 'celebrating' });
    else win.small({ title: 'Lift logged', body: `${name} · ${session.sets.length} ${session.sets.length === 1 ? 'set' : 'sets'}` });
  };
  const sheet = (
    <LogLiftSheet
      compact={compact}
      subtitle={subtitle}
      above={above}
      unitSystem={unitSystem}
      customExercises={customExercises}
      addCustomExercise={(ex) => setCustomExercises((prev) => [...prev, ex])}
      sessions={liftSessions}
      startExerciseId={startExerciseId}
      onClose={onClose}
      onSave={save}
    />
  );
  // The K card is lift red wherever it opens, as its other views are.
  return compact ? <PartScope part="lift">{sheet}</PartScope> : sheet;
}
