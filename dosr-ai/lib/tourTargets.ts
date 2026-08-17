// lib/tourTargets.ts — Tour target registry (TOUR_SPEC_V2 §6 stage 1).
//
// Rebuilt from scratch; replaces lib/tutorialTargets.ts, which is deleted in
// stage 7. The v1 registry is directly implicated in three confirmed bugs —
// holes on blank space, above the STACKS link instead of on it, on the
// Library search bar instead of a compound row. All three were wrong rects.
// Two rules design them out:
//
//   1. MEASURED RECTS ONLY. Every rect comes from measureInWindow on the
//      element the hole should expose. There is no computed-geometry path:
//      v1's 'wheel:*' wedge targets (trig over MoreWheel exports) are gone
//      entirely — the wheel steps target the More button and the overlay
//      suppresses the hole while the wheel is open (spec §4, steps 3 + 5).
//   2. NO HOLE WITHOUT A REGISTRATION (spec §2.4). Degenerate rects (zero,
//      negative, NaN — the output of measuring mid-layout or a collapsed
//      view) never enter the registry; they clear the id instead, so a stale
//      rect can't outlive its element. The overlay waits via
//      waitForTourTarget and degrades the step after 2s (spec §2.6).
//   3. WINDOW-SPACE RECTS GO STALE ON SCROLL. onLayout does NOT refire when
//      an ancestor scrolls (layout relative to the parent is unchanged), so
//      every screen that owns a scrollable scope (see TourScrollScope) must
//      re-measure and re-register its targets from onScroll /
//      onMomentumScrollEnd as well as onLayout — otherwise a drag inside the
//      scrim hole moves the element out from under a hole nothing refreshes,
//      which is exactly the v1 "hole on the search bar" bug.
//
// Registration stays always-on (not gated on the tour) so rects already
// exist the instant the tour starts. A registration is a Map write behind an
// equality check — negligible for normal users.

// Every rect this module hands out (notify, get, waitFor) is a fresh
// snapshot the receiver owns — pad or mutate it freely, the registry never
// aliases it. Likewise callers may reuse/mutate the object they registered.
export type TargetRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

// One id per hole in the 16-step script (spec §4). Always measure the
// wrapping View with measureInWindow — never derive a rect from offsets.
export type TourTargetId =
  | 'tab:more' //             steps 2, 3, 5 — TabBar More button
  | 'home:streak' //          step 7 — streak flame; registered only while it
  //                          renders (fresh accounts have none — §4 caution)
  | 'home:logdose' //         step 8 — Log Dose button
  | 'home:stacks' //          step 9 — STACKS link
  | 'mascot:corner' //        step 11 — corner mascot
  | 'tab:learn' //            step 12 — Learn tab slot
  | 'library:firstRow' //     step 13 — first compound row
  | 'compound:addToStack'; // step 14 — Add to Stack button

/** Spec §2.6 — no registration within 2s → drop the hole, keep the card. */
export const TOUR_TARGET_TIMEOUT_MS = 2000;

/** Spec §2.5 — a rect within this many pt of a screen edge scrolls first. */
export const TOUR_SCROLL_EDGE_PT = 80;

// Anything thinner than this is a mid-layout artifact, not a tappable
// element — the smallest real target (the streak flame) is ~30pt.
const MIN_TARGET_PT = 4;

// ---------------------------------------------------------------------------
// Module state
// ---------------------------------------------------------------------------

const targets = new Map<TourTargetId, TargetRect>();

// Dev-only inspection hook — the stage-4/7 walkthrough reads the live
// registry to verify every hole against its element's true rect.
if (__DEV__ && typeof globalThis !== 'undefined') {
  (globalThis as { __tourTargets?: unknown }).__tourTargets = targets;
}

export type TourTargetListener = (
  id: TourTargetId,
  rect: TargetRect | null,
) => void;

const listeners = new Set<TourTargetListener>();

// onLayout refires with identical geometry on many render passes; skip
// notifying (and re-rendering the overlay) when nothing actually moved.
const EPSILON = 0.5;

function rectsEqual(a: TargetRect, b: TargetRect): boolean {
  return (
    Math.abs(a.x - b.x) < EPSILON &&
    Math.abs(a.y - b.y) < EPSILON &&
    Math.abs(a.width - b.width) < EPSILON &&
    Math.abs(a.height - b.height) < EPSILON
  );
}

function isUsableRect(rect: TargetRect): boolean {
  return (
    Number.isFinite(rect.x) &&
    Number.isFinite(rect.y) &&
    Number.isFinite(rect.width) &&
    Number.isFinite(rect.height) &&
    rect.width >= MIN_TARGET_PT &&
    rect.height >= MIN_TARGET_PT
  );
}

function notify(id: TourTargetId, rect: TargetRect | null): void {
  for (const listener of [...listeners]) {
    try {
      listener(id, rect);
    } catch (err) {
      console.warn(`[tourTargets] listener error on "${id}"`, err);
    }
  }
}

// ---------------------------------------------------------------------------
// Register / read / subscribe
// ---------------------------------------------------------------------------

