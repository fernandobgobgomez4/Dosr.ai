// Nutrition onboarding (canvas Start, Voice, 1–7, Your plan). Every answer lives
// in ONE object held by the route, so going back never loses anything. The pure
// functions here turn the answers into the app's real plan, profile and water
// settings; they never invent nutrition math, they call lib/nutritionPlan.
//
// Where the walkthrough lives in the app is undecided (Food vs Learn), so it's
// all in this folder plus one route; `useNutritionOnboarded` is the only flag
// the rest of the app reads (Today shows "Build your plan" until it's true).
import { usePersistentState } from '../../../lib/storage';
import { scopedKey, useLocalUserId } from '../../../lib/localUserId';
import { localDateStr } from '../../../lib/dates';
import { isUnderweight, type ActivityId, type Demographics, type Gender } from '../../../lib/demographics';
import { DEFAULT_MEALS, NUTRITION_ONBOARDED_KEY, PACE_PCT, goalWeightOf, safePhase, type MealKind, type NutritionPlan, type Phase, type PlanMeal, type Training } from '../../../lib/nutritionPlan';
import type { CoffeeCount, WaterButton } from '../../../lib/water';
import type { Profile } from '../../../lib/profile';
import { parseNum } from '../../../lib/numericField';
import { voiceAvailable } from '../../../lib/voice';

export const ONBOARDED_KEY = NUTRITION_ONBOARDED_KEY;
/** The answers themselves, kept so the plan builder and fill-ins can read the notes later. */
export const ANSWERS_KEY = 'nutritionOnboardingAnswers_v1';
/** The "Build your plan" card on Today was closed without doing the walkthrough. Goals still links to it. */
export const CARD_HIDDEN_KEY = 'nutritionOnboardingCardHidden_v1';
/** Voice works when this build has the recognizer (build 28+) and the phone supports it. Off hides every mic (App Review 2.1). */
export const voiceReady = () => voiceAvailable();

export function useNutritionOnboarded() {
  const { userId } = useLocalUserId();
  return usePersistentState<boolean>(scopedKey(ONBOARDED_KEY, userId), false);
}
export function useOnboardingCardHidden() {
  const { userId } = useLocalUserId();
  return usePersistentState<boolean>(scopedKey(CARD_HIDDEN_KEY, userId), false);
}
export function useSavedAnswers() {
  const { userId } = useLocalUserId();
  return usePersistentState<Answers | null>(scopedKey(ANSWERS_KEY, userId), null);
}

const LB = 2.20462;

export type Goal = 'fat' | 'muscle' | 'both' | 'maintain' | 'other';
export type By = 'date' | 'safe' | 'best' | 'norush';
export type SessionType = 'Lift' | 'Cardio' | 'Sport' | 'Mobility' | 'Other';
/** time null = "varies". */
export type Session = { id: string; type: SessionType; time: string | null; mins: number };
export type ObMeal = { id: string; label: string; kind: MealKind; on: boolean; time: string | null; share: number; offset?: number };
export type DayType = 'sitting' | 'feet' | 'physical' | 'notworking' | 'student';
export type Steps = 'lt5' | '5to8' | '8to12' | '12plus' | 'unknown';
export type Sizing = 'plan' | 'bigBreakfast' | 'bigDinner' | 'even' | 'each';

export type Answers = {
  goal: Goal | null;
  goalText: string;
  units: 'imperial' | 'metric';
  weightNow: string;
  weightGoal: string;
  by: By;
  targetDate: string | null;
  heightCm: number | null;
  /** The height / weight here is still the average onboarding filled in, not theirs. Typing one clears it. */
  heightGuessed?: boolean;
  weightGuessed?: boolean;
  age: number | null;
  gender: Gender;
  bodyFat: number | null;
  bfMethod: 'scale' | 'dexa' | 'calipers' | 'eyeballed';
  dayType: DayType;
  steps: Steps;
  sameWeek: boolean;
  /** Mon … Sun. */
  week: Session[][];
  variesAsk: boolean;
  meals: ObMeal[];
  sizing: Sizing;
  avoid: string[];
  cooking: 'cook' | 'prep' | 'quick';
  pantry: string[];
  groceryRun: 'weekly' | 'twice' | 'whenever';
  water: { buttons: WaterButton[]; wake: string; wakeTo?: string; bed: string; bedTo?: string; weekend?: { wake: string; wakeTo?: string; bed: string; bedTo?: string }; units: 'oz' | 'ml'; coffee: CoffeeCount; nudge: boolean };
  notes: string;
  tags: string[];
};

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const SESSION_TYPES: SessionType[] = ['Lift', 'Cardio', 'Sport', 'Mobility', 'Other'];
export const sid = () => `s${Date.now().toString(36)}${Math.round(Math.random() * 1e4)}`;

