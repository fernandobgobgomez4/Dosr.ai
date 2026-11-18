// Progress tab v2: everything the screen needs, from the app's real data.
// Builds the engine's input (lib/progress/score.ts) from AppData, nutrition,
// blood pressure, check-ins and the onboarding profile, then scores it.
import { useMemo } from 'react';
import { useAppData } from '../AppDataContext';
import { useNutrition } from '../nutritionPlan';
import { useBloodPressure } from '../bloodPressure';
import { useProfile } from '../profile';
import { localDateStr } from '../dates';
import { sessionBest1RM } from '../lifts';
import { useCheckIns, useBodyMeasures, navyBodyFat } from './checkins';
import { ratePctPerWeek, trendSeries, weekChange, type DayFuel, type Goal, type ScoreInput } from './score';

const KG_TO_LB = 2.20462;

export function useProgress() {
  const app = useAppData();
  const { findFood, targets, hasTargets } = useNutrition();
  const { entries: bp } = useBloodPressure();
  const [profile] = useProfile();
  const { checkins, saveCheckIn, hydrated: ckHydrated } = useCheckIns();
  const { measures } = useBodyMeasures();
  const today = localDateStr();

  const input = useMemo<ScoreInput>(() => {
    // Meals → one total per day.
    const perDay = new Map<string, DayFuel>();
    (app.nutritionLogs || []).forEach((l) => {
      const f = findFood(l.foodId);
      if (!f) return;
      const d = (l.date || '').slice(0, 10);
      const cur = perDay.get(d) || { date: d, kcal: 0, protein: 0 };
      cur.kcal += (f.cal || 0) * (l.servings || 1);
      cur.protein += (f.p || 0) * (l.servings || 1);
      perDay.set(d, cur);
    });
    const goal: Goal = profile?.direction === 'muscle' ? 'muscle' : profile?.direction === 'maintain' ? 'maintain' : 'fat';
    const anyLog = [
      ...(app.doses || []).map((d) => d.date),
      ...(app.nutritionLogs || []).map((l) => l.date),
      ...(app.liftSessions || []).map((s) => s.date),
      ...(app.weights || []).map((w) => w.date),
      ...(app.symptomEntries || []).map((s) => s.date),
      ...(app.siteLogs || []).map((s) => s.date),
      ...checkins.map((c) => c.date),
    ].filter(Boolean).map((d) => String(d).slice(0, 10));
    return {
      today,
      goal,
      sex: app.demographics?.gender === 'female' ? 'female' : 'male',
      weights: app.weights || [],
      checkins,
      lifts: app.liftSessions || [],
      plannedTrainingDays: profile?.trainingDays?.length || 0,
      fuel: [...perDay.values()],
      targets: { kcal: targets?.cal || 2200, protein: targets?.p || 150 },
      defaultTargets: !hasTargets,
      doses: app.doses || [],
      protocols: app.protocols || [],
      anyLogDays: anyLog,
      draws: app.bloodworkDraws || [],
      bp: bp || [],
    };
  }, [app.nutritionLogs, app.weights, app.liftSessions, app.doses, app.protocols, app.bloodworkDraws, app.symptomEntries, app.siteLogs, app.demographics, findFood, targets, hasTargets, profile, checkins, bp, today]);

  const scored = useMemo(() => weekChange(input), [input]);

  // Signals: measures most people never track, each only when its data exists.
  const signals = useMemo(() => {
    const heightIn = app.demographics?.heightCm ? app.demographics.heightCm / 2.54 : null;
    const lastWaist = [...checkins].reverse().find((c) => c.waistIn)?.waistIn ?? null;
    const rate = ratePctPerWeek(input.weights, today);
    const fuel7 = input.fuel.filter((f) => f.date > dayOffset(today, -7));
    const p7 = fuel7.length >= 4 ? fuel7.reduce((t, f) => t + f.protein, 0) / fuel7.length : null;
    const goalLb = profile?.goalWeightKg ? profile.goalWeightKg * KG_TO_LB : null;
    const tr = trendSeries(input.weights, dayOffset(today, -90), today);
    const tNow = tr[today], t90 = tr[dayOffset(today, -90)];
    // Muscle check: the most-logged lift's best e1RM in the last 28 days vs 90 days ago.
    const counts = new Map<string, number>();
    input.lifts.forEach((s) => counts.set(s.exerciseId, (counts.get(s.exerciseId) || 0) + 1));
    const topLift = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const best = (from: number, to: number) => Math.max(0, ...input.lifts.filter((s) => s.exerciseId === topLift && s.date > dayOffset(today, -to) && s.date <= dayOffset(today, -from)).map((s) => sessionBest1RM(s.sets)));
    const liftNow = topLift ? best(0, 28) : 0, lift90 = topLift ? best(76, 104) : 0;
    const bf = !app.demographics?.gender ? null : navyBodyFat(input.sex, heightIn || 0, lastWaist ?? undefined, measures.neckIn, measures.hipsIn);
    return {
      rate: rate != null && input.weights.length >= 6 ? rate : null,
      whtr: lastWaist && heightIn ? lastWaist / heightIn : null,
      proteinPerLb: p7 != null && goalLb ? p7 / goalLb : null,
      muscle: liftNow && lift90 && tNow != null && t90 != null ? { liftKg: liftNow - lift90, weightKg: tNow - t90, liftId: topLift! } : null,
      bodyFat: bf,
      trendKg: tNow ?? null,
    };
  }, [input, checkins, measures, profile, app.demographics, today]);

  const checkedInThisWeek = checkins.some((c) => c.date > dayOffset(today, -7));
  return { input, ...scored, signals, checkins, saveCheckIn, checkedInThisWeek, hydrated: ckHydrated, goal: input.goal, goalWeightKg: profile?.goalWeightKg ?? null };
}

export function dayOffset(d: string, n: number): string {
  const [y, m, dd] = d.split('-').map(Number);
  const x = new Date(y, m - 1, dd);
  x.setDate(x.getDate() + n);
  return localDateStr(x);
}
