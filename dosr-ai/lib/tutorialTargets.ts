// lib/tutorialTargets.ts
//
// Tutorial target registry (Tour Revamp spec §4.2).
//
// Home sections are user-reorderable, so no on-screen target has a fixed
// position. Screens self-register measured rects from onLayout via
// measureInWindow; the tour overlay reads/subscribes to them here.
//
// Wheel wedge targets ('wheel:*') are NOT registered from onLayout — the
// tutorial computes them from MoreWheel's exported geometry (Stage 2) and
// registers them itself while a wheel step is live.
//
// Registration stays always-on (not gated on the tour) so rects already
// exist the instant the tour starts. It is a Map write behind an equality
// check — negligible for normal users.

export type TargetRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Wheel wedges, named by route. Order matches WHEEL_ITEMS (clockwise from top). */
export type WheelWedgeTargetId =
  | 'wheel:settings'
  | 'wheel:calc'
  | 'wheel:history'
  | 'wheel:sites'
  | 'wheel:safety'
  | 'wheel:progress'
  | 'wheel:labs'
  | 'wheel:food';

export type TargetId =
  | 'home:streak'
  | 'home:logdose'
  | 'home:stacks'
  | 'library:firstRow'
  | 'mascot:corner'
  | 'compound:addToStack'
  | WheelWedgeTargetId;

/** Spec §4.2 — if a required target hasn't registered by now, the step
 *  degrades to informational. */
export const TARGET_REGISTER_TIMEOUT_MS = 2000;

// ---------------------------------------------------------------------------
// Module state
// ---------------------------------------------------------------------------

const targets = new Map<TargetId, TargetRect>();

export type TutorialTargetListener = (
  id: TargetId,
  rect: TargetRect | null,
) => void;

const listeners = new Set<TutorialTargetListener>();

// onLayout can refire with identical geometry on every render pass; skip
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

function notify(id: TargetId, rect: TargetRect | null): void {
  for (const listener of [...listeners]) {
    try {
      listener(id, rect);
    } catch (err) {
      console.warn(`[tutorialTargets] listener error on "${id}"`, err);
    }
  }
}

// ---------------------------------------------------------------------------
// Register / read / subscribe
// ---------------------------------------------------------------------------

/**
 * Register (or update) a target's window-space rect. Pass `null` on unmount
 * or when the element leaves the tree so stale rects can't be haloed.
 */
export function registerTutorialTarget(
  id: TargetId,
  rect: TargetRect | null,
): void {
  if (rect === null) {
    if (!targets.delete(id)) return; // wasn't registered — nothing to do
    notify(id, null);
    return;
  }
  const prev = targets.get(id);
  if (prev && rectsEqual(prev, rect)) return;
  targets.set(id, { ...rect }); // defensive copy — caller may mutate/reuse
  notify(id, rect);
}

export function getTutorialTarget(id: TargetId): TargetRect | null {
  return targets.get(id) ?? null;
}

/** Subscribe to all target changes. Returns an unsubscribe fn. */
export function subscribeTutorialTargets(
  listener: TutorialTargetListener,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Resolve as soon as `id` has a rect, or with `null` after `timeoutMs`
 * (spec's 2s fallback → caller degrades the step to informational).
 * Resolves immediately if the target is already registered.
 */
export function waitForTutorialTarget(
  id: TargetId,
  timeoutMs: number = TARGET_REGISTER_TIMEOUT_MS,
): Promise<TargetRect | null> {
  const existing = targets.get(id);
  if (existing) return Promise.resolve(existing);

  return new Promise((resolve) => {
    let settled = false;

    const finish = (rect: TargetRect | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsubscribe();
      resolve(rect);
    };

    const unsubscribe = subscribeTutorialTargets((tid, rect) => {
      if (tid !== id || rect === null) return;
      finish(rect);
    });

    const timer = setTimeout(() => finish(null), timeoutMs);
  });
}

// ---------------------------------------------------------------------------
// Auto-scroll plumbing (spec §4.2 "auto-scroll to target")
// ---------------------------------------------------------------------------
//
// The registry can't scroll anything itself — the owning screen holds the
// ScrollView/FlatList ref and knows its content offsets. Screens register a
// handler per scope; the overlay calls requestTutorialScrollTo() when a
// registered rect sits outside the viewport, then waits for the fresh rect
// that re-measurement produces.

/** Scopes that own a scrollable surface with tour targets in it. */
export type TutorialScrollScope = 'home' | 'library';

type TutorialScrollHandler = (id: TargetId) => void;

const scrollHandlers = new Map<TutorialScrollScope, TutorialScrollHandler>();

/** Screens call this on mount with a handler, and again with `null` on unmount. */
export function registerTutorialScrollHandler(
  scope: TutorialScrollScope,
  handler: TutorialScrollHandler | null,
): void {
  if (handler === null) {
    scrollHandlers.delete(scope);
  } else {
    scrollHandlers.set(scope, handler);
  }
}

/**
 * Ask the owning screen to bring `id` into view. Returns false when the
 * target's scope has no scroller (wheel/mascot/compound targets, or the
 * screen isn't mounted) — callers fall back to the 2s degrade path.
 */
export function requestTutorialScrollTo(id: TargetId): boolean {
  const scope = id.split(':')[0];
  if (scope !== 'home' && scope !== 'library') return false;
  const handler = scrollHandlers.get(scope);
  if (!handler) return false;
  handler(id);
  return true;
}
