// lib/tourTargets.ts: where the things the tour points at are on screen, for its ring.
//
// Every rect is measured (measureInWindow on the element itself), never worked out, and a rect from
// mid-layout (zero, negative, NaN) clears the target instead of placing a ring. Window rects go stale
// when a list scrolls or something above changes height, so Home measures again on scroll while the
// tour runs, and the tour asks for a fresh measure at each step.
export type TargetRect = { x: number; y: number; width: number; height: number };

export type TourTargetId =
  | 'home:hand' //      the whole Hand, when no card is lit (components/home/TodayHand)
  | 'home:kuma' //      Kuma standing by a card (components/home/TodayHand)
  | 'tab:more' //       the Dial (components/TabBar)
  | 'mascot:corner'; // Kuma in his corner (components/Mascot)

// Anything thinner is a mid-layout artifact, not something to point at.
const MIN_TARGET_PT = 4;

const targets = new Map<TourTargetId, TargetRect>();
const listeners = new Set<() => void>();

const usable = (r: TargetRect) =>
  [r.x, r.y, r.width, r.height].every(Number.isFinite) && r.width >= MIN_TARGET_PT && r.height >= MIN_TARGET_PT;

/** Set a target's window rect; null when it leaves the screen. */
export function registerTourTarget(id: TourTargetId, rect: TargetRect | null): void {
  const was = targets.get(id);
  if (!rect || !usable(rect)) {
    if (!was) return;
    targets.delete(id);
  } else {
    if (was && was.x === rect.x && was.y === rect.y && was.width === rect.width && was.height === rect.height) return;
    targets.set(id, { ...rect });
  }
  for (const l of [...listeners]) l();
}

export const getTourTarget = (id: TourTargetId): TargetRect | null => targets.get(id) ?? null;

export function subscribeTourTargets(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** Every surface that owns a target: the part of its id before the colon. */
export type TourMeasureScope = 'home' | 'tab' | 'mascot';
const measureHandlers = new Map<TourMeasureScope, () => void>();

/** A surface registers its measure function on mount, null on unmount. */
export function registerTourRemeasureHandler(scope: TourMeasureScope, handler: (() => void) | null): void {
  if (handler) measureHandlers.set(scope, handler);
  else measureHandlers.delete(scope);
}

/** Ask the surface that owns `id` to measure now. */
export function requestTourRemeasure(id: TourTargetId): void {
  measureHandlers.get(id.split(':')[0] as TourMeasureScope)?.();
}
