// Persistent state backed by AsyncStorage — the React Native replacement for
// the web build's localStorage-backed usePersistentState hook.
//
// AsyncStorage is async, so the value hydrates on mount: the hook returns
// `initial` first, then re-renders with the stored value once it loads. The
// third tuple element (`hydrated`) is true once hydration has finished — use
// it to gate screens that must not render with placeholder defaults.
//
// Instances of the same key are SHARED and REACTIVE. A module-level cache holds
// the current value per key, and a subscriber registry holds every mounted
// instance's setter — so a write from one component updates every other mounted
// component reading that key in the same pass. Without this, two components
// reading e.g. 'username' each held their own copy: the sign-up screen wrote a
// handle through AppDataContext's instance while the startup gate's instance
// kept returning the pre-write value until the next launch, and the gate
// bounced the user straight back to sign-up. Same failure shape for
// 'disclaimerAccepted' and 'onboarded'.
import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { reportOnce } from './syncHealth';

const PREFIX = 'dosr_';

// Latest known value per storage key — seeded on hydration and on every write.
// A newly-mounted instance reads it so it starts in sync rather than flashing
// `initial` and re-hydrating behind the rest of the app.
const valueCache = new Map<string, unknown>();

// Mounted instances per storage key, so a write can broadcast to its peers.
const subscribers = new Map<string, Set<(v: never) => void>>();

// ── Coalesced disk writes (perf, 11-14) ──────────────────────────────────────
// Every write used to JSON.stringify the WHOLE value on the spot: one glass of water
// re-serialised the full history on the JS thread, mid-animation. Now the newest value
// per key is written once, WRITE_DELAY_MS after the last change, and everything pending
// is flushed the moment the app leaves the foreground. Reads are unaffected: valueCache
// always holds the newest value.
const WRITE_DELAY_MS = 400;
const pendingWrites = new Map<string, unknown>();
let writeTimer: ReturnType<typeof setTimeout> | null = null;
// A failed disk write (phone storage full) used to be dropped: the value lived only in
// memory and was gone on the next kill. Now the batch goes back in the queue (a newer
// value for the same key wins) and retries with backoff; Sentry hears once per session.
// wipeGen stops a retry from writing back data that clearPersistentCache just wiped.
let wipeGen = 0;
let failedWrites = 0;

/** Write every queued value now. Resolves true once it's on disk (false = the write failed and was
 *  re-queued), for a caller that must not delete an old copy before the new one has landed. */
export function flushPersistentWrites(): Promise<boolean> {
  if (writeTimer) clearTimeout(writeTimer);
  writeTimer = null;
  const batch = [...pendingWrites.entries()];
  pendingWrites.clear();
  // Nothing queued: still wait for a write already on its way (an earlier flush may hold the keys).
  if (!batch.length) return inFlight;
  const startedGen = wipeGen;
  const write = AsyncStorage.multiSet(batch.map(([k, v]) => [k, JSON.stringify(serialize(v))] as [string, string]))
    .then(() => {
      failedWrites = 0;
      return true;
    })
    .catch((e) => {
      // The hook still works as in-memory state meanwhile.
      if (startedGen !== wipeGen) return false;
      failedWrites += 1;
      reportOnce('localSave', 'Local save failing', { failuresInARow: failedWrites, code: e instanceof Error ? e.name : 'unknown' });
      // Re-queue the NEWEST value per key, never the failed batch's copy: a later batch may
      // already have written a newer value, and retrying the old one would overwrite it.
      for (const [k] of batch) if (!pendingWrites.has(k) && valueCache.has(k)) pendingWrites.set(k, valueCache.get(k));
      if (!writeTimer) writeTimer = setTimeout(flushPersistentWrites, Math.min(60_000, 2_000 * 2 ** failedWrites));
      return false;
    });
  // The newest write and every earlier one: true only when all of them landed.
  const before = inFlight;
  const all = Promise.all([before, write]).then(([a, b]) => a && b);
  inFlight = all;
  // Once settled, nothing is on its way: a failure isn't held against later flushes (its keys are
  // re-queued, so the next flush's own result covers them).
  void all.then(() => {
    if (inFlight === all) inFlight = Promise.resolve(true);
  });
  return all;
}
// The writes on their way to disk (resolves true when they've all landed).
let inFlight: Promise<boolean> = Promise.resolve(true);

function queueWrite(storageKey: string, value: unknown) {
  pendingWrites.set(storageKey, value);
  if (writeTimer) clearTimeout(writeTimer);
  writeTimer = setTimeout(flushPersistentWrites, WRITE_DELAY_MS);
}

