// Interactive tutorial — the 16-step gated script (tour revamp §6).
//
// Five steps are GATED: they advance only when the real app event fires
// (two wheel releases, the Stacks navigation, a corner-mascot tap, a
// compound open). Everything else is informational but visually anchored —
// the mascot moves to, looks at, and points at the thing it's describing.
//
// NON-GOALS (medical/consent surface — deliberate): the tour creates NO user
// data. Nothing is logged, no stack is created, no coach message is sent.
// Copy rules enforced below:
//   - Steps 8 and 14 DESCRIBE buttons (Log Dose, Add to Stack); they never
//     tell the user to press them. No step suggests taking, adding, or
//     logging a compound. Gated instructions are UI navigation only.
//   - Step 11 mentions the Coach but sends nothing — the free tier caps at
//     2 coach messages/day and a tour must not consume one.
//   - Step 14 calls back to step 10 so the stacks loop closes.
//
// Wiring status: the wheel gates (3, 5) are live as of the TabBar emit. The
// nav/mascot/compound emits and the onLayout target registrations land in
// the screen-wiring stage — until then those targets miss the 2s window and
// the steps DEGRADE to informational (Next appears), so the tour stays
// completable at every point in between.
//
// Slot naming: the second bar slot's KEY is 'social' but under current flags
// it renders as Learn — step 12's copy says Learn on purpose (defect 2). If
// the social flags flip on, revisit that step's text.
//
// Ordering rationale (§6): wheel first — it's the signature interaction and
// the highest-confusion surface. Calc and Progress are the gate destinations
// because both are self-contained and need no existing user data. Library
// comes late so earlier screens aren't taught while empty.

import type { MascotPose } from '../components/Mascot';
import type { TutorialEvent, TutorialEventPayloads } from './tutorialEvents';
import type { TargetId } from './tutorialTargets';

export type TutorialHighlight = 'home' | 'social' | 'more' | 'lib' | 'prof';

export type TutorialMascotAnchor = 'top' | 'bottom' | 'near-target';

// Distributive over TutorialEvent so `match` receives the payload type of the
// gate's own event — e.g. a 'wheel:released' gate gets ({ route }) => boolean.
export type TutorialGate = {
  [E in TutorialEvent]: {
    event: E;
    match?: (payload: TutorialEventPayloads[E]) => boolean;
    // Shown if the user idles on the gated step for ~8s.
    hint: string;
  };
}[TutorialEvent];

export type TutorialStep = {
  text: string;
  pose: MascotPose;
  // Route to navigate to when the step opens (expo-router path).
  route?: string;
  // Optional bottom-tab slot to halo while the step is showing.
  highlight?: TutorialHighlight;
  // Optional measured on-screen target to halo (registered via onLayout, or —
  // for 'wheel:*' ids — computed from MoreWheel geometry while the wheel is
  // open). If a registered target doesn't appear within 2s the step degrades
  // to informational.
  target?: TargetId;
  // Omit for informational steps. Present = the step will not advance on Next;
  // it advances when the described app event fires (and `match` passes).
  gate?: TutorialGate;
  // Where the mascot + bubble sit. Default 'top' (the classic position).
  mascotAnchor?: TutorialMascotAnchor;
};

