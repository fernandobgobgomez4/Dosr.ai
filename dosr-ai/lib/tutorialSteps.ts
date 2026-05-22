// Interactive tutorial step definitions — ported from the web build
// (App.jsx:15324). Each step has a speech-bubble line, a mascot pose, an
// optional target route to navigate to when the step opens, and an optional
// bottom-tab id to halo.
//
// Tab IDs map to the RN 5-tab bar: home / social / more / lib / prof.
// Routes map to expo-router paths.

import type { MascotPose } from '../components/Mascot';

export type TutorialHighlight = 'home' | 'social' | 'more' | 'lib' | 'prof';

export type TutorialStep = {
  text: string;
  pose: MascotPose;
  // Route to navigate to when the step opens (expo-router path).
  route?: string;
  // Optional bottom-tab id to halo while the step is showing.
  highlight?: TutorialHighlight;
};

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    text: "Welcome to DOSR.AI. I'm Doc, your AI coach. Quick tour of every feature — tap Next or Skip anytime.",
    pose: 'cheering',
    route: '/',
  },
  {
    text: 'This is Home. The flame at the top is your streak — it counts real days you logged a dose, not doses themselves. Doses logged, weeks tracked, and cycles completed sit under your name.',
    pose: 'proud',
    route: '/',
  },
  {
    text: "The big green pill is Log Dose — your main action. Tap it whenever you take something. Today's scheduled doses appear above it.",
    pose: 'happy',
    route: '/',
  },
  {
    text: 'Tap More to open the radial menu — every other tool in the app lives there. It also handles long-press for faster selection.',
    pose: 'happy',
    route: '/',
    highlight: 'more',
  },
  {
    text: 'The Library has 130+ compounds — peptides, SARMs, steroids, GLP-1s, hormones, vitamins. Tap any compound for mechanism, dosing, benefits, and side effects with an animated graphic.',
    pose: 'thinking',
    route: '/library',
    highlight: 'lib',
  },
  {
    text: "The AI Coach is me, full screen. I pull from your real data — streak, weights, stack, macros — and answer in natural language. Try 'how am I doing?' or 'log: 2 eggs and toast'.",
    pose: 'happy',
    route: '/more/assistant',
  },
  {
    text: "Calculator handles reconstitution, blend math, unit conversions, premixed vials, and cost-per-dose. Save presets so it's one tap next time.",
    pose: 'thinking',
    route: '/more/calc',
  },
  {
    text: "History has a calendar heatmap of every day you logged. Each square's intensity = doses that day. Cyan dot means you logged a weight too.",
    pose: 'idle',
    route: '/more/history',
  },
  {
    text: 'Progress tracks your body — weight check-ins with trend, lift sessions with PR detection, and progress photos. Log weights every few days for a real trend line.',
    pose: 'proud',
    route: '/more/progress',
  },
  {
    text: "Safety is where you log symptoms — mood, energy, sleep, soreness. Patterns show up at ~3 weeks of data; I'll surface anything that correlates with your stack.",
    pose: 'thinking',
    route: '/more/safety',
  },
  {
    text: 'Nutrition tracks calories and macros against your goals (computed from your demographics). The AI Coach can log meals for you in chat.',
    pose: 'happy',
    route: '/more/food',
  },
  {
    text: "Tap me on any screen — I'll surface a contextual tip for that tab. I also react when you hit a milestone, log a PR, or land somewhere new.",
    pose: 'cheering',
    route: '/',
  },
  {
    text: 'Settings (in the More menu) lets you pick an accent color that themes the whole app — the calendar heatmap, calculator highlights, and CTAs all retint live.',
    pose: 'happy',
    route: '/more/settings',
  },
  {
    text: 'Profile is your account. Edit photo, nickname, and bio; see followers/following; export your data; retake this tutorial; sign out.',
    pose: 'idle',
    route: '/profile',
    highlight: 'prof',
  },
  {
    text: "That's the full tour. Log your first dose to start your streak — and tap me anywhere if you need a hand. Welcome to DOSR.AI.",
    pose: 'celebrating',
    route: '/',
  },
];
