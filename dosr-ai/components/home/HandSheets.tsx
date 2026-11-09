// The sheets a Hand card opens (11-09: "sheets", Fernando). Tapping a card on
// Home never logs blind: it opens that part's real log, filled with the most
// likely answer, so every log carries its data (oz, foods and grams, sets).
// Dose uses Log Dose (LogModal) from Home itself; these are the other three.
import React from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from '../Pressable';
import { Sheet, SheetTitle, useKit, BOLD, MONO, A } from '../nutrition/kit';
import { FoodSheet } from '../nutrition/FoodSheet';
import { LogLiftSheet } from '../lifts/LogLiftSheet';
import { Vessel } from '../water/parts';
import { useWinFeedback } from '../winFeedback';
import { haptic } from '../../lib/haptics';
import { useWater } from '../../lib/water';
import { timeLabel, useNutrition, type MealState } from '../../lib/nutritionPlan';
import { useAppData } from '../../lib/AppDataContext';
import { LIFT_EXERCISES, sessionBest1RM, type LiftSession } from '../../lib/lifts';
import { summarise } from '../../lib/liftStats';

/** The meal a food log belongs to right now: the current one, else the next unfinished, else the last. */
export function currentMeal(meals: MealState[]): MealState | undefined {
  return meals.find((m) => m.status === 'now') ?? meals.find((m) => m.status === 'next') ?? meals.find((m) => m.status !== 'done') ?? meals[meals.length - 1];
}

export function WaterLogSheet({ onClose }: { onClose: () => void }) {
  const k = useKit();
  const router = useRouter();
  const win = useWinFeedback();
  const w = useWater();
  const buttons = [...(w.plan.buttons ?? [])].filter((b) => b.oz > 0).sort((a, b) => a.oz - b.oz);
  const left = Math.max(0, Math.round(w.goalOz - w.totalOz));
  const add = (oz: number, label: string) => {
    haptic('light');
    w.log(oz);
    win.small({ title: `${label} logged`, body: `${Math.round(w.totalOz + oz)} of ${Math.round(w.goalOz)} oz today` });
    onClose();
  };
  return (
    <Sheet onClose={onClose}>
      <SheetTitle title="Water" sub={left > 0 ? `${Math.round(w.totalOz)} of ${Math.round(w.goalOz)} oz · ${left} to go` : `${Math.round(w.totalOz)} oz · goal hit`} onClose={onClose} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {(buttons.length ? buttons : [{ id: 'g8', label: 'Glass', kind: 'glass' as const, oz: 8 }]).map((b) => (
          <Pressable
            key={b.id}
            onPress={() => add(b.oz, b.label || `${b.oz} oz`)}
            accessibilityRole="button"
            accessibilityLabel={`Log ${b.oz} ounces`}
            style={{ flexGrow: 1, flexBasis: '30%', minHeight: 92, borderRadius: 18, borderWidth: 2, borderColor: k.line, backgroundColor: k.tile, alignItems: 'center', justifyContent: 'center', gap: 6 }}
          >
            <Vessel kind={b.kind} size={26} />
            <Text style={{ fontSize: 17, ...BOLD, color: k.white }}>{b.oz} oz</Text>
            {b.label ? <Text style={{ fontSize: 11, ...MONO, color: A.muted }}>{b.label}</Text> : null}
          </Pressable>
        ))}
      </View>
      <Pressable
        onPress={() => {
          onClose();
          router.push('/more/water' as never);
        }}
        accessibilityRole="button"
        style={{ alignSelf: 'center', paddingVertical: 8 }}
      >
        <Text style={{ fontSize: 13, ...BOLD, color: A.muted }}>Other amount, coffee or earlier · Open Water ›</Text>
      </Pressable>
    </Sheet>
  );
}

export function FoodLogSheet({ onClose, startOnScan }: { onClose: () => void; startOnScan?: boolean }) {
  const n = useNutrition();
  const win = useWinFeedback();
  const meal = currentMeal(n.meals);
  if (!meal) return null;
  return (
    <FoodSheet
      startOnScan={startOnScan}
      mealLabel={meal.label}
      macro="p"
      target={meal.target}
      eaten={meal.eaten}
      recent={n.recentFoods}
      favorites={n.favorites}
      onClose={onClose}
      onAdd={(food, servings, close) => {
        n.addFood(food, meal.id, servings);
        if (close !== false) {
          win.small({ title: `${food.name} on ${meal.label.toLowerCase()}`, body: timeLabel(meal.time) });
          onClose();
        }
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
