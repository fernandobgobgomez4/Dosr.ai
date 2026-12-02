// Gym Mode plans (lab 1CfX6NX964xFnL4acuPtYA, 11-17): the split you train, which weekdays you
// lift, and the lifts each day type starts with. Pure data + functions, no React.
//
// Fernando's calls (11-17):
// - No plan yet = Push / Pull / Legs, pre-filled from these templates (never guessed from history).
//   Onboarding's days + Gym/Home answers replace that default (planFromAnswers), never a saved plan.
// - The workout served is the NEXT ONE IN ORDER, not the weekday's: miss Tuesday and Pull is still
//   next, so nothing gets skipped. The weekdays only draw the week strip.
// - The plan syncs to the cloud (user_settings.gym_plan, migration 0033).
//
// Weights are not stored here: a lift starts from its last top set in your history.
import type { LiftSession } from './lifts';
import { topSetOf } from './lifts';

export type SplitKey = 'ppl' | 'ul' | 'fb' | 'ap' | 'bro' | 'cal' | 'custom';
export type DayKey =
  | 'push' | 'pull' | 'legs'
  | 'upper' | 'lower'
  | 'full'
  | 'ant' | 'post'
  | 'chest' | 'back' | 'shoulders' | 'arms'
  | 'cal'
  | `custom${number}`;

export type PlanLift = { exerciseId: string; sets: number; reps: number };

export type GymPlan = {
  split: SplitKey;
  /** Mon..Sun: which weekdays you lift (only draws the week strip). */
  days: boolean[];
  /** Lifts per day type. Missing day types fall back to the template. */
  lifts: Partial<Record<DayKey, PlanLift[]>>;
  /** Custom split's own day names, in order. */
  custom?: { key: DayKey; name: string }[];
  /** The day type finished most recently; the next one in order is served. */
  lastDone: DayKey | null;
  /** A split saved during a live workout: applied when that workout ends. */
  pending?: { split: SplitKey; days: boolean[] } | null;
  /** The panda's one-liners in Gym Mode (Lifts page setting). */
  coach?: boolean;
  /** The workout that ended most recently: Home keeps crediting it for the rest of that day. */
  lastWorkout?: { date: string; day: DayKey; lifts: string[]; done: string[] } | null;
  updatedAt: string;
};

export const SPLITS: Record<Exclude<SplitKey, 'custom'>, { name: string; seq: DayKey[]; why: string }> = {
  ppl: { name: 'Push / Pull / Legs', seq: ['push', 'pull', 'legs'], why: 'Push, pull and leg days in turn. Run twice, each muscle gets 2 days.' },
  ul: { name: 'Upper / Lower', seq: ['upper', 'lower'], why: 'Upper and lower days alternate. Each muscle twice a week.' },
  fb: { name: 'Full body', seq: ['full'], why: 'Whole body every session. Each muscle gets 2 to 3 days a week.' },
  ap: { name: 'Anterior / Posterior', seq: ['ant', 'post'], why: 'Front of the body, then the back. Each muscle twice a week.' },
  bro: { name: 'Bro split', seq: ['chest', 'back', 'shoulders', 'legs', 'arms'], why: 'One muscle group a day, 5 days. Lots of sets per muscle, once a week.' },
  cal: { name: 'Calisthenics', seq: ['cal'], why: 'Bodyweight only: pull-ups, dips, push-ups, rows, squats. Add reps or a belt.' },
};

/** The split each weekly day count suits best (shown as "Best fit"). */
export const BEST_FIT: Record<number, Exclude<SplitKey, 'custom'>> = { 2: 'fb', 3: 'fb', 4: 'ul', 5: 'bro', 6: 'ppl' };

/** Default weekdays for a count, Mon = 0. */
export const DEFAULT_DAYS: Record<number, boolean[]> = {
  2: [true, false, false, true, false, false, false],
  3: [true, false, true, false, true, false, false],
  4: [true, true, false, true, true, false, false],
  5: [true, true, true, false, true, true, false],
  6: [true, true, true, false, true, true, true],
};

export const DAY_NAME: Record<string, string> = {
  push: 'Push', pull: 'Pull', legs: 'Legs', upper: 'Upper', lower: 'Lower', full: 'Full body',
  ant: 'Anterior', post: 'Posterior', chest: 'Chest', back: 'Back', shoulders: 'Shoulders', arms: 'Arms', cal: 'Calisthenics',
};
/** Fits the week strip's narrow chips. */
export const DAY_SHORT: Record<string, string> = {
  push: 'Push', pull: 'Pull', legs: 'Legs', upper: 'Upper', lower: 'Lower', full: 'Full',
  ant: 'Front', post: 'Back', chest: 'Chest', back: 'Back', shoulders: 'Delts', arms: 'Arms', cal: 'Cali',
};

