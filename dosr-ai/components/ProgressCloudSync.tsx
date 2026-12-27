// Check-ins + body measurements, saved to the account (queue #52, 11-09).
// The phone stays the main store (lib/progress/checkins.ts); this mirrors it to
// one row in `progress_checkins` (migration 0031). Renders nothing.
//
// D11 (12-27): the phone's copy used to win every clash, and each save wrote the whole list. A phone with an
// older copy put back what another had just changed or cleared. Now a third copy is kept, the last one both
// sides agreed on (`base`), so it's known which side changed:
//   a field changed here since base  -> this phone's (weight and waist of one week count separately)
//   not changed here                 -> the account's
//   a week removed here              -> stays removed
//   on one side only, otherwise      -> kept. A check-in missing from the account is never taken as deleted.
//     (No screen deletes one. If one ever does, it needs lib/syncDeletes.ts to reach a second phone.)
// Every save reads the account's copy first and merges into it, one at a time (lib/pushLane.ts).
//
// A failed read decides nothing and sends nothing. An unsent change is tried again (lib/syncHealth.ts).
import { useCallback, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useSession } from '../lib/SessionContext';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { hasSignIn, runPush } from '../lib/pushLane';
import { flushPersistentWrites, newestValue, usePersistentState } from '../lib/storage';
import { syncGen, useSyncRetry } from '../lib/syncHealth';
import { useBodyMeasures, useCheckIns, type BodyMeasures } from '../lib/progress/checkins';
import type { CheckIn } from '../lib/progress/score';

const TABLE = 'progress_checkins';
const TAG = 'progressCheckins';
const PUSH_AFTER_MS = 1500;
const KEEP = 260; // the same cap saveCheckIn uses
const NO_TABLE = new Set(['42P01', 'PGRST205']); // migration 0031 hasn't run: stay on the phone, quietly

type Saved = { c: CheckIn[]; m: BodyMeasures };
/** `base` = the last copy both sides agreed on. `maybe` = copies sent since without an answer: any may have landed. */
type Synced = { base: Saved | null; maybe: Saved[] };
/** Nothing agreed yet: all that's here counts as entered here, so it stays, and this phone wins a clash. */
const NOTHING: Saved = { c: [], m: {} };
const NOT_SYNCED: Synced = { base: null, maybe: [] };
const MAYBE_KEPT = 5;

const isCheckIn = (x: unknown): x is CheckIn =>
  !!x && typeof x === 'object' && typeof (x as CheckIn).date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test((x as CheckIn).date);

// The database hands an object's fields back in its own order, so they are put in one order before comparing.
const inOrder = <T extends object>(x: T): T =>
  Object.fromEntries(Object.entries(x).filter(([, v]) => v != null).sort(([a], [b]) => (a < b ? -1 : 1))) as T;
const savedOf = (c: CheckIn[], m: BodyMeasures): Saved => ({ c: c.map(inOrder).sort((a, b) => (a.date < b.date ? -1 : 1)), m: inOrder(m) });
const same = (a: Saved, b: Saved) => JSON.stringify(a) === JSON.stringify(b);

/** One week, or the measurements, field by field: this phone's if it changed it since any copy the account is
 *  known to have or may have had, else the account's. */
function mergeFields<T extends object>(known: (T | undefined)[], cloud: T, local: T): T {
  const [ks, c, l] = [known, cloud, local] as [(Record<string, unknown> | undefined)[], Record<string, unknown>, Record<string, unknown>];
  const out: Record<string, unknown> = {};
  for (const f of new Set([...Object.keys(c), ...Object.keys(l)])) {
    out[f] = ks.some((k) => k?.[f] !== l[f]) ? l[f] : c[f];
  }
  return inOrder(out) as T;
}

function mergeSaved(known: Saved[], cloud: Saved, local: Saved): Saved {
  const on = (s: Saved, date: string) => s.c.find((x) => x.date === date);
  const weeks: CheckIn[] = [];
  for (const date of new Set([...local.c, ...cloud.c].map((x) => x.date))) {
    const l = on(local, date), c = on(cloud, date);
    if (l && c) weeks.push(mergeFields(known.map((k) => on(k, date)), c, l));
    else if (l) weeks.push(l);
    else if (c && !known.some((k) => on(k, date))) weeks.push(c); // else: removed here
  }
  // No screen clears a measurement, so one the account lacks was never sent.
  return savedOf(weeks.sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-KEEP), mergeFields(known.map((k) => k.m), { ...local.m, ...cloud.m }, local.m));
}

/** What the merge just took from the account, written into a copy that may have landed: it came from there, so
 *  it must not count as changed here next time. Fields changed here keep what that copy held. */
function withTaken(copy: Saved, local: Saved, next: Saved): Saved {
  const move = <T extends object>(held: T, l: T, n: T): T => {
    const [out, was, now] = [{ ...held }, l, n] as Record<string, unknown>[];
    for (const f of new Set([...Object.keys(was), ...Object.keys(now)])) if (was[f] !== now[f]) out[f] = now[f];
    return inOrder(out) as T;
  };
  const weeks = new Map(copy.c.map((x) => [x.date, x]));
  for (const n of next.c) {
    const l = local.c.find((x) => x.date === n.date);
    if (l && JSON.stringify(l) === JSON.stringify(n)) continue;
    weeks.set(n.date, move(weeks.get(n.date) ?? { date: n.date }, l ?? { date: n.date }, n));
  }
  return savedOf([...weeks.values()], move(copy.m, local.m, next.m));
}

