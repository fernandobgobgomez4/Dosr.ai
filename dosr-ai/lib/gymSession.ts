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
// - Saving (C2 #2): Done, Undo, start, swap, finish and every other structural change write to storage
//   at once. Weight/rep edits (rep ±, plates, pins, Load, Go ↑) only change memory and are written at
//   most 500 ms later (or sooner: the next immediate save, the app going to the background, or
//   flushGym()). A killed app loses at most the last half-second of edits, never a Done.
// - Subscribing: components read the narrowest slice they need (useGymLive, useGymBusy,
//   useGymSelector). Only the Gym screen itself reads the whole workout, so a rep tap wakes Gym Mode,
//   not Home, the panda or the pills.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMemo, useSyncExternalStore } from 'react';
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

export type GymState = { workout: GymWorkout | null; open: boolean; ended: GymWorkout | null };
type State = GymState;
let state: State = { workout: null, open: false, ended: null };
let storeKey = '';
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** How long a weight/rep edit may sit in memory before it is written (C2 #2). */
export const EDIT_SAVE_MS = 500;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function save() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (!storeKey) return;
  if (state.workout) AsyncStorage.setItem(storeKey, JSON.stringify(state.workout)).catch(() => {});
  else AsyncStorage.removeItem(storeKey).catch(() => {});
}
/** An edit: written at most EDIT_SAVE_MS after the first unsaved one. Not reset by later taps, so a
 *  burst of rep taps can't keep putting the write off. */
function saveSoon() {
  if (saveTimer) return;
  saveTimer = setTimeout(save, EDIT_SAVE_MS);
}
/** Write a pending edit now (the app going to the background, an account switch). */
export function flushGym() {
  if (saveTimer) save();
}

type Persist = 'now' | 'soon' | false;
function set(next: Partial<State>, persist: Persist = 'now') {
  state = { ...state, ...next };
  if (persist === 'now') save();
  else if (persist === 'soon') saveSoon();
  emit();
}

export const gymState = () => state;
/** The whole state: wakes on every edit. Only the Gym screen should need this. */
export function useGym(): State {
  return useSyncExternalStore(subscribe, gymState);
}

/**
 * A getSnapshot for one selector: it hands back the previous value while `eq` says the slice is the
 * same, so useSyncExternalStore sees no change and the component doesn't re-render.
 */
export function selectSnapshot<T>(sel: (s: State) => T, eq: (a: T, b: T) => boolean = Object.is): () => T {
  let last: { s: State; v: T } | null = null;
  return () => {
    if (last && last.s === state) return last.v;
    const v = sel(state);
    last = { s: state, v: last != null && eq(last.v, v) ? last.v : v };
    return last.v;
  };
}
/** Subscribe to every store change (useSyncExternalStore's first argument). */
export const subscribeGym = subscribe;

/**
 * A slice of the state: the component re-renders only when the slice changes (by `eq`, default
 * Object.is). Pass a selector (and eq) defined outside the component, or memoised.
 */
export function useGymSelector<T>(sel: (s: State) => T, eq: (a: T, b: T) => boolean = Object.is): T {
  const get = useMemo(() => selectSnapshot(sel, eq), [sel, eq]);
  return useSyncExternalStore(subscribe, get);
}

const selLive = (s: State) => !!s.workout;
const selBusy = (s: State) => !!s.workout || s.open;
const selWorkout = (s: State) => s.workout;
/** A workout is live (minimised or not). Wakes only on start/end. */
export const useGymLive = () => useGymSelector(selLive);
/** A workout is live, or the Gym layer (or its summary) is on screen: what rule 12 waits for. */
export const useGymBusy = () => useGymSelector(selBusy);
/** The live workout itself: wakes on every edit. For Gym Mode's own sheets. */
export const useGymWorkout = () => useGymSelector(selWorkout);

/** Load the account's live workout (call when the account is known). Expired ones end quietly. */
export async function hydrateGym(key: string) {
  if (key === storeKey) return;
  // An edit still waiting belongs to the account it was made on.
  flushGym();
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

// What Home needs from the live workout, and nothing else: lift ids, which are done, where you are,
// set counts. A rep, plate or pin edit changes none of these, so Home stays asleep through it and
// wakes on Done, a swap, a reorder, start and end (C2 #2).
export type GymBrief = {
  day: DayKey;
  lifts: string[];
  doneIds: string[];
  currentLift: string | undefined;
  currentSet: number;
  setsOf: number;
  doneSets: number;
  totalSets: number;
};
export const selGymBrief = (s: State): GymBrief | null => {
  const w = s.workout;
  if (!w) return null;
  return {
    day: w.day,
    lifts: w.lifts.map((l) => l.exerciseId),
    doneIds: w.lifts.filter((l) => l.sets.every((x) => x.done)).map((l) => l.exerciseId),
    currentLift: w.lifts[w.li]?.exerciseId,
    currentSet: currentSet(w),
    setsOf: w.lifts[w.li]?.sets.length ?? 0,
    doneSets: doneSets(w),
    totalSets: totalSets(w),
  };
};
const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((x, k) => x === b[k]);
export const sameGymBrief = (a: GymBrief | null, b: GymBrief | null) =>
  a === b ||
  (!!a && !!b &&
    a.day === b.day &&
    a.currentLift === b.currentLift &&
    a.currentSet === b.currentSet &&
    a.setsOf === b.setsOf &&
    a.doneSets === b.doneSets &&
    a.totalSets === b.totalSets &&
    sameIds(a.lifts, b.lifts) &&
    sameIds(a.doneIds, b.doneIds));

export function startWorkout(w: Omit<GymWorkout, 'id' | 'startedAt' | 'lastSetAt' | 'li' | 'prs'>) {
  set({ workout: { ...w, id: `gm_${Date.now()}`, startedAt: Date.now(), lastSetAt: null, li: 0, prs: [] }, open: true, ended: null });
}
export const openGym = () => state.workout && set({ open: true }, false);
export const minimizeGym = () => set({ open: false }, false);

/**
 * Replace the workout (every edit goes through here, so the store stays the one truth). Saved at
 * once, unless `soon`: a weight/rep edit, written within EDIT_SAVE_MS (C2 #2). Done, Undo and every
 * structural change save at once, and that save carries any edit still waiting with it.
 */
export function updateWorkout(fn: (w: GymWorkout) => GymWorkout, opts?: { soon?: boolean }) {
  if (!state.workout) return;
  const next = fn(state.workout);
  if (next === state.workout) return;
  set({ workout: next }, opts?.soon ? 'soon' : 'now');
}

/** End it: the summary shows what was done; unfinished lifts stay in the plan for next time. */
export function endWorkout(quiet = false) {
  const w = state.workout;
  const show = !quiet && !!w && doneSets(w) > 0;
  set({ workout: null, ended: show ? w : null, open: show });
}
/** Close the summary (back to Home). */
export const closeSummary = () => set({ ended: null, open: false }, false);