export const DEFAULT_OB_MEALS: ObMeal[] = [
  { id: 'breakfast', label: 'Breakfast', kind: 'regular', on: true, time: '07:45', share: 3 },
  { id: 'lunch', label: 'Lunch', kind: 'regular', on: true, time: '12:30', share: 3 },
  { id: 'pre', label: 'Pre-workout', kind: 'pre', on: true, time: null, share: 2, offset: -60 },
  { id: 'post', label: 'Post-workout', kind: 'post', on: true, time: null, share: 2, offset: 0 },
  { id: 'dinner', label: 'Dinner', kind: 'regular', on: true, time: '19:00', share: 3 },
  { id: 'snack', label: 'Snacks', kind: 'snack', on: true, time: null, share: 1 },
];

/** "Small appetite" is no longer a chip (D15): dropped from earlier answers, since nothing could turn it off. */
export const liveTags = (tags: string[] | undefined) => (tags ?? []).filter((t) => t !== 'Small appetite');

/** Starting answers, pre-filled from whatever the app already knows. */
// Onboarding's "Foods you skip" chips, in this walk's own words ('No dairy', 'Vegetarian').
const AVOID_FROM_ONBOARDING: Record<string, string> = { Meat: 'Vegetarian', Dairy: 'No dairy' };

export function initialAnswers(opts: {
  demo: Demographics | null;
  metric: boolean;
  plan: NutritionPlan;
  water: { buttons: WaterButton[]; wake?: string; wakeTo?: string; bed?: string; bedTo?: string; weekend?: Answers['water']['weekend']; units: 'oz' | 'ml'; coffee?: CoffeeCount; nudge: boolean };
  /** The main onboarding's answers (lib/profile.ts). They fill only what the plan doesn't already hold. */
  profile?: Profile | null;
}): Answers {
  const { demo, metric, plan, water, profile } = opts;
  const toW = (kg?: number | null) => (kg ? String(metric ? Math.round(kg * 10) / 10 : Math.round(kg * LB)) : ''); // D5: kg to 0.1
  const t = plan.training;
  // Training days: the plan's own if it has them, else the days tapped in onboarding (0 = Monday, like DAYS).
  const fromProfile = !t?.days.length && !!profile?.trainingDays.length;
  const week: Session[][] = DAYS.map((_, i) => {
    if (fromProfile) return profile!.trainingDays.includes(i) ? [{ id: sid(), type: 'Lift', time: null, mins: 60 }] : [];
    const day = (i + 1) % 7;
    return t?.days.includes(day) ? [{ id: sid(), type: 'Lift', time: t.time, mins: 60 }] : [];
  });
  const planGoal: Goal | null = plan.mode === 'body' ? (plan.phase === 'cut' ? 'fat' : plan.phase === 'recomp' ? 'both' : plan.phase === 'maintain' ? 'maintain' : 'muscle') : null;
  const meals = DEFAULT_OB_MEALS.map((m) => {
    const have = plan.meals.find((p) => p.id === m.id || (p.kind === m.kind && m.kind !== 'regular'));
    return have ? { ...m, on: have.on, time: m.kind === 'pre' || m.kind === 'post' ? null : have.time, share: have.share } : m;
  });
  return {
    goal: planGoal ?? profile?.direction ?? null,
    goalText: '',
    units: metric ? 'metric' : 'imperial',
    weightNow: toW(demo?.weightKg),
    weightGoal: toW(goalWeightOf(plan, profile?.goalWeightKg)),
    by: plan.targetDate ? 'date' : 'best',
    targetDate: plan.targetDate,
    heightCm: demo?.heightCm ?? null,
    heightGuessed: demo?.heightGuessed,
    weightGuessed: demo?.weightGuessed,
    age: demo?.age ?? null,
    gender: demo?.gender ?? null,
    bodyFat: null,
    bfMethod: 'scale',
    dayType: 'sitting',
    steps: '5to8',
    sameWeek: true,
    week,
    variesAsk: true,
    meals,
    sizing: 'plan',
    avoid: (profile?.avoid ?? []).map((v) => AVOID_FROM_ONBOARDING[v] ?? `No ${v.toLowerCase()}`),
    cooking: 'cook',
    pantry: [],
    groceryRun: 'weekly',
    water: { buttons: water.buttons, wake: water.wake ?? '07:00', wakeTo: water.wakeTo, bed: water.bed ?? '22:30', bedTo: water.bedTo, weekend: water.weekend, units: water.units, coffee: water.coffee ?? 'half', nudge: water.nudge },
    notes: '',
    tags: [],
  };
}