/** The account's copy and when it was saved ('' = no row yet). null = couldn't read it, 'off' = no table. */
type Read = { cloud: Saved | 'none'; at: string };
async function pull(uid: string): Promise<Read | 'off' | null> {
  if (!(await hasSignIn())) return null;
  const { data, error } = await supabase.from(TABLE).select('checkins, body_measures, updated_at').eq('user_id', uid).maybeSingle();
  if (error) return NO_TABLE.has(error.code) ? 'off' : null;
  if (!data) return { cloud: 'none', at: '' };
  const m = data.body_measures && typeof data.body_measures === 'object' ? (data.body_measures as BodyMeasures) : {};
  return { cloud: savedOf(Array.isArray(data.checkins) ? (data.checkins as unknown[]).filter(isCheckIn) : [], m), at: String(data.updated_at) };
}

/** Save over exactly the copy that was read. False = another phone saved in between, or it failed. */
async function push(uid: string, next: Saved, at: string): Promise<boolean> {
  const row = { checkins: next.c, body_measures: next.m, updated_at: new Date().toISOString() };
  if (!at) return !(await supabase.from(TABLE).insert({ user_id: uid, ...row })).error;
  const { data, error } = await supabase.from(TABLE).update(row).eq('user_id', uid).eq('updated_at', at).select('user_id');
  return !error && !!data?.length;
}

export function ProgressCloudSync() {
  const { session } = useSession();
  const uid = session?.user?.id ?? '';
  const { userId } = useLocalUserId();
  const { checkins, replaceCheckIns, hydrated: checkinsHydrated } = useCheckIns();
  const { measures, replaceMeasures, hydrated: measuresHydrated } = useBodyMeasures();
  const [synced, setSynced, syncedHydrated] = usePersistentState<Synced>(scopedKey('progressSynced', userId), NOT_SYNCED);
  const retry = useSyncRetry()[TAG];
  // All three loaded under this signed-in account's own key.
  const ready = !!uid && uid === userId && checkinsHydrated && measuresHydrated && syncedHydrated;

  // The account now, for work that waited on the network: an answer for the previous one is dropped.
  const readyFor = useRef('');
  useEffect(() => {
    readyFor.current = ready ? uid : '';
  }, [ready, uid]);
  /** As they are this instant, also what no render has shown yet. */
  const now = useCallback(() => ({
    local: savedOf(newestValue<CheckIn[]>(scopedKey('checkins', uid), []) ?? [], newestValue<BodyMeasures>(scopedKey('bodyMeasures', uid), {}) ?? {}),
    synced: newestValue<Synced>(scopedKey('progressSynced', uid), NOT_SYNCED),
  }), [uid]);

  /** Merge the account's copy into the phone. Returns what the account should hold, or null if the account changed. */
  const take = useCallback((cloud: Saved | 'none'): Saved | null => {
    if (readyFor.current !== uid) return null;
    const { local, synced: was } = now();
    if (cloud === 'none') return local;
    const next = mergeSaved([was.base ?? NOTHING, ...was.maybe], cloud, local);
    if (JSON.stringify(next.c) !== JSON.stringify(local.c)) replaceCheckIns(next.c);
    if (JSON.stringify(next.m) !== JSON.stringify(local.m)) replaceMeasures(next.m);
    if (!was.base || !same(was.base, cloud) || (was.maybe.length && !same(local, next))) setSynced({ base: cloud, maybe: was.maybe.map((x) => withTaken(x, local, next)) });
    return next;
  }, [uid, now, replaceCheckIns, replaceMeasures, setSynced]);

  // At launch: what the account has. A save that has started since does its own, newer read.
  const saves = useRef(0);
  useEffect(() => {
    if (!ready) return;
    let live = true;
    const n = saves.current;
    void pull(uid).then((r) => {
      if (live && r && r !== 'off' && n === saves.current) take(r.cloud);
    }, () => undefined); // offline: a change made here still sends itself, below
    return () => {
      live = false;
    };
  }, [ready, uid, take]);

  // Every change, a moment after the last one.
  useEffect(() => {
    if (!ready) return;
    const local = savedOf(checkins, measures);
    if (!synced.maybe.length && same(local, synced.base ?? NOTHING)) return;
    const t = setTimeout(() => {
      saves.current += 1;
      let sent: Saved | null = null;
      runPush(TAG, (gen) => async () => {
        // Twice at once: the second try reads what the other phone just saved. After that, the usual retry.
        for (let i = 0; i < 2; i++) {
          const r = await pull(uid);
          if (r === 'off') return true;
          if (!r || gen !== syncGen()) return false;
          const next = take(r.cloud);
          if (!next) return false;
          const { maybe } = now().synced;
          sent = next;
          // Nothing to send, and nothing earlier that may still land.
          if (!maybe.length && r.cloud !== 'none' && same(next, r.cloud)) return true;
          // On disk before it's sent: the save can land and its answer be lost.
          if (!maybe.some((x) => same(x, next))) setSynced((was) => ({ ...was, maybe: [...was.maybe, next].slice(-MAYBE_KEPT) }));
          await flushPersistentWrites();
          if (gen !== syncGen()) return false;
          if (await push(uid, next, r.at)) return true;
        }
        return false;
      }, () => {
        if (sent && readyFor.current === uid) setSynced({ base: sent, maybe: [] });
      });
    }, PUSH_AFTER_MS);
    return () => clearTimeout(t);
  }, [ready, uid, checkins, measures, synced, retry, now, take, setSynced]);

  return null;
}
