// Progress tab v2: everything the screen needs, from the app's real data.
// Builds the engine's input (lib/progress/score.ts) from AppData, nutrition,
// blood pressure, check-ins and the onboarding profile, then scores it.
import { useBodyLogs, useDoses, useFoodLogs, useFoodSetup, useLiftSessions, useStack } from '../AppDataContext';
import { goalWeightOf, useNutrition } from '../nutritionPlan';
import { useBloodPressure } from '../bloodPressure';
import { useProfile } from '../profile';
import { localDateStr } from '../dates';
import { useToday } from '../useToday';
import { sessionBest1RM } from '../lifts';
import { useCheckIns, useBodyMeasures, navyBodyFat, type BodyMeasures } from './checkins';
import { ratePctPerWeek, trendSeries, weekChange, type CheckIn, type DayFuel, type Goal, type ScoreInput } from './score';

// One result per data change, shared by every Progress screen (C6 #20). Each screen used to
// rebuild the input and score the shutter twice (now + a week ago) on its own; opening a part
// page from the tab did it all again. The key is the data itself: AppData arrays by identity
// (one provider, so every screen sees the same arrays) and the per-hook values (check-ins,
// blood pressure, profile, targets) by value, since each hook instance holds its own copy.
type Slot<T> = { key?: unknown[]; value?: T };
function shared<T>(slot: Slot<T>, key: unknown[], make: () => T): T {
  if (!slot.key || slot.key.length !== key.length || slot.key.some((k, i) => !Object.is(k, key[i]))) {
    slot.value = make();
    slot.key = key;
  }
  return slot.value as T;
}
const INPUT: Slot<ScoreInput> = {};
const SCORED: Slot<ReturnType<typeof weekChange>> = {};
const SIGNALS: Slot<ReturnType<typeof buildSignals>> = {};

