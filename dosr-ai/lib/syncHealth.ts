// Sync health (w1-silent-errors, 11-25). Every cloud push in SessionContext reports here.
//
// Before: a push that failed (offline, Supabase hiccup, an expired token) was swallowed by
// `.catch(() => {})`, and because each push effect only re-runs when its data changes, the
// unsent change sat on the phone until the user happened to edit that same thing again.
// If they never did, the cloud never got it, and nobody (user or Sentry) knew.
//
// Now:
//   · noteSync(tag, ok) after every push. A failure schedules a retry: that table's retry
//     counter bumps (useSyncRetry()[tag] is in its push effect's deps), so only failing
//     tables re-run and re-serialize. Backoff 20 s → 1 → 3 → 10 min, then only on app
//     open after 6 misses in a row (a table that can never succeed stops costing work).
//   · A table that keeps failing (3 in a row) goes to Sentry once per session with the
//     HTTP status + Postgres/PostgREST code of the request that failed (never a message:
//     those can echo user values). Network failures (offline gym) are NOT reported: that
//     is normal use, the retry handles it.
//   · useSyncTrouble() = true while any table has failed 3+ times in a row, for a quiet
//     "Couldn't sync" indicator (UI waits on Fernando's pick).
//   · useSyncNotice() (E33, his pick 12-10: lab sync-chip-v1 option A) = whether Home's "Not synced"
//     chip shows, and why. Stricter than useSyncTrouble: offline is normal use, so a table failing
//     on the network only counts once its oldest unsent change has waited 12 h; a server error or
//     an expired sign-in counts after 3 failures in a row (about 80 s of retries).
//     The 12 h clock is kept on the phone per account, so a relaunch doesn't start it over (E1 12-13).
//   · syncGen() is captured when a push starts; a result from before an account switch
//     (resetSyncHealth) is ignored, so one account's failures never land on the next.
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Sentry from '@sentry/react-native';
import { noticeFrom, TROUBLE_AFTER, type FailKind, type SyncNotice } from './syncNotice';

export type { FailKind, SyncNotice } from './syncNotice';

const BACKOFF_MS = [20_000, 60_000, 180_000, 600_000];
const TIMED_RETRIES = 6;

const fails = new Map<string, number>();
/** Per failing table: what kind of failure the last one was, and when its streak began (the oldest
 *  change still unsent). Cleared with the table's fail count. */
const kinds = new Map<string, FailKind>();
/** Failures in a row of the current kind (a kind change starts it over at 1). */
const streak = new Map<string, number>();
const since = new Map<string, number>();
const reported = new Set<string>();
let retries: Record<string, number> = {};
let gen = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

// ── Last failed Supabase request (fed by lib/supabase.ts's fetch wrapper) ────
type Failure = { at: number; network: boolean; status?: number; code?: string };
let lastFailure: Failure | null = null;

/** Called by the Supabase client's fetch for every failed database/storage request. */
export function noteRequestFailure(f: Omit<Failure, 'at'>) {
  lastFailure = { ...f, at: Date.now() };
}

function recentFailure(): Failure | null {
  return lastFailure && Date.now() - lastFailure.at < 30_000 ? lastFailure : null;
}

/** Report something once per session to Sentry, as a warning. Never throws. */
export function reportOnce(key: string, message: string, extra: Record<string, unknown>) {
  if (reported.has(key)) return;
  reported.add(key);
  try {
    Sentry.captureMessage(message, { level: 'warning', tags: { sync: key }, extra });
  } catch {
    // Sentry not initialised (web/dev).
  }
}

function scheduleRetry() {
  if (timer) return; // one pending retry covers every failing table
  const due = [...fails.values()].filter((n) => n <= TIMED_RETRIES);
  if (!due.length) return; // everything left waits for the next app open
  const worst = Math.max(...due);
  const wait = BACKOFF_MS[Math.min(worst - 1, BACKOFF_MS.length - 1)];
  timer = setTimeout(() => {
    timer = null;
    retryNow(false);
  }, wait);
}

/** Re-run the push of every failing table. `all` (app open) includes ones past the timed retries. */
export function retryNow(all = true) {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  const next = { ...retries };
  let any = false;
  for (const [tag, n] of fails) {
    if (!all && n > TIMED_RETRIES) continue;
    next[tag] = (next[tag] ?? 0) + 1;
    any = true;
  }
  if (!any) return;
  retries = next;
  emit();
}

