// Onboarding — 1.0.4 (lab EyViHUJiWgYTe1H4xQ95uR, v5, approved 10-29), reshaped 12-05 to
// "goal → plan" (lab WVVZpbZvfs9zSWB5VW9Fv9, option B, Fernando's picks), then v8 (12-06, below):
//   welcome+name → goal (+ weight) → your level (a screen per pillar) → about you → anything you dose? → your plan
// The goal screen folds in the old "Here for" screen: what they came for is worked out from the
// goal (every goal = lifting + food) and the "Anything you dose?" answer.
// The 9-screen food builder is no longer part of onboarding: the plan sets their food targets
// from the app's own math (lib/nutritionPlan dayTargets), and the builder waits on Food as
// "Fine-tune your meals".
// The shutter fills a blade per answer (header mark + the big watermark), the
// user's file builds in the strip under the header, the panda peeks once on
// "your level", and the end is the shutter finale instead of confetti.
//
// The last screen is Your plan (was the Deal, his 11-28 brief, lab To8kv2LXAML2kUFnW1gkEh): as
// the shutter opens, their hand is dealt, already set up from their answers. START HERE:
// compounds → Dose, lose fat → Food, anything else → Lift. One row per card, and every number
// on it opens a "why" sheet with the sum behind it. The pinned button is their first log;
// "Go to Home" is a quiet link under it (C4 #1).
//
// 12-06 (lab 1GuXqoitMzYK85mf9fYtEh, his picks): no account before onboarding. A new phone opens
// here signed out; Welcome has "I already have an account · Sign in" for returning users. Your
// plan's first tap (either button, or the Pro rows) opens "Save your plan" (Apple, Google or
// email, components/onboarding/SavePlanSheet). Until then the answers live in the signed-out bucket
// (lib/signedOutPlan.ts), never the database; once an account lands they are saved again onto it
// and the signed-out copy is forgotten. An account that already finished onboarding wins: its own
// data stays, the new answers are dropped, and they land on Home. About you is on rulers that start
// at US averages (tagged "avg" until set): a flick spins them, a tap on the number types it, and
// Continue waits until all three are their own (no skip, round 2). The goal weight is a ruler too. Their name pops in
// letter by letter, in emerald, as they type it.
//
// 12-06 v8 (same lab, his picks after running v7): welcome → goal → your level → about you →
// anything you dose? → your plan. The goal screen sets the goal up where it's picked: their weight
// now, then the goal's own target (goal weight for Lose fat / Build muscle, an optional "stay
// within" band for Maintain, an optional "how long" for Recomp), plus "Not sure? Build it for me"
// (what they want most → 2-3 suggested goals, one recommended). Your level is one screen per
// pillar and moves on by itself once it's answered (days are presets; "Pick days" waits for
// Continue). "Foods you skip" and "mix your own vials" left onboarding (the food builder asks the
// first; the vial math doesn't need the second). Compounds moved off the goal screen to the end.
// Moving on: the picked card holds for a beat, its answer drops into the strip, the screen lifts
// away and the next one's rows rise in. Reduce Motion: a cross-fade.
//
// What it saves: name (setUserName), body stats + activity + goal
// (setDemographics, which Nutrition and the 3D player read), picked compounds
// into "Stack 1" with NO dose (Home asks for it), any typed compound as a
// custom compound, the food plan + targets (only if they have none yet), and the rest
// (lib/profile.ts).
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { updatePersistentValue, usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { MOTION } from '../lib/motion';
import {
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import Animated, {
  FadeIn,
  Keyframe,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { Backdrop } from '../components/Backdrop';
import { Pressable } from '../components/Pressable';
import { Icon } from '../components/Icon';
import { PillarArt } from '../components/onboarding/PillarArt';
import { ShutterFinale, ShutterOpen, ShutterWatermark } from '../components/onboarding/Shutter';
import { DosrLogo } from '../components/Brand';
import { TodayHand, handColors, onPartColor, type HandKey, type HandPart } from '../components/home/TodayHand';
import { plateOf } from '../components/home/HandFaces';
import { useTheme } from '../lib/ThemeContext';
import { A, Btn, Card, Chev, Sheet, SheetTitle, Tile, useOnAccent } from '../components/nutrition/kit';
import {
  DEFAULT_PLAN as NUTRITION_DEFAULT_PLAN, NUTRITION_PLAN_KEY, PHASES, dayTargets, floorLine, useHasTargets, useNutrition,
  type DayTargets, type NutritionPlan, type Phase,
} from '../lib/nutritionPlan';
import { TRAINING_BONUS_OZ, fmt as fmtWater, toUnit, useWater } from '../lib/water';
import {
  dayName as planDayName, isUntouched, liftsFor, nextDay, planFromAnswers, splitName, SPLITS, timesPerWeek,
  type GymPlan, type HomeGear,
} from '../lib/gymPlan';
import { localDateStr, parseLocalDate } from '../lib/dates';
import { BUNDLED_LESSONS } from '../lib/learn/content';
import { firstKeyOf } from '../lib/firstWeek';
import { useAppData, useStack, useGymSetup, usePrefs, useFoodSetup } from '../lib/AppDataContext';
import { useOnboarded } from '../lib/onboardingFlag';
import { useSession } from '../lib/SessionContext';
import { usePendingEmail, usePendingFirstStep } from '../lib/pendingEmail';
import { useProfile, type GoalDirection, type Pillar, type Profile } from '../lib/profile';
import { TEXT_RULES, applyRule, type TextRule } from '../lib/textRules';
import { LIBRARY } from '../lib/compounds';
import { LIFT_EXERCISES } from '../lib/lifts';
import { firstPlanLift, liftAnim } from '../lib/liftAnim';
import type { ActivityId, Demographics, GoalId } from '../lib/demographics';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, TYPE } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { providerFirstName } from '../lib/socialAuth';
import { track } from '../lib/analytics';
import { useOnboardingPaywall } from '../lib/useOnboardingPaywall';
import { useRevenueCat } from '../lib/RevenueCatContext';
import { PlanProRows } from '../components/FirstDosePaywall';
import { enterApp, goTab } from '../lib/navigation';
import { forgetSignedOutPlan } from '../lib/signedOutPlan';
import { Ruler } from '../components/onboarding/Ruler';
import { NamePop } from '../components/onboarding/NamePop';
import { KumaGuide, KUMA_ROOM } from '../components/onboarding/KumaGuide';
import { onboardingLine } from '../lib/kuma';
import { SavePlanSheet } from '../components/onboarding/SavePlanSheet';
import { CreatorCodeField } from '../components/onboarding/CreatorCodeField';
import { SplitReveal } from '../components/onboarding/SplitReveal';
import { recommend, SPLIT_NAME, type Key as SplitPickKey } from '../lib/splitRec';

import { AppTextInput, FocusBox } from '../components/Input';
import { HowOftenRow, freqId } from '../components/stacks/HowOften';

type Step = 'welcome' | 'goal' | 'level' | 'body' | 'dose' | 'done';
// Funnel names (onboarding_step). 'done' is Your plan, tracked as onboarding_done.
// v8 (12-06): the order is fixed, so every step keeps one index: goal 1, your level 2, about you 3,
// compounds 4 (was 'stack', shown only with Compounds), done 5.
const STEPS: Step[] = ['welcome', 'goal', 'level', 'body', 'dose', 'done'];
const STEP_NAME: Record<Step, string> = {
  welcome: 'welcome', goal: 'goal', level: 'your level', body: 'about you', dose: 'compounds', done: 'done',
};

// Counted from the catalog and the 3D export, so they never drift (C4 #36).
const LIFT_COUNT = LIFT_EXERCISES.length;
const LIFT_3D_COUNT = LIFT_EXERCISES.filter((e) => liftAnim(e.id)).length;
const LEVELS: Record<Pillar, [string, string, string]> = {
  lift: ['New', '1–3 yrs', '3+ yrs'],
  food: ['Never tracked', 'Tried it', 'Track daily'],
  cmpd: ['Starting', 'A cycle or two', 'Advanced'],
};
const DAYS_QUIP = [
  '', 'Once is a start.', "Twice a week works. There's a lesson on it.", 'Three days. Classic.',
  'Four days. Serious.', 'Five days. You live there.', 'Six days. Recovery matters too.', "Seven? We'll talk about rest.",
];
const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
// Your level, one screen per pillar (v8).
const LEVEL_SUB: Record<Pillar, [string, string, string]> = {
  lift: ['Learning the lifts', 'Know the basics', 'Run your own program'],
  food: ['Starting fresh', 'Logged before, fell off', 'Already a habit'],
  cmpd: ['First cycle', 'Know the basics', 'Run your own protocols'],
};
const PILLAR_NAME: Record<Pillar, string> = { lift: 'Lifting', food: 'Food', cmpd: 'Compounds' };
// Days a week as one tap (v8). "Pick days" opens the seven letters.
const DAY_PRESETS: { id: '3' | '4' | '5' | 'pick'; l: string; sub: string; days: number[] | null }[] = [
  { id: '3', l: '3 days', sub: 'Mon · Wed · Fri', days: [0, 2, 4] },
  { id: '4', l: '4 days', sub: 'Mon · Tue · Thu · Fri', days: [0, 1, 3, 4] },
  { id: '5', l: '5 days', sub: 'Mon – Fri', days: [0, 1, 2, 3, 4] },
  { id: 'pick', l: 'Pick days', sub: '', days: null },
];
const sameDays = (a: number[], b: number[]) => a.length === b.length && a.every((d, i) => d === b[i]);
const sameGear = (a: string[], b: string[]) => a.length === b.length && a.every((g) => b.includes(g));
// Asked only of Home trainers: what the plan can use, one pick. Nothing = a bodyweight day.
const GEAR: { id: 'none' | 'bar' | 'weights' | 'all'; l: string; gear: (HomeGear | 'none')[] }[] = [
  { id: 'none', l: 'Nothing', gear: ['none'] },
  { id: 'bar', l: 'Pull-up bar', gear: ['bar'] },
  { id: 'weights', l: 'Dumbbells or kettlebells', gear: ['weights'] },
  { id: 'all', l: 'Both', gear: ['bar', 'weights'] },
];
// The goal's own target (v8), optional: Maintain's band (shown ±2/3/5 lb or ±1/1.5/2 kg) and Recomp's length.
const BAND_LB = [2, 3, 5] as const;
const BAND_KG = [1, 1.5, 2] as const;
const WEEKS = [8, 12, 16] as const;
// "Not sure? Build it for me" (v8): what they want most → 2-3 goals, the first one recommended.
type Want = 'belly' | 'strong' | 'muscle' | 'health';
const WANTS: { id: Want; l: string; sub: string }[] = [
  { id: 'belly', l: 'Lose the belly', sub: 'Leaner, lighter' },
  { id: 'strong', l: 'Get stronger', sub: 'More on the bar' },
  { id: 'muscle', l: 'Look more muscular', sub: 'Size and shape' },
  { id: 'health', l: 'Feel healthier', sub: 'Energy and habits' },
];
/** `heavy` = their weight is 15+ lb over the average for their sex: size comes with a recomp first. */
function suggestGoals(want: Want, heavy: boolean): [GoalDirection, string][] {
  if (want === 'belly') {
    return [
      ['fat', 'A steady cut is what moves belly fat. High protein keeps your muscle.'],
      ['both', 'Slower, but you build muscle while fat drops. Good if lifting is new.'],
    ];
  }
  if (want === 'strong') {
    return [
      ['muscle', 'Strength climbs fastest with a small surplus.'],
      ['maintain', 'Same weight, more on the bar each week.'],
      ['both', 'Stay lean while you get stronger, a bit slower.'],
    ];
  }
  if (want === 'muscle') {
    return heavy
      ? [
          ['both', 'Above average weight: build muscle and lose fat at the same time.'],
          ['muscle', 'A lean surplus adds size faster, with a little fat.'],
        ]
      : [
          ['muscle', 'A lean surplus adds size without much fat.'],
          ['both', 'Slower size, but you stay lean the whole way.'],
        ];
  }
  return [
    ['maintain', 'No diet. Hold your weight and build the habits.'],
    ['fat', 'If your weight is part of it, a gentle cut.'],
  ];
}
const shortDate = (d: Date) =>
  d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' as const } : {}) });
const inDays = (n: number) => {
  const t = new Date();
  return new Date(t.getFullYear(), t.getMonth(), t.getDate() + n);
};
// Moving on (v8): the next screen's rows rise in one after another; a new answer drops into the strip.
// A new Keyframe per row: .delay() sets it on the instance, so one shared instance can't stagger.
const riseAt = (delayMs: number) =>
  new Keyframe({
    0: { opacity: 0, transform: [{ translateY: 10 }] },
    100: { opacity: 1, transform: [{ translateY: 0 }] },
  })
    .duration(MOTION.duration.nav)
    .delay(delayMs);
const RISE = riseAt(0);
const DROP = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: -8 }, { scale: 0.7 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] },
}).duration(MOTION.duration.base);
/**
 * The FILE strip's row (D32). Answers already there when the screen mounts (a restored draft) just
 * sit in place; only an answer given now drops in. Dropping several at once left them stacked on top
 * of each other ("MARCUS" printed over "185LB"). Right-aligned and clipped, so once the answers
 * outgrow the strip the oldest run off the left edge (a non-scrolling ScrollView did this before).
 * On web (the labs' previews) a custom Keyframe entering can lose a race in Reanimated's web
 * cleanup and leave the text stuck at position: absolute, so web drops in with the built-in FadeIn.
 */
const STRIP_DROP = Platform.OS === 'web' ? FadeIn.duration(MOTION.duration.base) : DROP;
function FileStrip({ items, reduced }: { items: [string, string][]; reduced: boolean }) {
  const { colors } = useTheme();
  // More than the name at mount = a restored draft: those sit still. A fresh flow mounts the strip
  // with only the name, which still drops in.
  const [atMount] = useState(() => new Set(items.length > 1 ? items.map(([k]) => k) : []));
  return (
    <View style={s.stripRow}>
      {/* Inner row at least the strip's width: left-aligned while the answers fit; wider than the
          strip once they don't, and then the outer flex-end pushes the oldest off the left. */}
      <View style={s.stripInner}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.stripText, { color: colors.mutedHi }]}>FILE · </Text>
      {items.map(([k, l], i) => (
        <Animated.Text
          key={k}
          entering={reduced || atMount.has(k) ? undefined : STRIP_DROP}
          maxFontSizeMultiplier={TEXT_SCALE_CAP}
          style={[s.stripText, i === 0 ? { color: colors.em, fontFamily: fonts.bold } : { color: colors.mutedHi }]}
        >
          {i ? ` · ${l}` : l}
        </Animated.Text>
      ))}
      </View>
    </View>
  );
}

