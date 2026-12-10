// Water v2 — the Plate Planner water screens (canvas XRqysafATgyQQv2tao5gnD).
// Plan, today's drinks and history sync as one jsonb doc (nutrition_prefs.water_v2,
// migration 0026; lib/nutritionSync.ts → pullNutritionV2 / pushNutritionV2).
//
// Intake is kept in fluid ounces, one entry per drink, so the screen can show
// the last drink and undo it. The shipped `water` counter (glasses, synced in
// nutrition_prefs.water) is mirrored from the oz total on every change, so the
// old card and the cloud row stay roughly right while both exist.
//
// Water is always blue (#22d3ee), whatever the accent (Fernando, 10-24).
//
// 10-26: back to Alex's full settings (Fernando's call). The plan grew
// additively — every new key is optional so a doc saved before today still
// loads: wake/bed became ranges (`wake`/`bed` stay the range START, so every
// existing reader keeps working; `wakeTo`/`bedTo` are the end), a weekend
// schedule, coffee & tea counting, quiet hours, a manual rest-day goal and the
// last custom amount. The pace line runs between the range midpoints.
import { useCallback, useEffect, useMemo } from 'react';
import { usePersistentState } from './storage';
import { scopedKey, useLocalUserId } from './localUserId';
import { localDateStr } from './dates';
import { useToday } from './useToday';
import { DEFAULT_PLAN as NUTRITION_DEFAULT_PLAN, NUTRITION_PLAN_KEY, isTrainingDay, type NutritionPlan } from './nutritionPlan';
import { useFoodSetup, useLiftSessions, useWaterCount } from './AppDataContext';
import { rescheduleWaterNudges } from './waterNudges';
import { selGymLive, useGymSelector } from './gymSession';
import { removeHealthWater, writeHealthWater } from './health';

// Water's colour follows the part-colour rule (lib/theme.ts partColors, 11-10): Cyan, or Violet for a
// Cyan-accent user. Call waterColor() / waterTint(a) at render time; there is no fixed WATER constant.
export { waterColor, waterTint } from './theme';

const ML_PER_OZ = 29.5735;
const LB_PER_KG = 2.20462;
export const OZ_PER_CUP = 8;
export const TRAINING_BONUS_OZ = 24;

// The pace line runs from when you wake to when you go to bed: drinking evenly
// across that window is "on pace". Defaults until the user sets their own day.
export const DEFAULT_WAKE = '07:00';
export const DEFAULT_BED = '22:30';
export const DEFAULT_QUIET_FROM = '21:00';
export const DEFAULT_QUIET_TO = '07:00';

export type WaterButtonKind = 'bottle' | 'glass' | 'cup' | 'custom';
export type WaterButton = { id: string; label: string; kind: WaterButtonKind; oz: number };

/** How a coffee or tea entry counts toward the day: half, not at all, or in full. */
export type CoffeeCount = 'half' | 'no' | 'full';

/** A wake/bed pair. `wake`/`bed` are the range START; `wakeTo`/`bedTo` the end (absent or equal = an exact time). */
export type DayShape = { wake?: string; wakeTo?: string; bed?: string; bedTo?: string };

export type WaterPlan = {
  goalMode: 'auto' | 'manual';
  /** The manual goal on a training day (and on rest days when `restOz` is unset). */
  manualOz: number;
  /** The manual goal on a rest day. Auto mode: rest = base, training = base + 24. */
  restOz?: number;
  units: 'oz' | 'ml';
  buttons: WaterButton[];
  nudge: boolean;
  nudgeEveryMin: number;
  wake?: string; // HH:MM — the start of the wake range
  wakeTo?: string; // HH:MM — the end; absent or equal to `wake` = an exact time
  bed?: string; // HH:MM — the start of the bed range
  bedTo?: string; // HH:MM
  /** A separate weekend day shape. Absent = "Weekends: same". */
  weekend?: { wake: string; wakeTo?: string; bed: string; bedTo?: string };
  /** Coffee & tea count as … (default 'half'). */
  coffee?: CoffeeCount;
  /** No nudges between these (HH:MM, wraps midnight). Defaults 21:00 → 07:00. */
  quietFrom?: string;
  quietTo?: string;
  /** The last amount logged from the custom sheet, in oz. */
  lastCustomOz?: number;
};

export const NUDGE_INTERVALS = [15, 90, 120];