/** Run one table's push again now (its effect depends on syncRetry[tag]), failing or not. */
export function bumpPush(tag: string) {
  retries = { ...retries, [tag]: (retries[tag] ?? 0) + 1 };
  emit();
}

/** The current account generation; pass it back to noteSync. */
export function syncGen() {
  return gen;
}

/**
 * Record one push result. `ok` false or an `error` = failed. Never throws.
 * `tag` names the synced table ("doseLogs", "kitchen"), never user data.
 * `startedGen` = syncGen() when the push started; a result from a previous account is dropped.
 */
export function noteSync(tag: string, ok: boolean, error?: unknown, startedGen = gen) {
  if (startedGen !== gen) return;
  const wasTrouble = hasTrouble();
  if (ok) {
    kinds.delete(tag);
    const had = since.delete(tag);
    const hadStored = restored.delete(tag);
    cleared.add(tag);
    if (had || hadStored) saveSince();
    streak.delete(tag);
    if (!fails.delete(tag)) return;
    if (timer && ![...fails.values()].some((n) => n <= TIMED_RETRIES)) {
      clearTimeout(timer);
      timer = null;
    }
  } else {
    const n = (fails.get(tag) ?? 0) + 1;
    fails.set(tag, n);
    const f = recentFailure();
    const offline = f?.network || (error instanceof TypeError && /network/i.test(error.message));
    // Only a sign-in problem asks them to sign in: 401, or a 403 that isn't a row-level-security denial
    // (PostgREST 42501 = our bug; signing in again wouldn't fix it). `f` is the last failed request of any
    // table in the past 30 s, so in rare overlaps another table's status can colour this one's kind.
    const kind: FailKind = offline ? 'network' : f?.status === 401 || (f?.status === 403 && f?.code !== '42501') ? 'auth' : 'server';
    streak.set(tag, kinds.get(tag) === kind ? (streak.get(tag) ?? 0) + 1 : 1);
    kinds.set(tag, kind);
    if (!since.has(tag)) {
      since.set(tag, restored.get(tag) ?? Date.now());
      saveSince();
    }
    if (n >= TROUBLE_AFTER && !offline) {
      reportOnce(tag, `Sync push failing: ${tag}`, {
        failuresInARow: n,
        status: f?.status ?? null,
        code: f?.code ?? (error instanceof Error ? error.name : error == null ? 'returned_false' : 'thrown'),
      });
    }
    scheduleRetry();
  }
  if (hasTrouble() !== wasTrouble || noticeKey() !== lastNotice) emit();
}

// ── The 12 h clock survives a relaunch (E1 12-13, 1.1 sweep R2) ─────────────
// `since` lived only in memory, so closing and reopening the app restarted every table's 12 h wait:
// a phone opened every few hours while offline never showed the chip. Each table's start time is now
// kept on the phone for the signed-in account, and the first failure after a launch picks it back up.
// A push that goes through drops it, and so does a launch pull that finds the table already in sync
// (noteSettled: the cloud copy won, nothing is left to send), so an old time never counts against a
// later, fresh failure. Known limit: a log table whose launch pull fails (offline) never pushes, so
// it can't fail and the chip can't show for it until the pull succeeds; that was true before too.
// One record per account (D10): signing out used to delete it, so signing back in lost the wait. The key ends
// in the account's id, so another account never reads it and delete-account's wipe takes it.
const OLD_SINCE_KEY = 'dosr.syncSince.v1'; // one shared record, before D10
const sinceKey = (id: string) => `dosr_syncSince:${id}`;
type StoredSince = { owner: string; since: Record<string, number> };
let owner: string | null = null;
/** Start times read back from the phone, for tables that haven't failed again yet this launch. */
const restored = new Map<string, number>();
/** Tables that pushed fine this launch: a stored time read back late must not bring them back. */
const cleared = new Set<string>();

function saveSince() {
  if (!owner) return;
  const rec: StoredSince = { owner, since: Object.fromEntries([...restored, ...since]) };
  AsyncStorage.setItem(sinceKey(owner), JSON.stringify(rec)).catch(() => {});
}

/** Settles once the stored times for this account are read back. */
let loaded: Promise<void> = Promise.resolve();