AppState.addEventListener('change', (s) => {
  if (s !== 'active') flushPersistentWrites();
});

// Drop every cached value. Call after a bulk wipe of AsyncStorage (account
// deletion) — otherwise the cache keeps serving values whose backing rows are
// gone, and the next mounted instance reads deleted data.
export function clearPersistentCache() {
  // A queued write would put deleted data back after the wipe.
  if (writeTimer) clearTimeout(writeTimer);
  writeTimer = null;
  wipeGen += 1;
  pendingWrites.clear();
  valueCache.clear();
  wipeListeners.forEach((l) => l());
}

// State kept outside this file (lib/useKumaChat.ts) that must be forgotten in the same wipe.
const wipeListeners: (() => void)[] = [];
export function onPersistentWipe(fn: () => void) {
  wipeListeners.push(fn);
}

// Forget a few keys entirely: cache, any queued write, and the disk copy. For a bucket nobody
// reads any more (lib/signedOutPlan.ts: the signed-out plan, once it's copied onto an account).
// Mounted instances of these keys are not told; only call it for keys nothing has mounted.
export function forgetPersistentKeys(keys: string[]) {
  const storageKeys = keys.map((k) => PREFIX + k);
  for (const k of storageKeys) {
    pendingWrites.delete(k);
    valueCache.delete(k);
  }
  AsyncStorage.multiRemove(storageKeys).catch(() => {
    // Left on disk: harmless, the next signed-out onboarding overwrites what it uses.
  });
}

// Set instances don't survive JSON — tag them so they can be restored.
// Exported so the one-time legacy-data migration (lib/dataMigration.ts) can
// read a flat key's raw JSON the same way a live instance of this hook would.
export function revive(parsed: any) {
  if (parsed && parsed.__set === true && Array.isArray(parsed.values)) {
    return new Set(parsed.values);
  }
  return parsed;
}

export function serialize(value: any) {
  return value instanceof Set ? { __set: true, values: [...value] } : value;
}

// The prefix every usePersistentState key is stored under. Exported for the
// same reason as revive/serialize above — the migration reads legacy flat
// keys directly, outside any hook instance.
export const STORAGE_PREFIX = PREFIX;

/**
 * Update a persisted key from outside any component, against its CURRENT value (the shared cache),
 * then tell every mounted instance and save. For work that outlives the screen that started it
 * (lib/dialogs.ts Undo): a closed screen's setter would resolve against its own frozen copy and
 * overwrite whatever changed since. `initial` is used only if the key was never loaded.
 */
export function updatePersistentValue<T>(key: string, fn: (prev: T) => T, initial: T) {
  const storageKey = PREFIX + key;
  const prev = (valueCache.has(storageKey) ? valueCache.get(storageKey) : initial) as T;
  const next = fn(prev);
  valueCache.set(storageKey, next);
  const peers = subscribers.get(storageKey);
  if (peers) peers.forEach((notify) => (notify as unknown as (v: T) => void)(next));
  queueWrite(storageKey, next);
}

/** The newest value of a loaded key, also one no render has shown yet. `shown` when the key isn't loaded. */
export function newestValue<T>(key: string, shown: T): T {
  return valueCache.has(PREFIX + key) ? (valueCache.get(PREFIX + key) as T) : shown;
}
/** False when `shown` (a value from a render) has already been replaced: a newer render is on its way. */
export function isNewestValue(key: string, shown: unknown): boolean {
  const now = newestValue(key, shown);
  // Two mounted copies of a key nothing was saved under each hold their own empty value.
  return now === shown || JSON.stringify(now) === JSON.stringify(shown);
}

/**
 * Read a persisted key once, outside any component: the shared cache if a mounted instance (or an
 * earlier read) has it, else one AsyncStorage read. The value is cached, so a hook mounting later
 * starts hydrated on first paint (D24: Settings). `initial` when the key was never saved or won't parse.
 */
export async function readPersistentValue<T>(key: string, initial: T): Promise<T> {
  const storageKey = PREFIX + key;
  if (valueCache.has(storageKey)) return valueCache.get(storageKey) as T;
  let next = initial;
  try {
    const raw = await AsyncStorage.getItem(storageKey);
    if (raw != null) next = revive(JSON.parse(raw)) as T;
  } catch {
    return initial; // unreadable: don't cache a guess
  }
  // A hook may have hydrated or written it meanwhile: its value is newer than this read.
  if (valueCache.has(storageKey)) return valueCache.get(storageKey) as T;
  valueCache.set(storageKey, next);
  return next;
}