export const DEFAULT_PLAN: WaterPlan = {
  goalMode: 'auto',
  manualOz: 96,
  units: 'oz',
  // First = main (the big one-tap key): the Glass, the drink people have most (water lab A1, 12-08).
  buttons: [
    { id: 'glass', label: 'Glass', kind: 'glass', oz: 12 },
    { id: 'cup', label: 'Cup', kind: 'cup', oz: 8 },
    { id: 'bottle', label: 'Bottle', kind: 'bottle', oz: 24 },
  ],
  nudge: false,
  nudgeEveryMin: 90,
  wake: DEFAULT_WAKE,
  bed: DEFAULT_BED,
  coffee: 'half',
  quietFrom: DEFAULT_QUIET_FROM,
  quietTo: DEFAULT_QUIET_TO,
};

export const MAX_BUTTONS = 4;

export type WaterEntryKind = 'water' | 'coffee';
export type WaterEntry = { t: number; oz: number; kind?: WaterEntryKind };
export type WaterDay = { date: string; entries: WaterEntry[] };
// Totals for past days, newest last, trimmed to HISTORY_DAYS — enough for the week row.
export type WaterHistory = Record<string, number>;
// Two years (audit 11-18 #3: 14 days was also pushed to the cloud, deleting older history, while
// the Water page's past weeks promise 12+). A day is one number, so this stays small.
export const HISTORY_DAYS = 730;

// Storage bases, scoped per user. SessionContext reads the same keys to sync them.
export const WATER_KEYS = { plan: 'waterPlan_v2', day: 'waterDay_v2', history: 'waterHistory_v2' } as const;
export const EMPTY_WATER_DAY: WaterDay = { date: '', entries: [] };

// ── Pure helpers ─────────────────────────────────────────────────────────────

/** Half an ounce per pound of bodyweight, plus 24 oz on a day a lift is logged. */
export function autoGoal(weightKg: number | null | undefined, liftedToday: boolean) {
  const base = weightKg && weightKg > 0 ? Math.round(weightKg * LB_PER_KG * 0.5) : 64;
  const training = liftedToday ? TRAINING_BONUS_OZ : 0;
  return { base, training, total: base + training, fromWeight: !!weightKg, weightLb: weightKg ? Math.round(weightKg * LB_PER_KG) : null };
}

/**
 * The "−19 from food · est." tile: the DRIs count about a fifth of water as
 * coming from food. Shown in the goal breakdown only — NOT subtracted from the
 * goal (founder's call pending).
 */
export function foodWaterOz(goalBase: number) {
  return Math.round(goalBase * 0.2);
}

/** What one oz of coffee or tea counts for, by the plan. */
export function coffeeFactor(plan: Pick<WaterPlan, 'coffee'>) {
  const c = plan.coffee ?? 'half';
  return c === 'full' ? 1 : c === 'no' ? 0 : 0.5;
}

/** The ounces an entry counts for (coffee by the plan's setting). */
export function entryOz(e: WaterEntry, plan: Pick<WaterPlan, 'coffee'>) {
  return e.kind === 'coffee' ? e.oz * coffeeFactor(plan) : e.oz;
}

export function sumOz(entries: WaterEntry[], plan: Pick<WaterPlan, 'coffee'>) {
  return Math.round(entries.reduce((s, e) => s + entryOz(e, plan), 0) * 10) / 10;
}

export const hours = (hhmm: string | undefined, fallback: string) => {
  const [h, m] = (hhmm || fallback).split(':').map((x) => parseInt(x, 10));
  return (h || 0) + (m || 0) / 60;
};

export const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6;

/** The wake/bed shape that applies on `date` — the weekend one when set. */
export function shapeFor(plan: DayShape & Pick<WaterPlan, 'weekend'>, date?: Date): DayShape {
  if (date && plan.weekend && isWeekend(date)) return plan.weekend;
  return plan;
}

/** The midpoint of a range (end missing or before the start = exact time). */
function mid(from: string | undefined, to: string | undefined, fallback: string) {
  const a = hours(from, fallback);
  if (!to) return a;
  const b = hours(to, fallback);
  return b >= a ? (a + b) / 2 : a;
}

/**
 * The waking window in hours, from the plan (bed past midnight wraps). Ranges
 * use their midpoints; a weekend uses the weekend shape when `date` is given.
 */
export function wakingDay(plan: DayShape & Pick<WaterPlan, 'weekend'>, date?: Date) {
  const s = shapeFor(plan, date);
  const start = mid(s.wake, s.wakeTo, DEFAULT_WAKE);
  let end = mid(s.bed, s.bedTo, DEFAULT_BED);
  if (end <= start) end += 24;
  return { start, end };
}

/**
 * Share of the waking day gone at `now`, 0..1. Before today's wake time it's 0, even when last
 * night's bedtime runs past midnight: the drinks count resets at midnight, so 00:30 belongs to a
 * day that hasn't started, not to the last hour of yesterday's.
 */
