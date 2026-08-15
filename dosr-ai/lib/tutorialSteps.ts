// Interactive tutorial step definitions.
//
// This script reflects what is actually shipping in the live RN app — NOT the
// older web build. The web original had ~15 steps that referenced screens
// (calendar heatmap, separate Safety screen, social tab, theme picker in
// Settings) that are either gone, moved, or post-launch. This script tracks
// the current live surface area only.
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
    text: "Hey, I'm DOSR — your coach. Quick tour of every part of the app. Tap Next, or Skip anytime.",
    pose: 'cheering',
    route: '/',
  },
  {
    text: "This is Home. The flame is your streak — real days you logged a dose. Doses, weeks, and cycles sit under your name.",
    pose: 'proud',
    route: '/',
  },
  {
    text: "The big green pill is Log Dose. Tap it whenever you take something — today's scheduled doses appear right above.",
    pose: 'happy',
    route: '/',
  },
  {
    text: "Tap me in the corner from anywhere to open quick actions — Log Dose, Log Food, Log Weight, or Ask Coach.",
    pose: 'happy',
    route: '/',
  },
  {
    text: "Tap More to open the radial menu — every tool lives there. Drag straight from the button to a wedge to pick faster.",
    pose: 'thinking',
    route: '/',
    highlight: 'more',
  },
  {
    text: "Library has 130+ compounds — peptides, SARMs, GLP-1s, hormones, vitamins. Tap one for mechanism, dosing, and side effects.",
    pose: 'thinking',
    route: '/library',
    highlight: 'lib',
  },
  {
    text: "AI Coach is me, full-screen. I'll answer in plain language and pull from your real data — streak, weights, stack, macros. Educational only.",
    pose: 'happy',
    route: '/more/assistant',
  },
  {
    text: "Calculator handles reconstitution, blend math, unit conversions, and cost-per-dose. Save presets for one-tap reuse.",
    pose: 'thinking',
    route: '/more/calc',
  },
  {
    text: "Progress tracks your body — weight check-ins with a trend line, lift sessions with PR detection, and progress photos.",
    pose: 'proud',
    route: '/more/progress',
  },
  {
    text: "Nutrition tracks calories and macros against goals from your demographics. Add foods by barcode, search, or favorites.",
    pose: 'happy',
    route: '/more/food',
  },
  {
    text: "Profile is your account — edit photo, nickname, bio; export your data; retake this tutorial; sign out.",
    pose: 'idle',
    route: '/profile',
    highlight: 'prof',
  },
  {
    text: "That's the tour. Log your first dose to start your streak — and tap me anywhere if you need a hand. Welcome to DOSR.AI.",
    pose: 'celebrating',
    route: '/',
  },
];
