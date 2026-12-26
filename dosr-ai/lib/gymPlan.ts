// Gym Mode plans (lab 1CfX6NX964xFnL4acuPtYA, 11-17): the split you train, which weekdays you
// lift, and the lifts each day type starts with. Pure data + functions, no React.
//
// Fernando's calls (11-17):
// - No plan yet = a starter day (12-26, everyone gets one): full body from these templates, or their home
//   day. It is served, never saved as their pick, and called a starter everywhere (withStarter).
//   Onboarding's days + Gym/Home answers replace that default (planFromAnswers), never a saved plan.
// - The workout served is the NEXT ONE IN ORDER, not the weekday's: miss Tuesday and Pull is still
//   next, so nothing gets skipped. The weekdays only draw the week strip.
// - The plan syncs to the cloud (user_settings.gym_plan, migration 0033).
//
// Weights are not stored here: a lift starts from its last top set in your history.
import type { LiftSession } from './lifts';
import { topSetOf } from './lifts';
import { localDateStr } from './dates';

export type SplitKey = 'ppl' | 'ul' | 'fb' | 'ap' | 'bro' | 'cal' | 'home' | 'custom';
export type DayKey =
  | 'push' | 'pull' | 'legs'
  | 'upper' | 'lower'
  | 'full'
  | 'ant' | 'post'
  | 'chest' | 'back' | 'shoulders' | 'arms'
  | 'cal'
  | 'home'
  | `custom${number}`;

export type PlanLift = { exerciseId: string; sets: number; reps: number };

export type GymPlan = {
  split: SplitKey;
  /** Mon..Sun: which weekdays you lift (draws the week strip; off days are rest days once chosen). */
  days: boolean[];
  /** They picked these weekdays (onboarding or the split setup). The default's days never make rest days. */
  daysChosen?: boolean;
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
  /** Lifting level from onboarding (0 New, 1 Some, 2 Experienced; E21). Picks beginner-safe template
   *  lifts and where a new lift's weight starts (lib/startLoad.ts). Missing = not asked yet. */
  level?: 0 | 1 | 2;
  /** The starter day (withStarter): theirs to train and edit, but not a split they picked. A split they save ends it. */
  starter?: boolean;
  updatedAt: string;
};

// `why` says what the split IS; how often each muscle is hit depends on the days a week, so
// splitWhy() adds that from the count (E21: the old copy promised "2 days" at any count).
export const SPLITS: Record<Exclude<SplitKey, 'custom'>, { name: string; seq: DayKey[]; why: string }> = {
  ppl: { name: 'Push / Pull / Legs', seq: ['push', 'pull', 'legs'], why: 'Push, pull and leg days in turn.' },
  ul: { name: 'Upper / Lower', seq: ['upper', 'lower'], why: 'Upper and lower days alternate.' },
  fb: { name: 'Full body', seq: ['full'], why: 'Whole body every session.' },
  ap: { name: 'Anterior / Posterior', seq: ['ant', 'post'], why: 'Front of the body, then the back.' },
  bro: { name: 'Bro split', seq: ['chest', 'back', 'shoulders', 'legs', 'arms'], why: 'One muscle group a day. Lots of sets per muscle in one go.' },
  cal: { name: 'Calisthenics', seq: ['cal'], why: 'Bodyweight only: pull-ups, dips, push-ups, rows, squats. Add reps or a belt.' },
  home: { name: 'Home full body', seq: ['home'], why: 'No equipment needed: squats, push-ups, bridges and core. A bar or dumbbells add to it.' },
};

/** How many times a week each muscle gets trained on this split at `days` a week (rounded down to
 *  half a time): days ÷ the split's length. Calisthenics and Home are full-body days. */
export function timesPerWeek(split: Exclude<SplitKey, 'custom'>, days: number): number {
  return Math.floor((days / SPLITS[split].seq.length) * 2) / 2;
}

/** The split's line for a day count: what it is + how often each muscle is hit at that count. */
export function splitWhy(split: Exclude<SplitKey, 'custom'>, days: number): string {
  const x = timesPerWeek(split, days);
  const often = x < 1 ? 'each muscle less than once a week' : x === 1 ? 'each muscle once a week' : `each muscle about ${x === Math.floor(x) ? x : x.toFixed(1)} times a week`;
  return `${SPLITS[split].why} At ${days} days: ${often}.`;
}