function loadSince(forOwner: string, forGen: number) {
  loaded = AsyncStorage.getItem(sinceKey(forOwner))
    .then(async (raw) => {
      const old = await AsyncStorage.getItem(OLD_SINCE_KEY);
      if (!old) return raw;
      // Move it under its own account's key, once.
      let from: string | undefined;
      try {
        from = (JSON.parse(old) as StoredSince | null)?.owner;
      } catch {
        // Unreadable: just removed, below.
      }
      if (from && (await AsyncStorage.getItem(sinceKey(from))) == null) await AsyncStorage.setItem(sinceKey(from), old);
      await AsyncStorage.removeItem(OLD_SINCE_KEY);
      return raw ?? (from === forOwner ? old : null);
    })
    .then((raw) => {
      if (gen !== forGen || !raw) return;
      const rec = JSON.parse(raw) as StoredSince;
      if (rec?.owner !== forOwner || !rec.since || typeof rec.since !== 'object') return;
      const now = Date.now();
      let kept = false;
      for (const [tag, t] of Object.entries(rec.since)) {
        if (typeof t !== 'number' || !Number.isFinite(t) || t > now || cleared.has(tag)) continue;
        restored.set(tag, t);
        kept = true;
        // Already failing again this launch (the read came back late): the older time is the real one.
        const cur = since.get(tag);
        if (cur !== undefined && t < cur) since.set(tag, t);
      }
      // Rewrite only to drop what this launch already settled (or a record that's all stale).
      if (!kept || cleared.size) saveSince();
      if (noticeKey() !== lastNotice) emit();
    })
    .catch(() => {});
}

/** A change to `tag` on this phone was refused or never got through, this launch or an earlier one. */
export async function syncPending(tag: string): Promise<boolean> {
  await loaded;
  return since.has(tag) || restored.has(tag);
}

/** The launch pull left `tag` in sync (its echo snapshot was seeded, non-empty): a stored start time
 *  belongs to a change that's no longer waiting, so drop it. Same effect as a push that went through. */
export function noteSettled(tag: string, snapshot: string) {
  if (snapshot === '' || since.has(tag)) return;
  cleared.add(tag);
  if (restored.delete(tag)) saveSince();
}

function hasTrouble() {
  for (const n of fails.values()) if (n >= TROUBLE_AFTER) return true;
  return false;
}

// ── The Home notice (E33) ────────────────────────────────────────────────────
const NO_NOTICE: SyncNotice = { show: false, pending: false, gen: 0 };
let lastNotice = '';
let notice: SyncNotice = NO_NOTICE;
const noticeNow = () => noticeFrom(streak, kinds, since, Date.now(), gen);
function noticeKey() {
  const n = noticeNow();
  return n.show ? `${n.gen}|${n.reason}|${n.tags.join(',')}|${n.since}` : `${n.gen}|${n.pending}`;
}
/** A stable snapshot for useSyncExternalStore: a new object only when what shows changes. */
function getNotice(): SyncNotice {
  const key = noticeKey();
  if (key !== lastNotice) {
    lastNotice = key;
    notice = noticeNow();
  }
  return notice;
}

/** Forget everything (sign-out / account switch): another user's failures aren't yours.
 *  `userId` = the account now signed in (null when signed out): its stored 12 h clock is read back. */
export function resetSyncHealth(userId: string | null = null) {
  owner = userId;
  restored.clear();
  cleared.clear();
  gen += 1;
  fails.clear();
  kinds.clear();
  streak.clear();
  since.clear();
  reported.clear();
  lastFailure = null;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (userId) loadSince(userId, gen);
  emit();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

const getRetries = () => retries;
/** Per-table retry counters. Put `useSyncRetry()[tag]` in that table's push effect deps. */
export function useSyncRetry(): Record<string, number> {
  return useSyncExternalStore(subscribe, getRetries, getRetries);
}

/** True while some table has failed TROUBLE_AFTER+ pushes in a row. */
export function useSyncTrouble(): boolean {
  return useSyncExternalStore(subscribe, hasTrouble, hasTrouble);
}

/** Home's "Not synced" chip: shows only while a change really can't reach the account. */
export function useSyncNotice(): SyncNotice {
  return useSyncExternalStore(subscribe, getNotice, getNotice);
}

// Coming back to the app is the best moment to retry: the network is often back too.
AppState.addEventListener('change', (s) => {
  if (s === 'active') retryNow(true);
});
