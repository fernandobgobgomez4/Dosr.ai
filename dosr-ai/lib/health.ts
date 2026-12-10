// Apple Health (iOS) and Health Connect (Android), E24. V1 scope, nothing more:
//   READ  weight (into the weight log, tagged with its source) and steps (today). Not workouts (C17:
//         nothing reads them yet, and both stores want a feature behind every read)
//   WRITE workouts (a finished Gym Mode workout, a cardio entry) and water
//
// Behind HEALTH_SYNC (lib/featureFlags.ts). With it off, or in a build without the native modules
// (Expo Go, web, an older binary), every call here resolves to nothing: no prompt, no row, no crash.
// The connection is per phone (Health permissions are), stored under its own key, not synced.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { HEALTH_SYNC } from './featureFlags';
import { localDateStr } from './dates';
import type { WeightEntry } from './lifts';
import { useBodyLogs, usePrefs } from './AppDataContext';
import { gymState, useGymSelector } from './gymSession';
import { notice } from './dialogs';

type HK = typeof import('@kingstinct/react-native-healthkit');
type HC = typeof import('react-native-health-connect');

let hkCached: HK | null | undefined;
let hcCached: HC | null | undefined;
function hk(): HK | null {
  if (hkCached !== undefined) return hkCached;
  hkCached = null;
  if (HEALTH_SYNC && Platform.OS === 'ios') {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const m = require('@kingstinct/react-native-healthkit') as HK;
      hkCached = m.isHealthDataAvailable() ? m : null;
    } catch {
      hkCached = null; // the native module isn't in this build
    }
  }
  return hkCached;
}
function hc(): HC | null {
  if (hcCached !== undefined) return hcCached;
  hcCached = null;
  if (HEALTH_SYNC && Platform.OS === 'android') {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      hcCached = require('react-native-health-connect') as HC;
    } catch {
      hcCached = null;
    }
  }
  return hcCached;
}

/** What the phone calls it. */
export const HEALTH_NAME = Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect';

// ── State (per phone) ────────────────────────────────────────────────────────
type HealthState = {
  connected: boolean;
  /** The one ask after a first workout has been shown (or they connected from Settings first). */
  asked: boolean;
  /** Last weight import, ms. */
  lastImport?: number;
};
const KEY = 'dosr_health_v1';
let state: HealthState = { connected: false, asked: false };
let loaded = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
function setState(patch: Partial<HealthState>) {
  state = { ...state, ...patch };
  emit();
  void AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
}
const loading: Promise<void> = (async () => {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) state = { ...state, ...(JSON.parse(raw) as Partial<HealthState>) };
  } catch {
    /* first run */
  }
  loaded = true;
  emit();
})();
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

/** Whether this phone can connect at all (flag on, native module in the build, Health on the device). */
let availability: Promise<boolean> | null = null;
export function healthAvailable(): Promise<boolean> {
  if (!HEALTH_SYNC) return Promise.resolve(false);
  availability ??= (async () => {
    if (hk()) return true;
    const m = hc();
    if (!m) return false;
    try {
      return (await m.getSdkStatus()) === m.SdkAvailabilityStatus.SDK_AVAILABLE && (await m.initialize());
    } catch {
      return false;
    }
  })();
  return availability;
}

/** The Health Connect module, initialized (it must be, before every read, write or delete), or null. */
async function hcReady(): Promise<HC | null> {
  const c = hc();
  return c && (await healthAvailable()) ? c : null;
}

export function useHealth() {
  const s = useSyncExternalStore(subscribe, () => state);
  return { ...s, loaded: useSyncExternalStore(subscribe, () => loaded) };
}
const isOn = () => HEALTH_SYNC && state.connected;

// ── Connect / disconnect ─────────────────────────────────────────────────────
const HK_READ = ['HKQuantityTypeIdentifierBodyMass', 'HKQuantityTypeIdentifierStepCount'] as const;
const HK_WRITE = ['HKWorkoutTypeIdentifier', 'HKQuantityTypeIdentifierDietaryWater'] as const;

/** Shows the system sheet for exactly the V1 types. True when they came back connected. */
export async function connectHealth(): Promise<boolean> {
  await loading;
  if (!(await healthAvailable())) return false;
  try {
    const k = hk();
    if (k) {
      // iOS never says which reads were allowed (privacy): a finished sheet counts as connected,
      // and a read they turned off just comes back empty.
      await k.requestAuthorization({ toRead: [...HK_READ], toShare: [...HK_WRITE] });
      setState({ connected: true, asked: true });
      return true;
    }
    const c = await hcReady();
    if (!c) return false;
    const granted = await c.requestPermission([
      { accessType: 'read', recordType: 'Weight' },
      { accessType: 'read', recordType: 'Steps' },
      { accessType: 'write', recordType: 'ExerciseSession' },
      { accessType: 'write', recordType: 'Hydration' },
    ]);
    const ok = granted.length > 0;
    setState({ connected: ok, asked: true });
    return ok;
  } catch (e) {
    console.warn('[health] connect failed:', e);
    return false;
  }
}