// ── Answers → the app ────────────────────────────────────────────────────────
export const weightKgOf = (a: Answers, which: 'now' | 'goal') => {
  const v = parseNum(which === 'now' ? a.weightNow : a.weightGoal);
  return v > 0 ? (a.units === 'metric' ? v : v / LB) : null;
};

/** Under BMI 18.5 on these answers (D15): no fat loss or recomp to pick. */
export const lowWeight = (a: Answers) => isUnderweight(bodyOf(a));
const bodyOf = (a: Answers) => ({ heightCm: a.heightCm, weightKg: weightKgOf(a, 'now'), heightGuessed: a.heightGuessed, weightGuessed: a.weightGuessed });
export const isCutGoal = (g: Goal | null) => g === 'fat' || g === 'both';

export function phaseOf(a: Answers): Phase {
  return safePhase(askedPhase(a), bodyOf(a));
}
function askedPhase(a: Answers): Phase {
  if (a.goal === 'fat') return 'cut';
  if (a.goal === 'muscle') return 'leanbulk';
  if (a.goal === 'both') return 'recomp';
  if (a.goal === 'maintain') return 'maintain';
  // "Something else": read the weights if both are there.
  const now = weightKgOf(a, 'now'), goal = weightKgOf(a, 'goal');
  if (now && goal) return goal < now - 1 ? 'cut' : goal > now + 1 ? 'leanbulk' : 'maintain';
  return 'maintain';
}

/**
 * Everyday movement → the activity levels the maintenance estimate uses
 * (lib/demographics ACTIVITY_FACTORS). Job + steps + how often you train.
 */
export function activityOf(a: Answers): ActivityId {
  const job = { sitting: 0, student: 0.5, notworking: 0.5, feet: 1.5, physical: 2.5 }[a.dayType];
  const steps = { lt5: 0, '5to8': 0.5, '8to12': 1, '12plus': 1.5, unknown: 0.5 }[a.steps];
  const sessions = a.week.reduce((s, d) => s + d.length, 0);
  const train = sessions >= 6 ? 1.5 : sessions >= 3 ? 1 : sessions >= 1 ? 0.5 : 0;
  const score = job + steps + train;
  return score < 1 ? 'sedentary' : score < 2 ? 'light' : score < 3 ? 'moderate' : score < 4 ? 'active' : 'athlete';
}