/**
 * Register (or update) a target's window-space rect, as measured by
 * measureInWindow. Pass `null` on unmount or when the element leaves the
 * tree. Degenerate rects clear the id the same as `null` — a hole must
 * never be cut from a mid-layout or collapsed measure.
 */
export function registerTourTarget(
  id: TourTargetId,
  rect: TargetRect | null,
): void {
  if (rect !== null && !isUsableRect(rect)) {
    if (__DEV__) {
      console.warn(
        `[tourTargets] rejected degenerate rect for "${id}":`,
        rect,
      );
    }
    rect = null;
  }
  if (rect === null) {
    if (!targets.delete(id)) return; // wasn't registered — nothing to do
    notify(id, null);
    return;
  }
  const prev = targets.get(id);
  if (prev && rectsEqual(prev, rect)) return;
  targets.set(id, { ...rect }); // never store the caller's object
  notify(id, { ...rect }); // never hand listeners the caller's (or stored) object
}

export function getTourTarget(id: TourTargetId): TargetRect | null {
  const rect = targets.get(id);
  return rect ? { ...rect } : null;
}

/** Subscribe to all target changes. Returns an unsubscribe fn. */
export function subscribeTourTargets(listener: TourTargetListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Subscribe to one target's changes — the overlay tracks the live rect of
 * the current step this way (re-measures after scroll included).
 */
export function subscribeTourTarget(
  id: TourTargetId,
  onChange: (rect: TargetRect | null) => void,
): () => void {
  return subscribeTourTargets((tid, rect) => {
    if (tid === id) onChange(rect);
  });
}

/**
 * Resolve as soon as `id` has a rect, or with `null` after `timeoutMs`
 * (spec §2.6 — caller keeps the card, drops the hole, allows advance).
 * Resolves immediately if the target is already registered.
 */
export function waitForTourTarget(
  id: TourTargetId,
  timeoutMs: number = TOUR_TARGET_TIMEOUT_MS,
): Promise<TargetRect | null> {
  const existing = targets.get(id);
  if (existing) return Promise.resolve({ ...existing });

  return new Promise((resolve) => {
    let settled = false;

    const finish = (rect: TargetRect | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsubscribe();
      resolve(rect);
    };

    const unsubscribe = subscribeTourTarget(id, (rect) => {
      if (rect !== null) finish(rect);
    });

    const timer = setTimeout(() => finish(null), timeoutMs);
  });
}

// ---------------------------------------------------------------------------
// Auto-scroll plumbing (spec §2.5)
// ---------------------------------------------------------------------------
//
// The registry can't scroll anything itself — the owning screen holds the
// ScrollView/FlatList ref and knows its offsets. Screens register a handler
// per scope; the overlay calls requestTourScrollTo() when a rect sits
// off-screen or within TOUR_SCROLL_EDGE_PT of an edge, then waits for the
// fresh rect that re-measurement produces.

/** Scopes that own a scrollable surface with tour targets in it. */
export type TourScrollScope = 'home' | 'library' | 'compound';

// ---------------------------------------------------------------------------
// Re-measure plumbing
// ---------------------------------------------------------------------------
//
// Window rects also go stale when layout SHIFTS without scrolling — a banner
// collapsing, async content mounting above a target. onLayout won't refire on
// the target itself (its own layout is unchanged), so the overlay explicitly
// asks the owning surface to re-measure on every step entry.

/** Every surface that owns tour targets. */
export type TourMeasureScope = TourScrollScope | 'tab' | 'mascot';

const measureHandlers = new Map<TourMeasureScope, () => void>();

/** Surfaces register their measure-all function on mount, null on unmount. */
export function registerTourRemeasureHandler(
  scope: TourMeasureScope,
  handler: (() => void) | null,
): void {
  if (handler === null) {
    measureHandlers.delete(scope);
  } else {
    measureHandlers.set(scope, handler);
  }
}

/** Ask the surface owning `id` to re-measure now. False if it isn't mounted. */
export function requestTourRemeasure(id: TourTargetId): boolean {
  const scope = id.split(':')[0] as TourMeasureScope;
  const handler = measureHandlers.get(scope);
  if (!handler) return false;
  handler();
  return true;
}

type TourScrollHandler = (id: TourTargetId) => void;

const scrollHandlers = new Map<TourScrollScope, TourScrollHandler>();

/**
 * Screens call this on mount with a handler, and again with `null` on
 * unmount. The same screen must also re-register its rects on scroll —
 * header rule 3 — or holes drift the moment the user scrolls inside one.
 */
export function registerTourScrollHandler(
  scope: TourScrollScope,
  handler: TourScrollHandler | null,
): void {
  if (handler === null) {
    scrollHandlers.delete(scope);
  } else {
    scrollHandlers.set(scope, handler);
  }
}

/**
 * Ask the owning screen to bring `id` into view. Returns false when the
 * target's scope has no scroller (tab/mascot targets, or the screen isn't
 * mounted) — callers fall back to the 2s degrade path.
 */
export function requestTourScrollTo(id: TourTargetId): boolean {
  const scope = id.split(':')[0];
  if (scope !== 'home' && scope !== 'library' && scope !== 'compound') {
    return false;
  }
  const handler = scrollHandlers.get(scope);
  if (!handler) return false;
  handler(id);
  return true;
}
