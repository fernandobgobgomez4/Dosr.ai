// The full sheet the Hand hands off to (11-09): Log a lift, compact from the K card
// ("Log one lift") or full for a first lift with no split yet, plus currentMeal, the meal a
// food log belongs to now. Food logs open the one Quick log sheet
// (components/nutrition/QuickLogSheet.tsx).
import React from 'react';
import { LogLiftSheet } from '../lifts/LogLiftSheet';
import { useWinFeedback } from '../winFeedback';
import type { MealState } from '../../lib/nutritionPlan';
import { useAppData } from '../../lib/AppDataContext';
import { LIFT_EXERCISES, type LiftSession } from '../../lib/lifts';

/** The meal a food log belongs to right now: the current one, else the next unfinished, else the last. */
export function currentMeal(meals: MealState[], isToday = true): MealState | undefined {
  // Backfilling a past day: the first meal not done, else the first meal (no meal is "now" there).
  if (!isToday) return meals.find((m) => m.status !== 'done') ?? meals[0];
  // Nothing current (e.g. after a full dinner): a snack, else the day's last meal. Never the
  // earliest unfinished one, which put a 9 pm snack on Breakfast (audit 11-18 #2).
  return (
    meals.find((m) => m.status === 'now') ??
    meals.find((m) => m.status === 'next') ??
    meals.find((m) => m.kind === 'snack' && m.status !== 'done') ??
    meals[meals.length - 1]
  );
}

export function LiftLogSheet({ startExerciseId, onClose, compact, subtitle, above }: { startExerciseId?: string; onClose: () => void; compact?: boolean; subtitle?: string; above?: React.ReactNode }) {
  const win = useWinFeedback();
  const { liftSessions, customExercises, setCustomExercises, unitSystem } = useAppData();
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
  return (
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
}