/** The split each weekly day count suits best (shown as "Best fit"). Every pick trains each muscle
 *  about twice a week or more, the frequency the evidence favours for growth when weekly sets match
 *  (Schoenfeld, Ogborn & Krieger, Sports Med 2016). E21: 5 days was the Bro split (each muscle once a
 *  week); it is now Upper / Lower (2.5×). The Bro split stays on the list for anyone who wants it. */
export const BEST_FIT: Record<number, Exclude<SplitKey, 'custom'>> = { 2: 'fb', 3: 'fb', 4: 'ul', 5: 'ul', 6: 'ppl' };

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
  home: 'Full body',
};
/** Fits the week strip's narrow chips. */
export const DAY_SHORT: Record<string, string> = {
  push: 'Push', pull: 'Pull', legs: 'Legs', upper: 'Upper', lower: 'Lower', full: 'Full',
  ant: 'Front', post: 'Back', chest: 'Chest', back: 'Back', shoulders: 'Delts', arms: 'Arms', cal: 'Cali', home: 'Full',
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
  // No equipment, new to lifting (homeDay builds the rest from what they have and their level).
  home: [['airsq', 3, 12], ['incpushup', 3, 8], ['gbridge', 3, 12], ['deadbug', 3, 10]],
};

// New lifters (level 0, E21): no bodyweight pull-ups or dips in a template. Most beginners can't do
// one clean rep, and Gym Mode would serve 3×8 of them. Pull-ups become a lat pulldown (a neutral-grip
// one if the day already has a pulldown), dips become incline push-ups, both loadable from light.
// Calisthenics gets its own beginner day built from rows and push-up progressions.
const BEGINNER_SWAP: Record<string, string> = { pullup: 'latpull', dip: 'incpushup' };
const BEGINNER_CAL: [string, number, number][] = [['invrow', 3, 8], ['incpushup', 3, 10], ['airsq', 3, 15], ['gbridge', 3, 12], ['deadbug', 3, 10]];

export function templateFor(day: DayKey, level?: 0 | 1 | 2): PlanLift[] {
  const rows = level === 0 && day === 'cal' ? BEGINNER_CAL : T[day] ?? [];
  const out: PlanLift[] = [];
  for (const [id, sets, reps] of rows) {
    let exerciseId = level === 0 ? BEGINNER_SWAP[id] ?? id : id;
    if (exerciseId !== id && rows.some(([x]) => x === exerciseId)) exerciseId = exerciseId === 'latpull' ? 'neutralpull' : 'pushup';
    out.push({ exerciseId, sets, reps: exerciseId === id ? reps : Math.max(reps, 10) });
  }
  return out;
}

/** What a home trainer has (onboarding). None = bodyweight only. */
export type HomeGear = 'bar' | 'weights';

/** A home full-body day from what they own and their lifting level (0 = New). Every lift is one
 * the app has in 3D, counted in reps (no timed holds: Gym Mode logs reps). Fernando 12-02: no
 * equipment, or no answer, = a no-equipment beginner day. */
export function homeDay(gear: HomeGear[], level: 0 | 1 | 2 | undefined): PlanLift[] {
  const bar = gear.includes('bar');
  const dbs = gear.includes('weights');
  const isNew = !level;
  if (!bar && !dbs && isNew) return templateFor('home');
  const rows: ([string, number, number] | null)[] = [
    dbs ? ['gobletsq', 3, 10] : ['airsq', 3, isNew ? 12 : 20],
    isNew ? ['incpushup', 3, 8] : ['pushup', 3, 12],
    // E21: a new lifter with a bar does inverted rows under it, not chin-ups (most can't do one yet).
    bar ? (isNew ? ['invrow', 3, 8] : ['pullup', 3, 8]) : dbs ? ['dbrow', 3, 10] : null,
    dbs ? ['dbrdl', 3, 10] : isNew ? ['gbridge', 3, 12] : ['slhipth', 3, 10],
    isNew ? null : dbs ? ['dbohp', 3, 10] : ['pikepush', 3, 8],
    isNew ? ['deadbug', 3, 10] : bar ? ['hangleg', 3, 10] : ['revcrunch', 3, 12],
  ];
  return rows.filter((r): r is [string, number, number] => !!r).map(([exerciseId, sets, reps]) => ({ exerciseId, sets, reps }));
}