export function useProgress() {
  // D35: only the slices Progress reads (a social or profile change no longer re-runs it).
  const app = { ...useDoses(), ...useStack(), ...useBodyLogs(), ...useFoodSetup() };
  const { liftSessions } = useLiftSessions();
  const { nutritionLogs } = useFoodLogs();
  const { findFood, targets, hasTargets, plan } = useNutrition();
  const { entries: bp } = useBloodPressure();
  const [profile] = useProfile();
  const { checkins, saveCheckIn, hydrated: ckHydrated } = useCheckIns();
  const { measures } = useBodyMeasures();
  const today = useToday(); // rolls over at midnight; the tab is freezeOnBlur (C6 #11)
  // E23: the plan's goal weight first (Goals edits that one), the onboarding copy as a fallback.
  const goalKg = goalWeightOf(plan, profile?.goalWeightKg);

  const ckKey = JSON.stringify(checkins);
  const key = [
    nutritionLogs, app.weights, liftSessions, app.doses, app.protocols, app.bloodworkDraws, app.symptomEntries, app.siteLogs, app.demographics, app.nutritionCustomFoods,
    targets?.cal, targets?.p, hasTargets, profile?.direction, goalKg, profile?.trainingDays?.length, ckKey, JSON.stringify(bp || []), today,
  ];
  const input = shared(INPUT, key, (): ScoreInput => {
    // Meals → one total per day.
    const perDay = new Map<string, DayFuel>();
    (nutritionLogs || []).forEach((l) => {
      const f = findFood(l.foodId);
      if (!f) return;
      const d = (l.date || '').slice(0, 10);
      const cur = perDay.get(d) || { date: d, kcal: 0, protein: 0 };
      cur.kcal += (f.cal || 0) * (l.servings || 1);
      cur.protein += (f.p || 0) * (l.servings || 1);
      perDay.set(d, cur);
    });
    // "both" is recomp; no direction is scored as maintain, never as fat loss (C6 #7).
    const dir = profile?.direction;
    const goal: Goal = dir === 'fat' ? 'fat' : dir === 'muscle' ? 'muscle' : dir === 'both' ? 'recomp' : 'maintain';
    const anyLog = [
      ...(app.doses || []).map((d) => d.date),
      ...(nutritionLogs || []).map((l) => l.date),
      ...(liftSessions || []).map((s) => s.date),
      ...(app.weights || []).map((w) => w.date),
      ...(app.symptomEntries || []).map((s) => s.date),
      ...(app.siteLogs || []).map((s) => s.date),
      ...checkins.map((c) => c.date),
    ].filter(Boolean).map((d) => String(d).slice(0, 10));
    return {
      today,
      goal,
      goalUnset: !dir,
      sex: app.demographics?.gender === 'female' ? 'female' : 'male',
      labSex: app.demographics?.gender ?? undefined,
      weights: app.weights || [],
      checkins,
      lifts: liftSessions || [],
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
  });

  const scored = shared(SCORED, [input], () => weekChange(input));
  const signals = shared(SIGNALS, [input, ckKey, JSON.stringify(measures), goalKg, app.demographics, today], () => buildSignals(input, checkins, measures, goalKg, app.demographics, today));

  const checkedInThisWeek = checkins.some((c) => c.date > dayOffset(today, -7));
  return { input, ...scored, signals, checkins, saveCheckIn, checkedInThisWeek, hydrated: ckHydrated, goal: input.goal, goalWeightKg: goalKg };
}

/** Signals: measures most people never track, each only when its data exists. */
function buildSignals(
  input: ScoreInput,
  checkins: CheckIn[],
  measures: BodyMeasures,
  goalWeightKg: number | null,
  demographics: ReturnType<typeof useFoodSetup>['demographics'],
  today: string,
) {
  const heightIn = demographics?.heightCm ? demographics.heightCm / 2.54 : null;
  const lastWaist = [...checkins].reverse().find((c) => c.waistIn)?.waistIn ?? null;
  const rate = ratePctPerWeek(input.weights, today);
  const fuel7 = input.fuel.filter((f) => f.date > dayOffset(today, -7));
  const p7 = fuel7.length >= 4 ? fuel7.reduce((t, f) => t + f.protein, 0) / fuel7.length : null;
  const tr = trendSeries(input.weights, dayOffset(today, -90), today);
  const tNow = tr[today], t90 = tr[dayOffset(today, -90)];
  // Protein per kg of goal weight, or of trend weight when no goal weight was asked (maintain,
  // recomp): the screen shows it per lb or per kg by the unit setting (C6 #8).
  // E22: never above the plan's protein reference (max(goal, BMI-25 weight), proteinCap in
  // nutritionPlan.ts), so a capped plan hit exactly reads in zone, not "below".
  const base = goalWeightKg || tNow || null;
  const bmi25 = demographics?.heightCm ? 25 * (demographics.heightCm / 100) ** 2 : null;
  const refKg = base && bmi25 ? Math.min(base, Math.max(goalWeightKg || 0, bmi25)) : base;
  // Muscle check: the most-logged lift's best e1RM in the last 28 days vs 90 days ago.
  const counts = new Map<string, number>();
  input.lifts.forEach((s) => counts.set(s.exerciseId, (counts.get(s.exerciseId) || 0) + 1));
  const topLift = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const best = (from: number, to: number) => Math.max(0, ...input.lifts.filter((s) => s.exerciseId === topLift && s.date > dayOffset(today, -to) && s.date <= dayOffset(today, -from)).map((s) => sessionBest1RM(s.sets)));
  const liftNow = topLift ? best(0, 28) : 0, lift90 = topLift ? best(76, 104) : 0;
  const bf = !demographics?.gender ? null : navyBodyFat(input.sex, heightIn || 0, lastWaist ?? undefined, measures.neckIn, measures.hipsIn);
  return {
    rate: rate != null && input.weights.length >= 6 ? rate : null,
    whtr: lastWaist && heightIn ? lastWaist / heightIn : null,
    proteinPerKg: p7 != null && refKg ? p7 / refKg : null,
    // 'healthy' (E22): the BMI-25 weight for their height capped the reference, as the plan's protein cap does.
    proteinRef: (base && bmi25 && refKg !== base ? 'healthy' : goalWeightKg ? 'goal' : 'body') as 'goal' | 'body' | 'healthy',
    muscle: liftNow && lift90 && tNow != null && t90 != null ? { liftKg: liftNow - lift90, weightKg: tNow - t90, liftId: topLift! } : null,
    bodyFat: bf,
    trendKg: tNow ?? null,
  };
}

export function dayOffset(d: string, n: number): string {
  const [y, m, dd] = d.split('-').map(Number);
  const x = new Date(y, m - 1, dd);
  x.setDate(x.getDate() + n);
  return localDateStr(x);
}