/** Training days and the usual time, in the plan's shape (0 = Sunday). */
export function trainingOf(a: Answers): Training | undefined {
  const days: number[] = [];
  const times: string[] = [];
  a.week.forEach((sessions, i) => {
    if (!sessions.length) return;
    days.push((i + 1) % 7);
    const main = sessions.find((s) => s.type === 'Lift') ?? sessions[0];
    if (main.time) times.push(main.time);
  });
  if (!days.length) return undefined;
  const counts = new Map<string, number>();
  for (const t of times) counts.set(t, (counts.get(t) ?? 0) + 1);
  const time = [...counts.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? '17:00';
  return { days: days.sort(), time };
}

const SIZING: Record<Exclude<Sizing, 'each'>, (m: ObMeal) => number> = {
  plan: (m) => (m.kind === 'snack' ? 1 : m.kind === 'regular' ? 3 : 2),
  bigBreakfast: (m) => (m.id === 'breakfast' ? 4 : m.kind === 'snack' ? 1 : m.kind === 'regular' ? 3 : 2),
  bigDinner: (m) => (m.id === 'dinner' ? 4 : m.kind === 'snack' ? 1 : m.kind === 'regular' ? 3 : 2),
  even: (m) => (m.kind === 'snack' ? 1 : 3),
};

/** The plan's meals. The standard ids stay, so old logs land in the right meal. */
export function mealsOf(a: Answers, training: Training | undefined): PlanMeal[] {
  const trainMin = training ? toMin(training.time) : 17 * 60;
  return a.meals
    .filter((m) => training || (m.kind !== 'pre' && m.kind !== 'post'))
    .map((m) => {
      const time =
        m.time ??
        (m.kind === 'pre' ? fromMin(trainMin + (m.offset ?? -60)) : m.kind === 'post' ? fromMin(trainMin + 30 + (m.offset ?? 0)) : m.kind === 'snack' ? '15:30' : '12:00');
      const id = m.kind === 'snack' ? 'snack' : m.id;
      return { id, label: m.label, time, share: a.sizing === 'each' ? m.share : SIZING[a.sizing](m), kind: m.kind, on: m.on };
    });
}

/**
 * The target date the pace choice implies. A date is used as given; the others
 * set a weekly rate from body weight (D5: "as soon as is safe" = the top of the cited zone, 1%/wk to lose or
 * 0.5%/wk to gain; "no rush" = the gentle end, 0.5% / 0.25%; sources at PACE_PCT) and let
 * the plan's own math (lib/nutritionPlan dayTargets) do the rest; "whatever's
 * best" leaves the phase's default pace.
 */
export function targetDateOf(a: Answers): string | null {
  if (a.by === 'date') return a.targetDate;
  if (a.by === 'best') return null;
  const now = weightKgOf(a, 'now'), goal = weightKgOf(a, 'goal');
  if (!now || !goal || Math.abs(now - goal) < 0.5) return null;
  const zone = goal < now ? PACE_PCT.loss : PACE_PCT.gain;
  // Capped at what dayTargets can set (cut 1000 kcal/day = 2 lb/wk, gain 500 = 1 lb/wk), so the date stays reachable.
  const lbPerWeek = Math.min(goal < now ? 2 : 1, now * LB * (a.by === 'safe' ? zone.fast : zone.gentle));
  const weeks = Math.max(2, (Math.abs(now - goal) * LB) / lbPerWeek);
  return localDateStr(new Date(Date.now() + weeks * 7 * 86_400_000));
}

/** The answers as a plan. `prev` keeps what the walkthrough doesn't ask: the macro preset, and the start date while the phase stays the same. */
export function planOf(a: Answers, prev?: NutritionPlan): NutritionPlan {
  const training = trainingOf(a);
  const phase = phaseOf(a);
  return {
    mode: 'body',
    phase,
    startDate: prev?.startDate && prev.mode === 'body' && prev.phase === phase ? prev.startDate : localDateStr(),
    goalWeightKg: weightKgOf(a, 'goal'),
    targetDate: targetDateOf(a),
    preset: prev?.preset ?? 'high',
    meals: mealsOf(a, training).length ? mealsOf(a, training) : DEFAULT_MEALS,
    training,
  };
}

/**
 * Starting answers for a walkthrough that was done before: the app's current settings (Goals and
 * Water may have changed them since), plus the earlier answers the settings don't hold (notes,
 * tags, cooking, pantry picks, body-fat, steps). The earlier training week is kept only while it
 * still matches the plan's training days.
 */
export function redoAnswers(saved: Answers, fresh: Answers, plan: NutritionPlan): Answers {
  const sameTraining = JSON.stringify(trainingOf(saved) ?? null) === JSON.stringify(plan.training ?? null);
  return {
    ...fresh,
    goalText: saved.goalText,
    bodyFat: saved.bodyFat,
    bfMethod: saved.bfMethod,
    dayType: saved.dayType,
    steps: saved.steps,
    sameWeek: sameTraining ? saved.sameWeek : fresh.sameWeek,
    week: sameTraining ? saved.week : fresh.week,
    variesAsk: saved.variesAsk,
    sizing: saved.sizing,
    avoid: saved.avoid,
    cooking: saved.cooking,
    pantry: saved.pantry,
    groceryRun: saved.groceryRun,
    notes: saved.notes,
    tags: liveTags(saved.tags),
  };
}

export function demographicsOf(a: Answers, prev: Demographics | null): Demographics | null {
  const weightKg = weightKgOf(a, 'now') ?? prev?.weightKg;
  const heightCm = a.heightCm ?? prev?.heightCm;
  const age = a.age ?? prev?.age;
  if (!weightKg || !heightCm || !age) return prev;
  const heightGuessed = (a.heightCm ? a.heightGuessed : prev?.heightGuessed) ? true : undefined;
  const weightGuessed = (weightKgOf(a, 'now') ? a.weightGuessed : prev?.weightGuessed) ? true : undefined;
  return { ...(prev ?? {}), age, gender: a.gender ?? prev?.gender ?? null, heightCm, weightKg, heightGuessed, weightGuessed, activity: activityOf(a) };
}

export function toMin(hhmm: string) {
  const [h, m] = hhmm.split(':').map((x) => parseInt(x, 10));
  return (h || 0) * 60 + (m || 0);
}
export function fromMin(mins: number) {
  const m = ((Math.round(mins) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
/** "4:00p", the canvas's short clock. */
export function clock(hhmm: string) {
  const mins = toMin(hhmm);
  const h = Math.floor(mins / 60), m = mins % 60;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}${h < 12 ? 'a' : 'p'}`;
}

/** What the onboarding told us, as one line for the AI (fill-ins, week plans). Empty when nothing was said. */
export function aboutMe(a: Answers | null): string {
  if (!a) return '';
  return [
    a.notes.trim(),
    a.tags.length ? a.tags.join(', ') : '',
    a.avoid.length ? `Doesn't eat: ${a.avoid.join(', ')}` : '',
    a.cooking === 'prep' ? 'Meal preps on Sundays' : a.cooking === 'quick' ? 'Mostly quick meals or takeout' : '',
  ]
    .filter(Boolean)
    .join('. ');
}