// Starting lifts per day type: [exercise id, sets, reps]. Ids are lib/lifts.ts ids.
const T: Record<string, [string, number, number][]> = {
  push: [['bench', 3, 8], ['incdbpress', 3, 10], ['machohp', 3, 10], ['lat', 3, 15], ['tricep', 3, 12]],
  pull: [['latpull', 3, 10], ['cabrow', 3, 10], ['facepull', 3, 15], ['hammer', 3, 12]],
  legs: [['squat', 3, 6], ['rdl', 3, 8], ['legext', 3, 12], ['calfst', 3, 15]],
  upper: [['bench', 3, 8], ['row', 3, 8], ['ohp', 3, 8], ['latpull', 3, 10], ['hammer', 2, 12]],
  lower: [['squat', 3, 6], ['rdl', 3, 8], ['legpress', 3, 10], ['legcurl', 3, 12], ['calfst', 3, 15]],
  full: [['squat', 3, 6], ['bench', 3, 8], ['row', 3, 8], ['ohp', 2, 8], ['legcurl', 2, 12]],
  ant: [['squat', 3, 6], ['bench', 3, 8], ['ohp', 3, 8], ['legext', 3, 12], ['curl', 3, 10]],
  post: [['rdl', 3, 8], ['row', 3, 8], ['pullup', 3, 8], ['legcurl', 3, 12], ['tricep', 3, 12]],
  chest: [['bench', 4, 8], ['incdbpress', 3, 10], ['dbfly', 3, 12], ['dip', 3, 10]],
  back: [['pullup', 4, 8], ['row', 4, 8], ['latpull', 3, 10], ['cabrow', 3, 10]],
  shoulders: [['ohp', 4, 6], ['lat', 4, 15], ['facepull', 3, 15], ['dbohp', 3, 10]],
  arms: [['curl', 4, 10], ['tricep', 4, 12], ['hammer', 3, 12], ['ropepush', 3, 12]],
  cal: [['pullup', 4, 8], ['dip', 4, 10], ['pushup', 3, 20], ['invrow', 3, 12], ['airsq', 3, 20]],
};

export const templateFor = (day: DayKey): PlanLift[] =>
  (T[day] ?? []).map(([exerciseId, sets, reps]) => ({ exerciseId, sets, reps }));

export function defaultPlan(): GymPlan {
  return { split: 'ppl', days: DEFAULT_DAYS[6].slice(), lifts: {}, lastDone: null, pending: null, updatedAt: new Date(0).toISOString() };
}

// A plan built from onboarding answers is stamped 1 ms after the bare default: it beats an
// untouched default (here or in the cloud) and loses to any plan the user saved or trained on,
// since every edit and finished workout stamps the real time.
const SEEDED_AT = new Date(1).toISOString();

/** Nobody has chosen this plan yet: the bare default or the onboarding seed. */
export const isUntouched = (plan: GymPlan) => plan.updatedAt <= SEEDED_AT;

/** The starting plan from onboarding (first-run inspection #2): the "Best fit" split for the days
 * they tapped (1 day = Full body, 7 = PPL), Calisthenics if they train at home, on those weekdays. */
export function planFromAnswers(trainingDays: number[], trainsAt: 'gym' | 'home' | 'both' | null): GymPlan {
  if (!trainingDays.length) return defaultPlan();
  const split = trainsAt === 'home' ? 'cal' : BEST_FIT[Math.min(6, Math.max(2, trainingDays.length))];
  const days = [0, 1, 2, 3, 4, 5, 6].map((d) => trainingDays.includes(d));
  return { ...defaultPlan(), split, days, updatedAt: SEEDED_AT };
}

/** The day types of a plan's split, in order. */
export function sequence(plan: GymPlan): DayKey[] {
  if (plan.split === 'custom') return (plan.custom ?? []).map((d) => d.key);
  return SPLITS[plan.split].seq;
}

export const splitName = (plan: GymPlan) => (plan.split === 'custom' ? 'My split' : SPLITS[plan.split].name);

export function dayName(plan: GymPlan, day: DayKey): string {
  return plan.custom?.find((d) => d.key === day)?.name ?? DAY_NAME[day] ?? 'Lift day';
}

/** The next day type in order after the last one finished. */
export function nextDay(plan: GymPlan): DayKey | null {
  const seq = sequence(plan);
  if (!seq.length) return null;
  const i = plan.lastDone ? seq.indexOf(plan.lastDone) : -1;
  return seq[(i + 1) % seq.length];
}

/** The lifts for a day type: your edits, else the template. */
export function liftsFor(plan: GymPlan, day: DayKey): PlanLift[] {
  return plan.lifts[day] ?? templateFor(day);
}

/** The week strip: each weekday's day type ('rest' when off), filled in order. */
export function weekStrip(plan: GymPlan): (DayKey | 'rest')[] {
  const seq = sequence(plan);
  let n = 0;
  return plan.days.map((on) => (on && seq.length ? seq[n++ % seq.length] : 'rest'));
}

/** A split saved mid-workout waits until the workout ends. */
export function applyPending(plan: GymPlan): GymPlan {
  if (!plan.pending) return plan;
  return { ...plan, split: plan.pending.split, days: plan.pending.days, lastDone: null, pending: null, updatedAt: new Date().toISOString() };
}

/** Last time's top set for a lift (kg), or undefined when it's new to you. */
export function lastTop(sessions: LiftSession[], exerciseId: string, beforeDate?: string) {
  const s = sessions
    .filter((x) => x.exerciseId === exerciseId && x.sets.length && (!beforeDate || x.date < beforeDate))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))[0];
  return s ? { session: s, top: topSetOf(s.sets)! } : undefined;
}

/** Parse a cloud or stored value back into a plan; null when it isn't one. */
export function revivePlan(v: unknown): GymPlan | null {
  if (!v || typeof v !== 'object') return null;
  const p = v as Partial<GymPlan>;
  if (typeof p.split !== 'string' || !Array.isArray(p.days) || p.days.length !== 7) return null;
  // A split this version doesn't know (written by a newer app) falls back instead of crashing.
  const split: SplitKey = p.split === 'custom' || p.split in SPLITS ? (p.split as SplitKey) : 'ppl';
  return {
    split,
    days: p.days.map(Boolean),
    lifts: p.lifts && typeof p.lifts === 'object' ? p.lifts : {},
    custom: Array.isArray(p.custom) ? p.custom : undefined,
    lastDone: (p.lastDone as DayKey) ?? null,
    pending: p.pending ?? null,
    coach: p.coach !== false,
    lastWorkout: p.lastWorkout ?? null,
    updatedAt: typeof p.updatedAt === 'string' ? p.updatedAt : new Date(0).toISOString(),
  };
}