export function defaultPlan(): GymPlan {
  return { split: 'ppl', days: DEFAULT_DAYS[6].slice(), lifts: {}, lastDone: null, pending: null, updatedAt: new Date(0).toISOString() };
}

// A plan built from onboarding answers is stamped 1 ms after the bare default: it beats an
// untouched default (here or in the cloud) and loses to any plan the user saved or trained on,
// since every edit and finished workout stamps the real time.
const SEEDED_AT = new Date(1).toISOString();

/** A plan shaped before the account existed, for that account: it beats an untouched plan and loses to any
 * plan the account really saved, which may still be on its way from the cloud. */
export const carriedPlan = (plan: GymPlan): GymPlan => ({ ...plan, updatedAt: new Date(2).toISOString() });

/** Nobody has chosen this plan yet: the bare default or the onboarding seed. */
export const isUntouched = (plan: GymPlan) => plan.updatedAt <= SEEDED_AT;

/** Onboarding's days may replace this plan: untouched, or only the home day the "Where do you lift?" question built. */
export const canReseed = (plan: GymPlan) => isUntouched(plan) || isStarter(plan) || (plan.split === 'home' && !plan.daysChosen && !plan.lastDone && !plan.lastWorkout);

/** The starting plan from onboarding (first-run inspection #2): the "Best fit" split for the days
 * they tapped (1 day = Full body, 7 = PPL) on those weekdays. Home only: a home full-body day
 * built from the equipment they have (none = bodyweight) and their lifting level. */
export function planFromAnswers(
  trainingDays: number[],
  trainsAt: 'gym' | 'home' | 'both' | null,
  gear: HomeGear[] = [],
  level?: 0 | 1 | 2,
  /** D29: the split from Your split (DOSR's pick, its alternative, or their own). Absent = the day count's best fit. */
  pick?: Exclude<SplitKey, 'custom'>,
): GymPlan {
  if (!trainingDays.length) return defaultPlan();
  const days = [0, 1, 2, 3, 4, 5, 6].map((d) => trainingDays.includes(d));
  if (pick && pick !== 'home') return { ...defaultPlan(), split: pick, days, daysChosen: true, ...(level != null ? { level } : {}), updatedAt: SEEDED_AT };
  if (trainsAt === 'home' || pick === 'home') return { ...defaultPlan(), split: 'home', days, daysChosen: true, lifts: { home: homeDay(gear, level) }, ...(level != null ? { level } : {}), updatedAt: SEEDED_AT };
  const split = BEST_FIT[Math.min(6, Math.max(2, trainingDays.length))];
  return { ...defaultPlan(), split, days, daysChosen: true, ...(level != null ? { level } : {}), updatedAt: SEEDED_AT };
}

/** The day types of a plan's split, in order. */
export function sequence(plan: GymPlan): DayKey[] {
  if (plan.split === 'custom') return (plan.custom ?? []).map((d) => d.key);
  return SPLITS[plan.split].seq;
}

export const splitName = (plan: GymPlan) => (isStarter(plan) ? 'Starter' : plan.split === 'custom' ? 'My split' : SPLITS[plan.split].name);

export function dayName(plan: GymPlan, day: DayKey): string {
  if (isStarter(plan)) return 'Starter'; // never named as if they picked it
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
  return plan.lifts[day] ?? templateFor(day, plan.level);
}

/** Weekday index, Mon = 0 (the plan's own order). */
const weekdayOf = (d: Date) => (d.getDay() + 6) % 7;

/** Their weekdays are a real choice (onboarding's answers or the split setup), with at least one day
 * on and one off. The default's six days were never picked, so they never make a rest day, even
 * after a workout or an edit stamps the plan. */
// A plan still exactly as onboarding seeded it counts too (plans saved before the flag existed).
const hasRestDays = (plan: GymPlan) => (plan.daysChosen === true || plan.updatedAt === SEEDED_AT) && plan.days.some(Boolean) && !plan.days.every(Boolean);

// The plan every phone starts with, or its home day. A split or days saved before the daysChosen flag existed (1.0.7) differ.
const asGiven = (plan: GymPlan) =>
  !plan.pending && plan.days.every((on, i) => on === DEFAULT_DAYS[6][i]) && (plan.split === 'home' || (plan.split === 'ppl' && !Object.keys(plan.lifts).length));

