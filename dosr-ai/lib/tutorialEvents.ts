// lib/tutorialEvents.ts
//
// Tutorial event bus (Tour Revamp spec §4.1).
//
// Gated tour steps advance on real app events instead of the Next button.
// Emit sites (wired in Stages 2 & 6):
//   - TabBar.endWheel        → 'wheel:released'  (on successful navigate)
//   - Home Stacks Pressable  → 'nav:arrived'
//   - MascotCorner press     → 'mascot:tapped'
//   - Library row press      → 'compound:opened'
//
// Emitting is a hard no-op while the tour is inactive — zero behaviour
// change for normal users. TutorialProvider owns the active flag via
// setTutorialEventsActive().

export type TutorialEventPayloads = {
  /** The More wheel resolved a sector and navigated. */
  'wheel:released': { route: string };
  /** A tour-relevant navigation landed. */
  'nav:arrived': { pathname: string };
  /** A compound row in the Library was opened. */
  'compound:opened': { id: string };
  /** The corner mascot was tapped. */
  'mascot:tapped': undefined;
};

export type TutorialEvent = keyof TutorialEventPayloads;

/** Union of every possible payload. Gate `match` fns narrow per-event. */
export type TutorialEventPayload = TutorialEventPayloads[TutorialEvent];

export type TutorialEventListener = (
  event: TutorialEvent,
  payload: TutorialEventPayload,
) => void;

// ---------------------------------------------------------------------------
// Module state
// ---------------------------------------------------------------------------

let active = false;
const listeners = new Set<TutorialEventListener>();

// ---------------------------------------------------------------------------
// Active flag — flipped by TutorialProvider on tour start/end
// ---------------------------------------------------------------------------

export function setTutorialEventsActive(next: boolean): void {
  active = next;
}

export function isTutorialEventsActive(): boolean {
  return active;
}

// ---------------------------------------------------------------------------
// Emit
// ---------------------------------------------------------------------------

// Overloads: payload is required exactly when the event defines one.
export function emitTutorialEvent(event: 'mascot:tapped'): void;
export function emitTutorialEvent<
  E extends Exclude<TutorialEvent, 'mascot:tapped'>,
>(event: E, payload: TutorialEventPayloads[E]): void;

/**
 * Emit a tutorial event. No-op unless the tour is active AND something is
 * listening, so call sites can emit unconditionally with zero cost for
 * normal users.
 */
export function emitTutorialEvent(
  event: TutorialEvent,
  payload?: unknown,
): void {
  if (!active || listeners.size === 0) return;
  // Copy: listeners may unsubscribe (or resubscribe) during dispatch.
  for (const listener of [...listeners]) {
    try {
      listener(event, payload as TutorialEventPayload);
    } catch (err) {
      // A broken listener must never crash an emit site (TabBar, Home, …).
      console.warn(`[tutorialEvents] listener error on "${event}"`, err);
    }
  }
}

// ---------------------------------------------------------------------------
// Subscribe
// ---------------------------------------------------------------------------

/**
 * Subscribe to all tutorial events. Returns an unsubscribe fn.
 * The provider filters by its current step's gate.
 */
export function subscribeTutorialEvents(
  listener: TutorialEventListener,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
