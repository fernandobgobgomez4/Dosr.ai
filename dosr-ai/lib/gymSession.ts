// Gym Mode's live workout (lab 1CfX6NX964xFnL4acuPtYA, 11-17). One at a time, app-wide, like the
// rest timer: a small store outside React so the overlay, the Home card, Next up and the floating
// pill all read the same state, and nothing remounts the app.
//
// - Every Done writes the set into today's LiftSession for that lift right away (the caller passes
//   the writer), so closing the app, a crash or a dead phone loses nothing. The session here only
//   remembers where you are.
// - Leaving (minimise, another tab, closing the app) keeps it live. It ends on Finish, on End
//   workout, or by itself 3 hours after the last set (or start, with no set).
// - Persisted per account, so a killed app comes back to the same set.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import type { DayKey } from './gymPlan';

export type GymSet = { kg: number; reps: number; assist?: number; done: boolean };
export type GymLift = { exerciseId: string; sets: GymSet[]; sessionId?: string };
export type GymWorkout = {
  id: string;
  /** YYYY-MM-DD the workout started (its sets are logged on this date). */
  date: string;
  day: DayKey;
  startedAt: number;
  lastSetAt: number | null;
  lifts: GymLift[];
  /** The lift on screen. */
  li: number;
  /** PRs hit this workout (exercise ids), for the summary. */
  prs: string[];
};

export const AUTO_END_MS = 3 * 60 * 60_000;

type State = { workout: GymWorkout | null; open: boolean; ended: GymWorkout | null };
let state: State = { workout: null, open: false, ended: null };
let storeKey = '';
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function save() {
  if (!storeKey) return;
  if (state.workout) AsyncStorage.setItem(storeKey, JSON.stringify(state.workout)).catch(() => {});
  else AsyncStorage.removeItem(storeKey).catch(() => {});
}
function set(next: Partial<State>, persist = true) {
  state = { ...state, ...next };
  if (persist) save();
  emit();
}

export const gymState = () => state;
export function useGym(): State {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, gymState);
}

/** Load the account's live workout (call when the account is known). Expired ones end quietly. */
export async function hydrateGym(key: string) {
  if (key === storeKey) return;
  storeKey = key;
  try {
    const raw = await AsyncStorage.getItem(key);
    const w = raw ? (JSON.parse(raw) as GymWorkout) : null;
    // Expired ones are kept too: GymHost wraps them up (plan moves on), quietly, no summary.
    if (w && Array.isArray(w.lifts) && w.lifts.length) set({ workout: w, open: false, ended: null }, false);
    else set({ workout: null, open: false, ended: null });
  } catch {
    set({ workout: null, open: false, ended: null }, false);
  }
}

export const expired = (w: GymWorkout, now = Date.now()) => now - (w.lastSetAt ?? w.startedAt) > AUTO_END_MS;

/** The first set not done on the lift on screen (-1 when the lift is finished). */
export const currentSet = (w: GymWorkout) => (w.lifts[w.li]?.sets.findIndex((s) => !s.done) ?? -1);
export const doneSets = (w: GymWorkout) => w.lifts.reduce((t, l) => t + l.sets.filter((s) => s.done).length, 0);
export const totalSets = (w: GymWorkout) => w.lifts.reduce((t, l) => t + l.sets.length, 0);
export const liftsFinished = (w: GymWorkout) => w.lifts.filter((l) => l.sets.length > 0 && l.sets.every((s) => s.done)).length;
export const allDone = (w: GymWorkout) => w.lifts.length > 0 && w.lifts.every((l) => l.sets.every((s) => s.done));
/** First lift with a set left. */
export const firstOpenLift = (w: GymWorkout) => Math.max(0, w.lifts.findIndex((l) => l.sets.some((s) => !s.done)));
/**
 * The lift after this one that still has a set left, wrapping to the top (-1 when none). One rule
 * for "Up next", "last lift" and where Done goes, so a lift dragged above the current one is
 * still reached (reorder 11-21).
 */
export const nextOpenLift = (w: GymWorkout, from = w.li) => {
  const n = w.lifts.length;
  for (let s = 1; s < n; s++) {
    const k = (from + s) % n;
    if (w.lifts[k].sets.some((x) => !x.done)) return k;
  }
  return -1;
};

export function startWorkout(w: Omit<GymWorkout, 'id' | 'startedAt' | 'lastSetAt' | 'li' | 'prs'>) {
  set({ workout: { ...w, id: `gm_${Date.now()}`, startedAt: Date.now(), lastSetAt: null, li: 0, prs: [] }, open: true, ended: null });
}
export const openGym = () => state.workout && set({ open: true }, false);
export const minimizeGym = () => set({ open: false }, false);

/** Replace the workout (every edit goes through here, so the store stays the one truth). */
export function updateWorkout(fn: (w: GymWorkout) => GymWorkout) {
  if (!state.workout) return;
  set({ workout: fn(state.workout) });
}

/** End it: the summary shows what was done; unfinished lifts stay in the plan for next time. */
export function endWorkout(quiet = false) {
  const w = state.workout;
  const show = !quiet && !!w && doneSets(w) > 0;
  set({ workout: null, ended: show ? w : null, open: show });
}
/** Close the summary (back to Home). */
export const closeSummary = () => set({ ended: null, open: false }, false);