/** They never picked lift days, changed a day's lifts or trained a planned day: the default isn't theirs.
 * (Answering "Home" to where they lift is not a plan.) */
const neverPicked = (plan: GymPlan): boolean =>
  !plan.daysChosen && !hasRestDays(plan) && !plan.lastDone && !plan.lastWorkout && asGiven(plan);

/** The lifts come from the starter day, not from a split they picked. */
export const isStarter = (plan: GymPlan): boolean => !!plan.starter || neverPicked(plan);

/** The plan to serve (AppDataContext hands every screen this one): theirs as it is, else the starter day,
 * full body at a gym (also when we don't know) or their home day built from what they own. */
export function withStarter(plan: GymPlan, where?: { trainsAt?: 'gym' | 'home' | 'both' | null; gear?: HomeGear[]; level?: 0 | 1 | 2 }): GymPlan {
  if (plan.starter || !neverPicked(plan)) return plan;
  if (plan.split === 'home') return { ...plan, starter: true };
  const level = plan.level ?? where?.level;
  const home = where?.trainsAt === 'home';
  return { ...plan, split: home ? 'home' : 'fb', lifts: home ? { home: homeDay(where?.gear ?? [], level) } : {}, starter: true };
}

const sameLifts = (a: PlanLift[], b: PlanLift[]) => a.length === b.length && a.every((r, i) => r.exerciseId === b[i].exerciseId && r.sets === b[i].sets && r.reps === b[i].reps);
const LEVELS = [undefined, 0, 1, 2] as const;
const GEAR: HomeGear[][] = [[], ['weights'], ['bar'], ['weights', 'bar']];

/** The equipment an unedited home day was made with; undefined once they changed it. */
const madeWith = (rows: PlanLift[], sets: HomeGear[][]) => sets.find((s) => LEVELS.some((l) => sameLifts(homeDay(s, l), rows)));

/** A new lifting level. A home starter day is rebuilt for it, unless they changed its lifts. What they own
 * is only on the phone, so on a new one it is read back from the day itself. */
export function withLevel(plan: GymPlan, level: 0 | 1 | 2, gear: HomeGear[]): GymPlan {
  const now = plan.lifts.home;
  const sets = gear.length ? [gear] : GEAR;
  const own = !now ? gear : madeWith(now, sets);
  const ours = plan.split === 'home' && isStarter(plan) && own;
  return { ...plan, level, ...(ours ? { lifts: { ...plan.lifts, home: homeDay(ours, level) } } : {}) };
}

/** The starter has no weekdays, and it is the whole body every time: the day after most of it was trained is a rest day.
 * A new level swaps the lifts, so a day nobody edited is also checked as it was at the other levels, for the same equipment. */
export function starterRests(plan: GymPlan, sessions: LiftSession[], date: Date = new Date()): boolean {
  const day = isStarter(plan) ? nextDay(plan) : null;
  if (!day) return false;
  const before = localDateStr(new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1));
  const trained = new Set(sessions.filter((s) => s.date === before && s.sets.length > 0).map((s) => s.exerciseId));
  if (!trained.size) return false;
  const now = liftsFor(plan, day);
  const own = plan.split === 'home' ? madeWith(now, GEAR) : undefined;
  const days = own ? LEVELS.map((l) => homeDay(own, l)) : [now]; // the gym starter is the same at every level
  return days.some((rows) => {
    const ids = [...new Set(rows.map((p) => p.exerciseId))];
    const did = ids.filter((id) => trained.has(id)).length;
    return did > 0 && did * 2 >= ids.length;
  });
}

/** Today (or `date`) is one of the plan's off weekdays (Fernando 12-03: one rule, so the K card and
 * Today's plan agree). The workout served on a lifting day is still the next one in order. */
export function isRestDay(plan: GymPlan, date: Date = new Date()): boolean {
  return hasRestDays(plan) && !plan.days[weekdayOf(date)];
}

/** Days from `date` to the next lifting weekday (1 = tomorrow), or null with no rest-day rule. */
export function daysToNextLift(plan: GymPlan, date: Date = new Date()): number | null {
  if (!hasRestDays(plan)) return null;
  const w = weekdayOf(date);
  for (let i = 1; i <= 7; i++) if (plan.days[(w + i) % 7]) return i;
  return null;
}

