// Sync health (w1-silent-errors, 11-25). Every cloud push in SessionContext reports here.
//
// Before: a push that failed (offline, Supabase hiccup, an expired token) was swallowed by
// `.catch(() => {})`, and because each push effect only re-runs when its data changes, the
// unsent change sat on the phone until the user happened to edit that same thing again.
// If they never did, the cloud never got it, and nobody (user or Sentry) knew.
//
// Now:
//   · noteSync(tag, ok) after every push. A failure schedules a retry: the retry tick bumps,
//     every push effect has it as a dependency, and each one re-checks its own snapshot (an
//     already-synced table is a no-op, a failed one pushes again). Backoff 20 s → 1 → 3 → 10 min,
//     and again whenever the app comes back to the foreground.
//   · A table that keeps failing (3 in a row) is sent to Sentry once per session, tag + stage
//     only (never row contents).
//   · useSyncTrouble() = true while any table has failed 3+ times in a row, for a quiet
//     "Couldn't sync" indicator (UI waits on Fernando's pick).
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import * as Sentry from '@sentry/react-native';

const TROUBLE_AFTER = 3;
const BACKOFF_MS = [20_000, 60_000, 180_000, 600_000];

const fails = new Map<string, number>();
const reported = new Set<string>();
let retryTick = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function scheduleRetry() {
  if (timer) return; // one pending retry covers every failing table
  const worst = Math.max(0, ...fails.values());
  const wait = BACKOFF_MS[Math.min(worst - 1, BACKOFF_MS.length - 1)] ?? BACKOFF_MS[0];
  timer = setTimeout(() => {
    timer = null;
    retryNow();
  }, wait);
}

/** Re-run every push effect now (each skips itself when already in sync). */
export function retryNow() {
  if (fails.size === 0) return;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  retryTick += 1;
  emit();
}

/**
 * Record one push result. `ok` false or an `error` = failed. Never throws.
 * `tag` names the synced table ("doseLogs", "kitchen"), never user data.
 */
export function noteSync(tag: string, ok: boolean, error?: unknown) {
  const wasTrouble = hasTrouble();
  if (ok) {
    if (!fails.delete(tag)) return;
    if (fails.size === 0 && timer) {
      clearTimeout(timer);
      timer = null;
    }
  } else {
    const n = (fails.get(tag) ?? 0) + 1;
    fails.set(tag, n);
    if (n >= TROUBLE_AFTER && !reported.has(tag)) {
      reported.add(tag);
      try {
        Sentry.captureMessage(`Sync push failing: ${tag}`, {
          level: 'warning',
          tags: { sync: tag },
          extra: { failuresInARow: n, error: error instanceof Error ? error.message : error == null ? 'push returned false' : String(error) },
        });
      } catch {
        // Sentry not initialised (web/dev): the retry still runs.
      }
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
  fails.clear();
  reported.clear();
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

/** Changes when a retry is due. Put it in every push effect's dependency list. */
export function useSyncRetryTick(): number {
  return useSyncExternalStore(subscribe, () => retryTick, () => retryTick);
}

/** True while some table has failed TROUBLE_AFTER+ pushes in a row. */
export function useSyncTrouble(): boolean {
  return useSyncExternalStore(subscribe, hasTrouble, hasTrouble);
}

// Coming back to the app is the best moment to retry: the network is often back too.
AppState.addEventListener('change', (s) => {
  if (s === 'active') retryNow();
});