export const TUTORIAL_STEPS: TutorialStep[] = [
  // 1 — Home: introduction, sets the hands-on expectation.
  {
    text: "Hey — I'm DOSR, your coach. This tour is hands-on: I'll show you around, and a few steps you'll try yourself. Four-ish minutes. Skip anything, anytime.",
    pose: 'waving',
    route: '/',
  },
  // 2 — Home: the More button's hold · drag · release, before asking for it.
  {
    text: "That glowing button is More — and it's not a tap. Hold it, drag to a tool, release. Every tool in the app lives on that wheel.",
    pose: 'explaining',
    route: '/',
    highlight: 'more',
    mascotAnchor: 'bottom',
  },
  // 3 — [GATE] first wheel release: Calc (wedge 1, up-right from the button).
  {
    text: 'Your turn. Hold More, drag up-right to Calc, and let go.',
    pose: 'encouraging',
    route: '/',
    target: 'wheel:calc',
    gate: {
      event: 'wheel:released',
      match: (p) => p.route === 'calc',
      hint: 'Hold the More button, slide your finger onto the Calc wedge, then release.',
    },
  },
  // 4 — /more/calc: what the calculator does.
  {
    text: 'Nice, first try. Calc handles reconstitution, blend math, unit conversions, and cost-per-dose — and presets save a setup for one-tap reuse.',
    pose: 'explaining',
    route: '/more/calc',
  },
  // 5 — [GATE] second wheel release: Progress (wedge 5, down-left) — proves
  // the wheel works from any screen, not just Home.
  {
    text: 'The wheel works from anywhere, not just Home. Once more: hold More and drag down-left to Progress.',
    pose: 'encouraging',
    route: '/more/calc',
    target: 'wheel:progress',
    gate: {
      event: 'wheel:released',
      match: (p) => p.route === 'progress',
      hint: 'Hold More, slide onto the Progress wedge, and release.',
    },
  },
  // 6 — /more/progress: name all eight wheel tools.
  {
    text: 'This is Progress — weight trend, lifts with PR detection, photos. Six more tools ride that wheel: Settings, History, Sites, Safety, Labs, and Food.',
    pose: 'explaining',
    route: '/more/progress',
  },
  // 7 — Home: the streak flame (descriptive — what it counts, not a push).
  {
    text: "Back home. This flame is your streak — real days with a log, nothing else counts. It can't be bought, only kept alive.",
    pose: 'proud',
    route: '/',
    target: 'home:streak',
    mascotAnchor: 'near-target',
  },
  // 8 — Home: Log Dose — POINTED AT, NOT PRESSED. Describes only.
  {
    text: "The big green pill is Log Dose — it's what feeds the streak, and today's schedule sits right above it. Just showing you where it lives.",
    pose: 'explaining',
    route: '/',
    target: 'home:logdose',
    mascotAnchor: 'near-target',
  },
  // 9 — [GATE] tap the Stacks link — its only entry point in the app.
  {
    text: "One more doorway: the little Stacks link. It's the only way in, in the whole app. Tap it.",
    pose: 'encouraging',
    route: '/',
    target: 'home:stacks',
    mascotAnchor: 'near-target',
    gate: {
      event: 'nav:arrived',
      match: (p) => p.pathname === '/more/stacks',
      hint: 'Tap the Stacks link on this screen to continue.',
    },
  },
  // 10 — /more/stacks: what a stack IS. No suggestion to build one.
  {
    text: 'A stack is a protocol — what runs together, on what schedule. Anything saved as a stack lives here with its timing laid out.',
    pose: 'explaining',
    route: '/more/stacks',
  },
  // 11 — [GATE] tap the corner mascot. Mentions the Coach, sends NOTHING —
  // the tap itself must never consume one of the free tier's 2 daily messages.
  {
    text: "See mini-me in the corner? I'm on every screen. Tap me — that's your shortcut to quick actions and Ask Coach. A tap never sends anything.",
    pose: 'waving',
    route: '/',
    target: 'mascot:corner',
    mascotAnchor: 'near-target',
    gate: {
      event: 'mascot:tapped',
      hint: 'Tap the small mascot in the bottom-left corner.',
    },
  },
  // 12 — the second slot: Learn under current flags (defect 2 — say Learn).
  {
    text: "Learn is your library of plain-language guides — the education side of DOSR. Worth a scroll when you're curious.",
    pose: 'explaining',
    route: '/social',
    highlight: 'social',
    mascotAnchor: 'bottom',
  },
  // 13 — [GATE] open any compound in the Library.
  {
    text: 'The Library: 130+ compounds with mechanism, dosing ranges, and side effects. Open any one that catches your eye.',
    pose: 'encouraging',
    route: '/library',
    highlight: 'lib',
    target: 'library:firstRow',
    mascotAnchor: 'near-target',
    gate: {
      event: 'compound:opened',
      hint: 'Tap any compound row to open it.',
    },
  },
  // 14 — compound detail: Add to Stack — DESCRIBED, never instructed. Calls
  // back to step 10. No route: we stay on whichever compound they opened.
  {
    text: "See Add to Stack? That's how a compound joins a protocol — the ones you saw on the Stacks screen. Not a nudge, just the map.",
    pose: 'explaining',
    target: 'compound:addToStack',
    mascotAnchor: 'near-target',
  },
  // 15 — /more/food: nutrition.
  {
    text: 'Food rounds it out — calories and macros against your goals, added by barcode, search, or favorites.',
    pose: 'happy',
    route: '/more/food',
  },
  // 16 — /profile: account + where to restart this tour.
  {
    text: "Last stop: Profile. Your account, your data — and the switch to run this tour again anytime. That's the lot. Welcome to DOSR.",
    pose: 'celebrating',
    route: '/profile',
    highlight: 'prof',
    mascotAnchor: 'bottom',
  },
];