/** The week strip: each weekday's day type ('rest' when off), in order around today. Today follows Home's
 * K card (useGymToday): the running workout, else the one finished today, else the next in order; a rest
 * day only when isRestDay says so. The next lifting day carries on from there (E1). */
export function weekStrip(plan: GymPlan, date: Date = new Date(), live?: DayKey | null): (DayKey | 'rest')[] {
  const seq = sequence(plan);
  if (!seq.length) return plan.days.map(() => 'rest' as const);
  const w = weekdayOf(date);
  const played = live ?? (plan.lastWorkout?.date === localDateStr(date) ? plan.lastWorkout.day : null);
  const days = plan.days.map((d, i) => d || (i === w && (!!played || !isRestDay(plan, date))));
  const on = days.flatMap((d, i) => (d ? [i] : []));
  const anchor = Math.max(0, on.findIndex((i) => i >= w));
  // The workout after today's: the one after the running one, else the next in order (a split changed
  // after today's workout starts fresh, so today keeps its own name even when the new split lacks it).
  const next = live && seq.includes(live) ? seq.indexOf(live) + 1 : seq.indexOf(nextDay(plan) as DayKey);
  const first = played ? next - 1 : next;
  return days.map((d, i) => (!d ? 'rest' : i === w && played ? played : seq[(((first + on.indexOf(i) - anchor) % seq.length) + seq.length) % seq.length]));
}

/** The K card's count, [done, out of]. On the starter any lift today turns the card over, whichever it was, and
 *  logging more only counts up. `asks`: without it an empty card has nothing to finish (goal 0). */
export function liftCount({ starter, live, done, total, lifted, asks }: { starter: boolean; live: boolean; done: number; total: number; lifted: boolean; asks: boolean }): [number, number] {
  if (starter && lifted && !live) return [Math.max(1, done), Math.max(1, done)];
  return [done, !total ? (lifted ? 1 : 0) : asks || done ? total : 0];
}

/** The plan with a split saved from Edit split (the sheet's review shows this same plan, so they agree). */
export function withSplit(plan: GymPlan, split: SplitKey, days: boolean[]): GymPlan {
  return { ...plan, split, days, daysChosen: true, starter: false, lastDone: plan.split === split ? plan.lastDone : null, pending: null, updatedAt: new Date().toISOString() };
}

/** A split saved mid-workout waits until the workout ends. */
export function applyPending(plan: GymPlan): GymPlan {
  if (!plan.pending) return plan;
  return { ...plan, split: plan.pending.split, days: plan.pending.days, daysChosen: true, starter: false, lastDone: null, pending: null, updatedAt: new Date().toISOString() };
}

/** Last time's top set for a lift (kg), or undefined when it's new to you. */
export function lastTop(sessions: LiftSession[], exerciseId: string, beforeDate?: string) {
  const s = sessions
    .filter((x) => x.exerciseId === exerciseId && x.sets.length && (!beforeDate || x.date < beforeDate))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))[0];
  return s ? { session: s, top: topSetOf(s.sets)! } : undefined;
}

/** "Repeat last": a new session on `date` with the same sets as `exerciseId`'s last one before it, or
 *  undefined when there's none. One builder for the K sheet's Repeat row and Home's Next up (D2). */
export function repeatSession(sessions: LiftSession[], exerciseId: string, date: string): LiftSession | undefined {
  const last = lastTop(sessions, exerciseId, date);
  return last ? { id: `ls_${Date.now()}`, date, exerciseId, sets: last.session.sets.map((x) => ({ ...x })) } : undefined;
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
    daysChosen: p.daysChosen === true,
    lifts: p.lifts && typeof p.lifts === 'object' ? p.lifts : {},
    custom: Array.isArray(p.custom) ? p.custom : undefined,
    lastDone: (p.lastDone as DayKey) ?? null,
    pending: p.pending ?? null,
    coach: p.coach !== false,
    lastWorkout: p.lastWorkout ?? null,
    ...(p.starter === true ? { starter: true } : {}),
    ...(p.level === 0 || p.level === 1 || p.level === 2 ? { level: p.level } : {}),
    updatedAt: typeof p.updatedAt === 'string' ? p.updatedAt : new Date(0).toISOString(),
  };
}
