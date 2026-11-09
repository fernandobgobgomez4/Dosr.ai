// lib/tourSteps.ts — the 16-step script (TOUR_SPEC_V2 §4, §6 stage 5).
//
// Fresh copy per §3: max 2 sentences, hard cap 140 characters, no two steps
// share text, no filler, colors named correctly or not at all. Steps never
// tell the user to press anything except the 5 gated targets, whose `hint`
// is imperative and ≤60 chars. `**bold**` spans render white in the card.
//
// NON-GOALS (medical/consent surface — deliberate): the tour creates NO user
// data. Nothing is logged, no stack is created, no coach message is sent —
// step 11 completes on the corner tap alone and the Coach screen never opens.
//
// Wheel steps 3 and 5 force the card to the top edge: the wheel opens over
// the lower half and is its own visual focus while the scrim hole drops out
// (spec §4).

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
  // 1 — Home: hello, set the hands-on expectation.
  {
    body: "Hey — I'm DOSR. Quick hands-on tour: a few steps you'll try yourself, and you can skip anything.",
    pose: 'waving',
    route: '/',
  },
  // 2 — Home: teach the hold·drag·release before asking for it. Tap-gated:
  // tapping More — or opening the wheel and releasing anywhere — advances.
  // A wedge release does NOT navigate here (suppressWheelNav); the real
  // navigation lesson is steps 3 and 5.
  {
    body: 'That glowing More button isn’t a tap. Hold it, drag to a tool, release — every tool lives on that wheel.',
    pose: 'explaining',
    route: '/',
    target: 'tab:more',
    label: 'MORE',
    holeRadius: 18,
    dockOverride: 'top',
    suppressWheelNav: true,
    gate: {
      event: 'target:tapped',
      match: ({ id }) => id === 'tab:more',
      hint: 'Tap More, or open the wheel and let go',
    },
  },
  // 3 — GATE: first wheel release → Calc.
  {
    body: 'Your turn — open the wheel and pull to Calc.',
    pose: 'encouraging',
    target: 'tab:more',
    label: 'MORE',
    holeRadius: 18,
    dockOverride: 'top',
    gate: {
      event: 'wheel:released',
      match: ({ route }) => route === 'calc',
      hint: 'Hold More, drag to Calc, release',
    },
  },
  // 4 — Calc: what it is.
  {
    body: 'Calc turns milligrams into exact units on your syringe — pick a compound and strength, it does the rest.',
    pose: 'explaining',
    route: '/more/calc',
  },
  // 5 — GATE: second wheel release → Lifts (Progress became a tab 11-05).
  {
    body: 'Same move again, different wedge — this time pull to Lifts.',
    pose: 'encouraging',
    target: 'tab:more',
    label: 'MORE',
    holeRadius: 18,
    dockOverride: 'top',
    gate: {
      event: 'wheel:released',
      match: ({ route }) => route === 'training',
      hint: 'Hold More, drag to Lifts, release',
    },
  },
  // 6 — Lifts.
  {
    body: 'Lifts is your training — this week, your tracked lifts and every session. Progress has its own tab at the bottom.',
    pose: 'explaining',
    route: '/more/training',
  },
  // 7 — Home: streak flame. Fresh accounts may have no flame — the target
  // registers only while it renders, and the 2s fallback keeps this step
  // informational instead of haloing blank space (§4 caution).
  {
    body: 'The flame is your streak — days in a row with every scheduled dose logged.',
    pose: 'explaining',
    route: '/',
    target: 'home:streak',
    label: 'STREAK',
    dockOverride: 'bottom',
    gate: {
      event: 'target:tapped',
      match: ({ id }) => id === 'home:streak',
      hint: 'Tap the streak flame',
    },
  },
  // 8 — Home: the Ace (the Hand's dose card; the no-stack card's Log a dose before a stack). Tap-gated; the tap advances the tour WITHOUT
  // opening the modal (index.tsx suppresses it — the tour creates no data).
  {
    body: 'Your day is a hand of cards, one per thing you track. The Ace is your dose: tap it to log one, it always knows what’s next. Hold any card to open its page.',
    pose: 'explaining',
    target: 'home:logdose',
    label: 'YOUR ACE',
    dockOverride: 'top',
    gate: {
      event: 'target:tapped',
      match: ({ id }) => id === 'home:logdose',
      hint: 'Tap the Ace',
    },
  },
  // 9 — GATE: the STACKS link.
  {
    body: '**Stacks** bundle compounds into one protocol you run together.',
    pose: 'encouraging',
    target: 'home:stacks',
    label: 'STACKS',
    dockOverride: 'bottom',
    gate: {
      event: 'nav:arrived',
      match: ({ pathname }) => pathname === '/more/stacks',
      hint: 'Tap STACKS to open yours',
    },
  },
  // 10 — Stacks screen.
  {
    body: 'Each stack lays out its compounds, doses, and schedule in one place.',
    pose: 'explaining',
    route: '/more/stacks',
  },
  // 11 — GATE: the corner mascot. The corner stays visible on this step and
  // the card hides its own jar — one mascot on screen, ever (§2.1). The tap
  // completes the gate without opening the Coach (free-tier message budget).
  {
    body: 'I live in this corner when you need me — questions, check-ins, anything.',
    pose: 'happy',
    route: '/',
    target: 'mascot:corner',
    label: 'COACH',
    holeRadius: 46,
    dockOverride: 'top',
    gate: {
      event: 'mascot:tapped',
      hint: 'Tap the corner mascot',
    },
  },
  // 12 — Learn tab. (Slot key is 'social' but it renders as Learn under
  // current flags — revisit this copy if the social flags flip on.)
  {
    body: 'The **Learn** tab is the guide shelf — protocols, safety, and how-tos in plain language.',
    pose: 'explaining',
    route: '/',
    target: 'tab:learn',
    label: 'LEARN',
    holeRadius: 18,
    dockOverride: 'top',
    gate: {
      event: 'target:tapped',
      match: ({ id }) => id === 'tab:learn',
      hint: 'Tap the Learn tab',
    },
  },
  // 13 — GATE: open a compound from the Library.
  {
    body: 'The **Library** holds every compound’s full profile — mechanisms, dosing, interactions.',
    pose: 'encouraging',
    route: '/library',
    target: 'library:firstRow',
    label: 'LIBRARY',
    dockOverride: 'bottom',
    gate: {
      event: 'compound:opened',
      hint: 'Open the first compound',
    },
  },
  // 14 — Compound detail: Add to Stack. Tap-gated; the tap advances WITHOUT
  // opening the stack picker (library.tsx suppresses it — no data). No
  // route: the detail view is in-file state on Library; resuming here lands
  // on the Library list and the 2s fallback degrades gracefully.
  {
    body: '**Add to Stack** drops a compound into any protocol — dose and timing come along.',
    pose: 'explaining',
    target: 'compound:addToStack',
    label: 'ADD TO STACK',
    dockOverride: 'top',
    gate: {
      event: 'target:tapped',
      match: ({ id }) => id === 'compound:addToStack',
      hint: 'Tap Add to Stack',
    },
  },
  // 15 — Nutrition.
  {
    body: 'Nutrition lives here too — meals, macros and water, logged next to your protocol.',
    pose: 'explaining',
    route: '/more/food',
  },
  // 16 — Progress: wrap up (Profile moved into the wheel as "You" 11-05).
  {
    body: 'That’s the tour. This is Progress — where your results add up. Your profile and settings live under You on the wheel. I’ll be in the corner.',
    pose: 'celebrating',
    route: '/progress',
  },
];

export const TOUR_STEP_COUNT = TOUR_STEPS.length;

/** 0-based indexes of the gated steps — the card renders their rail ticks
 *  double-width so users can see the checkpoints coming. */
export const TOUR_GATE_INDEXES = TOUR_STEPS.reduce<number[]>(
  (acc, s, i) => (s.gate ? [...acc, i] : acc),
  [],
);
