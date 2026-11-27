// The nutrition v2 push (plan + water document), made safe for two phones logging water the same day (C3 #20).
//
// The water day is one jsonb document, so a plain push replaces the other phone's drinks. Each push
// is a read-merge-write instead: pull the document, merge today's drinks three-way by time against the
// base (the last copy this device and the cloud agreed on), apply the result here, push it.
//
// The rules that keep it safe:
// - Runs never overlap. A change while one is in flight marks "again" and one more run follows it.
// - The base is read when a run starts and written only after its push succeeds, by a run that still
//   belongs to the signed-in account and sync session. So it is always the copy the cloud last took.
// - A drink in the base but gone here was deleted here: it stays deleted (merge3By).
// - A cloud day with a later date than ours is never pushed over (the launch pull's rule): taken if
//   only our copy is behind, waited out if it is ahead of this phone's today.
// - A failed pull never pushes. Results feed `note` (noteSync), whose retry re-runs the push.
// Pure: no React, no Supabase. The node check is scripts/water-sync-check.mjs.

import { merge3By } from './merge3';
import type { NutritionV2, WaterV2 } from './nutritionSync';
import type { NutritionPlan } from './nutritionPlan';
import type { WaterDay, WaterEntry, WaterHistory, WaterPlan } from './water';

export type V2Local = { plan: NutritionPlan; waterPlan: WaterPlan; day: WaterDay; history: WaterHistory };
export type V2Doc = { plan: NutritionPlan; water: WaterV2 };

/** The copy this device would push. Key order matches the snapshot compare in SessionContext. */
export const v2DocOf = (l: V2Local): V2Doc => ({
  plan: l.plan,
  water: { plan: l.waterPlan, day: l.day, history: l.history },
});

/** Today's drinks, three-way by time. The base only counts if it is the same day. */
export function mergeDrinks(base: NutritionV2 | null, cloudDay: WaterDay, local: WaterEntry[]): WaterEntry[] {
  const baseEntries = base?.water?.day.date === cloudDay.date ? base.water.day.entries : undefined;
  return merge3By(baseEntries, cloudDay.entries, local, (e) => String(e.t)).sort((a, b) => a.t - b.t);
}

/** History keeps the larger total per day (the launch pull's rule). */
export function mergeHistory(cloud: WaterHistory | undefined, local: WaterHistory): WaterHistory {
  const out: WaterHistory = { ...(cloud ?? {}) };
  for (const [d, oz] of Object.entries(local)) out[d] = Math.max(oz, out[d] ?? 0);
  return out;
}