/** Stops reading and writing from this phone. Health Connect also drops the grant; on iOS the
 *  grant lives in the Health app (the Settings copy says so). */
export async function disconnectHealth() {
  setState({ connected: false, lastImport: undefined }); // a later reconnect backfills 90 days again
  const c = await hcReady();
  if (c) {
    try {
      await c.revokeAllPermissions();
    } catch {
      /* already gone */
    }
  }
}

// ── The one ask, after the first workout ─────────────────────────────────────
let askDue = false;
/** Gym Mode calls this when a workout with logged sets ends. The ask itself waits for Home. */
export function noteWorkoutForHealthAsk() {
  if (HEALTH_SYNC && !state.connected && !state.asked) askDue = true;
}
const askIsDue = () => askDue && !state.connected && !state.asked;
/** The ask was shown: never again. */
function markAsked() {
  askDue = false;
  setState({ asked: true });
}

// ── Reads ────────────────────────────────────────────────────────────────────
export type ImportedWeight = { date: string; kg: number; source: string };

/** Weigh-ins from the last `days` days, the latest per day, oldest first. */
export async function readHealthWeights(days: number): Promise<ImportedWeight[] | null> {
  if (!isOn()) return null;
  const since = new Date(Date.now() - days * 86_400_000);
  const byDay = new Map<string, ImportedWeight & { at: number }>();
  const keep = (at: Date, kg: number, source: string) => {
    if (!(kg > 20 && kg < 400)) return; // a typo'd scale entry, not a body weight
    const date = localDateStr(at);
    const prev = byDay.get(date);
    if (!prev || at.getTime() >= prev.at) byDay.set(date, { date, kg: Math.round(kg * 100) / 100, source, at: at.getTime() });
  };
  try {
    const k = hk();
    if (k) {
      const rows = await k.queryQuantitySamples('HKQuantityTypeIdentifierBodyMass', { limit: 0, unit: 'kg', ascending: true, filter: { date: { startDate: since } } });
      for (const r of rows) keep(new Date(r.startDate), r.quantity, r.sourceRevision?.source?.name || HEALTH_NAME);
    }
    const c = hk() ? null : await hcReady();
    if (c) {
      const res = await c.readRecords('Weight', { timeRangeFilter: { operator: 'after', startTime: since.toISOString() } });
      for (const r of res.records) keep(new Date(r.time), r.weight.inKilograms, HEALTH_NAME);
    }
  } catch (e) {
    console.warn('[health] weight read failed:', e);
    return null; // not marked as imported: the next launch tries again
  }
  return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)).map(({ date, kg, source }) => ({ date, kg, source }));
}

/**
 * The source rule: an imported weigh-in fills a day with no weight, or replaces an earlier import for
 * that day. A day they weighed in themselves (no source) is never touched. Null when nothing changes.
 */
export function mergeImportedWeights(prev: WeightEntry[], imported: ImportedWeight[]): WeightEntry[] | null {
  const byDate = new Map(prev.map((w) => [w.date, w] as const));
  let changed = false;
  for (const w of imported) {
    const have = byDate.get(w.date);
    if (have && !have.source) continue; // their own entry wins
    if (have && have.kg === w.kg && have.source === w.source) continue;
    byDate.set(w.date, { date: w.date, kg: w.kg, source: w.source });
    changed = true;
  }
  return changed ? [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)) : null;
}

/** Throttle for the weight import (on launch and on coming back to the app). */
export function weightImportDue(now = Date.now()): { due: boolean; days: number } {
  if (!isOn()) return { due: false, days: 0 };
  const last = state.lastImport;
  // First import reaches back 90 days so the trend has history; after that, two weeks covers late syncs.
  return { due: !last || now - last > 10 * 60_000, days: last ? 14 : 90 };
}
export const markWeightImport = () => setState({ lastImport: Date.now() });

/** Android: access turned off in Health Connect itself shows as off here too. (iOS never tells.) */
async function checkStillGranted() {
  if (!isOn()) return;
  const c = await hcReady();
  if (!c) return;
  try {
    if ((await c.getGrantedPermissions()).length === 0) setState({ connected: false });
  } catch {
    /* keep as is */
  }
}