const DIRECTIONS: { id: GoalDirection; l: string; sub: string }[] = [
  { id: 'fat', l: 'Lose fat', sub: 'Cut, keep muscle' },
  { id: 'muscle', l: 'Build muscle', sub: 'Lean surplus' },
  { id: 'both', l: 'Recomp', sub: 'Both, slower' },
  { id: 'maintain', l: 'Maintain', sub: 'Hold and perform' },
];
const GOAL_NAME: Record<GoalDirection, string> = { fat: 'Lose fat', muscle: 'Build muscle', both: 'Recomp', maintain: 'Maintain' };
// The food plan's phase for each goal (lib/nutritionPlan PHASES): the same math the food builder runs.
const PHASE_OF: Record<GoalDirection, Phase> = { fat: 'cut', muscle: 'leanbulk', both: 'recomp', maintain: 'maintain' };
const WEEKDAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * What they came for, worked out from the goal screen (it replaced "Here for", 12-05). Every goal
 * is lifting + food; losing fat leads with food. Compounds lead when picked. The order is what
 * Home, Your plan's START HERE and the first log lead with (lib/firstWeek firstKeyOf).
 */
function focusOf(direction: GoalDirection | null, doses: boolean): Pillar[] {
  const base: Pillar[] = !direction ? [] : direction === 'fat' ? ['food', 'lift'] : ['lift', 'food'];
  return doses ? ['cmpd', ...base] : base;
}
const DAY_TYPES: { id: 'sedentary' | 'light' | 'active'; l: string }[] = [
  { id: 'sedentary', l: 'Desk' },
  { id: 'light', l: 'On my feet' },
  { id: 'active', l: 'Physical job' },
];
const POPULAR = ['BPC-157', 'TB-500', 'Retatrutide', 'Tirzepatide'];
const DIRECTION_GOAL: Record<GoalDirection, GoalId> = { fat: 'cut', muscle: 'bulk', both: 'maintain', maintain: 'maintain' };
const RANK: Record<HandKey, string> = { dose: 'A', lift: 'K', food: 'Q', water: 'J' };
const DEAL_ORDER: HandKey[] = ['lift', 'food', 'dose', 'water'];
const noop = () => undefined;

/** Day type + training days → the app's activity level, so nobody picks "Moderate" off a list. */
function activityOf(dayType: string | null, days: number): ActivityId {
  const base = dayType === 'active' ? 2 : dayType === 'light' ? 1 : 0;
  const score = base + (days >= 6 ? 2 : days >= 3 ? 1 : 0);
  return (['sedentary', 'light', 'moderate', 'active', 'athlete'] as const)[Math.min(score, 4)];
}

/** What About you says back once a day type is picked (E14: was the raw "activity → sedentary"). */
const ACTIVITY_LINE: Record<ActivityId, string> = {
  sedentary: 'We’ll plan for a mostly seated week.',
  light: 'We’ll plan for a lightly active week.',
  moderate: 'We’ll plan for a moderately active week.',
  active: 'We’ll plan for an active week.',
  athlete: 'We’ll plan for a very active week.',
};

// Where About you's rulers start (12-06). US adult means from CDC NHANES 2015-2018 (Fryar et al.,
// Anthropometric Reference Data, Vital Health Stat 3(46), 2021): men 69.0 in and 199.8 lb, women
// 63.5 in and 170.8 lb, rounded to a ruler step. The report gives no single mean age; 30 is a
// round starting point, not a statistic. Before they pick Male or Female, the men's row is shown.
const AVG = {
  male: { age: 30, in: 69, cm: 175, lb: 200, kg: 91 },
  female: { age: 30, in: 64, cm: 161, lb: 171, kg: 77 },
} as const;
// Ruler ends, inside the ranges the plan math accepts.
const RANGE = { age: [13, 100], in: [54, 84], cm: [137, 213], lb: [90, 400], kg: [41, 181] } as const;
const inchesOf = (v: string): number | null => {
  const cm = imperialToCm(v);
  return cm === null ? null : Math.round(cm / 2.54);
};
const feet = (inches: number) => `${Math.floor(inches / 12)}'${inches % 12}`;

/** "5'10", 5'10", "5 10", "510" or "5" → cm; "70" (digits only, two of them) = 70 inches. */
function imperialToCm(v: string): number | null {
  const t = v.trim();
  // Two bare digits read as feet + inches made "70" = 7'0" (213 cm). It means inches.
  if (/^\d{2}$/.test(t)) {
    const inch = +t;
    return inch >= 36 && inch <= 107 ? Math.round(inch * 2.54) : null;
  }
  const m = t.match(/^(\d)\D*(\d{1,2})?/);
  if (!m) return null;
  const ft = +m[1];
  const inch = m[2] ? +m[2] : 0;
  if (ft < 3 || ft > 8 || inch > 11) return null;
  return Math.round((ft * 12 + inch) * 2.54);
}

type Route = Parameters<ReturnType<typeof useRouter>['push']>[0];