/**
 * `enabled: false` turns this into plain in-memory state for a feature that is switched off
 * (Social while SOCIAL_ENABLED is false): no AsyncStorage read at launch, no write, and it
 * reports hydrated right away so no gate waits on it. Whatever is on disk stays untouched for
 * the day the feature comes back. Pass a constant, never a value that can flip at runtime.
 */
export function usePersistentState<T>(
  key: string,
  initial: T,
  { enabled = true }: { enabled?: boolean } = {},
) {
  const storageKey = PREFIX + key;

  const [value, setValue] = useState<T>(() =>
    enabled && valueCache.has(storageKey) ? (valueCache.get(storageKey) as T) : initial,
  );
  // If a peer already loaded this key, its cached value IS the current truth —
  // this instance is hydrated the moment it mounts.
  const [hydrated, setHydrated] = useState(() => valueCache.has(storageKey));
  // WHICH key the `hydrated` state above describes. When `key` is dynamic (e.g.
  // `onboarded:${userId}` once a session resolves), the re-hydrate effect below
  // can only lower `hydrated` on the NEXT commit — so the render where the key
  // changes would otherwise report the OLD key's value as hydrated, and a gate
  // reading it acts on the wrong user's data. Comparing this ref to the current
  // storageKey during render makes that window impossible to observe.
  const hydratedKeyRef = useRef(valueCache.has(storageKey) ? storageKey : null);

  // Mirror of `value` readable outside the render cycle. Functional updaters
  // resolve against this rather than inside setValue's updater, which React can
  // invoke twice under StrictMode — resolving there would broadcast (and
  // persist) twice per call.
  const valueRef = useRef<T>(value);
  const hydratedRef = useRef(hydrated);
  // Set once this instance has an explicit write (its own, or a peer's). A
  // hydration read that lands afterwards must not clobber it.
  const dirtyRef = useRef(false);
  // `initial` is routinely a fresh literal ([], new Set(), {}) so it must never
  // reach a dependency array. Captured once, on first render.
  const initialRef = useRef(initial);
  // This instance's own broadcast listener, so a write can skip notifying
  // itself (it has already set its own state).
  const listenerRef = useRef<((v: T) => void) | null>(null);
  // Bumped when a key change settles without any state changing (below), so the render that reads
  // the refs runs again.
  const [, redraw] = useState(0);
  // Updaters called before this key's saved value was read ("add this stack" in the first moments).
  // Saved as they resolve on the placeholder, they would replace the whole list on disk. They wait
  // for the read instead, and run on the real value (D10).
  const earlyRef = useRef<{ key: string; fns: ((prev: T) => T)[] }>({ key: storageKey, fns: [] });

  // ── Subscribe to peer writes ───────────────────────────────────────────────
  useEffect(() => {
    const notify = (v: T) => {
      valueRef.current = v;
      dirtyRef.current = true; // a peer's write outranks a still-in-flight read
      setValue(v);
    };
    listenerRef.current = notify;
    let peers = subscribers.get(storageKey);
    if (!peers) {
      peers = new Set();
      subscribers.set(storageKey, peers);
    }
    peers.add(notify as (v: never) => void);
    return () => {
      peers!.delete(notify as (v: never) => void);
      if (peers!.size === 0) subscribers.delete(storageKey);
      if (listenerRef.current === notify) listenerRef.current = null;
    };
  }, [storageKey]);

  // ── Hydrate (and re-hydrate whenever the key itself changes) ───────────────
  useEffect(() => {
    // Switched-off feature: never touch storage (see the note above the hook). On a key change
    // (another account signed in) drop back to the initial value so nothing carries across accounts.
    if (!enabled) {
      valueRef.current = initialRef.current;
      setValue(initialRef.current);
      return;
    }
    let active = true;

    if (valueCache.has(storageKey)) {
      // A peer already loaded this key — adopt its value, no read needed.
      const cached = valueCache.get(storageKey) as T;
      valueRef.current = cached;
      hydratedRef.current = true;
      hydratedKeyRef.current = storageKey;
      dirtyRef.current = false;
      setValue(cached);
      setHydrated(true);
      // Same value and already hydrated (two accounts that both hold null, 0 or ''): React skips both
      // sets, and the return below would go on reporting this key as "not loaded" (#116).
      redraw((n) => n + 1);
      return;
    }

    // The key changed to one nothing has loaded yet, so the state still holds
    // the PREVIOUS key's value. Fall back to `initial` and re-hydrate — and
    // report un-hydrated while doing so, or a gate waiting on this flag would
    // act on the old key's value. (First mount is already in that state, hence
    // the hydratedRef guard.)
    if (hydratedRef.current) {
      hydratedRef.current = false;
      dirtyRef.current = false;
      valueRef.current = initialRef.current;
      setValue(initialRef.current);
      setHydrated(false);
    }

    if (earlyRef.current.key !== storageKey) earlyRef.current = { key: storageKey, fns: [] };
    const early = earlyRef.current;
    // Run what waited, on the value just read (or a peer's newer one), and save it. Also when this
    // instance has moved to another key meanwhile: the change belongs to this one.
    const settleEarly = (read: T) => {
      const fns = early.fns.splice(0);
      if (!fns.length) return false;
      let next = valueCache.has(storageKey) ? (valueCache.get(storageKey) as T) : read;
      for (const fn of fns) next = fn(next);
      valueCache.set(storageKey, next);
      subscribers.get(storageKey)?.forEach((notify) => (notify as unknown as (v: T) => void)(next));
      queueWrite(storageKey, next);
      return true;
    };

    AsyncStorage.getItem(storageKey)
      .then((raw) => {
        if (!early.fns.length && (!active || dirtyRef.current)) return;
        let next = initialRef.current;
        if (raw != null) {
          try {
            next = revive(JSON.parse(raw)) as T;
          } catch {
            // Corrupt payload — keep the initial value.
          }
        }
        if (settleEarly(next)) return;
        valueRef.current = next;
        valueCache.set(storageKey, next);
        setValue(next);
      })
      .finally(() => {
        // Per-key finally: every hydrated flag resolves even when the read
        // fails, so one slow or broken key can never strand a gate waiting on
        // it.
        settleEarly(initialRef.current); // the read itself failed: what waited is still saved
        if (!active) return;
        hydratedRef.current = true;
        hydratedKeyRef.current = storageKey;
        setHydrated(true);
      });

    return () => {
      active = false;
    };
  }, [storageKey, enabled]);

  // ── Write: local state + every peer + storage ──────────────────────────────
  const setPersistentValue = useCallback<Dispatch<SetStateAction<T>>>(
    (next) => {
      // Resolve a functional updater HERE, against the ref — exactly once —
      // rather than inside setValue's updater.
      let resolved: T;
      if (typeof next !== 'function') {
        if (earlyRef.current.key === storageKey) earlyRef.current.fns.length = 0; // a whole new value: nothing before it matters
        resolved = next;
      } else if (!enabled || hydratedKeyRef.current === storageKey) {
        resolved = (next as (prev: T) => T)(valueRef.current);
      } else if (valueCache.has(storageKey)) {
        // This key is loaded, this instance just hasn't caught up: never resolve on the last key's value.
        resolved = (next as (prev: T) => T)(valueCache.get(storageKey) as T);
      } else {
        // Not read yet: show the change now, save it once the saved value is in (earlyRef).
        const fn = next as (prev: T) => T;
        const fresh = earlyRef.current.key !== storageKey;
        if (fresh) earlyRef.current = { key: storageKey, fns: [] };
        const shown = fn(fresh || (hydratedKeyRef.current && hydratedKeyRef.current !== storageKey && !earlyRef.current.fns.length) ? initialRef.current : valueRef.current);
        earlyRef.current.fns.push(fn);
        valueRef.current = shown;
        setValue(shown);
        return;
      }

      valueRef.current = resolved;
      dirtyRef.current = true;
      if (enabled) valueCache.set(storageKey, resolved);
      setValue(resolved);

      const peers = subscribers.get(storageKey);
      if (peers) {
        peers.forEach((notify) => {
          if (notify !== (listenerRef.current as unknown as (v: never) => void)) {
            (notify as unknown as (v: T) => void)(resolved);
          }
        });
      }

      // Persist every explicit write (even before hydration finishes; dirtyRef stops the
      // in-flight read undoing it) — except for a switched-off key: it was never read, so
      // writing it would clobber the data on disk.
      if (enabled) queueWrite(storageKey, resolved);
    },
    [storageKey, enabled],
  );

  // Report hydration for the key being asked about RIGHT NOW. On the render
  // where a dynamic key changes, `hydrated` still describes the previous key —
  // and so does `value` — so the pair is only trustworthy when they agree.
  // Static keys never trip this: the ref is set to the one and only storageKey
  // on hydration and matches from then on.
  return [
    value,
    setPersistentValue,
    // Switched off: nothing to load, so it is hydrated from the first render.
    !enabled || (hydrated && hydratedKeyRef.current === storageKey),
  ] as const;
}