/** Today's steps so far, or null when not connected / not allowed. */
export async function readStepsToday(): Promise<number | null> {
  if (!isOn()) return null;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date();
  try {
    const k = hk();
    if (k) {
      const r = await k.queryStatisticsForQuantity('HKQuantityTypeIdentifierStepCount', ['cumulativeSum'], { unit: 'count', filter: { date: { startDate: start, endDate: end } } });
      const n = r.sumQuantity?.quantity;
      return typeof n === 'number' && n > 0 ? Math.round(n) : null;
    }
    const c = await hcReady();
    if (c) {
      const r = await c.aggregateRecord({ recordType: 'Steps', timeRangeFilter: { operator: 'between', startTime: start.toISOString(), endTime: end.toISOString() } });
      return r.COUNT_TOTAL > 0 ? Math.round(r.COUNT_TOTAL) : null;
    }
  } catch {
    /* not allowed or no data */
  }
  return null;
}

// ── Writes ───────────────────────────────────────────────────────────────────
type CardioKind = 'run' | 'walk' | 'bike' | 'row' | 'elliptical' | 'stairs' | 'swim' | 'jumprope' | 'hiit' | 'other';
/** The app's cardio lifts (lib/lifts.ts, muscle 'Cardio') by the workout kind Health knows. */
const CARDIO_KIND: Record<string, CardioKind> = {
  run: 'run', sprints: 'run', walking: 'walk', inclinewalk: 'walk', cycling: 'bike', rowing: 'row',
  elliptical: 'elliptical', stairmaster: 'stairs', swim: 'swim', jumprope: 'jumprope', burpee: 'hiit', sledpush: 'other',
};
export const cardioKindOf = (exerciseId: string): CardioKind => CARDIO_KIND[exerciseId] ?? 'other';

export type HealthWorkout = {
  /** Stable id: writing the same id again replaces the earlier copy, never a duplicate. */
  id: string;
  kind: 'strength' | CardioKind;
  start: Date;
  end: Date;
};

/** A finished workout into Health. Fire and forget; never throws. */
export async function writeHealthWorkout(w: HealthWorkout): Promise<void> {
  if (!isOn()) return;
  // Health rejects a zero-length workout; a minute is the floor.
  const end = w.end.getTime() - w.start.getTime() < 60_000 ? new Date(w.start.getTime() + 60_000) : w.end;
  const syncId = `dosr-workout-${w.id}`;
  try {
    const k = hk();
    if (k) {
      const T = k.WorkoutActivityType;
      const type = {
        strength: T.traditionalStrengthTraining, run: T.running, walk: T.walking, bike: T.cycling, row: T.rowing, elliptical: T.elliptical,
        stairs: T.stairClimbing, swim: T.swimming, jumprope: T.jumpRope, hiit: T.highIntensityIntervalTraining, other: T.mixedCardio,
      }[w.kind];
      await k.saveWorkoutSample(type, [], w.start, end, undefined, { HKMetadataKeySyncIdentifier: syncId, HKMetadataKeySyncVersion: 1 });
      return;
    }
    const c = await hcReady();
    if (c) {
      const E = c.ExerciseType;
      const type = {
        strength: E.STRENGTH_TRAINING, run: E.RUNNING, walk: E.WALKING, bike: E.BIKING, row: E.ROWING_MACHINE, elliptical: E.ELLIPTICAL,
        stairs: E.STAIR_CLIMBING_MACHINE, swim: E.SWIMMING_POOL, jumprope: E.OTHER_WORKOUT, hiit: E.HIGH_INTENSITY_INTERVAL_TRAINING, other: E.OTHER_WORKOUT,
      }[w.kind];
      await c.insertRecords([
        { recordType: 'ExerciseSession', startTime: w.start.toISOString(), endTime: end.toISOString(), exerciseType: type, title: w.kind === 'strength' ? 'Strength training' : undefined, metadata: { clientRecordId: syncId, clientRecordVersion: 1 } },
      ]);
    }
  } catch (e) {
    console.warn('[health] workout write failed:', e);
  }
}

/**
 * Cardio hook (E24 → D19): the cardio entry calls this once its entry is saved. Until D19 lands, a
 * cardio lift logged as a session (minutes in `reps`) can use it too. `minutes` sets the length,
 * ending now unless `end` is given.
 */
export function writeHealthCardio(opts: { id: string; exerciseId: string; minutes: number; end?: Date }) {
  const end = opts.end ?? new Date();
  const start = new Date(end.getTime() - Math.max(1, opts.minutes) * 60_000);
  return writeHealthWorkout({ id: opts.id, kind: cardioKindOf(opts.exerciseId), start, end });
}

const OZ_TO_ML = 29.5735;

