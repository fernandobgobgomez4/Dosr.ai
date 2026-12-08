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
//   · syncGen() is captured when a push starts; a result from before an account switch
//     (resetSyncHealth) is ignored, so one account's failures never land on the next.
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import * as Sentry from '@sentry/react-native';

const TROUBLE_AFTER = 3;
const BACKOFF_MS = [20_000, 60_000, 180_000, 600_000];
const TIMED_RETRIES = 6;

const fails = new Map<string, number>();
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
    if (n >= TROUBLE_AFTER && !offline) {
      reportOnce(tag, `Sync push failing: ${tag}`, {
        failuresInARow: n,
        status: f?.status ?? null,
        code: f?.code ?? (error instanceof Error ? error.name : error == null ? 'returned_false' : 'thrown'),
      });
    }
    scheduleRetry();
  }
  if (hasTrouble() !== wasTrouble) emit();
}

function hasTrouble() {
  for (const n of fails.values()) if (n >= TROUBLE_AFTER) return true;
  return false;
}

/** Forget everything (sign-out / account switch): another user's failures aren't yours. */
export function resetSyncHealth() {
  gen += 1;
  fails.clear();
  reported.clear();
  lastFailure = null;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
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

// Coming back to the app is the best moment to retry: the network is often back too.
AppState.addEventListener('change', (s) => {
  if (s === 'active') retryNow(true);
});