export default function Onboarding() {
  const { colors, accentKey } = useTheme();
  const router = useRouter();
  const reduced = useReducedMotion();
  const { nickname, setNickname, setUserName, setDemographics } = useAppData();
  const { protocols, setProtocols, addProtocol, customCompounds, setCustomCompounds, addCustomCompound } = useStack();
  const { gymPlan, setGymPlan } = useGymSetup();
  const { unitSystem, setUnitSystem, hydrated: dataHydrated } = usePrefs();
  const { demographics, nutritionGoals, setNutritionGoals } = useFoodSetup();
  // Food targets they already have (a plan built, or their own goals) are never overwritten.
  const hadTargets = useHasTargets();
  const { setOnboarded } = useOnboarded();
  const { session, profileReady } = useSession();
  const [pendingEmail] = usePendingEmail();
  const [, setPendingFirstStep] = usePendingFirstStep();
  const proOffer = useOnboardingPaywall();
  const { isPro, isPaid, trial, entitlementsKnown, presentPaywall } = useRevenueCat();
  const [, setProfile] = useProfile();
  const { setPlan: setWaterPlan } = useWater();
  const metric = unitSystem === 'metric';

  // Text on an accent fill: the kit's one rule, dark on every accent, white on Crimson (C4 #21).
  const onAccent = useOnAccent();

  // ── Answers ────────────────────────────────────────────────────────────────
  // An Apple / Google account arrives with the provider's first name (when it
  // gave one); it only pre-fills the field, they can change or clear it.
  const [name, setName] = useState(() => nickname || providerFirstName(session?.user?.user_metadata));
  // "Anything you dose?", the last question (v8): null = not answered yet.
  const [doseAnswer, setDoseAnswer] = useState<'yes' | 'no' | null>(null);
  const doses = doseAnswer === 'yes';
  const [level, setLevel] = useState<Partial<Record<Pillar, 0 | 1 | 2>>>({});
  const [days, setDays] = useState<number[]>([]);
  // "Pick days" tapped: the seven letters show, and the screen waits for Continue.
  const [picking, setPicking] = useState(false);
  // D29: "Your split", a beat of its own after Your lifting. DOSR picks unless they know their split.
  const [splitBeat, setSplitBeat] = useState(false);
  const [splitMode, setSplitMode] = useState<'dosr' | 'own'>('dosr');
  const [ownSplit, setOwnSplit] = useState<SplitPickKey | null>(null);
  const [splitShow, setSplitShow] = useState<'pick' | 'alt'>('pick');
  const [splitLearn, setSplitLearn] = useState(false);
  const [trainsAt, setTrainsAt] = useState<'gym' | 'home' | 'both' | null>(null);
  // Empty = not answered yet; ['none'] = Nothing.
  const [gear, setGear] = useState<(HomeGear | 'none')[]>([]);
  const [sex, setSex] = useState<'male' | 'female' | null>(null);
  const [age, setAge] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [dayType, setDayType] = useState<'sedentary' | 'light' | 'active' | null>(null);
  const [direction, setDirection] = useState<GoalDirection | null>(null);
  const [goalWeight, setGoalWeight] = useState('');
  // The goal's own target, optional (v8): Maintain's band (an index into BAND_LB / BAND_KG), Recomp's weeks.
  const [band, setBand] = useState<0 | 1 | 2 | null>(null);
  const [weeks, setWeeks] = useState<(typeof WEEKS)[number] | null>(null);
  // "Not sure? Build it for me": open, what they want most, and the want a picked suggestion came from.
  const [helpMode, setHelpMode] = useState(false);
  const [want, setWant] = useState<Want | null>(null);
  const [helped, setHelped] = useState<Want | null>(null);
  // Your level: which pillar's screen (one per pillar, v8).
  const [levelSub, setLevelSub] = useState(0);
  const [stack, setStack] = useState<string[]>([]);
  // How often each picked compound is taken (the Stacks strings); missing = later ("No schedule set").
  const [freqs, setFreqs] = useState<Record<string, string>>({});
  const [query, setQuery] = useState('');
  const [quip, setQuip] = useState('');
  const [hint, setHint] = useState('');

  const focus = useMemo(() => focusOf(direction, doses), [direction, doses]);
  // Your level's screens: the goal's pillars, in its order (compounds are asked on "Anything you dose?").
  const levelPillars = useMemo(() => focusOf(direction, false), [direction]);
  // The pillar screen showing (a restored draft or a changed goal can leave levelSub past the end).
  const levelAt = Math.max(0, Math.min(levelSub, levelPillars.length - 1));
  // About you is asked of everyone (his 11-29 call: onboarding sets every user up with what
  // they need). 12-06 round 2: About you has no skip link of its own any more (the Compounds-only
  // "Skip for now" became "Skip, use averages" for everyone, then went). The header Skip (his 12-05
  // pick) still jumps straight to Your plan, on the rulers' averages: that's the "avg body" path.
  const steps = STEPS;
  const [index, setIndex] = useState(0);
  const step = steps[Math.min(index, steps.length - 1)];

  // ── Draft (audit 11-18 #9) ───────────────────────────────────────────────
  // The answers so far live on disk, so a killed app, a phone call or a trip to Mail to
  // confirm doesn't send them back to question one. Restored once, on the first hydrated
  // render; cleared when they leave the last screen. The finale ('done') is never restored into.
  // v2 = the goal-first order (12-05). A v1 draft (focus + "Here for" first) keeps its answers and
  // goes back to the goal screen, since its step positions no longer line up. v3 = the v8 order
  // (12-06): positions 0-4 are the same as v2's, so a v2 draft restores in place; its avoid/mixes
  // answers are simply no longer read.
  type Draft = {
    v?: 2 | 3; name: string; doses?: boolean; dose?: 'yes' | 'no' | null; focus?: Pillar[]; level: Partial<Record<Pillar, 0 | 1 | 2>>; days: number[];
    trainsAt: typeof trainsAt; gear?: typeof gear; sex: typeof sex; age: string;
    height: string; weight: string; dayType: typeof dayType; direction: GoalDirection | null;
    goalWeight: string; band?: 0 | 1 | 2 | null; weeks?: (typeof WEEKS)[number] | null; levelSub?: number;
    stack: string[]; freqs?: Record<string, string>; index: number;
  };
  // Per local user (lib/localUserId: same id before and after an email confirm), so a
  // half-finished draft never restores into another account on this phone.
  const { userId: localId, hydrated: localIdHydrated } = useLocalUserId();
  const [draft, setDraft, draftHydrated0] = usePersistentState<Draft | null>(scopedKey('onboardingDraft', localId), null);
  const draftHydrated = draftHydrated0 && localIdHydrated;
  const restored = useRef(false);
  useEffect(() => {
    if (!draftHydrated || restored.current) return;
    restored.current = true;
    if (!draft) return;
    const placed = draft.v === 2 || draft.v === 3;
    const d = draft.v === 3 ? draft.dose ?? null : (placed ? !!draft.doses : (draft.focus ?? []).includes('cmpd')) ? 'yes' : null;
    setName(draft.name || name); setDoseAnswer(d); setLevel(draft.level ?? {}); setDays(draft.days ?? []);
    setTrainsAt(draft.trainsAt ?? null); setGear(draft.gear ?? []); setSex(draft.sex ?? null);
    setAge(draft.age ?? ''); setHeight(draft.height ?? ''); setWeight(draft.weight ?? ''); setDayType(draft.dayType ?? null);
    setDirection(draft.direction ?? null); setGoalWeight(draft.goalWeight ?? '');
    setBand(draft.band ?? null); setWeeks(draft.weeks ?? null); setLevelSub(Math.max(0, draft.levelSub ?? 0));
    setStack(draft.stack ?? []); setFreqs(draft.freqs ?? {});
    // Stop one short of the finale: 'done' saves on arrival, so they confirm it themselves.
    setIndex(Math.max(0, Math.min(placed ? draft.index ?? 0 : Math.min(draft.index ?? 0, 1), STEPS.length - 2)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on hydrate
  }, [draftHydrated]);
  const finished = useRef(false);
  useEffect(() => {
    if (!restored.current || finished.current || step === 'done') return;
    setDraft({
      v: 3, name, dose: doseAnswer, level, days, trainsAt, gear, sex, age, height, weight, dayType,
      direction, goalWeight, band, weeks, levelSub, stack, freqs, index,
    });
  }, [name, doseAnswer, level, days, trainsAt, gear, sex, age, height, weight, dayType,
    direction, goalWeight, band, weeks, levelSub, stack, freqs, index, step, setDraft]);
  // Funnel: which screen people reach (step name + position only, never an answer).
  useEffect(() => {
    if (step === 'done') track('onboarding_done');
    else track('onboarding_step', { step, index });
  }, [step, index]);
  const questions = steps.length - 2;
  const lit = step === 'done' ? 6 : Math.round((Math.max(0, index - 1) / questions) * 6);

  // ── Validation ─────────────────────────────────────────────────────────────
  // The rulers: an empty answer means "not dragged yet", which reads as the average for the sex
  // they picked: it's only where the needle starts. About you needs all three set (dragged or typed)
  // before Continue lights (his 12-06 round 2: the "Skip, use averages" link is gone). `avgBody` is
  // still live for the header Skip, which reaches Your plan on averages and labels them "avg body".
  const avg = AVG[sex ?? 'male'];
  const ageV = age || String(avg.age);
  const heightV = height || (metric ? String(avg.cm) : feet(avg.in));
  const weightV = weight || String(metric ? avg.kg : avg.lb);
  const avgBody = !age || !height || !weight;
  const heightCm = metric ? (+heightV >= 120 && +heightV <= 230 ? +heightV : null) : imperialToCm(heightV);
  const weightKg = (() => {
    const n = +weightV;
    if (!n) return null;
    const kg = metric ? n : n / 2.205;
    return kg >= 30 && kg <= 300 ? Math.round(kg) : null;
  })();
  // Say which number is out of range instead of a Continue that just won't light (audit 11-18 #8).
  // Only once the field looks finished, so typing "1" on the way to "180" isn't scolded.
  // "Out" = too big, or too small even with another digit typed ("15" lb may become 150).
  const out = (v: string, min: number, max: number) => {
    const n = +v;
    return v.length > 0 && (n > max || (n < min && n * 10 > max));
  };
  const bodyRange = (() => {
    if (step !== 'body') return '';
    if (out(ageV, 13, 100)) return 'Age should be between 13 and 100.';
    if (metric ? out(heightV, 120, 230) : heightV.trim().length >= 2 && heightCm === null) {
      return metric ? 'Height should be between 120 and 230 cm.' : "Height should be between 3'0\" and 8'11\". Like 5'10 or 70 (inches).";
    }
    return '';
  })();
  // Your level's screen for a pillar is answered: Food = its level; Lifting = level, days, where,
  // and (Home only) what they have there.
  const pillarAnswered = (p: Pillar) =>
    p === 'lift'
      ? level.lift != null && days.length > 0 && !!trainsAt && (trainsAt !== 'home' || gear.length > 0)
      : level[p] != null;
  // The last screen's buttons wake once the hand is dealt (C4 #11): a double tap on the last
  // Continue can't skip past it. 1150 + 1100 = the shutter opening + the deal and the lit card.
  const [doneReady, setDoneReady] = useState(false);
  useEffect(() => {
    if (step !== 'done') {
      setDoneReady(false);
      return;
    }
    const t = setTimeout(() => setDoneReady(true), reduced ? 0 : 1150 + 1100);
    return () => clearTimeout(t);
  }, [step, reduced]);
  const ready = (() => {
    switch (step) {
      case 'welcome': return name.trim().length > 0;
      // v8: the goal and their weight now, set on the same screen.
      case 'goal': return !!direction && !!weight && weightKg !== null;
      case 'level': {
        if (splitBeat) return splitMode === 'dosr' || !!ownSplit;
        const p = levelPillars[levelAt];
        return !!p && pillarAnswered(p);
      }
      case 'body': return !!sex && !!age && !!height && +ageV >= 13 && +ageV <= 100 && heightCm !== null && !!dayType;
      case 'dose': return doseAnswer === 'no' || (doses && level.cmpd != null);
      case 'done': return doneReady;
      default: return true;
    }
  })();

  // ── Text boxes: every change (typing or a paste) goes through its rule ─────
  const ruled = (rule: TextRule, set: (v: string) => void) => (raw: string) => {
    const { value, trimmed } = applyRule(rule, raw);
    set(value);
    setHint(trimmed ? rule.hint : '');
  };

  // ── Toggles ────────────────────────────────────────────────────────────────
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  // A goal's own target belongs to that goal: switching goals drops the others'.
  const keepTargetsOf = (d: GoalDirection | null) => {
    if (d !== 'fat' && d !== 'muscle') setGoalWeight('');
    if (d !== 'maintain') setBand(null);
    if (d !== 'both') setWeeks(null);
  };
  // A goal tapped again clears it.
  const pickDirection = (d: GoalDirection) => {
    if (busy()) return;
    const on = direction === d;
    haptic(on ? 'soft' : 'medium');
    const next = on ? null : d;
    setDirection(next);
    setHelpMode(false);
    setHelped(null);
    keepTargetsOf(next);
  };
  // "Not sure? Build it for me": opens the two quick picks in place of a goal.
  const pickHelp = () => {
    if (busy()) return;
    haptic('medium');
    setHelpMode(true);
    setDirection(null);
    setHelped(null);
    keepTargetsOf(null);
  };
  const pickWant = (w: Want) => {
    if (busy()) return;
    haptic('tick');
    setWant(w);
    // The suggestions land under the weight ruler: bring them up.
    if (wantTimer.current) clearTimeout(wantTimer.current);
    wantTimer.current = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: !reduced }), MOTION.duration.fast);
  };
  const pickSuggestion = (d: GoalDirection) => {
    if (busy()) return;
    haptic('medium');
    setDirection(d);
    setHelped(want);
    setHelpMode(false);
    keepTargetsOf(d);
  };
  // "Anything you dose?": No drops every compound answer and moves on; Yes opens the picker here.
  const pickDose = (v: 'yes' | 'no') => {
    if (busy()) return;
    haptic(v === 'yes' ? 'medium' : 'soft');
    setDoseAnswer(v);
    if (v === 'no') {
      setLevel((l) => { const { cmpd: _gone, ...rest } = l; return rest; });
      setStack([]); setFreqs({}); setQuery('');
      goStep(index + 1, true);
    }
  };
  const pickDay = (d: number) => {
    haptic(days.includes(d) ? 'soft' : 'tick');
    const next = toggle(days, d).sort((a, b) => a - b);
    setDays(next);
    setQuip(DAYS_QUIP[next.length] ?? '');
  };
  const pickCompound = (v: string) => {
    haptic(stack.includes(v) ? 'soft' : 'light');
    setStack(toggle(stack, v));
  };
  // Optional (his 11-30 call): tap one, tap it again to clear it. Nothing is picked for them.
  const pickFreq = (c: string, f: string) =>
    setFreqs((m) => {
      const next = { ...m };
      if (f) next[c] = f;
      else delete next[c];
      return next;
    });
  const addOwn = () => {
    const v = query.trim();
    if (!v || stack.some((c) => c.toLowerCase() === v.toLowerCase())) return;
    haptic('success');
    setStack([...stack, v]);
    setQuery('');
  };

  // ── Your plan's numbers ────────────────────────────────────────────────────
  // Lift and food answers count only while a goal asks for them (a goal cleared on the way back
  // drops them), so the saved profile and the plan never keep answers that aren't theirs.
  const lifts = focus.includes('lift');
  const eats = focus.includes('food');
  const trainingDays = useMemo(() => (lifts ? days : []), [lifts, days]);
  // D29: DOSR's split for these answers, and the one they leave onboarding with.
  const splitRec = useMemo(() => (days.length ? recommend(days, level.lift, direction, trainsAt) : null), [days, level.lift, direction, trainsAt]);
  const chosenSplit: SplitPickKey | undefined =
    splitMode === 'own' && ownSplit ? ownSplit : splitRec ? (splitShow === 'alt' && splitRec.alt ? splitRec.alt.key : splitRec.pick.key) : undefined;
  // The plan's days: a beginner's "Full body on 3 of your days" alternative trains on those 3, not all of them.
  const chosenDays = splitMode === 'dosr' && splitShow === 'alt' && splitRec?.alt ? splitRec.alt.days : trainingDays;
  // A new answer set is a new pick: the card goes back to DOSR's (a back-and-forth with no change keeps a swap).
  useEffect(() => setSplitShow('pick'), [days, level.lift, trainsAt]);
  // A different place offers a different list (Home: Home full body / Calisthenics): an own pick from the
  // old list must not ride along unseen.
  useEffect(() => setOwnSplit(null), [trainsAt]);
  // Someone re-running onboarding keeps a plan they already shaped (save's `fresh || isUntouched`), so
  // asking for a split they won't get would be a lie: they skip Your split.
  const splitAsked = !(localId && !isUntouched(gymPlan));
  // A lose-fat goal above their weight, or a build-muscle one below it (a drag the wrong way, or the
  // weight changed after), isn't kept.
  const goalSideOk = direction === 'fat' ? +goalWeight < +weightV : direction === 'muscle' ? +goalWeight > +weightV : true;
  const goalWeightKg = +goalWeight && goalSideOk ? Math.round(metric ? +goalWeight : +goalWeight / 2.205) : null;
  // Maintain's band, kept in kg (one decimal) like every weight the app stores.
  const bandKg = direction === 'maintain' && band !== null ? Math.round((metric ? BAND_KG[band] : BAND_LB[band] / 2.20462) * 10) / 10 : null;
  const recompWeeks = direction === 'both' ? weeks : null;
  const ageN = +ageV;
  const bodyDemo = useMemo<Demographics | null>(
    () =>
      sex && heightCm !== null && weightKg !== null && ageN
        ? {
            age: ageN, gender: sex, heightCm, weightKg,
            activity: activityOf(dayType, chosenDays.length),
            ...(direction ? { goal: DIRECTION_GOAL[direction] } : {}),
          }
        : null,
    [sex, heightCm, weightKg, ageN, dayType, chosenDays.length, direction],
  );
  // The food plan the builder would start from, run through the app's own target math: the goal's
  // phase, their body, their goal weight. Saved as theirs only if they have no targets yet.
  const foodPlan = useMemo<NutritionPlan | null>(
    () =>
      direction && eats && bodyDemo
        ? { ...NUTRITION_DEFAULT_PLAN, mode: 'body', phase: PHASE_OF[direction], startDate: localDateStr(), goalWeightKg }
        : null,
    [direction, eats, bodyDemo, goalWeightKg],
  );
  const planTargets = useMemo(() => (foodPlan ? dayTargets(foodPlan, bodyDemo, nutritionGoals) : null), [foodPlan, bodyDemo, nutritionGoals]);

  // ── Save (entering the last screen) and leave ──────────────────────────────
  // Which bucket the plan was saved into: '' = signed out (lib/signedOutPlan.ts), else the account.
  // Saved once per bucket: on reaching this screen, and again onto the account "Save your plan" lands.
  const savedFor = useRef<string | null>(null);
  const unitsAtSave = useRef<typeof unitSystem | null>(null);
  const save = useCallback(() => {
    if (savedFor.current === localId) return;
    savedFor.current = localId;
    if (!unitsAtSave.current) unitsAtSave.current = unitSystem;
    finished.current = true;
    // Signed out, the bucket may still hold an earlier run's plan (killed on Your plan, then redone):
    // this run's answers replace it instead of deferring to it as if it were theirs.
    const fresh = !localId;
    // The draft stays until they tap out (leave): `onboarded` is only set there, so a kill on
    // this screen brings them back to their last question, not question one (C4 #9).
    if (name.trim()) {
      setUserName(name.trim());
      // Sign-up no longer asks a nickname (11-05); the name they give here is it.
      if (!nickname.trim()) setNickname(name.trim());
    }
    if (bodyDemo) setDemographics(bodyDemo);
    else if (fresh) setDemographics(null);
    // Water follows the body units, as Settings › Units does (S10, d933dfd). Set here, not on the
    // ⇄ tap, so it also lands on the account when "Save your plan" re-saves onto it.
    setWaterPlan((p) => ({ ...p, units: unitSystem === 'metric' ? 'ml' : 'oz' }));
    // Only a Home answer counts; 'Nothing' and no answer both save as nothing.
    const homeGear = lifts && trainsAt === 'home' ? gear.filter((g): g is HomeGear => g !== 'none') : [];
    const ownLevel = Object.fromEntries(focus.flatMap((f) => (level[f] != null ? [[f, level[f]]] : []))) as Profile['level'];
    setProfile({
      focus, level: ownLevel, trainingDays: chosenDays, trainsAt: lifts ? trainsAt : null, homeGear,
      // v8: "Foods you skip" and "mix your own vials" left onboarding (the food builder asks the first).
      avoid: [], mixesOwn: null,
      // "Also" extras were cut with the old goal screen (read nowhere, lab 12-05).
      direction, extras: [], goalWeightKg, maintainBandKg: bandKg, recompWeeks,
      openedAt: new Date().toISOString(),
    });
    // Gym Mode starts on the split their days + Gym/Home (+ what they have at home) suit, unless they already have a plan.
    // E22: a plan they already shaped is kept, but it still learns their level if it has none.
    if (trainingDays.length) setGymPlan((p) => (fresh || isUntouched(p) ? planFromAnswers(chosenDays, trainsAt, homeGear, level.lift, chosenSplit) : p.level == null && level.lift != null ? { ...p, level: level.lift, updatedAt: new Date().toISOString() } : p));
    // Their food targets, from the plan (replaces the 9-screen builder in onboarding, 12-05). Written
    // as the builder's savePlan does (plan + the synced goals), minus the "builder done" flag, so
    // Food still offers "Fine-tune your meals". Targets they already have are left alone.
    if (foodPlan && planTargets && (fresh || !hadTargets)) {
      updatePersistentValue<NutritionPlan>(scopedKey(NUTRITION_PLAN_KEY, localId), () => foodPlan, NUTRITION_DEFAULT_PLAN);
      setNutritionGoals((g) => ({ ...g, cal: planTargets.cal, p: planTargets.p, c: planTargets.c, f: planTargets.f }));
    } else if (goalWeightKg != null) {
      // E23: the food plan's goal weight is the one source (Goals edits it, targets read it). A plan they
      // already had still learns the goal they just gave, if it has none; one already set is never overwritten.
      updatePersistentValue<NutritionPlan>(scopedKey(NUTRITION_PLAN_KEY, localId), (p) => (fresh || p.goalWeightKg == null ? { ...p, goalWeightKg } : p), NUTRITION_DEFAULT_PLAN);
    }
    if (fresh) {
      setProtocols([]);
      setCustomCompounds([]);
    }
    // Typed-in compounds join the library as customs so logging and the stack can find them.
    const known = new Set([...LIBRARY.map((c) => c.name.toLowerCase()), ...(fresh ? [] : customCompounds).map((c) => c.name.toLowerCase())]);
    stack
      .filter((c) => !known.has(c.toLowerCase()))
      .forEach((c, i) =>
        addCustomCompound({
          // A name typed in onboarding is unknown to us: filed as Other, not Peptides (E14), and unrated,
          // never 'Low' (E16): no one has assessed it.
          id: 1000 + Date.now() + i, name: c, cat: 'other', cls: '', hl: '—', risk: null,
          unit: 'mg', route: 'SubQ', desc: '', custom: true,
        }),
      );
    // Stack 1 with no doses: we never invent one (C8 verifier). The frequency is only the one they
    // picked on the compound step; none = "No schedule set" until Home's button or Stacks sets it.
    if (stack.length && (fresh || !protocols.some((p) => p.name === 'Stack 1'))) {
      addProtocol({
        name: 'Stack 1',
        items: stack.map((compound) => ({ compound, dose: '', freq: freqs[compound] ?? '' })),
        startDate: new Date().toISOString(),
      });
      stack.forEach((c) => {
        if (freqs[c]) track('schedule_set', { source: 'onboarding', freq: freqId(freqs[c]) });
      });
    }
  }, [name, bodyDemo, trainingDays, direction, goalWeightKg, bandKg, recompWeeks, focus, level, lifts, trainsAt, gear, chosenSplit, chosenDays,
    stack, freqs, protocols, customCompounds, nickname, foodPlan, planTargets, hadTargets, localId, unitSystem, setNickname, setUserName,
    setDemographics, setProfile, addCustomCompound, addProtocol, setProtocols, setCustomCompounds, setGymPlan, setNutritionGoals, setWaterPlan]);

  // ── Moving on (v8) ─────────────────────────────────────────────────────────
  // A tap in the first moment after a step change is the second half of a double tap (C4 #11).
  const movedAt = useRef(0);
  const tooSoon = () => Date.now() - movedAt.current < 350;
  // The picked card holds for a beat (fast), the screen lifts away (fast), then the next screen's
  // rows rise in (RISE, staggered) and its answer drops into the strip (DROP). One move at a time.
  // Reduce Motion: straight to the next screen, which cross-fades in.
  const moving = useRef(false);
  // Answer taps wait too: a tap during a move, or the second half of a double tap, never changes an
  // answer behind the screen that's leaving (or answers the next one).
  const busy = () => moving.current || tooSoon();
  // Each Your level screen moves on by itself the first time it's complete only: coming back to
  // change an answer, they stay until Continue.
  const advanced = useRef(new Set<string>());
  const wantTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const moveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (moveTimer.current) clearTimeout(moveTimer.current);
    if (wantTimer.current) clearTimeout(wantTimer.current);
  }, []);
  const away = useSharedValue(0);
  const scrollRef = useRef<ScrollView>(null);
  // Kuma (E28): his line for this page. He only comes up when the page's answers end above him.
  const scrollH = useRef({ key: '', view: 0, content: 0 });
  // D2 (12-17, a tester on iPhone): typing the name scrolled the page up to keep the box above the
  // keyboard; when the keyboard went, the page grew back but stayed scrolled up past its own end
  // ("stuck at the top", fixed only by pulling down). Neither iOS nor Android pulls a scroll offset
  // back when the view gets taller, so every resize or content change clamps it to the real end.
  const scrollY = useRef(0);
  const clampScroll = () => {
    const { view, content } = scrollH.current;
    if (!view || !content) return;
    const end = Math.max(0, content - view);
    if (scrollY.current > end + 1) {
      scrollY.current = end;
      scrollRef.current?.scrollTo({ y: end, animated: !reduced });
    }
  };
  // The screen (screenKey) whose answers were measured to fit; '' = none. Keyed so a screen's old
  // measurement never lets the panda in on the next screen before that one is measured.
  const [peekFits, setPeekFits] = useState('');
  const awayStyle = useAnimatedStyle(() => ({ opacity: 1 - away.value, transform: [{ translateY: -6 * away.value }] }));
  const move = (apply: () => void, hold = false) => {
    if (moving.current) return;
    // A ruler being typed into blurs (and clamps) before the screen changes under it.
    Keyboard.dismiss();
    const land = () => {
      moving.current = false;
      movedAt.current = Date.now();
      setQuip('');
      setHint('');
      apply();
    };
    if (reduced) return land();
    moving.current = true;
    const wait = hold ? MOTION.duration.fast : 0;
    away.value = withDelay(wait, withTiming(1, { duration: MOTION.duration.fast }));
    moveTimer.current = setTimeout(land, wait + MOTION.duration.fast);
  };
  const goStep = (i: number, hold = false) =>
    move(() => {
      const to = Math.max(0, Math.min(i, steps.length - 1));
      // Into Your level: its first pillar from the goal, its last one coming back from About you.
      if (steps[to] === 'level' && step !== 'level') {
        setLevelSub(index > to ? Math.max(0, levelPillars.length - 1) : 0);
        setPicking(false);
        // Back from About you lands on Your split when lifting was the last pillar (D29).
        setSplitBeat(splitAsked && index > to && levelPillars[levelPillars.length - 1] === 'lift');
      }
      setIndex(to);
    }, hold);
  // Your level, a completed screen: on by itself the first time only.
  const autoNext = () => {
    const key = levelPillars[levelAt];
    if (advanced.current.has(key)) return;
    advanced.current.add(key);
    nextLevel(true);
  };
  // Your level: the next pillar's screen, or on to About you.
  const nextLevel = (hold = false) => {
    // D29: Your lifting is followed by Your split before the next pillar.
    if (levelPillars[levelAt] === 'lift' && !splitBeat && splitAsked) {
      return move(() => {
        setSplitBeat(true);
        setPicking(false);
      }, hold);
    }
    if (levelAt < levelPillars.length - 1) {
      return move(() => {
        setSplitBeat(false);
        setLevelSub(levelAt + 1);
        setPicking(false);
      }, hold);
    }
    goStep(index + 1, hold);
  };
  const back = () => {
    if (step === 'level' && splitBeat) return move(() => setSplitBeat(false));
    if (step === 'level' && levelAt > 0) {
      return move(() => {
        // Forward went through Your split after Your lifting, so back does too (D29).
        setSplitBeat(splitAsked && levelPillars[levelAt - 1] === 'lift');
        setLevelSub(levelAt - 1);
        setPicking(false);
      });
    }
    goStep(index - 1);
  };
  // Your level's taps. A tap that completes the screen moves on by itself, except while "Pick days"
  // is open (they may tap more days, so that one waits for Continue).
  const liftDoneWith = (o: { lvl?: 0 | 1 | 2; d?: number[]; at?: typeof trainsAt; g?: typeof gear }) => {
    const lv = o.lvl ?? level.lift;
    const d = o.d ?? days;
    const at = o.at !== undefined ? o.at : trainsAt;
    const g = o.g ?? gear;
    return lv != null && d.length > 0 && !!at && (at !== 'home' || g.length > 0);
  };
  const pickLiftLevel = (v: 0 | 1 | 2) => {
    if (busy()) return;
    setLevel((l) => ({ ...l, lift: v }));
    if (!picking && liftDoneWith({ lvl: v })) autoNext();
  };
  const pickPreset = (id: (typeof DAY_PRESETS)[number]['id']) => {
    if (busy()) return;
    haptic('tick');
    const preset = DAY_PRESETS.find((d) => d.id === id);
    if (!preset?.days) {
      setPicking(true);
      setQuip(DAYS_QUIP[days.length] ?? '');
      return;
    }
    const d = [...preset.days];
    setDays(d);
    setPicking(false);
    setQuip(DAYS_QUIP[d.length] ?? '');
    if (liftDoneWith({ d })) autoNext();
  };
  const pickAt = (v: 'gym' | 'home' | 'both') => {
    if (busy()) return;
    const g = v === 'home' ? gear : [];
    setTrainsAt(v);
    if (v !== 'home') setGear([]);
    if (!picking && liftDoneWith({ at: v, g })) autoNext();
  };
  const pickGear = (id: (typeof GEAR)[number]['id']) => {
    if (busy()) return;
    haptic('tick');
    const g = [...(GEAR.find((x) => x.id === id)?.gear ?? [])];
    setGear(g);
    if (!picking && liftDoneWith({ g })) autoNext();
  };
  const pickLevelOf = (p: Pillar, v: 0 | 1 | 2) => {
    if (busy()) return;
    haptic('tick');
    setLevel((l) => ({ ...l, [p]: v }));
    autoNext();
  };
  // Reaching Your plan saves it, once (signed out, into the signed-out bucket). The save onto an
  // account is the claim effect's, after that account's data has loaded.
  useEffect(() => {
    if (step === 'done' && savedFor.current === null) save();
  }, [step, save]);

  // Back on onboarding signed out (sign-in's "Create one" returns to this same screen): the
  // Welcome link stopped draft writes, so they start again.
  useFocusEffect(
    useCallback(() => {
      if (!localId && step !== 'done') finished.current = false;
    }, [localId, step]),
  );

  // Android back walks to the previous question instead of leaving the app (C4 #10), like the
  // food builder. Welcome falls through to the system (nothing before it); the last screen stays put.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (index === 0) return false;
        if (step !== 'done') back();
        return true;
      });
      return () => sub.remove();
      // back only reads index/step/levelSub/splitBeat (D29: Your split is its own back step)
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [index, step, levelAt, splitBeat]),
  );

  // A signup still waiting on its email confirmation goes to /verify-email first (see the gate in _layout).
  const skipped = useRef(false); // header Skip used (analytics only)
  const leave = (to: Route | undefined, exit: 'first_step' | 'home') => {
    track('onboarding_exit', { to: exit, skipped: skipped.current });
    setOnboarded(true);
    setDraft(null);
    if (!session && pendingEmail) {
      // Keep where they were headed: it opens on their first Home after confirming (audit #5).
      setPendingFirstStep(to ? JSON.stringify(to) : '');
      router.replace('/verify-email');
      return;
    }
    // goTab, never replace: it lands on the one copy of the tabs that may already be under us.
    goTab('/');
    if (to) setTimeout(() => router.push(to), 60);
  };

  // ── Save your plan (12-06): the account ask, on the last screen ────────────
  // An account = a session, or an email sign-up waiting on its link (lib/localUserId).
  const hasAccount = !!localId;
  type Exit = { kind: 'leave'; to: Route | undefined; exit: 'first_step' | 'home' } | { kind: 'pro' };
  const [saveOpen, setSaveOpen] = useState(false);
  const [pendingExit, setPendingExit] = useState<Exit | null>(null);
  const [claiming, setClaiming] = useState(false);
  const askAccount = (ex: Exit) => {
    haptic('light');
    setPendingExit(ex);
    setSaveOpen(true);
    track('save_plan_shown', { from: ex.kind === 'pro' ? 'pro' : ex.exit });
  };
  const openPro = () => (hasAccount ? proOffer.openFromPlan() : askAccount({ kind: 'pro' }));
  // The account landed: wait for its own data (and its profile pull) to load, then put the plan
  // on it and forget the signed-out copy. Runs once per account (savedFor).
  useEffect(() => {
    if (!claiming || !localId || savedFor.current === localId) return;
    if (!dataHydrated || !draftHydrated || (session && !profileReady)) return;
    // An account that already finished onboarding wins (his 12-06 call): its data stays as it is,
    // the answers from this run are dropped, and they land on Home. Older accounts may lack the
    // server flag, so any body or stack already on the account counts too. (Not the phone's own
    // onboarded flag: on an upgraded phone it can carry over to a brand-new account.)
    const existing = session?.user?.user_metadata?.onboarded === true || !!demographics || protocols.length > 0;
    if (existing) {
      savedFor.current = localId;
      forgetSignedOutPlan();
      setDraft(null);
      setSaveOpen(false);
      track('onboarding_exit', { to: 'account', skipped: skipped.current });
      enterApp();
      return;
    }
    // Their answers are strings in the units they picked; the account starts on its own default.
    if (unitsAtSave.current && unitSystem !== unitsAtSave.current) {
      setUnitSystem(unitsAtSave.current);
      return;
    }
    const ex = pendingExit;
    if (ex?.kind === 'pro' && !proOffer.ready) return;
    save();
    forgetSignedOutPlan();
    setSaveOpen(false);
    setClaiming(false);
    setPendingExit(null);
    if (ex?.kind === 'leave') exitDeal(ex.to, ex.exit);
    // The Pro rows' tap: the sheet opens now; an email sign-up's waits for its link like everyone's.
    else if (ex?.kind === 'pro' && session && entitlementsKnown && !isPro) proOffer.openFromPlan();
    // A new account is already in its free Pro week (D20): show the plans anyway, as they asked.
    else if (ex?.kind === 'pro' && session && entitlementsKnown && trial && !isPaid) presentPaywall('onboarding', { placement: 'trial_row' });
    // exitDeal / proOffer change identity every render; the inputs that matter are listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claiming, localId, dataHydrated, draftHydrated, session, profileReady, demographics,
    protocols.length, unitSystem, pendingExit, proOffer.ready, entitlementsKnown, isPro, isPaid, trial, presentPaywall, save]);

  // ── The last screen: the shutter finale, then their hand (Your plan) ───────
  const [finale, setFinale] = useState(false);
  useEffect(() => {
    if (step === 'done' && !reduced) setFinale(true);
  }, [step, reduced]);
  const endFinale = useCallback(() => setFinale(false), []);

  const order: Pillar[] = focus.length ? focus : ['lift'];
  // The first lift is the plan's own first lift, the same one The Deal names. A lift with no 3D
  // guide yet hands over to the next one in that day that has one, else Air Squat.
  const firstLiftId = firstPlanLift(gymPlan);
  const firstLift = LIFT_EXERCISES.find((e) => e.id === firstLiftId);
  // `short`: the pinned button's label when the title is too long for one line (a long custom
  // compound name in "Log your last … dose").
  const first: { title: string; sub: string; to: Route; short?: string } =
    order[0] === 'lift'
      ? {
          title: 'Open your first lift in 3D',
          sub: `${firstLift?.l ?? 'Air Squat'} · watch it, then log a set`,
          to: { pathname: '/more/lift-guide', params: { id: firstLiftId } },
        }
      : order[0] === 'food'
        ? { title: 'Log your first meal', sub: 'Snap it, scan it or type it', to: '/more/quick-log' }
        : stack[0]
          ? {
              // Their first log, not a settings screen: the first dose also fills Stack 1's blank amount.
              title: `Log your last ${stack[0]} dose`,
              short: 'Log your last dose',
              sub: 'Today or earlier. Your streak and site rotation start here',
              to: { pathname: '/', params: { openLog: '1', compound: stack[0] } },
            }
          : { title: 'Log your first dose', sub: 'Vial math turns it into syringe units', to: '/?openLog=1' };

  // The lead card (and the button's colour), START HERE: compounds → Dose, lose fat → Food, else
  // Lift (focusOf orders them that way). <TheDeal> below holds the data hooks, so the questions never run them.
  const partColor = handColors(accentKey);
  const firstKey: HandKey = firstKeyOf(order);

  // ── Shared bits ────────────────────────────────────────────────────────────
  const firstName = name.trim() || 'you';
  const em = (t: string) => <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.em }}>{t}</Text>;
  const title = (children: React.ReactNode) => <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.title, { color: colors.white }]}>{children}</Text>;
  const sub = (t: string) => <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.sub, { color: colors.mutedHi }]}>{t}</Text>;
  const label = (t: string) => <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.label, { color: colors.mutedHi }]}>{t}</Text>;
  const note = (t: string, warn = false) => <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.note, { color: warn ? colors.amber : colors.muted }]}>{t}</Text>;
  const wRange = RANGE[metric ? 'kg' : 'lb'];

  function seg<T extends string | number>(options: readonly { id: T; l: string }[], value: T | null | undefined, onPick: (v: T) => void) {
    return (
      <View style={[s.seg, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {options.map((o) => {
          const on = value === o.id;
          return (
            <Pressable
              key={String(o.id)}
              onPress={() => {
                if (busy()) return;
                haptic('tick');
                onPick(o.id);
              }}
              style={[s.segBtn, on && { backgroundColor: colors.cardHi, borderColor: colors.emLine }]}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.segText, { color: on ? colors.em : colors.mutedHi }]} numberOfLines={1}>
                {o.l}
              </Text>
            </Pressable>
          );
        })}
      </View>
    );
  }
  const chip = (text: string, on: boolean, onPress: () => void) => (
    <Pressable
      key={text}
      onPress={onPress}
      // ~34pt tall: the slop takes the touch target to 44 (days, gear, band and weeks are answers now).
      hitSlop={{ top: SPACE.xs, bottom: SPACE.xs }}
      style={[s.chip, { backgroundColor: on ? colors.emDim : colors.card, borderColor: on ? colors.em : colors.border }]}
    >
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.chipText, { color: on ? colors.em : colors.text }]}>{text}</Text>
    </Pressable>
  );
  const check = (on: boolean) => (
    <View style={[s.check, { borderColor: on ? colors.em : colors.borderHi, backgroundColor: on ? colors.em : 'transparent' }]}>
      {on && <Icon name="check" size={12} color={onAccent} strokeWidth={3} />}
    </View>
  );
  // A big answer card with a check (Your level, Anything you dose?).
  const option = (t: string, subText: string, on: boolean, onPress: () => void) => (
    <Pressable
      key={t}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      style={[s.opt, { backgroundColor: on ? colors.emDim : colors.card, borderColor: on ? colors.em : colors.border }]}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.optTitle, { color: on ? colors.em : colors.white }]}>{t}</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.optSub, { color: colors.mutedHi }]}>{subText}</Text>
      </View>
      {check(on)}
    </Pressable>
  );
  // A goal's own optional target (Maintain's band, Recomp's length): a label, what it reads as, chips.
  const targetBox = (t: string, value: string, chips: React.ReactNode) => (
    <View style={[s.target, { backgroundColor: colors.card, borderColor: colors.borderHi }]}>
      <View style={s.rowBetween}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.label, { color: colors.mutedHi }]}>{t}</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.label, { color: colors.em }]}>{value}</Text>
      </View>
      <View style={[s.chips, { marginBottom: 0 }]}>{chips}</View>
    </View>
  );
  // ft · lb ⇄ cm · kg, on the goal screen (their weight) and About you. A number they set keeps
  // its value in the other unit; an untouched ruler stays the average.
  const flipUnits = () => {
    haptic('tick');
    setUnitSystem(metric ? 'imperial' : 'metric');
    if (height && heightCm !== null) setHeight(metric ? feet(Math.round(heightCm / 2.54)) : String(heightCm));
    if (weight && +weight) setWeight(String(Math.round(metric ? +weight * 2.205 : +weight / 2.205)));
    setGoalWeight((g) => (+g ? String(Math.round(metric ? +g * 2.205 : +g / 2.205)) : g));
  };
  const unitToggle = () => (
    <Pressable onPress={flipUnits} hitSlop={8} accessibilityRole="button" accessibilityLabel={metric ? 'Switch to feet and pounds' : 'Switch to centimetres and kilograms'}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.label, { color: colors.em }]}>{metric ? 'cm · kg' : 'ft · lb'} ⇄</Text>
    </Pressable>
  );

  // ── Screens ────────────────────────────────────────────────────────────────
  const screen = () => {
    switch (step) {
      case 'welcome':
        return (
          <>
            <View style={{ marginTop: SPACE.lg, marginBottom: SPACE.xl }}>
              <ShutterOpen size={92} reduced={reduced} />
            </View>
            {title(<>One app for your {em('training')}, your {em('food')} and your {em('stack')}.</>)}
            <View style={s.ticker}>
              {[[String(LIFT_COUNT), 'lifts'], [String(LIFT_3D_COUNT), 'in 3D'], [String(LIBRARY.length), 'compounds']].map(([n, l]) => (
                <View key={l} style={[s.tick, { borderColor: colors.border }]}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.tickText, { color: colors.mutedHi }]}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.white, fontFamily: fonts.bold }}>{n}</Text> {l}
                  </Text>
                </View>
              ))}
            </View>
            {label('First, what do we call you?')}
            <NamePop name={name} reduced={reduced} />
            <AppTextInput
              value={name}
              onChangeText={ruled(TEXT_RULES.name, setName)}
              maxLength={TEXT_RULES.name.max}
              placeholder="Your first name"
              placeholderTextColor={colors.muted}
              autoComplete="given-name"
              autoCorrect={false}
              returnKeyType="next"
              onSubmitEditing={() => ready && goStep(index + 1)}
              style={[s.field, { backgroundColor: colors.card, borderColor: name ? colors.em : colors.border, color: colors.white }]}
            />
            {note(hint || "Your name is what Kuma calls you. That's it.", !!hint)}
            {/* D1: a creator's code, optional and quiet (never on a signed-in account's re-run). */}
            {!hasAccount && <CreatorCodeField />}
          </>
        );
      case 'goal': {
        // v8: the goal is set up where it's picked. Their weight now first (the plan's numbers and the
        // goal's target both start from it), then the goal's own target, all optional but the weight.
        const showGw = direction === 'fat' || direction === 'muscle';
        const unit = metric ? 'kg' : 'lb';
        // Against their own weight only: the average would make the difference up.
        const delta = +goalWeight && +weight ? +goalWeight - +weight : null;
        const helping = helpMode && !direction;
        // 15+ lb over the average for their sex (men's row until they pick): size comes with a recomp first.
        const heavy = !!weight && (metric ? +weight * 2.20462 : +weight) >= avg.lb + 15;
        const weightRuler = (
          <>
            <View style={s.rowBetween}>
              {label('Your weight')}
              {unitToggle()}
            </View>
            <Ruler
              label="Weight now" value={+weightV} min={wRange[0]} max={wRange[1]} touched={!!weight} tag="avg" typeable
              big={weightV} unit={unit} onChange={(v) => setWeight(String(v))}
            />
          </>
        );
        const bandText = band === null
          ? 'optional'
          : `${Math.round(+weightV - (metric ? BAND_KG[band] : BAND_LB[band]))}–${Math.round(+weightV + (metric ? BAND_KG[band] : BAND_LB[band]))} ${unit}`;
        return (
          <>
            {title(<>What are you going for, {em(firstName)}?</>)}
            {sub('Your plan is built from this.')}
            <View style={s.dirs}>
              {DIRECTIONS.map((d) => {
                const on = direction === d.id;
                return (
                  <Pressable
                    key={d.id}
                    onPress={() => pickDirection(d.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    style={[s.dir, { backgroundColor: on ? colors.emDim : colors.card, borderColor: on ? colors.em : colors.border }]}
                  >
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.optTitle, { color: on ? colors.em : colors.white }]}>{d.l}</Text>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.optSub, { color: colors.mutedHi }]}>{d.sub}</Text>
                  </Pressable>
                );
              })}
              <Pressable
                onPress={pickHelp}
                accessibilityRole="button"
                accessibilityState={{ selected: helping }}
                style={[
                  s.dir, s.dirWide,
                  helping
                    ? { backgroundColor: colors.emDim, borderColor: colors.em }
                    : { backgroundColor: 'transparent', borderColor: colors.borderHi, borderStyle: 'dashed' },
                ]}
              >
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.optTitle, { color: helping ? colors.em : colors.white }]}>Not sure? Build it for me</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.optSub, { color: colors.mutedHi }]}>Two quick picks and we suggest one</Text>
              </Pressable>
            </View>
            {helping && (
              <View>
                {label('What do you want most?')}
                <View style={s.dirs}>
                  {WANTS.map((w) => {
                    const on = want === w.id;
                    return (
                      <Pressable
                        key={w.id}
                        onPress={() => pickWant(w.id)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        style={[s.dir, { backgroundColor: on ? colors.emDim : colors.card, borderColor: on ? colors.em : colors.border }]}
                      >
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.optTitle, { color: on ? colors.em : colors.white }]}>{w.l}</Text>
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.optSub, { color: colors.mutedHi }]}>{w.sub}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                {weightRuler}
                {want && (
                  <Animated.View entering={reduced ? undefined : RISE}>
                    {label('Built for you · tap one')}
                    <View style={s.sgs}>
                      {suggestGoals(want, heavy).map(([id, why], i) => (
                        <Pressable
                          key={id}
                          onPress={() => pickSuggestion(id)}
                          accessibilityRole="button"
                          accessibilityLabel={`${i === 0 ? 'Recommended: ' : ''}${GOAL_NAME[id]}. ${why}`}
                          style={[s.sg, { backgroundColor: colors.card, borderColor: i === 0 ? colors.em : colors.border }]}
                        >
                          {i === 0 && (
                            <View style={[s.rtag, { backgroundColor: colors.em }]}>
                              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.rtagText, { color: onAccent }]}>Recommended</Text>
                            </View>
                          )}
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.optTitle, { color: i === 0 ? colors.em : colors.white }]}>{GOAL_NAME[id]}</Text>
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.optSub, { color: colors.mutedHi }]}>{why}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </Animated.View>
                )}
              </View>
            )}
            {!!direction && (
              <View>
                {helped && (
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.built, { color: colors.em }]}>
                    Built for you from “{WANTS.find((w) => w.id === helped)?.l}”
                  </Text>
                )}
                {weightRuler}
                {showGw && !!weight && (
                  // Shown once their weight is set, never on a made-up number. Starts at their weight; the difference shows once it's dragged, against a weight they set.
                  <Ruler
                    label="Goal weight"
                    value={+goalWeight || +weightV}
                    min={wRange[0]}
                    max={wRange[1]}
                    touched={!!goalWeight}
                    typeable
                    tag="optional"
                    big={String(+goalWeight || +weightV)}
                    unit={unit}
                    trailing={delta !== null ? `${delta > 0 ? '+' : ''}${delta} ${unit}` : undefined}
                    onChange={(v) => setGoalWeight(String(v))}
                  />
                )}
                {direction === 'maintain' && !!weight &&
                  targetBox(
                    'Stay within',
                    bandText,
                    BAND_LB.map((b, i) => chip(metric ? `±${BAND_KG[i]} kg` : `±${b} lb`, band === i, () => {
                      haptic('tick');
                      setBand(band === i ? null : (i as 0 | 1 | 2));
                    })),
                  )}
                {direction === 'both' &&
                  targetBox(
                    'How long',
                    weeks ? `to ${shortDate(inDays(weeks * 7))}` : 'optional',
                    WEEKS.map((w) => chip(`${w} weeks`, weeks === w, () => {
                      haptic('tick');
                      setWeeks(weeks === w ? null : w);
                    })),
                  )}
              </View>
            )}
            {!direction && !helping && note('Your weight and goal go right here once you pick.')}
            {!!direction && !weight && note('Set your weight: drag the ruler.')}
            {!!weight && !!goalWeight && !goalSideOk &&
              note(direction === 'fat' ? "A lose-fat goal sits under your weight now. This one won't be used." : "A build-muscle goal sits above your weight now. This one won't be used.", true)}
          </>
        );
      }
      case 'level': {
        // One screen per pillar (v8), in the goal's order; moves on by itself once it's answered.
        const p = levelPillars[levelAt];
        if (!p) return null;
        const head = (
          <View style={s.qhead}>
            <PillarArt pillar={p} on />
            <View style={{ gap: SPACE.xs }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.label, { color: colors.mutedHi, marginBottom: 0 }]}>{PILLAR_NAME[p]}</Text>
              {levelPillars.length > 1 && (
                <View style={s.qdots}>
                  {levelPillars.map((q, i) => (
                    <View key={q} style={[s.qdot, { backgroundColor: i <= levelAt ? colors.em : colors.borderHi }]} />
                  ))}
                </View>
              )}
            </View>
          </View>
        );
        if (p !== 'lift') {
          return (
            <>
              {head}
              {title('Ever tracked your food?')}
              {sub('So Learn starts at your level, not at zero.')}
              <View style={{ gap: SPACE.sm }}>
                {LEVELS[p].map((l, i) => option(l, LEVEL_SUB[p][i], level[p] === i, () => pickLevelOf(p, i as 0 | 1 | 2)))}
              </View>
            </>
          );
        }
        if (splitBeat && splitRec) {
          return (
            <>
              {head}
              {title('Your split')}
              {sub(splitMode === 'dosr' ? 'Built from your answers. Change it any time in Gym Mode.' : 'Pick the one you run. Change it any time in Gym Mode.')}
              {seg([{ id: 'dosr', l: 'Let DOSR choose' }, { id: 'own', l: 'I know my split' }] as const, splitMode, setSplitMode)}
              {splitMode === 'dosr' ? (
                <SplitReveal
                  rec={splitRec}
                  inp={{ days, level: level.lift, goal: direction, at: trainsAt }}
                  showing={splitShow}
                  onSwap={() => {
                    haptic('tick');
                    setSplitShow((x) => (x === 'pick' ? 'alt' : 'pick'));
                  }}
                />
              ) : (
                <View style={{ gap: SPACE.sm }}>
                  {(Object.keys(SPLITS) as SplitPickKey[])
                    // Home: only the splits that seed home lifts (Home full body, Calisthenics); a gym split
                    // would plan machines they don't have. Gym or both: everything but Home.
                    .filter((k) => (trainsAt === 'home' ? k === 'home' || k === 'cal' : k !== 'home'))
                    .map((k) => option(SPLIT_NAME(k), SPLITS[k].why, ownSplit === k, () => setOwnSplit(k)))}
                </View>
              )}
              <Pressable onPress={() => setSplitLearn(true)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Learn more about splits" style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.em }}>Not sure what a split is? Learn more</Text>
              </Pressable>
              {splitLearn && (() => {
                const close = () => setSplitLearn(false);
                const lesson = BUNDLED_LESSONS.find((l) => l.id === 'choosing-a-split');
                return (
                  <Sheet onClose={close} scroll={false} footer={<Btn label="Got it" size="lg" onPress={close} />}>
                    <SheetTitle title="What's a split?" onClose={close} />
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.body, color: colors.text }}>
                      A split is how you spread your training over the week: the whole body each session, or upper and lower on different days, or push, pull and legs. The rule under all of them is the same: each muscle gets trained about twice a week.
                    </Text>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.body, color: colors.text }}>
                      If you already run one, pick it. If not, DOSR picks from your days and how long you&apos;ve lifted, and you can change it any time in Gym Mode.
                    </Text>
                    {lesson && (
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>
                        In Learn: {lesson.title} · {lesson.minutes} min
                      </Text>
                    )}
                  </Sheet>
                );
              })()}
            </>
          );
        }
        const preset = DAY_PRESETS.find((d) => d.days && days.length > 0 && sameDays(d.days, days));
        const showDays = picking || (days.length > 0 && !preset);
        return (
          <>
            {head}
            {title('Your lifting')}
            {sub('Three quick picks. Your split is built from them.')}
            {label('How long have you lifted?')}
            {seg(LEVELS.lift.map((l, i) => ({ id: i as 0 | 1 | 2, l })), level.lift, pickLiftLevel)}
            {label('Days a week')}
            <View style={s.chips}>
              {DAY_PRESETS.map((d) => chip(d.l, d.id === 'pick' ? showDays : preset?.id === d.id, () => pickPreset(d.id)))}
            </View>
            {showDays ? (
              <View>
                <View style={s.days}>
                  {DAY_LETTERS.map((d, i) => {
                    const on = days.includes(i);
                    return (
                      <Pressable
                        key={DAY_NAMES[i]}
                        onPress={() => pickDay(i)}
                        accessibilityLabel={DAY_NAMES[i]}
                        accessibilityState={{ selected: on }}
                        style={[s.day, { backgroundColor: on ? colors.em : colors.card, borderColor: on ? colors.em : colors.border }]}
                      >
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.dayText, { color: on ? onAccent : colors.mutedHi }]}>{d}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.quip, { color: colors.em }]}>{quip || 'Tap the days you train.'}</Text>
              </View>
            ) : preset ? (
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.quip, { color: colors.em }]}>{preset.sub}{quip ? ` · ${quip}` : ''}</Text>
            ) : (
              <View style={{ height: SPACE.sm }} />
            )}
            {label('Where do you train?')}
            {seg([{ id: 'gym', l: 'Gym' }, { id: 'home', l: 'Home' }, { id: 'both', l: 'Both' }] as const, trainsAt, pickAt)}
            {trainsAt === 'home' && (
              <View>
                {label('What do you have at home?')}
                <View style={s.chips}>
                  {GEAR.map((g) => chip(g.l, gear.length > 0 && sameGear(gear, g.gear), () => pickGear(g.id)))}
                </View>
              </View>
            )}
          </>
        );
      }
      case 'body': {
        const inches = inchesOf(heightV) ?? avg.in;
        const hRange = RANGE[metric ? 'cm' : 'in'];
        return (
          <>
            {title('About you')}
            {sub("Asked once. Your plan's numbers come from this, and the 3D player shows the matching body.")}
            <View style={s.rowBetween}>
              {label('Body')}
              {unitToggle()}
            </View>
            {seg([{ id: 'male', l: 'Male' }, { id: 'female', l: 'Female' }] as const, sex, setSex)}
            {/* Rulers (12-06): drag or flick, or tap the number. Each starts at the average for the sex picked. */}
            <View style={s.rulers}>
              <Ruler
                label="Age" value={+ageV} min={RANGE.age[0]} max={RANGE.age[1]} touched={!!age} tag="avg" typeable
                big={ageV} unit="yrs" onChange={(v) => setAge(String(v))}
              />
              <Ruler
                label="Height" value={metric ? +heightV : inches} min={hRange[0]} max={hRange[1]} touched={!!height} tag="avg"
                // Typing feet and inches as one number is a puzzle: type it in cm only.
                typeable={metric}
                big={metric ? heightV : `${feet(inches)}"`} unit={metric ? 'cm' : undefined}
                onChange={(v) => setHeight(metric ? String(v) : feet(v))}
              />
            </View>
            {label('Outside the gym, your day is mostly')}
            {seg(DAY_TYPES, dayType, setDayType)}
            {dayType ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.quip, { color: colors.em }]}>{ACTIVITY_LINE[activityOf(dayType, chosenDays.length)]}</Text> : null}
            {note(
              hint || bodyRange || (!age || !height ? 'Drag each ruler to your number.' : 'Your plan does the math on the last screen.'),
              !!(hint || bodyRange),
            )}
          </>
        );
      }
      case 'dose': {
        // v8: the last question, right before Your plan. No moves on; Yes opens the picker here.
        const q = query.trim().toLowerCase();
        const hits = q ? LIBRARY.map((c) => c.name).filter((n) => n.toLowerCase().includes(q)).slice(0, 5) : POPULAR;
        const exact = !q || LIBRARY.some((c) => c.name.toLowerCase() === q) || stack.some((c) => c.toLowerCase() === q);
        return (
          <>
            <View style={s.qhead}>
              <PillarArt pillar="cmpd" on={doses} />
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.label, { color: colors.mutedHi, marginBottom: 0 }]}>Compounds</Text>
            </View>
            {title('Anything you dose?')}
            {sub('Peptides, GLP-1s, anything you track by the dose.')}
            <View style={{ gap: SPACE.sm }}>
              {option('Not right now', 'Straight to your plan', doseAnswer === 'no', () => pickDose('no'))}
              {option('Yes', 'Doses, sites, the math', doses, () => pickDose('yes'))}
            </View>
            {doses && (
              <Animated.View entering={reduced ? undefined : RISE} style={{ marginTop: SPACE.lg }}>
                {label('How far in are you?')}
                {seg(LEVELS.cmpd.map((l, i) => ({ id: i as 0 | 1 | 2, l })), level.cmpd, (v) => setLevel((l) => ({ ...l, cmpd: v })))}
                {label('What are you running?')}
                {/* The privacy promise where people decide whether to trust us with it (research #6). */}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginBottom: SPACE.md }}>
                  <Icon name="shield" size={12} color={colors.em} />
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.regular }}>Private to you. Never sold. Name them however you like.</Text>
                </View>
                <FocusBox style={[s.search, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Icon name="search" size={16} color={colors.mutedHi} />
                  <AppTextInput
                    value={query}
                    onChangeText={ruled(TEXT_RULES.compound, setQuery)}
                    maxLength={TEXT_RULES.compound.max}
                    placeholder={`Search ${LIBRARY.length} compounds`}
                    placeholderTextColor={colors.muted}
                    autoCorrect={false}
                    autoCapitalize="none"
                    returnKeyType="done"
                    onSubmitEditing={() => {
                      if (!exact) addOwn();
                    }}
                    style={[s.searchInput, { color: colors.white }]}
                  />
                </FocusBox>
                {hint ? note(hint, true) : null}
                {!q && label('Most logged')}
                <View style={{ gap: SPACE.xs, marginBottom: SPACE.md }}>
                  {hits.map((c) => {
                    const on = stack.includes(c);
                    return (
                      <Pressable
                        key={c}
                        onPress={() => pickCompound(c)}
                        style={[s.res, { backgroundColor: colors.card, borderColor: on ? colors.em : colors.border }]}
                      >
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.resText, { color: on ? colors.em : colors.text }]}>{c}</Text>
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.resMeta, { color: colors.mutedHi }]}>{on ? 'added' : '+ add'}</Text>
                      </Pressable>
                    );
                  })}
                  {!exact && (
                    <Pressable onPress={addOwn} style={[s.res, { borderColor: colors.em, borderStyle: 'dashed', backgroundColor: 'transparent' }]}>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.resText, { color: colors.em }]} numberOfLines={1}>
                        + Add “{query.trim()}”
                      </Text>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.resMeta, { color: colors.mutedHi }]}>custom</Text>
                    </Pressable>
                  )}
                </View>
                <View style={[s.stack, { borderColor: colors.borderHi }]}>
                  <View style={[s.stackHead, { backgroundColor: colors.surface }]}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.label, { color: colors.mutedHi, marginBottom: 0 }]}>Stack 1</Text>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.label, { color: colors.mutedHi, marginBottom: 0 }]}>{stack.length}</Text>
                  </View>
                  {stack.length ? (
                    stack.map((c) => (
                      <Animated.View
                        key={c}
                        entering={reduced ? undefined : FadeIn.duration(MOTION.duration.fast)}
                        style={[s.stackRow, { borderTopColor: colors.border }]}
                      >
                        <View style={s.rowBetween}>
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.resText, { color: colors.white, flex: 1 }]} numberOfLines={1}>
                            {c}
                          </Text>
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.resMeta, { color: freqs[c] ? colors.mutedHi : colors.amber }]}>
                            {freqs[c] ? 'dose · set on Home' : 'how often? · or later'}
                          </Text>
                          <Pressable onPress={() => pickCompound(c)} hitSlop={10} accessibilityLabel={`Remove ${c}`} style={{ marginLeft: SPACE.md }}>
                            <Icon name="x" size={14} color={colors.muted} />
                          </Pressable>
                        </View>
                        <HowOftenRow scroll height={34} value={freqs[c] ?? ''} onPick={(f) => pickFreq(c, f)} />
                      </Animated.View>
                    ))
                  ) : (
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.empty, { color: colors.muted, borderTopColor: colors.border }]}>Nothing yet. You can add them later too.</Text>
                  )}
                </View>
              </Animated.View>
            )}
          </>
        );
      }
      case 'done':
        return doneScreen();
    }
  };

  function doneScreen() {
    const base = reduced ? 0 : 1150; // the hand is dealt as the shutter opens
    // The goal in one line, from their own numbers: where the weight goes, and by when at this pace.
    const unit = metric ? 'kg' : 'lb';
    const until = planTargets?.projected ? shortDate(parseLocalDate(planTargets.projected)) : null;
    // v8: Maintain with a band reads it back; Recomp with a length says until when.
    const bandW = direction === 'maintain' && band !== null ? (metric ? BAND_KG[band] : BAND_LB[band]) : null;
    const promise: PlanPromise | null = !direction || !bodyDemo || !+weightV
      ? null
      : direction === 'fat' || direction === 'muscle'
        ? until && goalWeightKg ? { lead: '', bold: `${+weightV} → ${+goalWeight} ${unit}`, tail: ` by ${until}` } : null
        : bandW !== null
          ? { lead: 'Stay within ', bold: `${Math.round(+weightV - bandW)}–${Math.round(+weightV + bandW)} ${unit}`, tail: ', stronger each week' }
          : {
              lead: 'Hold about ',
              bold: `${+weightV} ${unit}`,
              tail: direction === 'both'
                ? ` while fat drops${recompWeeks ? `, ${recompWeeks} weeks to ${shortDate(inDays(recompWeeks * 7))}` : ''}`
                : ', stronger each week',
            };
    // "Pro adds to this plan" (12-06, option B): free users with a known entitlement, never an
    // email sign-up still waiting on the link (their sheet waits for an account, app/_layout.tsx).
    // No account yet = can't be paying yet, so they show (his 12-06 call); a tap asks for the account first.
    const showPro = (!hasAccount || (entitlementsKnown && !isPro)) && !(!session && !!pendingEmail);
    return (
      <>
        <Reveal delay={base && base - 150}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.em, marginBottom: SPACE.xs }]}>Built from your answers</Text>
          {title(name.trim() ? <>{name.trim()}, here&apos;s {em('your plan')}</> : <>Here&apos;s {em('your plan')}</>)}
        </Reveal>
        <TheDeal
          base={base} focus={focus} stack={stack} firstKey={firstKey} weightKg={bodyDemo ? weightKg : null} avgWeight={!weight}
          direction={direction} planTargets={planTargets} metric={metric} promise={promise} avgBody={!!bodyDemo && avgBody}
          onPro={showPro ? openPro : undefined}
        />
      </>
    );
  }

  // ── Frame ──────────────────────────────────────────────────────────────────
  // Their file, one answer per chip, in the order they're asked. A new chip drops in (DROP).
  const strip: [string, string][] = [['name', (name.trim() || '—').toUpperCase()]];
  if (direction) strip.push(['goal', GOAL_NAME[direction].toUpperCase()]);
  if (weight) strip.push(['w', `${weight}${metric ? 'KG' : 'LB'}`]);
  if (eats && level.food != null) strip.push(['food', `FOOD ${['NEW', 'TRIED', 'DAILY'][level.food]}`]);
  if (chosenDays.length) strip.push(['days', `${chosenDays.length}×/WK`]);
  if (lifts && trainsAt) strip.push(['at', trainsAt.toUpperCase()]);
  if (sex) strip.push(['sex', `${sex[0].toUpperCase()} ${ageV}`]);
  if (doses) strip.push(['cmpd', stack.length ? `CMPD ${stack.length}` : 'CMPD']);

  // The screen showing: a step, or one of Your level's pillar screens.
  const screenKey = step === 'level' ? `level:${levelAt}${splitBeat ? ':split' : ''}` : step;
  const kuma = onboardingLine({ step, name, direction, level: step === 'level' ? level[levelPillars[levelAt]] : null });
  // The new screen mounts under the lifted-away one's fade: bring it back before it's drawn.
  useLayoutEffect(() => {
    away.value = 0;
  }, [screenKey, away]);
  // Rows rise in one after another as a screen arrives (the stagger only right after it lands, so a
  // row revealed later, like the goal's target, rises in at once).
  function rise(el: React.ReactNode) {
    if (!React.isValidElement(el)) return el;
    const kids = (el.props as { children?: React.ReactNode }).children;
    const list = Array.isArray(kids) ? kids : [kids];
    const fresh = Date.now() - movedAt.current < MOTION.duration.base;
    return list.map((k, i) =>
      k ? (
        <Animated.View key={`${screenKey}:${i}`} entering={fresh ? riseAt(Math.min(i, MOTION.staggerCap) * MOTION.stagger) : RISE}>
          {k}
        </Animated.View>
      ) : null,
    );
  }

  const ctaLabel =
    step === 'welcome'
      ? name.trim() ? `Let's go, ${name.trim()}` : "Let's go"
      : step === 'done'
          ? first.short && first.title.length > 26 ? first.short : first.title
          : 'Continue';
  // The Pro sheet (queue #49, his 12-03 pick, option B): onboarding ends on Your plan, and the
  // sheet opens right after their first log instead (lib/useOnboardingPaywall.ts). Leaving it by
  // either button goes straight to their first log (or Home). Email sign-ups have no account
  // until they confirm, so theirs waits for their first Home after that (app/_layout.tsx).
  // 12-06 (paywall-after-plan lab, option B): Your plan also shows quiet Pro rows under the plan;
  // only a tap on them opens the sheet, and that tap counts as this once-per-account sheet.
  const verifying = !session && !!pendingEmail;
  const dealLeft = useRef(false); // a double tap on the way out leaves once
  const exitDeal = (to: Route | undefined, exit: 'first_step' | 'home') => {
    if (dealLeft.current) return;
    dealLeft.current = true;
    if (verifying) proOffer.deferUntilVerified();
    else proOffer.deferUntilFirstLog();
    leave(to, exit);
  };
  const onCta = () => {
    if (!ready || tooSoon()) return;
    if (step === 'done') {
      if (!hasAccount) askAccount({ kind: 'leave', to: first.to, exit: 'first_step' });
      else exitDeal(first.to, 'first_step');
      return;
    }
    // move() dismisses the keyboard first, so a ruler being typed into blurs (and clamps).
    if (step === 'level') nextLevel();
    else goStep(index + 1);
  };
  const goHome = () => {
    if (!ready || tooSoon()) return;
    haptic('light');
    if (!hasAccount) askAccount({ kind: 'leave', to: undefined, exit: 'home' });
    else exitDeal(undefined, 'home');
  };
  // The last screen's button is their first step, in that card's colour.
  const doneColor = partColor[firstKey];
  const doneAccent = firstKey === 'dose';
  const chrome = step !== 'welcome' && step !== 'done';

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there). On Dark Premium the welcome
    // is one of the big moments, so it gets Iris (the full mark as dark glass); every other step is
    // Obsidian. One Backdrop, outside the ScrollView, so it never scrolls or remounts per step.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop kind={step === 'welcome' ? 'iris' : 'obsidian'} low />
    <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
      <ShutterWatermark lit={lit} step={index} visible={chrome} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={s.head}>
          <Pressable
            onPress={back}
            disabled={index === 0 || step === 'done'}
            hitSlop={10}
            style={{ width: 56, opacity: index === 0 || step === 'done' ? 0 : 1 }}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.headText, { color: colors.mutedHi }]}>Back</Text>
          </Pressable>
          <View style={s.prog}>
            {/* One logo everywhere (C48): the DOSR-AI mark, as on Home and sign-in. */}
            {step !== 'welcome' && <DosrLogo size={30} accent={colors.em} />}
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.progText, { color: colors.mutedHi }]}>
              {step === 'welcome'
                ? ''
                : step === 'done'
                  ? 'done'
                  : `${index} of ${questions} · ${STEP_NAME[step]}${step === 'level' && levelPillars.length > 1 ? ` · ${levelAt + 1}/${levelPillars.length}` : ''}`}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              haptic('soft');
              if (moving.current) return;
              skipped.current = true;
              // Your plan on the averages (the "avg body" path): what the rulers show, as the lab does.
              if (!sex) setSex('male');
              if (!dayType) setDayType('light');
              if (!direction) setDirection('maintain');
              goStep(steps.length - 1);
            }}
            disabled={!chrome}
            hitSlop={10}
            style={{ width: 56, alignItems: 'flex-end', opacity: chrome ? 1 : 0 }}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.headText, { color: colors.muted }]}>Skip</Text>
          </Pressable>
        </View>
        {chrome && (
          <View style={[s.strip, { borderColor: colors.borderHi }]}>
            <FileStrip items={strip} reduced={reduced} />
          </View>
        )}
        <ScrollView
          key={screenKey}
          ref={scrollRef}
          style={{ flex: 1 }}
          // Room under the last answer for the peeking panda and its bubble, so neither sits on it.
          contentContainerStyle={[s.body, { paddingBottom: KUMA_ROOM + SPACE.sm }]}
          // The panda only peeks when the answers end above it (that padding included): on a small
          // phone with a long screen it skips the visit rather than sit on an answer.
          onLayout={(e) => {
            if (scrollH.current.key !== screenKey) {
              scrollH.current = { key: screenKey, view: 0, content: 0 };
              scrollY.current = 0; // a new screen's ScrollView starts at the top
            }
            scrollH.current.view = e.nativeEvent.layout.height;
            setPeekFits(scrollH.current.content > 0 && scrollH.current.content <= scrollH.current.view + 1 ? screenKey : '');
            clampScroll();
          }}
          onContentSizeChange={(_, h) => {
            if (scrollH.current.key !== screenKey) {
              scrollH.current = { key: screenKey, view: 0, content: 0 };
              scrollY.current = 0; // a new screen's ScrollView starts at the top
            }
            scrollH.current.content = h;
            setPeekFits(h > 0 && scrollH.current.view > 0 && h <= scrollH.current.view + 1 ? screenKey : '');
            clampScroll();
          }}
          onScroll={(e) => {
            scrollY.current = e.nativeEvent.contentOffset.y;
          }}
          // The throttled stream can drop the last offset; the end of a drag or fling always lands.
          onScrollEndDrag={(e) => {
            scrollY.current = e.nativeEvent.contentOffset.y;
          }}
          onMomentumScrollEnd={(e) => {
            scrollY.current = e.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={32}
          // A drag puts the keyboard away (the app's pattern on every form screen), so a raised page
          // can always be brought back down by hand.
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={awayStyle}>
            {reduced ? (
              <Animated.View entering={FadeIn.duration(MOTION.duration.fast)}>{screen()}</Animated.View>
            ) : step === 'done' ? (
              // Your plan keeps its own entrance (the shutter opens, then the hand is dealt).
              screen()
            ) : (
              rise(screen())
            )}
          </Animated.View>
        </ScrollView>
        <View style={s.foot}>
          {/* The kit's edge button (the 11-21 standard pick), the same on every step. */}
          {/* The panda lives in the footer, so it rides on the footer's top edge: above Continue on
              every phone (home-bar inset included) and up with the keyboard (run-through 12-07). */}
          {/* He steps off where answers run under him: the measured fit, and always on the stack page once
              "Yes" opens the picker (its Most logged list sits right where he stands, preview 1.1). On Your
              plan it's a short visit (2.2 s): gone before the eye reaches Fill my day / Plan the week. */}
          <KumaGuide key={step === 'done' ? 'visit' : 'guide'} {...kuma} fits={step === 'done' || (peekFits === screenKey && !(step === 'dose' && doses))} leaveAfter={step === 'done' ? 2200 : undefined} reduced={reduced} />
          {/* Not ready = grey (secondary), not a half-faded green that still reads as "go" (run-through 12-07). */}
          <Btn
            label={ctaLabel}
            lines={1}
            onPress={onCta}
            disabled={!ready}
            size="xl"
            kind={!ready && step !== 'done' ? 'secondary' : step === 'done' && !doneAccent ? 'color' : 'primary'}
            color={step === 'done' && !doneAccent ? doneColor : undefined}
            textColor={step === 'done' && !doneAccent ? onPartColor(doneColor) : undefined}
          />
          {step === 'welcome' && !hasAccount && (
            <Pressable
              onPress={() => {
                haptic('light');
                // A half-typed name never waits for the next person on this phone, and never follows
                // them into the account they sign in to (the draft key moves with the account).
                finished.current = true;
                setDraft(null);
                router.push('/sign-in');
              }}
              accessibilityRole="link"
              style={s.homeLink}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.homeLinkText, { color: colors.mutedHi }]}>
                I already have an account · <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.em }}>Sign in</Text>
              </Text>
            </Pressable>
          )}
          {step === 'done' && (
            <Pressable onPress={goHome} disabled={!ready} accessibilityRole="link" style={s.homeLink}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.homeLinkText, { color: colors.mutedHi }]}>Go to Home</Text>
            </Pressable>
          )}
        </View>
      </KeyboardAvoidingView>
      {finale && <ShutterFinale onDone={endFinale} />}
      {saveOpen && (
        <SavePlanSheet
          onClose={() => {
            if (claiming) return; // the account is landing: the claim closes it
            setSaveOpen(false);
            setPendingExit(null);
          }}
          onAccount={() => setClaiming(true)}
        />
      )}
    </SafeAreaView>
    </View>
  );
}

