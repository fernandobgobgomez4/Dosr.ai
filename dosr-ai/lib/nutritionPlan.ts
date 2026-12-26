// Nutrition v2 — the Plate Planner model (canvas XRqysafATgyQQv2tao5gnD).
//
// What's new on top of the shipped food log (lib/foods.ts, synced as before):
//   - a PLAN: phase (cut/maintain/…), optional goal weight + date, a macro
//     preset, and the day's meals with their times and share of calories
//   - day targets computed from the plan + body stats, or the user's own
//     numbers (the shipped `nutritionGoals`, which stays the synced copy)
//   - per-meal targets, so each meal has a plate to fill
//
// Logs keep their shape: FoodLog.meal is the plan meal's id. The default meals
// reuse the shipped ids (breakfast / lunch / dinner / snack), so old logs land
// in the right meal with no migration.
//
// The plan is synced as one jsonb doc (nutrition_prefs.plan_v2, migration 0026;
// lib/nutritionSync.ts → pullNutritionV2 / pushNutritionV2).
import { useCallback, useMemo } from 'react';
import { legacyPhaseDelta, phaseDelta, safePhase } from './pace';
import { usePersistentState } from './storage';
import { scopedKey, useLocalUserId } from './localUserId';
import { useFoodLogs, useFoodSetup, useLiftSessions } from './AppDataContext';
import { FOOD_DB, GOALS_DEFAULT, type Food, type FoodLog, type Goals } from './foods';
import { foodNut, itemsNut } from './foodNutrients';
import { ACTIVITY_FACTORS, type Demographics } from './demographics';
import { localDateStr } from './dates';
import { useProfile } from './profile';
import { useToday } from './useToday';
import { MACRO } from './theme';

// ── Macros ───────────────────────────────────────────────────────────────────
export type Macro = 'p' | 'c' | 'f';
// Every macro is an accent colour (lib/theme.ts MACRO, 11-04). Read when used, so it follows the look (E9).
export const MACROS: { k: Macro; l: string; letter: string; color: string; kcal: number }[] = [
  { k: 'p', l: 'Protein', letter: 'P', get color() { return MACRO.p; }, kcal: 4 },
  { k: 'c', l: 'Carbs', letter: 'C', get color() { return MACRO.c; }, kcal: 4 },
  { k: 'f', l: 'Fat', letter: 'F', get color() { return MACRO.f; }, kcal: 9 },
];
export const macroOf = (k: Macro) => MACROS.find((m) => m.k === k)!;

export type Totals = { cal: number; p: number; c: number; f: number };
export const ZERO: Totals = { cal: 0, p: 0, c: 0, f: 0 };

/** Which plate section a food sits in: the macro giving it the most calories. */
export function dominantMacro(food: Pick<Food, 'p' | 'c' | 'f'>): Macro {
  const p = food.p * 4, c = food.c * 4, f = food.f * 9;
  return p >= c && p >= f ? 'p' : c >= f ? 'c' : 'f';
}

// ── Plan ─────────────────────────────────────────────────────────────────────
export type Phase = 'cut' | 'maintain' | 'leanbulk' | 'bulk' | 'recomp';
export const PHASES: { id: Phase; l: string; sub: string }[] = [
  { id: 'cut', l: 'Cut', sub: 'Lose fat, keep muscle' },
  { id: 'maintain', l: 'Maintain', sub: 'Hold your weight' },
  { id: 'leanbulk', l: 'Lean bulk', sub: 'Gain slowly, stay lean' },
  { id: 'bulk', l: 'Bulk', sub: 'Gain faster' },
  { id: 'recomp', l: 'Recomp', sub: 'Same weight, better shape' },
];

export type MacroPreset = 'high' | 'balanced' | 'custom';
export type MealKind = 'regular' | 'pre' | 'post' | 'snack';
export type PlanMeal = { id: string; label: string; time: string; share: number; kind: MealKind; on: boolean };

export type NutritionPlan = {
  /** 'own' = the user's own numbers (nutritionGoals); 'body' = computed from body stats + phase. */
  mode: 'own' | 'body';
  phase: Phase;
  startDate: string;
  goalWeightKg: number | null;
  targetDate: string | null;
  preset: MacroPreset;
  meals: PlanMeal[];
  /** When you train. Pre/post-workout meals follow it; on a rest day they turn off. Unset = they always run at their own time. */
  training?: Training;
  /** Your usual, set by hand per plan meal (Quick log). Here, not in a key of its own, so it syncs with the plan. */
  usuals?: Record<string, { foodId: string; servings: number }[]>;
};