export type WaterSyncDeps = {
  /** The signed-in user and the sync session (bumped by every launch pull). */
  session: () => { userId: string | null; token: number };
  latest: () => V2Local;
  getSnapshot: () => string;
  setSnapshot: (s: string) => void;
  getBase: () => NutritionV2 | null;
  setBase: (b: NutritionV2) => void;
  /** False until the launch pull for the signed-in account has set a fresh base. */
  ready: () => boolean;
  pull: (userId: string, signal: AbortSignal) => Promise<NutritionV2 | null>;
  push: (userId: string, body: V2Doc, signal: AbortSignal) => Promise<boolean>;
  /** How long one pull or push may take before it counts as failed (default 25 s). */
  timeoutMs?: number;
  setDay: (fn: (d: WaterDay) => WaterDay) => void;
  setHistory: (fn: (h: WaterHistory) => WaterHistory) => void;
  /** This phone's date today (localDateStr). */
  today: () => string;
  /** A day's total in oz (sumOz with the water plan's coffee setting). */
  dayOz: (day: WaterDay) => number;
  /** Called when a run starts; returns its result reporter (noteSync with the generation from now). */
  begin: () => (ok: boolean, error?: unknown) => void;
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * A request that never answers must not hold the lane forever (water and plan sync would stop
 * until a restart). Past `ms` it is aborted and counts as a failure, so noteSync's retry takes over.
 */
async function timed<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ctrl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      ctrl.abort();
      reject(new Error('water sync request timed out'));
    }, ms);
  });
  try {
    return await Promise.race([run(ctrl.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function runOnce(d: WaterSyncDeps): Promise<void> {
  // A run booked under one account that fires after another signs in waits for that account's
  // launch pull (it sets a fresh base and turns this back on, which kicks the push again).
  if (!d.ready()) return;
  const { userId, token } = d.session();
  if (!userId) return;
  const ms = d.timeoutMs ?? 25_000;
  // Compare inside the timer (83f69c2): nothing new here = no pull, no push.
  if (JSON.stringify(v2DocOf(d.latest())) === d.getSnapshot()) return;
  const note = d.begin();
  const stillOurs = () => {
    const s = d.session();
    return s.userId === userId && s.token === token;
  };

  let cloud: NutritionV2 | null;
  try {
    cloud = await timed(ms, (signal) => d.pull(userId, signal));
  } catch (e) {
    note(false, e);
    return;
  }
  if (!stillOurs()) return; // signed out / switched account while it was out
  if (!cloud) {
    note(false); // a failed pull never pushes; the retry runs this again
    return;
  }

  // Read local and the base now, after the pull: a drink logged or deleted meanwhile counts.
  const local = d.latest();
  const base = d.getBase();
  const cw = cloud.water;
  const history = mergeHistory(cw?.history, local.history);

  if (cw && cw.day.date > local.day.date) {
    // The cloud is on a later day than us: never push over it (the launch pull's rule).
    // Later than this phone's own today too (the other phone passed midnight first, or another
    // timezone): wait. Taking it would loop, since the new-day fold here resets it to today and
    // the next push would take it again. Our drinks stay here and merge once our date gets there.
    // Plan edits wait too while the cloud day is ahead; it all resumes once this phone's date catches up.
    if (cw.day.date > d.today()) return;
    // Only our copy is stale (not rolled over yet): take the cloud's day. Our old day's total goes
    // to history first (the new-day fold won't see it), and the day just taken becomes the base
    // for its drinks, so one deleted here next stays deleted.
    const cloudDay = cw.day;
    const old = local.day;
    const oldOz = old.date && old.entries.length ? d.dayOz(old) : 0;
    d.setHistory((h) => {
      const next = mergeHistory(cw.history, h);
      if (oldOz) next[old.date] = Math.max(next[old.date] ?? 0, oldOz);
      return next;
    });
    d.setBase({ plan: base?.plan ?? null, water: cw });
    d.setDay((cur) => (cur.date < cloudDay.date ? cloudDay : cur));
    return; // the change re-runs the push from the new day
  }

  if (!same(history, local.history)) d.setHistory((h) => mergeHistory(cw?.history, h));
  let day = local.day;
  if (cw && cw.day.date === local.day.date) {
    const cloudDay = cw.day;
    day = { date: local.day.date, entries: mergeDrinks(base, cloudDay, local.day.entries) };
    if (!same(day, local.day)) {
      d.setDay((cur) => (cur.date === cloudDay.date ? { date: cur.date, entries: mergeDrinks(base, cloudDay, cur.entries) } : cur));
    }
  }
  const toPush: V2Doc = { plan: local.plan, water: { plan: local.waterPlan, day, history } };

  let ok: boolean;
  try {
    ok = await timed(ms, (signal) => d.push(userId, toPush, signal));
  } catch (e) {
    note(false, e);
    return;
  }
  note(ok);
  if (!ok || !stillOurs()) return;
  d.setSnapshot(JSON.stringify(toPush));
  d.setBase(toPush);
}

/**
 * One serial lane for the v2 push. `kick()` starts a run, or, while one is in flight, books exactly
 * one more after it. `deps()` is read per run, so a re-run uses the newest state and setters.
 * Resolves `settled()` when the lane is idle (for the node check).
 */
export function createWaterSync(deps: () => WaterSyncDeps) {
  let busy = false;
  let again = false;
  let idle: Promise<void> = Promise.resolve();
  let release: (() => void) | null = null;
  function kick() {
    if (busy) {
      again = true;
      return;
    }
    if (!release) idle = new Promise<void>((r) => (release = r));
    busy = true;
    runOnce(deps())
      .catch(() => {}) // runOnce reports its own failures; never let one jam the lane
      .finally(() => {
        busy = false;
        if (again) {
          again = false;
          kick();
          return;
        }
        const r = release;
        release = null;
        r?.();
      });
  }
  return { kick, settled: () => idle };
}