/** One drink into Health (water only, not coffee). `t` is the drink's stored time, its identity. */
export async function writeHealthWater(t: number, oz: number): Promise<void> {
  if (!isOn() || !(oz > 0)) return;
  const at = new Date(t);
  const ml = Math.round(oz * OZ_TO_ML);
  const syncId = `dosr-water-${t}`;
  try {
    const k = hk();
    if (k) {
      await k.saveQuantitySample('HKQuantityTypeIdentifierDietaryWater', 'mL', ml, at, at, { HKMetadataKeySyncIdentifier: syncId, HKMetadataKeySyncVersion: 1 });
      return;
    }
    const c = await hcReady();
    if (c) {
      // Hydration is an interval in Health Connect: one minute around the drink.
      await c.insertRecords([{ recordType: 'Hydration', startTime: at.toISOString(), endTime: new Date(t + 60_000).toISOString(), volume: { unit: 'milliliters', value: ml }, metadata: { clientRecordId: syncId, clientRecordVersion: 1 } }]);
    }
  } catch (e) {
    console.warn('[health] water write failed:', e);
  }
}

/** Takes a sample this app wrote back out of Health, by its sync id (works across restarts). */
async function removeBySyncId(kind: 'water' | 'workout', syncId: string): Promise<void> {
  if (!isOn()) return;
  try {
    const k = hk();
    if (k) {
      await k.deleteObjects(kind === 'water' ? 'HKQuantityTypeIdentifierDietaryWater' : 'HKWorkoutTypeIdentifier', { metadata: { withMetadataKey: 'HKMetadataKeySyncIdentifier', value: syncId } });
      return;
    }
    const c = await hcReady();
    if (c) await c.deleteRecordsByUuids(kind === 'water' ? 'Hydration' : 'ExerciseSession', [], [syncId]);
  } catch {
    /* already gone, or no write permission */
  }
}

/** Undo of a drink: takes it back out of Health. */
export const removeHealthWater = (t: number) => removeBySyncId('water', `dosr-water-${t}`);
/** Undo of a logged workout or cardio entry (by the id it was written with). */
export const removeHealthWorkout = (id: string) => removeBySyncId('workout', `dosr-workout-${id}`);

// ── Hooks ────────────────────────────────────────────────────────────────────
/** Today's steps for a sheet that's open now (read when it opens), or null. */
export function useStepsToday(): number | null {
  const { connected } = useHealth();
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    if (!HEALTH_SYNC || !connected) {
      setN(null);
      return;
    }
    let live = true;
    void readStepsToday().then((v) => live && setN(v));
    return () => {
      live = false;
    };
  }, [connected]);
  return n;
}

/**
 * Rendered once (tabs layout) as <HealthSync />, its own component so app-data changes don't
 * re-render the tabs: imports weigh-ins on launch and on coming back to the app (throttled), and
 * shows the one "connect" ask after a first workout, once Gym Mode and its summary have closed.
 */
export function useHealthSync() {
  const { setWeights } = useBodyLogs();
  const { hydrated: weightsHydrated } = usePrefs();
  const { connected, loaded: ready } = useHealth();
  const gymBusy = useGymSelector((s) => s.open || !!s.ended || !!s.workout);

  useEffect(() => {
    if (!HEALTH_SYNC || !ready || !connected || !weightsHydrated) return;
    let live = true;
    const run = async () => {
      await checkStillGranted();
      const { due, days } = weightImportDue();
      if (!due) return;
      const got = await readHealthWeights(days);
      if (!live || !got) return;
      markWeightImport();
      if (got.length) setWeights((prev) => mergeImportedWeights(prev, got) ?? prev);
    };
    void run();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void run());
    return () => {
      live = false;
      sub.remove();
    };
  }, [ready, connected, weightsHydrated, setWeights]);

  useEffect(() => {
    if (!HEALTH_SYNC || !ready || gymBusy || !askIsDue()) return;
    // iOS can't present the dialog's Modal while Gym Mode's is still sliding away (the same wait as
    // components/AppDialogs.tsx): show it once that's done, and only then count it as asked.
    const t = setTimeout(() => {
      void healthAvailable().then((ok) => {
        const g = gymState();
        if (!ok || !askIsDue() || g.open || g.ended || g.workout) return;
        markAsked();
        notice({
          title: `Connect ${HEALTH_NAME}?`,
          body: `Your workouts and water go to ${HEALTH_NAME}, and your weigh-ins and steps come back here. Nothing else is shared.`,
          action: { label: 'Connect', onPress: () => void connectHealth() },
          dismiss: 'Not now',
        });
      });
    }, 600);
    return () => clearTimeout(t);
  }, [ready, gymBusy]);
}

export function HealthSync() {
  useHealthSync();
  return null;
}