// ── Motion helpers ───────────────────────────────────────────────────────────
function Reveal({ delay, children, style }: { delay: number; children: React.ReactNode; style?: object }) {
  const t = useSharedValue(delay > 0 ? 0 : 1);
  useEffect(() => {
    if (delay > 0) t.value = withDelay(delay, withTiming(1, { duration: 350 }));
  }, [delay, t]);
  const a = useAnimatedStyle(() => ({ opacity: t.value, transform: [{ translateY: 8 * (1 - t.value) }] }));
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

// ── Your plan (was The Deal): their hand, set up from their answers ─────────────
// Every number comes from what the app already works out: the Gym Mode plan's next day, the food
// targets (theirs if they had some, else the plan's, run through lib/nutritionPlan dayTargets),
// the water goal from their weight. A dose amount is never shown: onboarding never asks one.
// Every row with a number opens a "why" sheet: the sum behind it, one line, and the Learn lesson.
type PlanPromise = { lead: string; bold: string; tail: string };
type Why = { title: string; rows: [string, string][]; total: [string, string]; line: string; lesson: string };

const LB_PER_KG = 2.20462;
const LIFT_WHY: Record<GoalDirection, string> = {
  fat: 'Lifting tells your body to keep muscle on a cut.',
  muscle: 'Hard sets on every muscle, every week, are what build it.',
  both: 'Lift hard and hit protein: shape changes while the scale holds.',
  maintain: 'Steady weight, steady training: strength keeps climbing.',
};

/** How often each muscle is trained a week on this split and day count. null = can't say (a custom split). */
// E21: the same count Split setup shows (gymPlan.timesPerWeek), so the two never disagree.
function perMuscle(plan: GymPlan, days: number): number | null {
  return plan.split === 'custom' ? null : timesPerWeek(plan.split, days);
}

function TheDeal({ base, focus, stack, firstKey, weightKg, avgWeight, direction, planTargets, metric, promise, avgBody, onPro }: {
  base: number;
  focus: Pillar[];
  stack: string[];
  firstKey: HandKey;
  weightKg: number | null;
  /** The weight is the ruler's average, not dragged. */
  avgWeight: boolean;
  direction: GoalDirection | null;
  planTargets: DayTargets | null;
  metric: boolean;
  promise: PlanPromise | null;
  /** Some of the body behind these numbers is an average (About you's rulers, 12-06). */
  avgBody: boolean;
  /** Opens the Pro sheet from the quiet rows under the plan; undefined = no rows. */
  onPro?: () => void;
}) {
  const { colors, accentKey } = useTheme();
  const { gymPlan } = useGymSetup();
  const nutrition = useNutrition();
  const water = useWater();
  const [open, setOpen] = useState<HandKey | null>(null);
  const partColor = handColors(accentKey);
  const liftDay = nextDay(gymPlan);
  const liftDayLifts = liftDay ? liftsFor(gymPlan, liftDay) : [];
  const liftFirst = liftDayLifts.length ? LIFT_EXERCISES.find((e) => e.id === firstPlanLift(gymPlan)) : undefined;
  const lifts = focus.includes('lift');
  // The plan's own weekdays, so the row always matches the plan they'll get (a saved one included).
  const days = gymPlan.days.filter(Boolean).length;
  // Their food targets: the ones they already had, else the plan's (the numbers onboarding just saved).
  const food: DayTargets | null = nutrition.hasTargets ? nutrition.targets : planTargets;
  const units = water.plan.units;
  const parts: HandPart[] = [
    { key: 'dose', label: 'Dose', n: 0, goal: 0, pips: 1, filled: 0, onTap: noop, onHold: noop },
    {
      key: 'lift', label: 'Lift', n: 0, goal: lifts ? liftDayLifts.length : 0,
      pips: Math.max(1, Math.min(lifts ? liftDayLifts.length : 1, 8)), filled: 0, onTap: noop, onHold: noop,
    },
    nutrition.meals.length
      ? {
          key: 'food', label: 'Food', n: 0, goal: nutrition.meals.length, pips: Math.min(nutrition.meals.length, 8), filled: 0, onTap: noop, onHold: noop,
          // The plate face only on their own targets, as Home does.
          plate: food ? plateOf(nutrition.eaten, food) ?? undefined : undefined,
        }
      : { key: 'food', label: 'Food', n: 0, goal: 0, pips: 1, filled: 0, onTap: noop, onHold: noop },
    {
      key: 'water', label: 'Water', n: 0, done: false, drop: 0, pips: 1, filled: 0, onTap: noop, onHold: noop,
      // In the water page's unit: oz as is, ml as litres to one decimal (as Home does).
      goal: units === 'ml' ? Math.round(toUnit(water.goalRest, 'ml') / 100) / 10 : Math.round(water.goalRest),
    },
  ];
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const n0 = (n: number) => Math.round(n).toLocaleString();
  const autoWater = water.plan.goalMode !== 'manual' && weightKg !== null;
  const firstSet = liftFirst ? liftDayLifts.find((l) => l.exerciseId === liftFirst.id) : undefined;
  const rows: Record<HandKey, [string, string]> = {
    lift: lifts
      ? [
          days ? `${splitName(gymPlan)} · ${plural(days, 'day')} a week` : splitName(gymPlan),
          liftDay && liftFirst ? `Starts with ${planDayName(gymPlan, liftDay)} · ${liftFirst.l} first` : 'Ready when you log a lift',
        ]
      : ['Your lift plan', 'Ready when you log a lift'],
    food: food
      ? [
          `${n0(food.cal)} kcal · ${n0(food.p)} g protein`,
          !food.fromBody
            ? 'Your own numbers'
            : `${phaseName()} · ${food.delta === 0 ? 'at maintenance' : `${n0(Math.abs(food.delta))} ${food.delta < 0 ? 'under' : 'over'} maintenance`}${avgBody ? ' · avg body' : ''}`,
        ]
      : ['Your food plan', 'Set it on Food whenever you want'],
    dose: stack.length
      ? [stack.length > 1 ? `${stack[0]} + ${stack.length - 1} more` : stack[0], 'Stack 1 · your first log sets the dose']
      : ['Your stack', 'Add one anytime from Library'],
    water: [
      `${fmtWater(water.goalRest, units)} a day`,
      autoWater
        ? `+${fmtWater(TRAINING_BONUS_OZ, units)} on lift days · ${avgBody ? 'avg body' : 'from your weight'}`
        : 'A starting goal · one tap per glass',
    ],
  };

  // The goal's name while the plan runs the goal's phase (also once it's saved, so the row doesn't
  // flip from "Lose fat" to "Cut"), else the phase of the plan they already had.
  function phaseName() {
    if (direction && (!nutrition.hasTargets || nutrition.plan.phase === PHASE_OF[direction])) return GOAL_NAME[direction];
    return PHASES.find((p) => p.id === nutrition.plan.phase)?.l ?? 'Your plan';
  }

  // ── The why sheets ──
  const why: Partial<Record<HandKey, Why>> = {};
  if (food && food.fromBody && food.maintenance && weightKg !== null) {
    const phase: Phase = nutrition.hasTargets ? nutrition.plan.phase : direction ? PHASE_OF[direction] : 'maintain';
    const preset = nutrition.hasTargets ? nutrition.plan.preset : NUTRITION_DEFAULT_PLAN.preset;
    // The same protein rule as dayTargets: 0.8 g/lb balanced, else 1.0 on a cut or recomp, 0.9 otherwise.
    const perLb = preset === 'balanced' ? 0.8 : phase === 'cut' || phase === 'recomp' ? 1.0 : 0.9;
    const wk = Math.abs(food.lbPerWeek);
    const pace = metric ? `${(wk / LB_PER_KG).toFixed(1)} kg` : wk >= 0.95 ? '1 lb' : `${wk.toFixed(1)} lb`;
    why.food = {
      title: `Where ${n0(food.cal)} comes from`,
      rows: [
        ['Maintenance', `about ${n0(Math.round(food.maintenance / 10) * 10)}`],
        [phaseName(), food.delta === 0 ? '±0' : `${food.delta > 0 ? '+' : '−'}${n0(Math.abs(food.delta))}`],
        // E22: past the useful range the plan caps protein; the row says so instead of a sum that doesn't match.
        ['Protein', food.proteinCapped
          ? metric
            ? `${n0(food.p)} g (capped: 2.2 g/kg of ${food.proteinCapped.byGoal ? 'your goal weight' : `${Math.round(food.proteinCapped.refKg)} kg`})`
            : `${n0(food.p)} g (capped: 1 g/lb of ${food.proteinCapped.byGoal ? 'your goal weight' : `${Math.round(food.proteinCapped.refKg * LB_PER_KG)} lb`})`
          : metric ? `${(perLb * LB_PER_KG).toFixed(1)} g × ${weightKg} kg` : `${perLb} g × ${Math.round(weightKg * LB_PER_KG)} lb`],
      ],
      total: ['Your day', `${n0(food.cal)} kcal · ${n0(food.p)} g`],
      // E21: a floored cut says so before anything else.
      line: food.floored
        ? floorLine(food, !!(nutrition.hasTargets && nutrition.plan.targetDate)) ?? ''
        : phase === 'recomp'
        ? 'A small deficit: fat comes off slowly while lifting builds muscle, so the scale barely moves.'
        : food.delta < 0
        ? `About ${pace} a week, slow enough to keep muscle.`
        : food.delta > 0
          ? `A small surplus: about ${pace} a week, so the gain stays lean.`
          : 'Eating at maintenance holds your weight.',
      lesson: 'your-calorie-number',
    };
  }
  if (lifts && days && !liftFirst) {
    why.lift = {
      title: `Why ${splitName(gymPlan)}`,
      rows: [['You lift', gymPlan.days.flatMap((on, i) => (on ? [WEEKDAY[i]] : [])).join(' ')]],
      total: ['Days a week', String(days)],
      line: direction ? LIFT_WHY[direction] : 'Each session builds on the last one.',
      lesson: 'choosing-a-split',
    };
  }
  if (lifts && liftFirst && days) {
    const freq = perMuscle(gymPlan, days);
    why.lift = {
      title: `Why ${splitName(gymPlan)}`,
      rows: [
        ['You lift', gymPlan.days.flatMap((on, i) => (on ? [WEEKDAY[i]] : [])).join(' ')],
        ...(freq ? [['Each muscle', `${freq}× a week`] as [string, string]] : []),
      ],
      total: ['First up', firstSet ? `${liftFirst.l} ${firstSet.sets} × ${firstSet.reps}` : liftFirst.l],
      line: direction ? LIFT_WHY[direction] : 'Each session builds on the last one.',
      lesson: freq !== null && freq >= 2 ? 'twice-a-week' : 'choosing-a-split',
    };
  }
  if (!autoWater) {
    // No weight yet (About you skipped) or a goal they set themselves: still say where the number comes from.
    why.water = {
      title: `Why ${fmtWater(water.goalRest, units)}`,
      rows: water.plan.goalMode === 'manual'
        ? [['Set by you', 'on Water']]
        : [['Starting goal', fmtWater(water.goalRest, units)], ['Lift days', `+${fmtWater(TRAINING_BONUS_OZ, units)}`]],
      total: water.plan.goalMode === 'manual'
        ? ['Your day', fmtWater(water.goalRest, units)]
        : ['On a lift day', fmtWater(water.goalRest + TRAINING_BONUS_OZ, units)],
      line: water.plan.goalMode === 'manual' ? 'The goal you set yourself.' : 'A starting goal. Add your weight and it scales to your size.',
      lesson: 'how-much-water',
    };
  }
  if (autoWater && weightKg !== null) {
    why.water = {
      title: `Why ${fmtWater(water.goalRest, units)}`,
      rows: [
        [avgWeight ? 'Avg weight' : 'Your weight', metric ? `${weightKg} kg` : `${Math.round(weightKg * LB_PER_KG)} lb`],
        [metric ? '33 ml per kg' : '½ oz per lb', fmtWater(water.goalRest, units)],
        ['Lift days', `+${fmtWater(TRAINING_BONUS_OZ, units)}`],
      ],
      total: ['On a lift day', fmtWater(water.goalRest + TRAINING_BONUS_OZ, units)],
      line: 'Scales with your size, plus what a session sweats out.',
      lesson: 'how-much-water',
    };
  }
  if (stack.length) {
    why.dose = {
      title: 'Why no dose yet',
      rows: [['In Stack 1', stack.length > 1 ? `${stack[0]} + ${stack.length - 1}` : stack[0]]],
      total: ['Dose', 'your first log'],
      line: 'Doses are yours. The app never guesses one.',
      lesson: 'how-to-reconstitute',
    };
  }
  const sheet = open ? why[open] : undefined;
  const lesson = sheet ? BUNDLED_LESSONS.find((l) => l.id === sheet.lesson) : undefined;
  const close = () => setOpen(null);
  const show = (k: HandKey) => {
    haptic('light');
    setOpen(k);
  };

  const order: HandKey[] = [firstKey, ...DEAL_ORDER.filter((k) => k !== firstKey)];
  const rowBody = (k: HandKey) => (
    <>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.dealRank, { color: partColor[k] }]}>{RANK[k]}</Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        {/* E18 (his words): the card's wording in its suit colour, as the Hand above wears it. */}
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.dealTitle, { color: partColor[k] }]} numberOfLines={2}>
          {rows[k][0]}
        </Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.dealSub, { color: colors.mutedHi }]}>{rows[k][1]}</Text>
      </View>
      {why[k] && (
        <View style={s.why}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.whyText, { color: colors.mutedHi }]}>why</Text>
          <Chev color={colors.mutedHi} size={10} />
        </View>
      )}
    </>
  );
  return (
    <>
      {promise && (
        <Reveal delay={base && base - 150}>
          <Pressable
            onPress={() => why.food && show('food')}
            disabled={!why.food}
            accessibilityRole={why.food ? 'button' : 'text'}
            style={s.promise}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.promiseText, { color: colors.mutedHi }]}>
              {promise.lead}
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.white, fontFamily: fonts.bold }}>{promise.bold}</Text>
              {promise.tail}
            </Text>
          </Pressable>
        </Reveal>
      )}
      <Later ms={base}>
        <TodayHand parts={parts} day={0} lit={{ key: firstKey, tag: 'START HERE', quietOthers: false }} still />
      </Later>
      <Card pad={SPACE.lg} style={{ gap: SPACE.xs, marginTop: SPACE.sm }}>
        {order.map((k, i) => (
          <Reveal key={k} delay={base && base + 900 + i * 120}>
            {why[k] ? (
              <Pressable onPress={() => show(k)} accessibilityRole="button" accessibilityLabel={`${rows[k][0]}. Why this`} style={s.dealRow}>
                {rowBody(k)}
              </Pressable>
            ) : (
              <View style={s.dealRow}>{rowBody(k)}</View>
            )}
          </Reveal>
        ))}
      </Card>
      {onPro && (
        <Reveal delay={base && base + 900 + order.length * 120 + 120} style={{ marginTop: SPACE.lg }}>
          <PlanProRows focus={focus} tints={partColor} lead={firstKey} onPress={onPro} />
        </Reveal>
      )}
      {sheet && open && (
        <Sheet onClose={close} scroll={false} footer={<Btn label="Got it" size="lg" onPress={close} />}>
          <SheetTitle title={sheet.title} onClose={close} />
          <Tile style={{ gap: SPACE.sm }}>
            {sheet.rows.map(([l, v]) => (
              <View key={l} style={s.rcptRow}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.rcptLabel, { color: A.muted }]}>{l}</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.rcptValue, { color: colors.white }]}>{v}</Text>
              </View>
            ))}
            <View style={[s.rcptRow, s.rcptTotal, { borderTopColor: colors.border }]}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.rcptTotalLabel, { color: colors.white }]}>{sheet.total[0]}</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.rcptValue, { color: partColor[open] }]}>{sheet.total[1]}</Text>
            </View>
          </Tile>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.whyLine, { color: colors.text }]}>{sheet.line}</Text>
          {lesson && (
            // A pointer, not a link: the onboarding gate would send a lesson opened from here back to
            // onboarding. The lesson waits in Learn.
            <View style={s.lessonRow}>
              <Icon name="cap" size={16} color={partColor[open]} />
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.lessonText, { color: colors.mutedHi }]} numberOfLines={2}>
                In Learn: {lesson.title} · {lesson.minutes} min
              </Text>
            </View>
          )}
        </Sheet>
      )}
    </>
  );
}

