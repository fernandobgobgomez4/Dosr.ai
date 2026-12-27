// lib/tourSteps.ts: the tour, three notes of a few words (his 12-20 call: less text, no dimming, the
// LOG THIS card already does the job). Nothing is blocked while one is up, and doing what a note says
// counts as reading it. Everything beyond Home is a one-line tip on each screen's first open
// (components/FirstOpenTips.tsx).
import type { TourTargetId } from './tourTargets';

export type TourDid = 'log' | 'dial' | 'kuma';

export type TourStep = {
  body: string;
  /** Doing this is the step. */
  did: TourDid;
  /** What gets the ring: the first of these on screen. None on screen = no ring. */
  targets: TourTargetId[];
  /** The ring's corner radius. */
  radius: number;
};

export const TOUR_STEPS: TourStep[] = [
  // A lit card is its own pointer (raised, with its tag), so 'home:hand' is only there when none is lit.
  { body: 'Tap a card to log it.', did: 'log', targets: ['home:hand'], radius: 18 },
  { body: 'More tools? Tap the Dial.', did: 'dial', targets: ['tab:more'], radius: 18 },
  // On Home he stands by a card; on a phone too narrow for that he's in his corner.
  { body: 'Stuck? Tap Kuma.', did: 'kuma', targets: ['home:kuma', 'mascot:corner'], radius: 18 },
];

export const TOUR_STEP_COUNT = TOUR_STEPS.length;
