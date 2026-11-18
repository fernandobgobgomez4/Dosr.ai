// The full sheets the Hand hands off to (11-09): the food panel (Quick log
// lite's Scan) and the full Log a lift sheet (LiftLite's Change, or a first lift
// with no split yet), plus currentMeal, the meal a food log belongs to now.
// The lite loggers themselves live in ./lite.
import React, { useState } from 'react';
import { FoodSheet } from '../nutrition/FoodSheet';
import { LogLiftSheet } from '../lifts/LogLiftSheet';
import { useWinFeedback } from '../winFeedback';
import { timeLabel, useNutrition, type MealState, ZERO } from '../../lib/nutritionPlan';
import { useAppData } from '../../lib/AppDataContext';
import { LIFT_EXERCISES, sessionBest1RM, type LiftSession } from '../../lib/lifts';
import { summarise } from '../../lib/liftStats';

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

export function FoodLogSheet({ onClose, startOnScan, mealId }: { onClose: () => void; startOnScan?: boolean; mealId?: string }) {
  const n = useNutrition();
  const win = useWinFeedback();
  // Locked for as long as the sheet is open: the meal they picked, else the current one when it opened.
  const [lockedId] = useState(() => mealId ?? currentMeal(n.meals)?.id);
  const meal = n.meals.find((m) => m.id === lockedId) ?? currentMeal(n.meals);
  if (!meal) return null;
  return (
    <FoodSheet
      startOnScan={startOnScan}
      mealLabel={meal.label}
      macro="p"
      target={n.hasTargets ? meal.target : ZERO}
      eaten={meal.eaten}
      recent={n.recentFoods}
      favorites={n.favorites}
      onClose={onClose}
      oneShot
      // From Home a food log is one-and-done: the one Add button saves, says so, and closes (logger audit 11-18:
      // the big button used to save silently and leave the sheet up). A toast can't show over an open sheet.
      onAdd={(food, servings) => {
        n.addFood(food, meal.id, servings);
        win.small({ title: `${food.name} on ${meal.label.toLowerCase()}`, body: timeLabel(meal.time) });
        onClose();
      }}
    />
  );
}

export function LiftLogSheet({ startExerciseId, onClose }: { startExerciseId?: string; onClose: () => void }) {
  const win = useWinFeedback();
  const { liftSessions, setLiftSessions, customExercises, setCustomExercises, unitSystem } = useAppData();
  const all = [...LIFT_EXERCISES, ...customExercises];
  const show = (kg: number) => Math.round(unitSystem === 'imperial' ? kg * 2.20462 : kg);
  const unit = unitSystem === 'imperial' ? 'lb' : 'kg';
  const save = (session: Omit<LiftSession, 'id'>) => {
    const priorBest = summarise(liftSessions).get(session.exerciseId)?.best1RM ?? 0;
    const newBest = sessionBest1RM(session.sets);
    setLiftSessions((prev) => [...prev, { id: `ls_${Date.now()}`, ...session }].sort((a, b) => a.date.localeCompare(b.date)));
    onClose();
    const name = all.find((e) => e.id === session.exerciseId)?.l ?? 'Lift';
    if (priorBest > 0 && newBest > priorBest) win.milestone({ title: 'New PR', body: `${name} · est. 1RM ${show(newBest)} ${unit}`, pose: 'celebrating' });
    else win.small({ title: 'Lift logged', body: `${name} · ${session.sets.length} ${session.sets.length === 1 ? 'set' : 'sets'}` });
  };
  return (
    <LogLiftSheet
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