/** Mounts its children after `ms`: the hand is dealt as the shutter opens, not under it. */
function Later({ ms, children }: { ms: number; children: React.ReactNode }) {
  const [on, setOn] = useState(ms <= 0);
  useEffect(() => {
    if (ms <= 0) return;
    const t = setTimeout(() => setOn(true), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return on ? <>{children}</> : null;
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 /* own geometry: screen gutter 20 */, height: 48 },
  headText: { fontSize: SIZE.sm, fontFamily: fonts.regular },
  prog: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  progText: { fontSize: SIZE.xs, fontFamily: fonts.mono },
  // 22 side gutter kept: the three-up segments ("A cycle or two") already run edge to edge at 375pt.
  strip: { marginHorizontal: SPACE.xl, borderWidth: 1, borderStyle: 'dashed', borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md },
  stripText: { fontSize: SIZE.xs, fontFamily: fonts.mono, letterSpacing: 0.4, flexShrink: 0 },
  // Right-aligned and clipped: when the answers outgrow the strip, the oldest run off the left edge.
  // (A non-scrolling ScrollView + scrollToEnd did this before, and left its items stacked on top of
  // each other when several dropped in at once, e.g. a restored draft: D32.)
  stripRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
  stripInner: { flexDirection: 'row', alignItems: 'center', flexShrink: 0, minWidth: '100%' },
  body: { paddingHorizontal: SPACE.xl, paddingTop: SPACE.lg, paddingBottom: SPACE.xl },
  foot: { paddingHorizontal: SPACE.xl, paddingTop: SPACE.sm, paddingBottom: SPACE.sm },
  title: { fontSize: SIZE.xl, lineHeight: 28, letterSpacing: -0.7, fontFamily: fonts.bold, marginBottom: SPACE.sm },
  sub: { fontSize: SIZE.sm, lineHeight: 18, fontFamily: fonts.regular, marginBottom: SPACE.lg },
  label: { fontSize: SIZE.xs, letterSpacing: 1.2, textTransform: 'uppercase', fontFamily: fonts.mono, marginBottom: SPACE.sm },
  note: { fontSize: SIZE.xs, lineHeight: 16, fontFamily: fonts.regular, paddingTop: SPACE.md },
  quip: { fontSize: SIZE.xs, fontFamily: fonts.mono, minHeight: 18, marginBottom: SPACE.sm },
  field: { borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.lg, fontSize: SIZE.md, fontFamily: fonts.regular },
  ticker: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm, marginTop: SPACE.sm, marginBottom: SPACE.lg },
  tick: { borderWidth: 1, borderRadius: RADIUS.sm, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm },
  tickText: { fontSize: SIZE.xs, fontFamily: fonts.mono },
  opt: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderWidth: 1, borderRadius: RADIUS.lg, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg },
  optTitle: { fontSize: SIZE.md, fontFamily: fonts.bold },
  optSub: { fontSize: SIZE.sm, lineHeight: 16, fontFamily: fonts.regular },
  check: { width: 20, height: 20, borderRadius: RADIUS.pill, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.xs, gap: SPACE.xs, marginBottom: SPACE.md },
  segBtn: { flex: 1, borderRadius: RADIUS.sm, paddingVertical: SPACE.sm, alignItems: 'center', borderWidth: 1, borderColor: 'transparent' },
  // own geometry: three-up cells of about 95pt on a 375pt phone; 13 truncates "A cycle or two".
  segText: { fontSize: 12, fontFamily: fonts.bold },
  days: { flexDirection: 'row', gap: SPACE.xs, marginBottom: SPACE.md },
  day: { flex: 1, aspectRatio: 1, borderRadius: RADIUS.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontSize: SIZE.xs, fontFamily: fonts.mono, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm, marginBottom: SPACE.md },
  chip: { borderWidth: 1, borderRadius: RADIUS.pill, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md },
  chipText: { fontSize: SIZE.sm, fontFamily: fonts.bold },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rulers: { marginBottom: SPACE.sm },
  dirs: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm, marginBottom: SPACE.lg },
  dir: { flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.md, gap: SPACE.xs },
  // "Not sure? Build it for me": the fifth card, full width.
  dirWide: { flexBasis: '100%' },
  // The goal's own target box (Maintain's band, Recomp's length).
  target: { borderWidth: 1, borderRadius: RADIUS.md, paddingTop: SPACE.sm, paddingBottom: SPACE.md, paddingHorizontal: SPACE.md, marginBottom: SPACE.sm },
  sgs: { gap: SPACE.sm, marginBottom: SPACE.md },
  sg: { borderWidth: 1, borderRadius: RADIUS.lg, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, gap: SPACE.xs },
  rtag: { alignSelf: 'flex-start', borderRadius: RADIUS.sm, paddingHorizontal: SPACE.xs, paddingVertical: 2 },
  rtagText: { fontSize: SIZE.xs, fontFamily: fonts.mono, letterSpacing: 1, textTransform: 'uppercase' },
  built: { fontSize: SIZE.xs, fontFamily: fonts.mono, marginBottom: SPACE.sm },
  // Your level's pillar head: its drawing, its name, and a dot per pillar screen.
  qhead: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, marginBottom: SPACE.md },
  qdots: { flexDirection: 'row', gap: SPACE.xs },
  qdot: { width: 16, height: 3, borderRadius: 2 },
  search: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, marginBottom: SPACE.sm },
  searchInput: { flex: 1, fontSize: SIZE.md, fontFamily: fonts.regular, paddingVertical: SPACE.md },
  res: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, gap: SPACE.sm },
  resText: { fontSize: SIZE.sm, fontFamily: fonts.regular, flexShrink: 1 },
  resMeta: { fontSize: SIZE.xs, fontFamily: fonts.mono },
  stack: { borderWidth: 1, borderRadius: RADIUS.lg, overflow: 'hidden' },
  stackHead: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md },
  stackRow: { gap: SPACE.sm, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, borderTopWidth: 1 },
  empty: { fontSize: SIZE.sm, fontFamily: fonts.regular, padding: SPACE.md, borderTopWidth: 1 },
  // 44pt tall: every row with a number is a tap target (its "why").
  dealRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 44, paddingVertical: SPACE.xs },
  // Own geometry: the rank sits in a fixed column so the rows line up, like a card's corner.
  dealRank: { width: 22, fontSize: SIZE.lg, fontFamily: fonts.black, textAlign: 'center' },
  dealTitle: { fontSize: SIZE.md, fontFamily: fonts.bold },
  dealSub: { fontSize: SIZE.xs, fontFamily: fonts.mono, marginTop: 2 },
  why: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  whyText: { fontSize: SIZE.xs, fontFamily: fonts.mono },
  promise: { minHeight: 44, justifyContent: 'center', marginBottom: SPACE.xs },
  promiseText: { fontSize: SIZE.md, lineHeight: 20, fontFamily: fonts.regular },
  rcptRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: SPACE.md },
  rcptLabel: { fontSize: SIZE.sm, fontFamily: fonts.bold, flexShrink: 1 },
  rcptValue: { fontSize: SIZE.sm, fontFamily: fonts.mono, flexShrink: 1, textAlign: 'right' },
  rcptTotal: { borderTopWidth: 1, paddingTop: SPACE.sm, marginTop: SPACE.xs },
  rcptTotalLabel: { fontSize: SIZE.sm, fontFamily: fonts.bold },
  whyLine: { fontSize: SIZE.sm, lineHeight: 20, fontFamily: fonts.regular },
  lessonRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  lessonText: { flex: 1, fontSize: SIZE.xs, fontFamily: fonts.mono },
  // A quiet text link under the button, 44pt tall so it's an honest tap target.
  homeLink: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  homeLinkText: { fontSize: SIZE.sm, fontFamily: fonts.bold },
});
