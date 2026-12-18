// lib/tourSteps.ts — the tour, three steps (his 11-28 call: "tour remade and shorter", lab
// To8kv2LXAML2kUFnW1gkEh). It was 16 (TOUR_SPEC_V2 §4); everything it taught beyond Home now
// comes as a one-line panda tip the first time each screen opens (components/FirstOpenTips.tsx).
//
// All three steps sit on Home, on real targets: the Hand's lit card (its tag inside the hole),
// the More button, the corner coach. None is gated: Next moves on, so nobody gets stuck on a
// step they can't satisfy. Copy rules as before: max 2 sentences, hard cap 140 characters,
// `**bold**` spans render white in the card.
//
// NON-GOALS (medical/consent surface — deliberate): the tour creates NO user data.

import type { MascotPose } from '../components/Mascot';
import type { TourEvent, TourEventPayloads } from './tourEvents';
import type { TourTargetId } from './tourTargets';

// Distributive over TourEvent so `match` receives the payload type of the
// gate's own event — a 'wheel:released' gate gets ({ route }) => boolean.
export type TourGate = {
  [E in TourEvent]: {
    event: E;
    match?: (payload: TourEventPayloads[E]) => boolean;
    /** Imperative, ≤60 chars — shown in the card's hint chip. */
    hint: string;
  };
}[TourEvent];

export type TourStep = {
  /** ≤140 visible chars, ≤2 sentences. Supports **emphasis**. */
  body: string;
  pose: MascotPose;
  /** Navigate here on step entry (also what resume lands on). */
  route?: string;
  /** Registered rect to cut the hole over. Absent = solid scrim. */
  target?: TourTargetId;
  /** Present = step advances on this event, not Next. */
  gate?: TourGate;
  /** Scrim engraving over the hole — the feature's name, nothing cryptic. */
  label?: string;
  /** Hole corner radius override (defaults to 14 in the overlay). */
  holeRadius?: number;
  /** Declared dock for the card. EVERY targeted step sets this — target
   *  positions are known a priori, and the card must paint at its final
   *  dock on step entry, never re-dock after the rect measures. */
  dockOverride?: 'top' | 'bottom';
  /** Step 2 only: the wheel is being taught, not used — a wedge release
   *  counts as the tap gate and must not navigate (TabBar reads this via
   *  tourFlags). */
  suppressWheelNav?: boolean;
};

export const TOUR_STEPS: TourStep[] = [
  // 1 — The Hand: the lit card and its tag, or the whole hand when nothing is lit ('home:lit').
  {
    // True lit or not (taps wait for the tour to end; after week 1 nothing is lit and the hole wraps the whole hand).
    // E6 (onboarding v2, C91): onboarding ends here, so step 1 hands them their first log. The lead card
    // wears LOG THIS (Home's lit tag) until it's done; after week 1 nothing is lit and this reads generally.
    body: 'This is your **Hand**: one card per thing you track. When the tour ends, tap the card marked **LOG THIS** to log your first one.',
    pose: 'explaining',
    route: '/',
    target: 'home:lit',
    label: 'YOUR HAND',
    dockOverride: 'bottom',
  },
  // 2 — More: where every tool lives (taught, not used: no gate, touches stay blocked).
  {
    body: 'Every tool lives on **More**. Hold it, drag to a tool, let go.',
    pose: 'explaining',
    route: '/',
    target: 'tab:more',
    label: 'MORE',
    holeRadius: 18,
    dockOverride: 'top',
  },
  // 3 — The coach in the corner (the corner stays, the card hides its own panda: one mascot).
  {
    body: 'I live in this corner. Tap me whenever you’re stuck. That’s the whole tour.',
    pose: 'happy',
    route: '/',
    target: 'mascot:corner',
    label: 'KUMA',
    holeRadius: 46,
    dockOverride: 'top',
  },
];

export const TOUR_STEP_COUNT = TOUR_STEPS.length;
