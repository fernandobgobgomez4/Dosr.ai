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
import { useCallback, useEffect, useMemo } from 'react';
import { usePersistentState } from './storage';
import { scopedKey, useLocalUserId } from './localUserId';
import { localDateStr } from './dates';
import { useAppData } from './AppDataContext';
import { rescheduleWaterNudges } from './waterNudges';

export const WATER = '#22d3ee';
export const WATER_DIM = 'rgba(34,211,238,0.14)';
export const WATER_LINE = 'rgba(34,211,238,0.32)';

const ML_PER_OZ = 29.5735;
const LB_PER_KG = 2.20462;

// The pace line runs from when you wake to when you go to bed: drinking evenly
// across that window is "on pace". Defaults until the user sets their own day.
export const DEFAULT_WAKE = '07:00';
export const DEFAULT_BED = '22:30';

export type WaterButtonKind = 'bottle' | 'glass' | 'cup' | 'custom';
export type WaterButton = { id: string; label: string; kind: WaterButtonKind; oz: number };

export type WaterPlan = {
  goalMode: 'auto' | 'manual';
  manualOz: number;
  units: 'oz' | 'ml';
  buttons: WaterButton[];
  nudge: boolean;
  nudgeEveryMin: number;
  wake?: string; // HH:MM
  bed?: string; // HH:MM
};

export const NUDGE_INTERVALS = [60, 120, 180, 240];

export const DEFAULT_PLAN: WaterPlan = {
  goalMode: 'auto',
  manualOz: 96,
  units: 'oz',
  buttons: [
    { id: 'bottle', label: 'Bottle', kind: 'bottle', oz: 24 },
    { id: 'glass', label: 'Glass', kind: 'glass', oz: 12 },
    { id: 'cup', label: 'Cup', kind: 'cup', oz: 8 },
  ],
  nudge: false,
  nudgeEveryMin: 120,
  wake: DEFAULT_WAKE,
  bed: DEFAULT_BED,
};

export const MAX_BUTTONS = 4;

export type WaterEntry = { t: number; oz: number };
export type WaterDay = { date: string; entries: WaterEntry[] };
// Totals for past days, newest last, trimmed to HISTORY_DAYS — enough for the week row.
export type WaterHistory = Record<string, number>;
export const HISTORY_DAYS = 14;

// Storage bases, scoped per user. SessionContext reads the same keys to sync them.
export const WATER_KEYS = { plan: 'waterPlan_v2', day: 'waterDay_v2', history: 'waterHistory_v2' } as const;
export const EMPTY_WATER_DAY: WaterDay = { date: '', entries: [] };

// ── Pure helpers ─────────────────────────────────────────────────────────────

/** Half an ounce per pound of bodyweight, plus 24 oz on a day a lift is logged. */
export function autoGoal(weightKg: number | null | undefined, liftedToday: boolean) {
  const base = weightKg && weightKg > 0 ? Math.round(weightKg * LB_PER_KG * 0.5) : 64;
  return { base, training: liftedToday ? 24 : 0, total: base + (liftedToday ? 24 : 0), fromWeight: !!weightKg };
}

export const hours = (hhmm: string | undefined, fallback: string) => {
  const [h, m] = (hhmm || fallback).split(':').map((x) => parseInt(x, 10));
  return (h || 0) + (m || 0) / 60;
};

/** The waking window in hours, from the plan (bed past midnight wraps). */
export function wakingDay(plan: Pick<WaterPlan, 'wake' | 'bed'>) {
  const start = hours(plan.wake, DEFAULT_WAKE);
  let end = hours(plan.bed, DEFAULT_BED);
  if (end <= start) end += 24;
  return { start, end };
}

/** Share of the waking day gone at `now`, 0..1. */
export function dayFraction(now: Date, plan: Pick<WaterPlan, 'wake' | 'bed'>) {
  const { start, end } = wakingDay(plan);
  let h = now.getHours() + now.getMinutes() / 60;
  if (h < start && end > 24) h += 24;
  return Math.min(1, Math.max(0, (h - start) / (end - start)));
}

/** Ounces you'd have had by `now` drinking evenly between waking and bed. */
export function expectedBy(now: Date, goalOz: number, plan: Pick<WaterPlan, 'wake' | 'bed'>) {
  return Math.round(goalOz * dayFraction(now, plan));
}

/** "7am", "10:30pm" */
export function clockLabel(hhmm: string | undefined, fallback: string) {
  const v = hours(hhmm, fallback) % 24;
  const h = Math.floor(v), m = Math.round((v - h) * 60);
  return `${((h + 11) % 12) + 1}${m ? ':' + String(m).padStart(2, '0') : ''}${h < 12 ? 'am' : 'pm'}`;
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

// ── State ────────────────────────────────────────────────────────────────────

export function useWater() {
  const { userId } = useLocalUserId();
  const k = (base: string) => scopedKey(base, userId);
  const { demographics, liftSessions, setWater } = useAppData();
  const [plan, setPlan] = usePersistentState<WaterPlan>(k(WATER_KEYS.plan), DEFAULT_PLAN);
  const [day, setDay] = usePersistentState<WaterDay>(k(WATER_KEYS.day), EMPTY_WATER_DAY);
  const [history, setHistory] = usePersistentState<WaterHistory>(k(WATER_KEYS.history), {});

  const today = localDateStr();
  const entries = useMemo(() => (day.date === today ? day.entries : []), [day, today]);
  const totalOz = entries.reduce((s, e) => s + e.oz, 0);

  const liftedToday = liftSessions.some((s) => s.date === today);
  const auto = autoGoal(demographics?.weightKg, liftedToday);
  const goalOz = plan.goalMode === 'manual' ? plan.manualOz : auto.total;

  // A new day: fold yesterday's total into history before today starts empty.
  useEffect(() => {
    if (!day.date || day.date === today) return;
    const done = day.entries.reduce((s, e) => s + e.oz, 0);
    setHistory((h) => {
      const next = { ...h, [day.date]: done };
      const keys = Object.keys(next).sort();
      for (const old of keys.slice(0, Math.max(0, keys.length - HISTORY_DAYS))) delete next[old];
      return next;
    });
    setDay({ date: today, entries: [] });
  }, [day, today, setDay, setHistory]);

  const writeEntries = useCallback(
    (fn: (prev: WaterEntry[]) => WaterEntry[]) => {
      const date = localDateStr();
      setDay((d) => {
        const next = fn(d.date === date ? d.entries : []);
        setWater(Math.round(next.reduce((s, e) => s + e.oz, 0) / 8));
        return { date, entries: next };
      });
    },
    [setDay, setWater],
  );

  /** Log a drink, now or at an earlier time today (`at` = ms). */
  const log = useCallback(
    (oz: number, at?: number) => writeEntries((p) => [...p, { t: at ?? Date.now(), oz }].sort((a, b) => a.t - b.t)),
    [writeEntries],
  );
  const remove = useCallback((t: number) => writeEntries((p) => p.filter((e) => e.t !== t)), [writeEntries]);

  // Nudges follow the numbers: every change re-plans the rest of today.
  useEffect(() => {
    void rescheduleWaterNudges({ totalOz, goalOz, plan });
  }, [totalOz, goalOz, plan]);

  const now = new Date();
  const expected = expectedBy(now, goalOz, plan);
  const behindOz = Math.max(0, expected - totalOz);

  return { plan, setPlan, entries, totalOz, goalOz, auto, expected, behindOz, history, log, remove, today };
}
