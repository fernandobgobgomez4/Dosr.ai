// lib/tourEvents.ts — Tour event bus (TOUR_SPEC_V2 §6 stage 1).
//
// Rebuilt from scratch for the spotlight tour; replaces lib/tutorialEvents.ts,
// which is deleted in stage 7 once the new overlay is live. Gated steps
// advance on real app events instead of the Next button (spec §4):
//
//   'wheel:released'   TabBar wheel resolved a sector and navigated (steps 3, 5)
//   'nav:arrived'      a tour-relevant navigation landed            (step 9)
//   'mascot:tapped'    the corner mascot was tapped                 (step 11)
//   'compound:opened'  a Library compound row was opened            (step 13)
//
// Plus two wheel lifecycle signals that gate nothing themselves:
//
//   'wheel:opened' / 'wheel:closed'
//     The wheel renders ABOVE the scrim (spec §4, steps 3 and 5). The overlay
//     listens to these to suppress the hole and dim while the wheel is up,
//     so the wheel is the only visual focus.
//
// Emitting is a hard no-op while the tour is inactive — zero behaviour change
// for normal users, so emit sites call unconditionally. TourOverlay owns the
// active flag via setTourEventsActive().
//
// STAGING NOTE: until stage 7 swaps their imports, TabBar / Home / Mascot /
// Library still emit on the OLD bus (lib/tutorialEvents). Both buses coexist
// and typecheck, so a gate tested on-device before the emit sites migrate
// will silently never fire. Migrate the emit sites to emitTourEvent in the
// same commit that mounts TourOverlay.

import type { TourTargetId } from './tourTargets';

export type TourEventPayloads = {
  /** The More wheel resolved a sector and navigated. */
  'wheel:released': { route: string };
  /** The More wheel became visible (drag started). */
  'wheel:opened': undefined;
  /** The More wheel left the screen without/after resolving. */
  'wheel:closed': undefined;
  /** A tour-relevant navigation landed. */
  'nav:arrived': { pathname: string };
  /** The corner mascot was tapped. */
  'mascot:tapped': undefined;
  /** A compound row in the Library was opened. */
  'compound:opened': { id: string };
  /** The user tapped a step's highlighted target. Tap-gated steps advance
   *  on this; the owning surface suppresses its real action while the tour
   *  runs (no data created, no navigation away). */
  'target:tapped': { id: TourTargetId };
};

export type TourEvent = keyof TourEventPayloads;

/** Union of every possible payload. Gate `match` fns narrow per-event. */
export type TourEventPayload = TourEventPayloads[TourEvent];

export type TourEventListener = (
  event: TourEvent,
  payload: TourEventPayload,
) => void;

/** Events with no payload — emit takes a single argument for these. */
type PayloadlessTourEvent = {
  [E in TourEvent]: TourEventPayloads[E] extends undefined ? E : never;
}[TourEvent];

// ---------------------------------------------------------------------------
// Module state
// ---------------------------------------------------------------------------

let active = false;
const listeners = new Set<TourEventListener>();

// ---------------------------------------------------------------------------
// Active flag — flipped by TourOverlay on tour start/end
// ---------------------------------------------------------------------------

export function setTourEventsActive(next: boolean): void {
  active = next;
}

export function isTourEventsActive(): boolean {
  return active;
}

// ---------------------------------------------------------------------------
// Emit
// ---------------------------------------------------------------------------

// Overloads: payload is required exactly when the event defines one.
export function emitTourEvent(event: PayloadlessTourEvent): void;
export function emitTourEvent<E extends Exclude<TourEvent, PayloadlessTourEvent>>(
  event: E,
  payload: TourEventPayloads[E],
): void;

/**
 * Emit a tour event. No-op unless the tour is active AND something is
 * listening, so call sites emit unconditionally at zero cost for normal use.
 */
export function emitTourEvent(event: TourEvent, payload?: unknown): void {
  if (!active || listeners.size === 0) return;
  // Copy: listeners may unsubscribe (or resubscribe) during dispatch.
  for (const listener of [...listeners]) {
    try {
      listener(event, payload as TourEventPayload);
    } catch (err) {
      // A broken listener must never crash an emit site (TabBar, Home, …).
      console.warn(`[tourEvents] listener error on "${event}"`, err);
    }
  }
}

// ---------------------------------------------------------------------------
// Subscribe
// ---------------------------------------------------------------------------

/**
 * Subscribe to all tour events. Returns an unsubscribe fn.
 * The overlay filters by its current step's gate.
 */
export function subscribeTourEvents(listener: TourEventListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