export function dayFraction(now: Date, plan: DayShape & Pick<WaterPlan, 'weekend'>) {
  const { start, end } = wakingDay(plan, now);
  const h = now.getHours() + now.getMinutes() / 60;
  return Math.min(1, Math.max(0, (h - start) / (end - start)));
}

/** Ounces you'd have had by `now` drinking evenly between waking and bed. */
export function expectedBy(now: Date, goalOz: number, plan: DayShape & Pick<WaterPlan, 'weekend'>) {
  return Math.round(goalOz * dayFraction(now, plan));
}

/** "7:00", "11:00" — the canvas's bare clock (no meridian). */
export function shortClock(hhmm: string | undefined, fallback: string) {
  const v = hours(hhmm, fallback) % 24;
  const h = Math.floor(v), m = Math.round((v - h) * 60);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}`;
}

/** "6:30 – 7:30 am", "11:30 pm – 12:30 am"; an exact time reads "7:00 am". */
export function rangeLabel(from: string | undefined, to: string | undefined, fallback: string) {
  const a = hours(from, fallback) % 24;
  const b = to ? hours(to, fallback) % 24 : a;
  const mer = (h: number) => (h < 12 ? 'am' : 'pm');
  if (!to || Math.abs(a - b) < 1 / 120) return `${shortClock(from, fallback)} ${mer(a)}`;
  if (mer(a) === mer(b)) return `${shortClock(from, fallback)} – ${shortClock(to, fallback)} ${mer(a)}`;
  return `${shortClock(from, fallback)} ${mer(a)} – ${shortClock(to, fallback)} ${mer(b)}`;
}

/** "9 pm" — the quiet start as the Water screen's reminder line says it. */
export function quietAfterLabel(plan: Pick<WaterPlan, 'quietFrom'>) {
  const v = hours(plan.quietFrom, DEFAULT_QUIET_FROM) % 24;
  const h = Math.floor(v), m = Math.round((v - h) * 60);
  return `${((h + 11) % 12) + 1}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`;
}

/** "90 min", "2 h", "15 min" */
export const everyLabel = (min: number) => (min >= 60 && min % 60 === 0 ? `${min / 60} h` : `${min} min`);

/** "about two cups", "about half a cup", "about 1½ cups" — a cup is 8 oz. */
export function cupsLabel(oz: number) {
  const c = oz / OZ_PER_CUP;
  if (c <= 0) return '';
  if (c < 0.375) return 'a few sips';
  if (c < 0.75) return 'about half a cup';
  const words = ['', 'a', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
  const whole = Math.floor(c + 0.25);
  const half = c - whole >= 0.25 && c - whole < 0.75;
  if (half) return `about ${whole === 0 ? '½' : `${whole}½`} cups`;
  const n = Math.round(c);
  if (n === 1) return 'about a cup';
  return `about ${words[n] ?? n} cups`;
}

export function toUnit(oz: number, units: WaterPlan['units']) {
  return units === 'ml' ? Math.round((oz * ML_PER_OZ) / 10) * 10 : Math.round(oz);
}

export function fromUnit(v: number, units: WaterPlan['units']) {
  return units === 'ml' ? v / ML_PER_OZ : v;
}

export function fmt(oz: number, units: WaterPlan['units']) {
  return `${toUnit(oz, units).toLocaleString()} ${units}`;
}

/** The plan with every newer optional key filled in, so old docs read like new ones. */
export function withDefaults(p: WaterPlan): WaterPlan {
  return { ...DEFAULT_PLAN, ...p };
}

// ── State ────────────────────────────────────────────────────────────────────

export function useWater() {
  const { userId } = useLocalUserId();
  const k = (base: string) => scopedKey(base, userId);
  const { demographics } = useFoodSetup();
  const { setWater } = useWaterCount();
  const { liftSessions } = useLiftSessions();
  const [storedPlan, setPlan] = usePersistentState<WaterPlan>(k(WATER_KEYS.plan), DEFAULT_PLAN);
  const [day, setDay] = usePersistentState<WaterDay>(k(WATER_KEYS.day), EMPTY_WATER_DAY);
  const [history, setHistory] = usePersistentState<WaterHistory>(k(WATER_KEYS.history), {});
  const plan = useMemo(() => withDefaults(storedPlan), [storedPlan]);
  // The food plan's training schedule, so water and food agree on what today is (C3 #18).
  const [nutritionPlan] = usePersistentState<NutritionPlan>(k(NUTRITION_PLAN_KEY), NUTRITION_DEFAULT_PLAN);
  const schedule = nutritionPlan.training;

  // Changes at midnight and on coming back to the app, so a screen left open never shows yesterday (C3 #19).
  const today = useToday();
  const entries = useMemo(() => (day.date === today ? day.entries : []), [day, today]);
  const totalOz = sumOz(entries, plan);

  const liftedToday = liftSessions.some((s) => s.date === today);
  const auto = autoGoal(demographics?.weightKg, liftedToday);
  const goalTraining = plan.goalMode === 'manual' ? plan.manualOz : auto.base + TRAINING_BONUS_OZ;
  const goalRest = plan.goalMode === 'manual' ? (plan.restOz ?? plan.manualOz) : auto.base;
  // A training day = on the food plan's schedule (as nutrition counts it), or a lift was logged.
  // No schedule set = a logged lift only, as before: nutrition's "no schedule = every day" would
  // add 24 oz to every rest day for anyone without a food plan.
  const liftDates = useMemo(() => new Set(liftSessions.map((s) => s.date)), [liftSessions]);
  const trainingOn = useCallback(
    (date: string) => (schedule ? isTrainingDay(schedule, date, liftDates.has(date)) : liftDates.has(date)),
    [schedule, liftDates],
  );
  const trainingToday = trainingOn(today);
  const goalOz = trainingToday ? goalTraining : goalRest;
  /** The goal a given day had: its own rest or training goal, not today's (C3 #17). */
  const goalFor = useCallback((date: string) => (trainingOn(date) ? goalTraining : goalRest), [trainingOn, goalTraining, goalRest]);

  // A new day: fold yesterday's total into history before today starts empty.
  useEffect(() => {
    if (!day.date || day.date === today) return;
    const done = sumOz(day.entries, plan);
    setHistory((h) => {
      const next = { ...h, [day.date]: done };
      const keys = Object.keys(next).sort();
      for (const old of keys.slice(0, Math.max(0, keys.length - HISTORY_DAYS))) delete next[old];
      return next;
    });
    setDay({ date: today, entries: [] });
  }, [day, today, plan, setDay, setHistory]);

  const writeEntries = useCallback(
    (fn: (prev: WaterEntry[]) => WaterEntry[]) => {
      const date = localDateStr();
      // A log tapped on a screen last drawn before midnight: yesterday's total reaches history
      // first (the new-day effect does the same; writing the same value twice is harmless).
      if (day.date && day.date !== date) {
        const prevDate = day.date;
        const prevOz = sumOz(day.entries, plan);
        setHistory((h) => ({ ...h, [prevDate]: prevOz }));
      }
      setDay((d) => {
        const next = fn(d.date === date ? d.entries : []);
        setWater(Math.round(sumOz(next, plan) / OZ_PER_CUP));
        return { date, entries: next };
      });
    },
    [setDay, setWater, setHistory, plan, day],
  );

  /**
   * Log a drink, now or at an earlier time today (`at` = ms); coffee/tea by `kind`. Returns the
   * time it was stored under (bumped on a collision), so an Undo can find it (C3 #43). The storage
   * setter runs the updater synchronously, so `stored` is set when writeEntries returns.
   */
  const log = useCallback(
    (oz: number, at?: number, kind?: WaterEntryKind) => {
      let stored = at ?? Date.now();
      writeEntries((p) => {
        // Every entry has its own time: two "earlier" drinks at the same minute would share one,
        // and Undo / sync key on it (audit 11-18 #4).
        let t = at ?? Date.now();
        while (p.some((e) => e.t === t)) t += 1;
        stored = t;
        return [...p, { t, oz, ...(kind && kind !== 'water' ? { kind } : {}) }].sort((a, b) => a.t - b.t);
      });
      // E24: plain water goes to Apple Health / Health Connect when connected (coffee and tea don't).
      if (!kind || kind === 'water') void writeHealthWater(stored, oz);
      return stored;
    },
    [writeEntries],
  );
  const remove = useCallback(
    (t: number) => {
      writeEntries((p) => p.filter((e) => e.t !== t));
      void removeHealthWater(t);
    },
    [writeEntries],
  );

  // Nudges follow the numbers: every change re-plans the rest of today. Gym Mode holds them
  // (D37): none while a workout runs; ending it re-plans.
  const gymLive = useGymSelector(selGymLive);
  useEffect(() => {
    void rescheduleWaterNudges({ totalOz, goalOz, plan, paused: gymLive });
  }, [totalOz, goalOz, plan, gymLive]);

  const now = new Date();
  const expected = expectedBy(now, goalOz, plan);
  const behindOz = Math.max(0, expected - totalOz);
  const lastDrink = entries.length ? entries[entries.length - 1] : null;

  return { plan, setPlan, entries, totalOz, goalOz, goalTraining, goalRest, liftedToday, trainingToday, goalFor, auto, expected, behindOz, lastDrink, history, log, remove, today };
}