/** days: 0 = Sunday … 6 = Saturday. time: HH:MM the session usually starts. */
export type Training = { days: number[]; time: string };

export const NUTRITION_PLAN_KEY = 'nutritionPlan_v2';
/** Set once the food-plan walkthrough is done (components/nutrition/onboarding/state re-exports it). */
export const NUTRITION_ONBOARDED_KEY = 'nutritionOnboarded_v1';

// Pre-workout lands an hour before the session, post-workout 30 min after it.
const PRE_OFFSET_MIN = -60;
const POST_OFFSET_MIN = 30;
// How long after a meal's time its calories count fully toward "on pace".
const PACE_RAMP_MIN = 90;

const fromMinutes = (mins: number) => {
  const m = ((Math.round(mins) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/** A day counts as training if it's on the schedule, or if a lift was logged that day. */
export function isTrainingDay(training: Training | undefined, date: string, liftedThatDay: boolean) {
  if (liftedThatDay) return true;
  if (!training) return true;
  return training.days.includes(new Date(date + 'T12:00:00').getDay());
}

/** The plan's meals as they run on one day: pre/post moved around the session, or off on a rest day. */
export function mealsForDay(plan: NutritionPlan, date: string, liftedThatDay: boolean): PlanMeal[] {
  const t = plan.training;
  if (!t) return plan.meals;
  const training = isTrainingDay(t, date, liftedThatDay);
  const start = toMinutes(t.time);
  return plan.meals.map((m) => {
    if (m.kind !== 'pre' && m.kind !== 'post') return m;
    if (!training) return { ...m, on: false };
    return { ...m, time: fromMinutes(start + (m.kind === 'pre' ? PRE_OFFSET_MIN : POST_OFFSET_MIN)) };
  });
}

export const DEFAULT_MEALS: PlanMeal[] = [
  { id: 'breakfast', label: 'Breakfast', time: '08:00', share: 3, kind: 'regular', on: true },
  { id: 'lunch', label: 'Lunch', time: '12:30', share: 3, kind: 'regular', on: true },
  { id: 'dinner', label: 'Dinner', time: '18:30', share: 3, kind: 'regular', on: true },
  { id: 'snack', label: 'Snacks', time: '15:30', share: 1, kind: 'snack', on: true },
];

export const DEFAULT_PLAN: NutritionPlan = {
  mode: 'own',
  phase: 'maintain',
  startDate: '',
  goalWeightKg: null,
  targetDate: null,
  preset: 'high',
  meals: DEFAULT_MEALS,
};

// Kinds you can add from Goals, with a sensible default time and share.
export const MEAL_TEMPLATES: Omit<PlanMeal, 'id' | 'on'>[] = [
  { label: 'Pre-workout', time: '15:00', share: 2, kind: 'pre' },
  { label: 'Post-workout', time: '17:00', share: 2, kind: 'post' },
  { label: 'Snack', time: '20:30', share: 1, kind: 'snack' },
  { label: 'Meal', time: '12:00', share: 3, kind: 'regular' },
];

// How a meal's macros lean: pre-workout carb-heavy, post-workout protein-heavy.
const TILT: Record<MealKind, Totals> = {
  regular: { cal: 1, p: 1, c: 1, f: 1 },
  snack: { cal: 1, p: 1, c: 1, f: 1 },
  pre: { cal: 1, p: 0.8, c: 1.4, f: 0.4 },
  post: { cal: 1, p: 1.4, c: 1.1, f: 0.4 },
};

// ── Targets ──────────────────────────────────────────────────────────────────
const LB = 2.20462;
const KCAL_PER_LB = 3500;

/** The goal weight (E23): the food plan's is the one source (Goals edits it, targets read it). The
 *  onboarding profile's copy is only a fallback for a plan that never got one. */
export const goalWeightOf = (plan: Pick<NutritionPlan, 'goalWeightKg'> | null | undefined, profileGoalKg?: number | null): number | null =>
  plan?.goalWeightKg ?? profileGoalKg ?? null;

/** Resting burn, Mifflin-St Jeor (Mifflin et al., Am J Clin Nutr 1990). The one BMR in the app. */
export function bmrOf(demo: Demographics | null | undefined): number | null {
  if (!demo || !demo.heightCm || !demo.weightKg || !demo.age || !demo.gender) return null;
  return 10 * demo.weightKg + 6.25 * demo.heightCm - 5 * demo.age + (demo.gender === 'female' ? -161 : 5);
}

export function maintenanceOf(demo: Demographics | null | undefined): number | null {
  const bmr = bmrOf(demo);
  if (bmr == null) return null;
  return Math.round(bmr * ACTIVITY_FACTORS[demo?.activity || 'moderate'].v);
}

/**
 * The lowest daily target the app will set (E21, 12-10): never under resting burn, and never under
 * 1,200 kcal for women / 1,500 for men, the usual floor for an unsupervised diet (NIH NHLBI
 * "Clinical Guidelines on Overweight and Obesity", 1998: 1,000-1,200 women, 1,200-1,600 men; the
 * top of each range, since no one here is supervised). Rounded up to the next 10.
 */
export function calorieFloor(demo: Demographics | null | undefined): number {
  const bmr = bmrOf(demo) ?? 0;
  const sexFloor = demo?.gender === 'female' ? 1200 : 1500;
  return Math.ceil(Math.max(bmr, sexFloor) / 10) * 10;
}

export type DayTargets = Totals & {
  maintenance: number | null;
  delta: number;
  lbPerWeek: number;
  projected: string | null; // YYYY-MM-DD the goal weight lands at this pace
  fromBody: boolean;
  /** Set when the plan asked for fewer calories than the floor: what it asked, and what was set. */
  floored: { asked: number; floor: number } | null;
  /** Protein was capped (E22): body-weight math went past the useful range. `byGoal`: the reference
   *  weight is their goal weight (else the BMI-25 weight for their height). Null = not capped. */
  proteinCapped: { refKg: number; byGoal: boolean } | null;
};

/**
 * The most protein the plan will set, in grams (E22, 12-10): 2.2 g per kg of a reference weight,
 * which is the larger of their goal weight and the weight a BMI of 25 gives at their height.
 * Why: protein's benefit for muscle levels off around 1.6 g/kg, with 2.2 g/kg as the upper bound
 * of the useful range (Morton et al., Br J Sports Med 2018 meta-analysis); for people carrying a
 * lot of fat, guidance bases protein on goal or lean weight, not total weight (ISSN position stand,
 * Jäger et al., J Int Soc Sports Nutr 2017). Null without a height.
 */
export function proteinCap(demo: Demographics | null | undefined, goalWeightKg: number | null | undefined): number | null {
  if (!demo?.heightCm) return null;
  const m = demo.heightCm / 100;
  const ref = Math.max(25 * m * m, goalWeightKg ?? 0);
  return Math.round(2.2 * ref);
}

/** The reference weight proteinCap uses, and whether it is the goal weight. */
export function proteinRef(demo: Demographics | null | undefined, goalWeightKg: number | null | undefined): { refKg: number; byGoal: boolean } | null {
  if (!demo?.heightCm) return null;
  const m = demo.heightCm / 100;
  const bmi = 25 * m * m;
  return (goalWeightKg ?? 0) > bmi ? { refKg: goalWeightKg as number, byGoal: true } : { refKg: bmi, byGoal: false };
}

export { PACE_PCT, isDeficit, phaseDelta, safePhase } from './pace';

/** `deltaOf` is the no-date pace; D6 passes the pre-D5 one to see what an existing user's number used to be. */
export function dayTargets(plan: NutritionPlan, demo: Demographics | null | undefined, own: Goals, deltaOf: (phase: Phase, weightLb: number) => number = phaseDelta): DayTargets {
  const maintenance = maintenanceOf(demo);
  const weightLb = demo?.weightKg ? demo.weightKg * LB : null;
  if (plan.mode === 'own' || !maintenance || !weightLb) {
    const delta = maintenance ? own.cal - maintenance : 0;
    return { cal: own.cal, p: own.p, c: own.c, f: own.f, maintenance, delta, lbPerWeek: (delta * 7) / KCAL_PER_LB, projected: null, fromBody: false, floored: null, proteinCapped: null };
  }

  // A cut or recomp saved by someone underweight runs as maintain (D15).
  const phase = safePhase(plan.phase, demo);
  let delta = deltaOf(phase, weightLb);
  const goalLb = plan.goalWeightKg ? plan.goalWeightKg * LB : null;
  if (goalLb && plan.targetDate) {
    const days = Math.max(7, (new Date(plan.targetDate + 'T12:00:00').getTime() - Date.now()) / 86_400_000);
    const needed = ((goalLb - weightLb) * KCAL_PER_LB) / days;
    if (phase === 'cut' || phase === 'recomp') delta = -Math.min(1000, Math.max(250, -needed));
    if (phase === 'leanbulk' || phase === 'bulk') delta = Math.min(500, Math.max(150, needed));
  }
  // The floor (E21): a cut never goes under it. The deficit shrinks to fit, so the projected date
  // below moves out to match what is actually set; `floored` lets the screens say so.
  const asked = Math.round((maintenance + delta) / 10) * 10;
  const floor = calorieFloor(demo);
  let floored: DayTargets['floored'] = null;
  if (delta < 0 && asked < floor) {
    floored = { asked, floor };
    // The honest delta: floor − maintenance. When maintenance itself is under the floor it is ≥ 0, so
    // the rows add up ("Maintenance 1,440 / +60 / Your day 1,500") and no loss date is promised.
    delta = floor - maintenance;
  }
  const cal = floored ? floor : asked;
  const perLb = plan.preset === 'balanced' ? 0.8 : phase === 'cut' || phase === 'recomp' ? 1.0 : 0.9;
  const byWeight = Math.round(weightLb * perLb);
  const cap = proteinCap(demo, plan.goalWeightKg);
  const capped = cap != null && byWeight > cap;
  const p = capped && cap != null ? cap : byWeight;
  const proteinCapped = capped ? proteinRef(demo, plan.goalWeightKg) : null;
  const f = Math.round((cal * (plan.preset === 'balanced' ? 0.3 : 0.25)) / 9);
  const c = Math.max(0, Math.round((cal - p * 4 - f * 9) / 4));

  let projected: string | null = null;
  if (goalLb && delta !== 0 && Math.sign(goalLb - weightLb) === Math.sign(delta)) {
    const days = (Math.abs(goalLb - weightLb) * KCAL_PER_LB) / Math.abs(delta);
    projected = localDateStr(new Date(Date.now() + days * 86_400_000));
  }
  return { cal, p, c, f, maintenance, delta, lbPerWeek: (delta * 7) / KCAL_PER_LB, projected, fromBody: true, floored, proteinCapped };
}

const daysUntil = (ymd: string) => (new Date(ymd + 'T12:00:00').getTime() - Date.now()) / 86_400_000;

/** More than 2 years out (E22): too far to print as a date; screens may leave it out. */
export const isFarPlanDate = (ymd: string) => daysUntil(ymd) > 730;

/** A plan date as people read it (E21): "Mar 3" this year-ish, "Mar 2028" when it's 11+ months out,
 *  "more than 2 years away" past that, so a tiny floored deficit never reads as a near date. */
export function planDateLabel(ymd: string): string {
  const d = new Date(ymd + 'T12:00:00');
  const days = daysUntil(ymd);
  if (isFarPlanDate(ymd)) return 'more than 2 years away';
  if (days > 330) return d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** The one plain line a screen shows when the floor kicked in (E21). Null when it didn't.
 *  `picked`: they chose a date (it moved, so "New date"); otherwise the date is our estimate. */
export function floorLine(t: Pick<DayTargets, 'floored' | 'projected'>, picked: boolean): string | null {
  if (!t.floored) return null;
  const set = t.floored.floor.toLocaleString();
  if (!t.projected) return `That cut would go under a safe minimum, so we set ${set} a day. At that, your weight should hold.`;
  const when = planDateLabel(t.projected);
  const label = picked ? 'New date' : 'Est. date';
  return picked
    ? `Your date needs fewer calories than is safe, so we set ${set}. ${label}: ${when}.`
    : `A faster cut would go under a safe minimum, so we set ${set}. ${label}: ${when}.`;
}

/** Each meal's slice of the day: calories by share, macros tilted by kind and re-balanced so they still add up. */
export function mealTargets(meals: PlanMeal[], day: Totals): Record<string, Totals> {
  const on = meals.filter((m) => m.on);
  const shareSum = on.reduce((s, m) => s + m.share, 0) || 1;
  const out: Record<string, Totals> = {};
  const raw = on.map((m) => ({ m, w: m.share / shareSum }));
  for (const k of ['p', 'c', 'f'] as Macro[]) {
    const weights = raw.map(({ m, w }) => w * TILT[m.kind][k]);
    const sum = weights.reduce((s, v) => s + v, 0) || 1;
    raw.forEach(({ m }, i) => {
      out[m.id] = out[m.id] ?? { ...ZERO };
      out[m.id][k] = Math.round((day[k] * weights[i]) / sum);
    });
  }
  // Calories follow each meal's macro calories, scaled so the meals add up to the day's calorie
  // target: custom goals whose macros don't sum to the calorie goal no longer leave the plates
  // adding up to a different number than the day (C3 #36).
  const macroCal = (t: Totals) => t.p * 4 + t.c * 4 + t.f * 9;
  const macroSum = raw.reduce((s, { m }) => s + macroCal(out[m.id]), 0);
  const scale = day.cal > 0 && macroSum > 0 ? day.cal / macroSum : 1;
  for (const { m } of raw) out[m.id].cal = Math.round(macroCal(out[m.id]) * scale);
  return out;
}

export function toMinutes(hhmm: string) {
  const [h, m] = hhmm.split(':').map((x) => parseInt(x, 10));
  return (h || 0) * 60 + (m || 0);
}

export function timeLabel(hhmm: string) {
  const mins = toMinutes(hhmm);
  const h = Math.floor(mins / 60), m = mins % 60;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}${h < 12 ? 'a' : 'p'}`;
}

// ── Servings ─────────────────────────────────────────────────────────────────
// FoodLog.servings is in the food's base `serv` (often 100 g). The plate shows
// and steps in the food's natural portion (lib/foods.ts portionMult).
export function totalsOf(food: Food, servings: number): Totals {
  return { cal: food.cal * servings, p: food.p * servings, c: food.c * servings, f: food.f * servings };
}

export function addTotals(a: Totals, b: Totals): Totals {
  return { cal: a.cal + b.cal, p: a.p + b.p, c: a.c + b.c, f: a.f + b.f };
}

// ── Hook ─────────────────────────────────────────────────────────────────────
export type LoggedItem = { log: FoodLog; food: Food; t: Totals; macro: Macro };
export type MealState = PlanMeal & {
  target: Totals;
  eaten: Totals;
  items: LoggedItem[];
  status: 'done' | 'now' | 'next' | 'later' | 'missed';
};

/**
 * A meal counts as logged once anything was logged TO it (Fernando 11-18: a whole meal that missed
 * its macros is still a meal), or it reached its target. Logs from a meal that's since turned off
 * ride on the last meal for the totals, but don't make that meal "logged".
 * One rule for every screen that counts or ticks meals (Home card, Next up, the quick loggers).
 */
export const mealLogged = (m: MealState) => m.status === 'done' || m.items.some((i) => i.log.meal === m.id);

// A food log id that can't repeat: several logs land in the same millisecond (a recipe's
// ingredients, a multi-item quick log), and sync + removal key on it (audit 11-18 #4).
let foodLogSeq = 0;
const newFoodLogId = () => `n${Date.now()}${String(++foodLogSeq % 1000).padStart(3, '0')}${Math.floor(Math.random() * 1000)}`;

/** Goals that aren't the app's built-in defaults: set by hand, or synced from another phone. */
export const ownGoals = (g: Pick<Goals, 'cal' | 'p' | 'c' | 'f'>) => (['cal', 'p', 'c', 'f'] as const).some((k) => g[k] !== GOALS_DEFAULT[k]);

/**
 * Real nutrition targets exist: a built/saved food plan, or goals of their own. Until then every
 * screen shows what they ATE, never the defaults as theirs (Fernando 11-18). Light: no food data.
 */
export function useHasTargets() {
  const { userId } = useLocalUserId();
  const { nutritionGoals } = useFoodSetup();
  const [built] = usePersistentState<boolean>(scopedKey(NUTRITION_ONBOARDED_KEY, userId), false);
  return built || ownGoals(nutritionGoals);
}

/** The synced goals, as the coach may quote them: a cut saved before D15 by someone underweight reads as the
 *  maintain numbers every screen now shows, until they save Goals again. Light: no food data. */
export function useSafeGoals(): Goals {
  const { userId } = useLocalUserId();
  const { nutritionGoals, demographics } = useFoodSetup();
  const [plan] = usePersistentState<NutritionPlan>(scopedKey(NUTRITION_PLAN_KEY, userId), DEFAULT_PLAN);
  return useMemo(() => {
    if (plan.mode === 'own' || safePhase(plan.phase, demographics) === plan.phase) return nutritionGoals;
    const t = dayTargets(plan, demographics, nutritionGoals);
    return { ...nutritionGoals, cal: t.cal, p: t.p, c: t.c, f: t.f };
  }, [plan, demographics, nutritionGoals]);
}

export function useNutrition(dateArg?: string) {
  // Today changes at midnight and on coming back to the app, so Meals and the Plate left open
  // overnight move to the new day instead of showing yesterday's plate (C3 #19).
  const today = useToday();
  const date = dateArg ?? today;
  const { userId } = useLocalUserId();
  const {
    nutritionGoals,
    setNutritionGoals,
    nutritionCustomFoods,
    setNutritionCustomFoods,
    foodFavorites,
    setFoodFavorites,
    demographics,
  } = useFoodSetup();
  // D33: the log, its setter and the setup come from their slices, not useAppData, so the Food
  // screen re-renders only for food, its setup and (for "lifted that day") a logged lift.
  const { nutritionLogs, setNutritionLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
  const [storedPlan, setPlan, planReady] = usePersistentState<NutritionPlan>(scopedKey(NUTRITION_PLAN_KEY, userId), DEFAULT_PLAN);
  // E23: one goal weight. A plan that never got one (people who onboarded before E23 without a food
  // plan) shows the onboarding profile's, so Goals, Plan, targets and Progress all agree. Saving
  // writes it into the plan; clearing it clears the profile copy too (savePlan), so it can't come back.
  const [profile, setProfile] = useProfile();
  const profileGoal = profile.goalWeightKg;
  // D15: and one phase. Underweight, a saved cut or recomp reads as maintain on every screen, like its numbers.
  const phase = safePhase(storedPlan.phase, demographics);
  const plan = useMemo(() => {
    const goalWeightKg = storedPlan.goalWeightKg ?? profileGoal ?? null;
    return goalWeightKg === storedPlan.goalWeightKg && phase === storedPlan.phase ? storedPlan : { ...storedPlan, goalWeightKg, phase };
  }, [storedPlan, profileGoal, phase]);
  // Real targets = a built food plan, or goals they set themselves. A fresh account's goals are the
  // app's built-in defaults (2,200 cal / 165 P…): never show those as theirs (Fernando 11-18).
  const [foodPlanBuilt, setFoodPlanBuilt] = usePersistentState<boolean>(scopedKey(NUTRITION_ONBOARDED_KEY, userId), false);
  const hasTargets = foodPlanBuilt || ownGoals(nutritionGoals);
  const liftedThatDay = liftSessions.some((s) => s.date === date);
  const trainingDay = isTrainingDay(plan.training, date, liftedThatDay);
  const dayMeals = useMemo(() => mealsForDay(plan, date, liftedThatDay), [plan, date, liftedThatDay]);

  const allFoods = useMemo(() => [...FOOD_DB, ...nutritionCustomFoods], [nutritionCustomFoods]);
  const byId = useMemo(() => new Map(allFoods.map((f) => [f.id, f])), [allFoods]);
  const findFood = useCallback((id: string) => byId.get(id), [byId]);

  const targets = useMemo(() => dayTargets(plan, demographics, nutritionGoals), [plan, demographics, nutritionGoals]);
  const perMeal = useMemo(() => mealTargets(dayMeals, targets), [dayMeals, targets]);
  // D6 (12-17): did the D5 pace change move THIS person's number? Their synced goals still hold the
  // number from their last save; when that equals the old flat pace's answer at today's weight and the
  // new one differs, the change (not their weight) moved it. New users saved the new number: never true.
  // hasTargets, not the builder flag: main onboarding writes a body plan without that flag (and it's local-only).
  const paceChanged = useMemo(() => {
    if (!planReady || !hasTargets || plan.mode === 'own' || plan.targetDate || !targets.fromBody) return false;
    const old = dayTargets(plan, demographics, nutritionGoals, legacyPhaseDelta).cal;
    return nutritionGoals.cal === old && targets.cal !== old;
  }, [planReady, hasTargets, plan, demographics, nutritionGoals, targets]);
  /** Takes the new number into the synced goals (so the coach sees it too); paceChanged goes false. */
  const acceptPace = useCallback(
    () => setNutritionGoals((g) => ({ ...g, cal: targets.cal, p: targets.p, c: targets.c, f: targets.f })),
    [setNutritionGoals, targets],
  );

  const dayLogs = useMemo(() => nutritionLogs.filter((l) => l.date === date), [nutritionLogs, date]);
  const items: LoggedItem[] = useMemo(
    () =>
      dayLogs.flatMap((log) => {
        const food = byId.get(log.foodId);
        return food ? [{ log, food, t: totalsOf(food, log.servings), macro: dominantMacro(food) }] : [];
      }),
    [dayLogs, byId],
  );
  const eaten = items.reduce((s, i) => addTotals(s, i.t), { ...ZERO });
  // Fiber rides alongside the macros (not a plate section): the shipped goal, the logged foods' fib.
  const fiber = { eaten: items.reduce((s, i) => s + (i.food.fib || 0) * i.log.servings, 0), goal: nutritionGoals.fib };
  // Full nutrients for the day (lib/foodNutrients.ts): only what the logged foods reported, plus how
  // many entries lacked each nutrient, so a screen shows "—" or "partial", never a made-up zero.
  // A meal's: itemsNut(meal.items).
  const nutrients = useMemo(() => itemsNut(items), [items]);

  const isToday = date === today;
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const meals: MealState[] = useMemo(() => {
    const on = dayMeals.filter((m) => m.on).sort((a, b) => toMinutes(a.time) - toMinutes(b.time));
    // Logs under a meal that's since been turned off still count, under their old id.
    const known = new Set(on.map((m) => m.id));
    const orphans = items.filter((i) => !known.has(i.log.meal));
    const list = on.map((m) => {
      const mi = items.filter((i) => i.log.meal === m.id);
      if (m.id === on[on.length - 1]?.id) mi.push(...orphans);
      return { ...m, target: perMeal[m.id] ?? { ...ZERO }, items: mi, eaten: mi.reduce((s, i) => addTotals(s, i.t), { ...ZERO }) };
    });
    // Status: the LATEST meal whose time has come is "now" if it isn't ~done; otherwise the first
    // unfinished meal after it. Taking the first due meal kept a skipped breakfast as "now" all
    // afternoon (10-29); earlier uneaten meals fall to "missed" below instead.
    let nowIdx = -1;
    if (isToday) {
      // Without their own targets, a meal is open until something is logged to it (no made-up 85%).
      const own = (m: (typeof list)[number]) => m.items.some((i) => i.log.meal === m.id);
      const open = (m: (typeof list)[number]) => (hasTargets ? m.eaten.cal < m.target.cal * 0.85 : !own(m));
      let lastDue = -1;
      list.forEach((m, i) => {
        if (toMinutes(m.time) <= nowMin + 60) lastDue = i;
      });
      nowIdx = lastDue >= 0 && open(list[lastDue]) ? lastDue : list.findIndex((m, i) => i > lastDue && open(m));
    }
    return list.map((m, i) => ({
      ...m,
      status:
        (hasTargets ? m.target.cal > 0 && m.eaten.cal >= m.target.cal * 0.85 : m.items.some((i) => i.log.meal === m.id))
          ? 'done'
          : i === nowIdx
            ? 'now'
            : isToday && nowIdx >= 0 && i === nowIdx + 1
              ? 'next'
              : isToday && toMinutes(m.time) + 120 < nowMin && m.eaten.cal === 0
                ? 'missed'
                : 'later',
    }));
  }, [dayMeals, perMeal, items, isToday, nowMin, hasTargets]);

  // Pace: the calories planned for the meals whose time has passed. Each meal phases in over
  // the 90 min after its time, so 8:01 isn't a whole breakfast "behind".
  const expectedCal = isToday
    ? meals.reduce((s, m) => s + m.target.cal * Math.min(1, Math.max(0, (nowMin - toMinutes(m.time)) / PACE_RAMP_MIN)), 0)
    : targets.cal;
  // Nobody is behind on their first day of food: the pace counts from an earlier day with a log in it,
  // the same rule as water's (lib/water.ts `paced`).
  const todayNow = localDateStr();
  const paced = nutritionLogs.some((l) => l.date < todayNow && l.servings > 0);

  const recentFoods = useMemo(() => {
    const seen = new Set<string>();
    const out: Food[] = [];
    for (const l of [...nutritionLogs].reverse()) {
      if (seen.has(l.foodId)) continue;
      seen.add(l.foodId);
      const f = byId.get(l.foodId);
      if (f) out.push(f);
      if (out.length >= 30) break;
    }
    return out;
  }, [nutritionLogs, byId]);

  const addFood = useCallback(
    (food: Food, meal: string, servings: number) => {
      if (!FOOD_DB.some((f) => f.id === food.id)) {
        setNutritionCustomFoods((prev) => (prev.some((f) => f.id === food.id) ? prev : [...prev, food]));
      }
      // The entry keeps the food's nutrients as they were (per base serving), so its totals survive
      // the food's numbers changing. A log whose food is gone entirely still drops out of `items`
      // (macros and nutrients alike, as before), so the snapshot doesn't count then.
      // Every path that creates a FoodLog must snapshot foodNut(food) like this.
      const nut = foodNut(food);
      // The new entry's id, so a one-tap log can Undo exactly what it added (D2).
      const id = newFoodLogId();
      setNutritionLogs((prev) => [
        ...prev,
        { id, date, meal, foodId: food.id, servings, ...(nut ? { nut } : {}) },
      ]);
      return id;
    },
    [date, setNutritionLogs, setNutritionCustomFoods],
  );
  const setServings = useCallback(
    (logId: string, servings: number) =>
      setNutritionLogs((prev) =>
        servings <= 0 ? prev.filter((l) => l.id !== logId) : prev.map((l) => (l.id === logId ? { ...l, servings } : l)),
      ),
    [setNutritionLogs],
  );
  /** Swap a logged food for another in place (E11, MealSheet): same entry, meal and day, the new food's
   *  nutrients snapshotted as addFood does. Returns the entry as it was, for Undo (putLog). */
  const swapFood = useCallback(
    (log: FoodLog, food: Food, servings: number) => {
      if (!FOOD_DB.some((f) => f.id === food.id)) {
        setNutritionCustomFoods((prev) => (prev.some((f) => f.id === food.id) ? prev : [...prev, food]));
      }
      const nut = foodNut(food);
      const next: FoodLog = { id: log.id, date: log.date, meal: log.meal, foodId: food.id, servings, ...(nut ? { nut } : {}) };
      setNutritionLogs((prev) => prev.map((l) => (l.id === log.id ? next : l)));
    },
    [setNutritionLogs, setNutritionCustomFoods],
  );
  /** Put an entry back exactly as it was, by id (the Undo of a swap). */
  const putLog = useCallback((log: FoodLog) => setNutritionLogs((prev) => prev.map((l) => (l.id === log.id ? log : l))), [setNutritionLogs]);
  const removeLog = useCallback((logId: string) => setNutritionLogs((prev) => prev.filter((l) => l.id !== logId)), [setNutritionLogs]);
  /** Put a removed log back as it was (Undo). No-op if it is still there. */
  const restoreLog = useCallback(
    // Keyed on the log id only: a second log of the same food in that meal is a sibling,
    // not this one, so it must not block the Undo (C3 #4).
    (log: (typeof nutritionLogs)[number]) =>
      setNutritionLogs((prev) => (prev.some((l) => l.id === log.id) ? prev : [...prev, log])),
    [setNutritionLogs],
  );
  const toggleFav = useCallback(
    (id: string) => setFoodFavorites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])),
    [setFoodFavorites],
  );

  /** Save the plan and write its day targets to the synced goals, so the coach and the cloud see them. */
  const savePlan = useCallback(
    (next: NutritionPlan, own?: Pick<Goals, 'cal' | 'p' | 'c' | 'f'>) => {
      // A usual set in Quick log stays, whoever rebuilt the plan.
      setPlan((p) => (next.usuals || !p.usuals ? next : { ...next, usuals: p.usuals }));
      // A plan saved with no goal weight means none (E23): drop the onboarding copy so it isn't shown again.
      if (next.goalWeightKg == null && profileGoal != null) setProfile((p) => ({ ...p, goalWeightKg: null }));
      const t = own ?? dayTargets(next, demographics, nutritionGoals);
      setNutritionGoals((g) => ({ ...g, cal: t.cal, p: t.p, c: t.c, f: t.f }));
      // Saving a plan or Goals means these are THEIR targets now, even if they kept the suggested numbers.
      setFoodPlanBuilt(true);
    },
    [setPlan, setNutritionGoals, demographics, nutritionGoals, setFoodPlanBuilt, profileGoal, setProfile],
  );

  /** Quick log's "Your usual" for one plan meal. Only the plan's own field: targets don't move. */
  const saveUsual = useCallback(
    (meal: string, items: { foodId: string; servings: number }[]) => setPlan((p) => ({ ...p, usuals: { ...p.usuals, [meal]: items } })),
    [setPlan],
  );

  return {
    date,
    isToday,
    plan,
    saveUsual,
    /** The saved plan has loaded (until then `meals` are the default plan's). */
    planReady,
    savePlan,
    /** D6: the new pace changed their target since they last saved; show the one-time note. */
    paceChanged,
    oldCal: paceChanged ? nutritionGoals.cal : null,
    acceptPace,
    targets,
    /** False until they built a plan or set goals: show what they ate, never a target. */
    hasTargets,
    meals,
    eaten,
    fiber,
    nutrients,
    trainingDay,
    expectedCal,
    paced,
    items,
    allFoods,
    findFood,
    recentFoods,
    favorites: foodFavorites,
    toggleFav,
    addFood,
    setServings,
    removeLog,
    restoreLog,
    swapFood,
    putLog,
    demographics,
  };
}
