// Onboarding v2 (E6, 12-17; D4's lab GptSBrnjp4niSTqtTA4B82, his calls C88-C106). One question a screen,
// in four chapters, then Your plan:
//   intro → [Your goal] goal → weight (+ goal weight / Maintain's band) → a sourced "did you know" (cut or bulk)
//         → [Your stack] anything you dose? → what are you running? → how often?
//         → [You] your week (days + the rest of the day) → male or female → age and height → name
//         → [Your plan] building your plan → Your plan → the first log → the Pro sheet (soft) → Save your plan → Home
// The first log (E3, C133, 12-18; lab S5CcXSrVF4hkmkgSv8G2hS option A): Your plan's button logs the lead
// card ("Log today's dose", "Log your first meal", "Open your starter day", "Log a glass") with Home's own
// sheets, over the plan. The card fills, NEXT UP moves on, and the Pro sheet opens once, after it
// ("Keep all of it", the after_first_log placement), then Continue goes on. "Later" skips: the old order
// (the after-plan sheet). A log made signed out joins the account at Save your plan's claim
// (lib/signedOutLogs.ts). Home's tour then starts past its "log this card" step.
// Moved to the first open of their own screen (components/FirstOpenAsk.tsx): food level (Food), lifting
// level + Gym / Home (Lifts, Gym Mode), how far in (Learn's compounds shelf). Your split is cut: Gym
// Mode starts on DOSR's pick for their days (lib/splitRec), changed in its planner. Recomp's length is cut.
// Sex is asked, never assumed (C105): the calorie math needs it. Skip (C95) says what it uses, and the
// defaults it fills are said once, quietly, on Building your plan and on Your plan; it never skips sex.
// The creator code moved to the Pro sheet (C96). No small mono or uppercase labels on these screens.
//
// Kept from v8: the draft on disk (a kill brings them back to their last question), the rulers
// (drag, flick or tap the number), the shutter finale and the dealt Hand on Your plan with a "why"
// sheet behind every number, the save into the signed-out bucket until an account lands (Save your
// plan), and "an account that already finished onboarding wins".
//
// What it saves: name (setUserName), body stats + activity + goal (setDemographics, which Nutrition and
// the 3D player read), picked compounds into "Stack 1" with NO dose (Home asks for it), any typed
// compound as a custom compound, the food plan + targets (only if they have none yet), the gym plan on
// DOSR's split, and the rest (lib/profile.ts).
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { updatePersistentValue, usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { MOTION } from '../lib/motion';
import {
  AppState,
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
import { ShutterFill } from '../components/onboarding/ShutterFill';
import { DosrLogo } from '../components/Brand';
import { quadClose } from '../components/home/QuadCard';
import { Pip, PlayedCard, TodayHand, fromCard, handColors, onPartColor, type CardRect, type HandKey, type HandPart } from '../components/home/TodayHand';
import { plateOf } from '../components/home/HandFaces';
import { useTheme } from '../lib/ThemeContext';
import { A, Btn, Chev, Sheet, SheetTitle, Tile, useOnAccent } from '../components/nutrition/kit';
import {
  DEFAULT_PLAN as NUTRITION_DEFAULT_PLAN, NUTRITION_PLAN_KEY, PHASES, dayTargets, floorLine, safePhase, useHasTargets, useNutrition,
  type DayTargets, type NutritionPlan, type Phase,
} from '../lib/nutritionPlan';
import { AUTO_MAX_OZ } from '../lib/waterGoal';
import { autoGoal, fmt as fmtWater, toUnit, useWater } from '../lib/water';
import {
  canReseed, carriedPlan, dayName, defaultPlan, isStarter, isUntouched, liftsFor, nextDay, planFromAnswers, splitName, timesPerWeek,
  type GymPlan,
} from '../lib/gymPlan';
import { localDateStr, parseLocalDate } from '../lib/dates';
import { BUNDLED_LESSONS } from '../lib/learn/content';
import { firstKeyOf, loggedAfter } from '../lib/firstWeek';
import { useAppData, useStack, useGymSetup, usePrefs, useFoodSetup, useFoodLogs, useLiftSessions, useDoses } from '../lib/AppDataContext';
import { useOnboarded } from '../lib/onboardingFlag';
import { useSession } from '../lib/SessionContext';
import { usePendingEmail, usePendingFirstStep } from '../lib/pendingEmail';
import { useProfile, type GoalDirection, type Pillar } from '../lib/profile';
import { TEXT_RULES, applyRule, type TextRule } from '../lib/textRules';
import { LIBRARY } from '../lib/compounds';
import { LIFT_EXERCISES } from '../lib/lifts';
import { firstPlanLift, liftAnim } from '../lib/liftAnim';
import { NO_CUT_LINE, isUnderweight, type ActivityId, type Demographics, type GoalId } from '../lib/demographics';
import { fonts, mixColor, partFill, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { providerFirstName } from '../lib/socialAuth';
import { firstOpen, setLogSource, track } from '../lib/analytics';
import { useOnboardingPaywall } from '../lib/useOnboardingPaywall';
import { useRevenueCat } from '../lib/RevenueCatContext';
import { enterApp, goTab } from '../lib/navigation';
import { forgetSignedOutPlan } from '../lib/signedOutPlan';
import { HELD_STACK_KEY, type HeldStack } from '../lib/stackMerge';
import { Ruler } from '../components/onboarding/Ruler';
import { NamePop } from '../components/onboarding/NamePop';
import { KumaGuide, KUMA_ROOM } from '../components/onboarding/KumaGuide';
import { onboardingLine } from '../lib/kuma';
import { SavePlanSheet } from '../components/onboarding/SavePlanSheet';
// The first log on Your plan (E3, C133): the Hand's own sheets, as Home opens them.
import { LogModal } from '../components/LogModal';
import { useCelebrate } from '../components/Celebration';
import { useFirstDosePaywall } from '../lib/useFirstDosePaywall';
import { carrySignedOutLogs, markSignedOutRun } from '../lib/signedOutLogs';
import { useSheetComing } from '../lib/sheetComing';
import { useAutoPaywallBudget } from '../lib/autoPaywall';
import type { Dose } from '../lib/streak';
import { QuickLogSheet } from '../components/nutrition/QuickLogSheet';
import { GymStartSheet } from '../components/gym/GymStartSheet';
import { useGymToday } from '../components/gym/GymMode';
import { gymState, openGym, useGymBusy, useGymLive } from '../lib/gymSession';
import { liftFace } from '../components/home/handParts';
import { WaterLite } from '../components/home/lite/WaterLite';
import { usePour } from '../components/water/pour';
import { useRecordDose } from '../lib/useRecordDose';
import { startAnonymous } from '../lib/anonAuth';
import { recommend } from '../lib/splitRec';

import { AppTextInput, FocusBox } from '../components/Input';
import { HowOftenRow, freqId } from '../components/stacks/HowOften';

// The screens, in order. Some only show for some answers (stepsFor).
type Step =
  | 'intro' | 'goal' | 'weight' | 'fact' | 'dose' | 'dose-pick' | 'dose-often'
  | 'week' | 'sex' | 'agehgt' | 'name' | 'building' | 'done';
const ALL_STEPS: Step[] = ['intro', 'goal', 'weight', 'fact', 'dose', 'dose-pick', 'dose-often', 'week', 'sex', 'agehgt', 'name', 'building', 'done'];
// Four named chapters instead of a step count (D4). intro and done have no chapter (no chrome).
// One word each (#98): at 375 pt and the largest text size a chapter gets about 46 pt, and "Your stack" was cut.
const CHAPTERS = ['Goal', 'Stack', 'You', 'Plan'] as const;
const CHAPTER_OF: Partial<Record<Step, number>> = {
  goal: 0, weight: 0, fact: 0, dose: 1, 'dose-pick': 1, 'dose-often': 1, week: 2, sex: 2, agehgt: 2, name: 2, building: 3,
};
/** The screens these answers show: the fact only for a cut or a bulk, the stack screens only for a Yes. */
function stepsFor(direction: GoalDirection | null, doses: boolean, stackLen: number): Step[] {
  return ALL_STEPS.filter(
    (s) =>
      (s !== 'fact' || direction === 'fat' || direction === 'muscle') &&
      (s !== 'dose-pick' || doses) &&
      (s !== 'dose-often' || (doses && stackLen > 0)),
  );
}
const order = (s: Step) => ALL_STEPS.indexOf(s);

// Counted from the catalog and the 3D export, so they never drift (C4 #36).
const LIFT_COUNT = LIFT_EXERCISES.filter((e) => e.id !== 'cardio_other').length; // the Library's own count
const LIFT_3D_COUNT = LIFT_EXERCISES.filter((e) => liftAnim(e.id)).length;
const DAYS_QUIP = [
  '', 'Once is a start.', "Twice a week works. There's a lesson on it.", 'Three days. Classic.',
  'Four days. Serious.', 'Five days. You live there.', 'Six days. Recovery matters too.', "Seven? We'll talk about rest.",
];
const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
// Your week's days as one tap. "Pick days" opens the seven letters; "None yet" is an answer (no lift plan).
type DaysPick = '3' | '4' | '5' | 'pick' | 'none';
const DAY_PRESETS: { id: DaysPick; l: string; days: number[] | null }[] = [
  { id: '3', l: '3 days', days: [0, 2, 4] },
  { id: '4', l: '4 days', days: [0, 1, 3, 4] },
  { id: '5', l: '5 days', days: [0, 1, 2, 3, 4] },
  { id: 'pick', l: 'Pick days', days: null },
  { id: 'none', l: 'None yet', days: [] },
];
const PRESET_SUB: Partial<Record<DaysPick, string>> = { '3': 'Mon, Wed and Fri.', '4': 'Mon, Tue, Thu and Fri.', '5': 'Monday to Friday.', none: 'No lift plan yet. Add days any time in Gym Mode.' };
const sameDays = (a: number[], b: number[]) => a.length === b.length && a.every((d, i) => d === b[i]);
/** Which preset these days are, for a restored draft. */
function presetOf(days: number[]): DaysPick {
  return DAY_PRESETS.find((p) => p.days && p.days.length > 0 && sameDays(p.days, days))?.id ?? (days.length ? 'pick' : 'none');
}
// Maintain's own target, optional: a band to stay within, shown ±2/3/5 lb or ±1/1.5/2 kg.
const BAND_LB = [2, 3, 5] as const;
const BAND_KG = [1, 1.5, 2] as const;
// "Not sure? Build it for me": what they want most → 2-3 goals, the first one recommended.
type Want = 'belly' | 'strong' | 'muscle' | 'health';
const WANTS: { id: Want; l: string; sub: string }[] = [
  { id: 'belly', l: 'Lose the belly', sub: 'Leaner, lighter' },
  { id: 'strong', l: 'Get stronger', sub: 'More on the bar' },
  { id: 'muscle', l: 'Look more muscular', sub: 'Size and shape' },
  { id: 'health', l: 'Feel healthier', sub: 'Energy and habits' },
];
/** `heavy` = their weight is 15+ lb over the average for their sex: size comes with a recomp first. */
function suggestGoals(want: Want, heavy: boolean, low = false): [GoalDirection, string][] {
  if (low) {
    // Underweight (D15): only the goals that don't cut, and never an empty list.
    const safe = suggestGoals(want, false).filter(([d]) => !isCut(d));
    return safe.length ? safe : [...suggestGoals('health', false), ...suggestGoals('muscle', false)].filter(([d]) => !isCut(d));
  }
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
// The one "did you know" (D4): a sourced pace for a cut or a bulk, worked out on their own weight.
const FACT: Record<'fat' | 'muscle', { title: string; em: string; body: string; lo: number; hi: number; source: string }> = {
  fat: {
    title: 'Slow fat loss keeps more ', em: 'muscle',
    body: 'Losing about 0.5 to 1% of your weight a week is the pace that best holds on to muscle while you cut.',
    lo: 0.005, hi: 0.01,
    source: 'Helms, Aragon and Fitschen, 2014, Journal of the International Society of Sports Nutrition',
  },
  muscle: {
    title: 'A slow gain stays ', em: 'lean',
    body: 'Gaining about 0.25 to 0.5% of your weight a week builds muscle without piling on fat.',
    lo: 0.0025, hi: 0.005,
    source: 'Iraki, Fitschen, Espinar and Helms, 2019, Sports',
  },
};
const shortDate = (d: Date) =>
  d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' as const } : {}) });
// Moving on: the next screen's rows rise in one after another.
// A new Keyframe per row: .delay() sets it on the instance, so one shared instance can't stagger.
// Web only (queue #90): Reanimated's web layer schedules a clean-up for every custom Keyframe that
// re-places the element from a snapshot taken at animation end; when that end never comes (the row
// left first, as on "Skip, use defaults") the snapshot is missing and it throws "reading 'top'". A
// preset (FadeIn) never takes that path. Phones keep the rise; web (labs, captures) gets the fade.
const riseAt = (delayMs: number) =>
  Platform.OS === 'web'
    ? FadeIn.duration(MOTION.duration.nav).delay(delayMs)
    : new Keyframe({
        0: { opacity: 0, transform: [{ translateY: 10 }] },
        100: { opacity: 1, transform: [{ translateY: 0 }] },
      })
        .duration(MOTION.duration.nav)
        .delay(delayMs);
const RISE = riseAt(0);

const DIRECTIONS: { id: GoalDirection; l: string; sub: string }[] = [
  { id: 'fat', l: 'Lose fat', sub: 'Cut, keep muscle' },
  { id: 'muscle', l: 'Build muscle', sub: 'Lean surplus' },
  { id: 'both', l: 'Recomp', sub: 'Both, slower' },
  { id: 'maintain', l: 'Maintain', sub: 'Hold and perform' },
];
const GOAL_NAME: Record<GoalDirection, string> = { fat: 'Lose fat', muscle: 'Build muscle', both: 'Recomp', maintain: 'Maintain' };
/** E7: the Stack 1 onboarding keeps: one that still holds a compound. */
const hasStack1Items = (p: { name: string; items?: unknown[] }) => p.name === 'Stack 1' && Array.isArray(p.items) && p.items.length > 0;
// The food plan's phase for each goal (lib/nutritionPlan PHASES): the same math the food builder runs.
const PHASE_OF: Record<GoalDirection, Phase> = { fat: 'cut', muscle: 'leanbulk', both: 'recomp', maintain: 'maintain' };
/** How long the claim waits for the account's own data before it goes on without it. */
const ACCOUNT_WAIT_MS = 8000;
const WEEKDAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * What they came for, worked out from the goal. Every goal is lifting + food; losing fat leads with
 * food. Compounds lead when picked. The order is what Home, Your plan's START HERE and the first log
 * lead with (lib/firstWeek firstKeyOf).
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
/** The goals that eat under maintenance. */
const isCut = (d: GoalDirection | null) => d === 'fat' || d === 'both';
const DIRECTION_GOAL: Record<GoalDirection, GoalId> = { fat: 'cut', muscle: 'bulk', both: 'maintain', maintain: 'maintain' };
const RANK: Record<HandKey, string> = { dose: 'A', lift: 'K', food: 'Q', water: 'J' };
const DEAL_ORDER: HandKey[] = ['lift', 'food', 'dose', 'water'];
/** The Hand's own order, A K Q J: Your plan's cards (C195). */
const HAND_ORDER: HandKey[] = ['dose', 'lift', 'food', 'water'];
const noop = () => undefined;

/** Day type + training days → the app's activity level, so nobody picks "Moderate" off a list. */
function activityOf(dayType: string | null, days: number): ActivityId {
  const base = dayType === 'active' ? 2 : dayType === 'light' ? 1 : 0;
  const score = base + (days >= 6 ? 2 : days >= 3 ? 1 : 0);
  return (['sedentary', 'light', 'moderate', 'active', 'athlete'] as const)[Math.min(score, 4)];
}

/** What Your week says back once a day type is picked. */
const ACTIVITY_LINE: Record<ActivityId, string> = {
  sedentary: 'We’ll plan for a mostly seated week.',
  light: 'We’ll plan for a lightly active week.',
  moderate: 'We’ll plan for a moderately active week.',
  active: 'We’ll plan for an active week.',
  athlete: 'We’ll plan for a very active week.',
};

// Where the rulers start (12-06). US adult means from CDC NHANES 2015-2018 (Fryar et al.,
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

/** What Skip filled in for them (C95): one quiet line on Building your plan and Your plan says so, never hidden. */
type Defaulted = { goal?: boolean; day?: boolean; days?: boolean };

// Your plan's button is the first log itself (E3, C133, lab S5CcXSrVF4hkmkgSv8G2hS option A), worded
// for the lead card. "Later" under it skips, honestly, and Your plan goes on as before.
// Lift opens a whole day, as Home's K does, so its words name that day.
const FIRST_CTA: Record<Exclude<HandKey, 'lift'>, string> = { dose: 'Log today\u2019s dose', food: 'Log your first meal', water: 'Log a glass' };

export default function Onboarding() {
  const { colors, accentKey } = useTheme();
  const router = useRouter();
  const reduced = useReducedMotion();
  const { nickname, setNickname, setUserName, setDemographics } = useAppData();
  const { protocols, setProtocols, addProtocol, updateProtocol, customCompounds, setCustomCompounds, addCustomCompound } = useStack();
  const { setGymPlan, gymPlan } = useGymSetup();
  const { unitSystem, setUnitSystem, hydrated: dataHydrated } = usePrefs();
  const { demographics, nutritionGoals, setNutritionGoals } = useFoodSetup();
  // Food targets they already have (a plan built, or their own goals) are never overwritten.
  const hadTargets = useHasTargets();
  const { setOnboarded } = useOnboarded();
  const { session, profileReady, accountDataReady, stacksReady } = useSession();
  const [pendingEmail] = usePendingEmail();
  const [, setPendingFirstStep] = usePendingFirstStep();
  const proOffer = useOnboardingPaywall();
  const { paywallVisible } = useRevenueCat();
  const sheetComing = useSheetComing();
  const [profile, setProfile] = useProfile();
  const { setPlan: setWaterPlan } = useWater();
  // The first log on Your plan ('' = not yet, 'open' = its sheet is up, 'done' = logged).
  const [firstLog, setFirstLog] = useState<'' | 'open' | 'done'>('');
  const recordDose = useRecordDose();
  const { doses: doseLogs } = useDoses();
  const showFirstDosePaywall = useFirstDosePaywall();
  const celebrate = useCelebrate();
  const water = useWater();
  const pour = usePour(water.totalOz);
  const { nutritionLogs: foodLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
  // An email sign-up still waiting on its link: its one Pro sheet is the after-verify one on its first
  // Home with a session, so today's automatic sheets (first dose, first meal / workout) stay quiet.
  const paywallBudget = useAutoPaywallBudget();
  // The dose they logged fills Stack 1's blank when the plan is re-saved.
  const firstDose = useRef<{ compound: string; dose: string } | null>(null);
  const metric = unitSystem === 'metric';

  // Text on an accent fill: the kit's one rule, dark on every accent, white on Crimson (C4 #21).
  const onAccent = useOnAccent();

  // ── Answers ────────────────────────────────────────────────────────────────
  // An Apple / Google account arrives with the provider's first name (when it
  // gave one); it only pre-fills the field, they can change or clear it.
  const [name, setName] = useState(() => nickname || providerFirstName(session?.user?.user_metadata));
  // "Anything you dose?": null = not answered yet.
  const [doseAnswer, setDoseAnswer] = useState<'yes' | 'no' | null>(null);
  const doses = doseAnswer === 'yes';
  const [days, setDays] = useState<number[]>([]);
  // Your week's days answer; 'pick' shows the seven letters.
  const [daysPick, setDaysPick] = useState<DaysPick | null>(null);
  const [sex, setSex] = useState<'male' | 'female' | null>(null);
  const [age, setAge] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [dayType, setDayType] = useState<'sedentary' | 'light' | 'active' | null>(null);
  // The goal they tapped; `direction` (below) is the one the plan runs.
  const [picked, setDirection] = useState<GoalDirection | null>(null);
  const [safeGoal, setSafeGoal] = useState<GoalDirection | null>(null);
  const [goalWeight, setGoalWeight] = useState('');
  // Maintain's band (an index into BAND_LB / BAND_KG), optional.
  const [band, setBand] = useState<0 | 1 | 2 | null>(null);
  // "Not sure? Build it for me": open, what they want most, and the want a picked suggestion came from.
  const [helpMode, setHelpMode] = useState(false);
  const [want, setWant] = useState<Want | null>(null);
  const [stack, setStack] = useState<string[]>([]);
  // How often each picked compound is taken (the Stacks strings); missing = later ("No schedule set").
  const [freqs, setFreqs] = useState<Record<string, string>>({});
  const [query, setQuery] = useState('');
  const [quip, setQuip] = useState('');
  const [hint, setHint] = useState('');
  // Skip (C95): what it filled in, and whether it's carrying them past the questions (sex is still asked).
  const [defaulted, setDefaulted] = useState<Defaulted>({});
  const [skipping, setSkipping] = useState(false);

  const [step, setStep] = useState<Step>('intro');
  // The rulers: an empty answer means "not dragged yet", which reads as the average for the sex
  // they picked: it's only where the needle starts. Age and height wait until both are set, unless
  // they take the screen's own skip (averages; Your plan says once that some answers are defaults).
  const avg = AVG[sex ?? 'male'];
  const ageV = age || String(avg.age);
  const heightV = height || (metric ? String(avg.cm) : feet(avg.in));
  const weightV = weight || String(metric ? avg.kg : avg.lb);
  const avgBody = !age || !height || !weight;
  const heightCm = metric ? (+heightV >= 120 && +heightV <= 230 ? +heightV : null) : imperialToCm(heightV);
  const weightKg = (() => {
    const n = +weightV;
    if (!n) return null;
    const kg = metric ? n : n / 2.20462;
    return kg >= 30 && kg <= 300 ? Math.round(kg * 10) / 10 : null;
  })();
  // Underweight (D15): fat loss and recomp aren't offered. The goal comes before the height, so one picked
  // earlier is asked again on the height screen (safeGoal); a height corrected there brings theirs back.
  // Only on a height and weight they gave: an average standing in for a skipped one changes nothing. Until
  // they answer, the plan runs on Maintain, so the cards and their lift days don't blink out.
  const low = !!height && !!weight && isUnderweight({ heightCm, weightKg });
  const noCut = low && isCut(picked);
  const direction: GoalDirection | null = noCut ? safeGoal ?? 'maintain' : picked;
  /** The goal they chose themselves: null while one is still to pick. */
  const chosen = noCut ? safeGoal : picked;

  const focus = useMemo(() => focusOf(direction, doses), [direction, doses]);
  const list = useMemo(() => stepsFor(direction, doses, stack.length), [direction, doses, stack.length]);
  // Where this screen sits in their flow (a screen an answer removed counts from its old place).
  const at = Math.max(0, list.findIndex((s) => order(s) >= order(step)));
  const nextOf = (s: Step): Step => list.find((x) => order(x) > order(s)) ?? 'done';
  const prevOf = (s: Step): Step => [...list].reverse().find((x) => order(x) < order(s)) ?? 'intro';

  // ── Draft (audit 11-18 #9) ───────────────────────────────────────────────
  // The answers so far live on disk, so a killed app, a phone call or a trip to Mail to
  // confirm doesn't send them back to question one. Restored once, on the first hydrated
  // render; cleared when they leave. Building your plan and Your plan are never restored into
  // (Your plan saves on arrival, so they confirm it themselves): they come back to the name.
  // v4 = onboarding v2 (12-17), keyed by screen. An older draft keeps its answers and starts at the goal.
  type Draft = {
    v?: 2 | 3 | 4; name: string; doses?: boolean; dose?: 'yes' | 'no' | null; focus?: Pillar[]; days: number[];
    daysPick?: DaysPick | null; sex: typeof sex; age: string; height: string; weight: string; dayType: typeof dayType;
    direction: GoalDirection | null; safeGoal?: GoalDirection | null; goalWeight: string; band?: 0 | 1 | 2 | null;
    stack: string[]; freqs?: Record<string, string>; index?: number; step?: Step; defaulted?: Defaulted; skipping?: boolean;
  };
  // Per local user (lib/localUserId: same id before and after an email confirm), so a
  // half-finished draft never restores into another account on this phone.
  const { userId: localId, hydrated: localIdHydrated, signedIn } = useLocalUserId();
  const [draft, setDraft, draftHydrated0] = usePersistentState<Draft | null>(scopedKey('onboardingDraft', localId), null);
  // This run's first log on Your plan: when its card first opened, which card, on which lift days, and whether
  // it was counted. On disk, so a workout started here survives an app kill. Lapses after a day, as the run mark does.
  const [run0, setRun, runHydrated] = usePersistentState<{ at: number; days: string; card: HandKey; done?: boolean } | null>(scopedKey('onboardingRun', localId), null);
  const run = run0 && Date.now() - run0.at < 86_400_000 ? run0 : null;
  const draftHydrated = draftHydrated0 && localIdHydrated && runHydrated;
  const restored = useRef(false);
  useEffect(() => {
    if (!draftHydrated || restored.current) return;
    restored.current = true;
    if (!draft) return;
    const d = draft.v === 3 || draft.v === 4 ? draft.dose ?? null : draft.doses || (draft.focus ?? []).includes('cmpd') ? 'yes' : null;
    setName(draft.name || name); setDoseAnswer(d); setDays(draft.days ?? []);
    setDaysPick(draft.daysPick ?? (draft.days?.length ? presetOf(draft.days) : null));
    setSex(draft.sex ?? null);
    setAge(draft.age ?? ''); setHeight(draft.height ?? ''); setWeight(draft.weight ?? ''); setDayType(draft.dayType ?? null);
    setDirection(draft.direction ?? null); setSafeGoal(draft.safeGoal ?? null); setGoalWeight(draft.goalWeight ?? ''); setBand(draft.band ?? null);
    setStack(draft.stack ?? []); setFreqs(draft.freqs ?? {});
    setDefaulted(draft.defaulted ?? {}); setSkipping(!!draft.skipping);
    const s = draft.v === 4 && draft.step && ALL_STEPS.includes(draft.step) ? draft.step : (draft.index ?? 0) > 0 ? 'goal' : 'intro';
    const to = s === 'building' || s === 'done' ? 'name' : s;
    if (to !== step) restoredJump.current = true; // a jump, not a visit: no step_left for the screen it leaves (E13)
    setStep(to);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on hydrate
  }, [draftHydrated]);
  const finished = useRef(false);
  // The jump from the intro to a restored draft's screen: the intro's step_left is skipped (E13).
  const restoredJump = useRef(false);
  useEffect(() => {
    if (!restored.current || finished.current || step === 'done') return;
    setDraft({
      v: 4, name, dose: doseAnswer, days, daysPick, sex, age, height, weight, dayType,
      direction: picked, safeGoal, goalWeight, band, stack, freqs, step, defaulted, skipping,
    });
  }, [name, doseAnswer, days, daysPick, sex, age, height, weight, dayType, picked, safeGoal, goalWeight, band, stack, freqs, step, defaulted, skipping, setDraft]);
  // Funnel (C99): every screen that comes on, by its id and place (never an answer), with first_open
  // (E13). And each screen as it's left, with its time on screen (E13): t = when its clock started,
  // null while it's paused (app in the background, or another screen over onboarding). Leaving twice
  // sends once.
  const shown = useRef<{ step: Step; index: number; t: number | null } | null>(null);
  const onTop = useRef(true); // false while another screen (Sign in) covers onboarding
  const leaveStep = useCallback((to: 'next' | 'back' | 'away' | 'background') => {
    const cur = shown.current;
    if (!cur || cur.t == null) return;
    track('onboarding_step_left', { step: cur.step, index: cur.index, ms_on_screen: Math.max(0, Math.round(Date.now() - cur.t)), to });
    cur.t = null;
  }, []);
  const resumeStep = useCallback(() => {
    if (shown.current && shown.current.t == null) shown.current.t = Date.now();
  }, []);
  useEffect(() => {
    const prev = shown.current;
    if (prev) {
      if (!restoredJump.current) leaveStep(order(step) > order(prev.step) ? 'next' : 'back');
      restoredJump.current = false;
    }
    shown.current = { step, index: at, t: Date.now() };
    const chapter = CHAPTER_OF[step] ?? null;
    const index = at;
    void firstOpen().then((first_open) => {
      track('onboarding_step_viewed', { step, index, chapter, first_open });
      if (step === 'done') track('onboarding_done');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per screen
  }, [step]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background') leaveStep('background');
      else if (st === 'active' && onTop.current) resumeStep();
    });
    return () => {
      sub.remove();
      leaveStep('away');
    };
  }, [leaveStep, resumeStep]);
  // Sign in (or any screen) pushed over onboarding pauses the clock; coming back restarts it.
  useFocusEffect(
    useCallback(() => {
      onTop.current = true;
      resumeStep();
      return () => {
        onTop.current = false;
        leaveStep('away');
      };
    }, [leaveStep, resumeStep]),
  );
  // The shutter watermark fills a blade per chapter step.
  const lit = step === 'done' ? 6 : Math.round((Math.max(0, at - 1) / Math.max(1, list.length - 3)) * 6);

  // ── Validation ─────────────────────────────────────────────────────────────
  // Say which number is out of range instead of a Continue that just won't light (audit 11-18 #8).
  // Only once the field looks finished, so typing "1" on the way to "180" isn't scolded.
  const out = (v: string, min: number, max: number) => {
    const n = +v;
    return v.length > 0 && (n > max || (n < min && n * 10 > max));
  };
  const bodyRange = (() => {
    if (step !== 'agehgt') return '';
    if (out(ageV, 13, 100)) return 'Age should be between 13 and 100.';
    if (metric ? out(heightV, 120, 230) : heightV.trim().length >= 2 && heightCm === null) {
      return metric ? 'Height should be between 120 and 230 cm.' : "Height should be between 3'0\" and 8'11\". Like 5'10 or 70 (inches).";
    }
    return '';
  })();
  // Building your plan: its lines tick in, then See my plan lights.
  const [built, setBuilt] = useState(false);
  useEffect(() => {
    if (step !== 'building') {
      setBuilt(false);
      return;
    }
    const t = setTimeout(() => setBuilt(true), reduced ? 0 : 1500);
    return () => clearTimeout(t);
  }, [step, reduced]);
  // The last screen's button wakes once the hand is dealt (C4 #11): a double tap on the last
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
      case 'goal': return !!chosen;
      case 'weight': return !!weight && weightKg !== null;
      case 'dose': return doseAnswer !== null;
      case 'week': return !!daysPick && (daysPick !== 'pick' || days.length > 0) && !!dayType;
      case 'sex': return !!sex;
      case 'agehgt': return !!age && !!height && +ageV >= 13 && +ageV <= 100 && heightCm !== null && !!chosen;
      case 'name': return name.trim().length > 0;
      case 'building': return built;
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

  // ── Taps ───────────────────────────────────────────────────────────────────
  const toggle = <T,>(xs: T[], v: T) => (xs.includes(v) ? xs.filter((x) => x !== v) : [...xs, v]);
  // A goal's own target belongs to that goal: switching goals drops the others'.
  const keepTargetsOf = (d: GoalDirection | null) => {
    if (d !== 'fat' && d !== 'muscle') setGoalWeight('');
    if (d !== 'maintain') setBand(null);
  };
  const setGoal = (d: GoalDirection | null) => {
    setDirection(d);
    setSafeGoal(null);
    keepTargetsOf(d);
    setDefaulted((x) => ({ ...x, goal: false }));
  };
  // A goal tapped again clears it.
  const pickDirection = (d: GoalDirection) => {
    if (busy()) return;
    const on = chosen === d;
    haptic(on ? 'soft' : 'medium');
    setGoal(on ? null : d);
    setHelpMode(false);
  };
  // "Not sure? Build it for me": opens the two quick picks in place of a goal.
  const pickHelp = () => {
    if (busy()) return;
    haptic('medium');
    setHelpMode(true);
    setGoal(null);
  };
  const pickWant = (w: Want) => {
    if (busy()) return;
    haptic('tick');
    setWant(w);
    // The suggestions land under the wants: bring them up.
    if (wantTimer.current) clearTimeout(wantTimer.current);
    wantTimer.current = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: !reduced }), MOTION.duration.fast);
  };
  const pickSuggestion = (d: GoalDirection) => {
    if (busy()) return;
    haptic('medium');
    setGoal(d);
    setHelpMode(false);
  };
  // "Anything you dose?": No drops every compound answer and moves on; Yes moves on to the picker.
  const pickDose = (v: 'yes' | 'no') => {
    if (busy()) return;
    haptic(v === 'yes' ? 'medium' : 'soft');
    setDoseAnswer(v);
    if (v === 'no') {
      setStack([]); setFreqs({}); setQuery('');
    }
    track('onboarding_step_answered', { step: 'dose', skipped: false });
    // The list is rebuilt from this answer before the move lands, so the next screen is the right one.
    goTo(v === 'yes' ? 'dose-pick' : 'week', true);
  };
  const pickDay = (d: number) => {
    haptic(days.includes(d) ? 'soft' : 'tick');
    const next = toggle(days, d).sort((a, b) => a - b);
    setDays(next);
    setQuip(DAYS_QUIP[next.length] ?? '');
  };
  const pickPreset = (id: DaysPick) => {
    if (busy()) return;
    haptic('tick');
    setDaysPick(id);
    const preset = DAY_PRESETS.find((d) => d.id === id);
    if (preset?.days) setDays([...preset.days]);
    setQuip(id === 'pick' ? DAYS_QUIP[days.length] ?? '' : DAYS_QUIP[preset?.days?.length ?? 0] ?? '');
  };
  const pickDayType = (v: 'sedentary' | 'light' | 'active') => {
    setDayType(v);
    setDefaulted((x) => ({ ...x, day: false }));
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
  // Lift and food answers count only while a goal asks for them, so the saved profile and the plan
  // never keep answers that aren't theirs.
  const lifts = focus.includes('lift');
  const eats = focus.includes('food');
  const trainingDays = useMemo(() => (lifts ? days : []), [lifts, days]);
  // Gym Mode starts on DOSR's pick for their days and goal (Your split is cut, D4). Lifting level and
  // Gym / Home are asked on the first open of Lifts or Gym Mode (FirstOpenAsk), which re-plans an
  // untouched plan from them.
  const chosenSplit = useMemo(
    () => (trainingDays.length ? recommend(trainingDays, undefined, direction, null).pick.key : undefined),
    [trainingDays, direction],
  );
  // A lose-fat goal above their weight, or a build-muscle one below it, isn't kept.
  const goalSideOk = direction === 'fat' ? +goalWeight < +weightV : direction === 'muscle' ? +goalWeight > +weightV : true;
  const goalWeightKg = +goalWeight && goalSideOk && !(noCut && direction === 'maintain') ? Math.round((metric ? +goalWeight : +goalWeight / 2.20462) * 10) / 10 : null;
  // Maintain's band, kept in kg (one decimal) like every weight the app stores.
  const bandKg = direction === 'maintain' && band !== null ? Math.round((metric ? BAND_KG[band] : BAND_LB[band] / 2.20462) * 10) / 10 : null;
  const ageN = +ageV;
  const bodyDemo = useMemo<Demographics | null>(
    () =>
      sex && heightCm !== null && weightKg !== null && ageN
        ? {
            age: ageN, gender: sex, heightCm, weightKg,
            activity: activityOf(dayType, trainingDays.length),
            ...(direction ? { goal: DIRECTION_GOAL[direction] } : {}),
            ...(height ? {} : { heightGuessed: true as const }),
            ...(weight ? {} : { weightGuessed: true as const }),
          }
        : null,
    [sex, heightCm, weightKg, ageN, dayType, trainingDays.length, direction, height, weight],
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
  // E6 (12-20): what the save will really leave them with. Signed in with targets of their own, those
  // are kept (never overwritten, see save), so the Food card and Building show them, not the new plan's:
  // no screen says one number while the app saves another. Signed out (or no targets yet), the plan's.
  // The save freezes its choice (keptAtSave): once a new user's plan is written they "have targets" too,
  // and the done screen must not flip to reading it as kept.
  const [keptAtSave, setKeptAtSave] = useState<boolean | null>(null);
  const keepsOwn = keptAtSave ?? !!(planTargets && localId && hadTargets);
  // The plan they keep, read lightly (not useNutrition: the questions never run the data hooks), and
  // its targets as they'll stand AFTER the save: the save still writes this run's body (and activity)
  // and fills a missing goal weight (E23 + the profile copy), so a body-mode plan's number moves with them.
  const [savedFoodPlan] = usePersistentState<NutritionPlan>(scopedKey(NUTRITION_PLAN_KEY, localId), NUTRITION_DEFAULT_PLAN);
  const keptPhase = safePhase(savedFoodPlan.phase, bodyDemo ?? demographics); // D15, as useNutrition reads it
  const storedFoodPlan = useMemo(() => ({ ...savedFoodPlan, phase: keptPhase }), [savedFoodPlan, keptPhase]);
  const keptGoalKg = storedFoodPlan.goalWeightKg ?? goalWeightKg ?? null;
  const keptTargets = useMemo(
    () => dayTargets({ ...storedFoodPlan, goalWeightKg: keptGoalKg }, bodyDemo ?? demographics, nutritionGoals),
    [storedFoodPlan, keptGoalKg, bodyDemo, demographics, nutritionGoals],
  );
  const shownTargets = planTargets && keepsOwn ? keptTargets : planTargets;
  // A kept plan's own goal weight is never overwritten, so a different one typed here isn't promised.
  const keptGoalDiffers = keepsOwn && storedFoodPlan.goalWeightKg != null && goalWeightKg != null && Math.abs(storedFoodPlan.goalWeightKg - goalWeightKg) > 0.25;
  // The kept plan's goal weight in their unit, for Building's Goal row when it isn't the one typed here.
  const keptGoalShown = keptGoalDiffers && storedFoodPlan.goalWeightKg != null ? Math.round(metric ? storedFoodPlan.goalWeightKg : storedFoodPlan.goalWeightKg * 2.20462) : null;
  // A kept body plan on another phase (say a bulk while they now say lose fat) runs its own phase, so the
  // goal line isn't promised over it.
  const keptPhaseOff = keepsOwn && storedFoodPlan.mode === 'body' && !!direction && storedFoodPlan.phase !== PHASE_OF[direction];
  // ...and Building names the goal that plan really runs, so its calories read right.
  const keptGoalName: GoalDirection | undefined = !keptPhaseOff ? undefined
    : storedFoodPlan.phase === 'bulk' ? 'muscle' : (Object.keys(PHASE_OF) as GoalDirection[]).find((d) => PHASE_OF[d] === storedFoodPlan.phase);
  // E6, the same rule for the other rows (each mirrors its line in save). Lift: a Gym Mode plan they
  // shaped is kept, so its day count is what they'll get. Dose: an existing Stack 1 is kept, not
  // replaced, so its compounds are the stack. Water: a goal they set by hand is kept over the auto one.
  // The save replaces the plan only when days are picked and the plan isn't one they shaped; every
  // other plan stays. A kept plan counts its days only when its days were chosen (daysChosen, the rule
  // PlanStrip, hasRestDays and the closet use): the app's own default plan is none.
  // Signed out, the plan is this run's only if its lift card was opened on these days and changed it (a split set
  // up there, a lift swapped, a workout done). Then it stays, and goes to the account with them.
  const keepsRunPlan = !localId && !!run && run.days === trainingDays.join() && !isUntouched(gymPlan);
  const replacesPlan = trainingDays.length > 0 && (localId ? canReseed(gymPlan) : !keepsRunPlan);
  const liftKept = !replacesPlan;
  // Signed out, a plan left by an earlier killed run is replaced by the save, so it isn't shown.
  const shownLiftDays = replacesPlan ? trainingDays.length : (localId || keepsRunPlan) && gymPlan.daysChosen ? gymPlan.days.filter(Boolean).length : 0;
  // E7: only a Stack 1 with compounds is kept; an empty one (its last compound removed) takes this run's picks.
  const stack1 = localId ? protocols.find(hasStack1Items) : undefined;
  const shownStack = stack1 ? stack1.items.map((i) => i.compound) : stack;
  const keptStackShows = !!stack1;
  const waterManual = water.plan.goalMode === 'manual';

  // ── Save (entering the last screen) and leave ──────────────────────────────
  // Which bucket the plan was saved into: '' = signed out (lib/signedOutPlan.ts), else the account.
  // Saved once per bucket: on reaching this screen, and again onto the account "Save your plan" lands.
  const savedFor = useRef<string | null>(null);
  // The account the signed-out logs were last carried onto (the claim, below).
  const carriedFor = useRef<string | null>(null);
  const unitsAtSave = useRef<typeof unitSystem | null>(null);
  // The signed-out plan as the lift card left it, for the account that's about to land.
  const runPlan = useRef<GymPlan | null>(null);
  useEffect(() => {
    if (!localId) runPlan.current = keepsRunPlan ? gymPlan : null;
  }, [localId, keepsRunPlan, gymPlan]);
  // `holdStack`: the account's own stacks haven't arrived, so this one waits for them (lib/SessionContext).
  const save = useCallback((holdStack = false) => {
    if (savedFor.current === localId) return;
    const joined = savedFor.current === ''; // saved signed out first: this is the claim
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
    // Levels and Gym / Home are asked on first open now (FirstOpenAsk): a fresh run starts with none,
    // a re-run keeps the ones already given.
    setProfile((p) => ({
      focus,
      level: fresh ? {} : p.level ?? {},
      trainingDays,
      trainsAt: fresh ? null : p.trainsAt ?? null,
      homeGear: fresh ? [] : p.homeGear ?? [],
      avoid: [], mixesOwn: null,
      direction, extras: [], goalWeightKg, maintainBandKg: bandKg, recompWeeks: null,
      openedAt: new Date().toISOString(),
      firstOpenAsks: true,
    }));
    // Gym Mode starts on DOSR's split for their days, unless they already have a plan they shaped.
    // Signed out with no days, a plan an earlier run left here goes back to the starter.
    const mine = runPlan.current;
    if (fresh) {
      setGymPlan((p) => (keepsRunPlan ? p : trainingDays.length ? planFromAnswers(trainingDays, null, [], undefined, chosenSplit) : defaultPlan()));
      // The run goes on with these days, so a workout still open on the old ones shapes the new plan.
      setRun((r) => (r ? { ...r, days: trainingDays.join() } : r));
    } else if (mine) setGymPlan((p) => (canReseed(p) ? carriedPlan(mine) : p));
    else if (trainingDays.length) setGymPlan((p) => (canReseed(p) ? planFromAnswers(trainingDays, null, [], profile.level?.lift, chosenSplit) : p));
    // Their food targets, from the plan (replaces the 9-screen builder in onboarding, 12-05). Written
    // as the builder's savePlan does (plan + the synced goals), minus the "builder done" flag, so
    // Food still offers "Fine-tune your meals". Targets they already have are left alone.
    setKeptAtSave(!!(foodPlan && planTargets) && !fresh && hadTargets);
    if (foodPlan && planTargets && (fresh || !hadTargets)) {
      updatePersistentValue<NutritionPlan>(scopedKey(NUTRITION_PLAN_KEY, localId), (p) => (fresh || !p.usuals ? foodPlan : { ...foodPlan, usuals: p.usuals }), NUTRITION_DEFAULT_PLAN);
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
    // picked; none = "No schedule set" until Home's button or Stacks sets it.
    // E7 (12-20): a Stack 1 left empty (its last compound removed) isn't theirs to keep: it takes the
    // picks, so they're never dropped without a word. One with compounds is still never touched.
    if (stack.length && (fresh || !protocols.some(hasStack1Items))) {
      // The one exception: the dose they logged on Your plan is theirs, so it fills its blank.
      const items = stack.map((compound) => ({ compound, dose: firstDose.current?.compound === compound ? firstDose.current.dose : '', freq: freqs[compound] ?? '' }));
      const empty = fresh ? undefined : protocols.find((p) => p.name === 'Stack 1');
      // Refilled, it starts as a new one would ("Ongoing", no length, cycle or goal left from before).
      if (holdStack) updatePersistentValue<HeldStack | null>(scopedKey(HELD_STACK_KEY, localId), () => ({ id: Date.now(), name: 'Stack 1', items, startDate: new Date().toISOString(), joined }) as HeldStack, null);
      else if (empty) updateProtocol(empty.id, { items, startDate: new Date().toISOString(), weeks: undefined, cycleOnWeeks: undefined, cycleOffWeeks: undefined, goal: undefined });
      else addProtocol({ name: 'Stack 1', items, startDate: new Date().toISOString() });
      stack.forEach((c) => {
        if (freqs[c]) track('schedule_set', { source: 'onboarding', freq: freqId(freqs[c]) });
      });
    }
  }, [name, bodyDemo, trainingDays, direction, goalWeightKg, bandKg, focus, chosenSplit, profile.level?.lift, keepsRunPlan,
    stack, freqs, protocols, customCompounds, nickname, foodPlan, planTargets, hadTargets, localId, unitSystem, setNickname, setUserName,
    setDemographics, setProfile, addCustomCompound, addProtocol, updateProtocol, setProtocols, setCustomCompounds, setGymPlan, setRun, setNutritionGoals, setWaterPlan]);

  // ── Moving on ──────────────────────────────────────────────────────────────
  // A tap in the first moment after a step change is the second half of a double tap (C4 #11).
  const movedAt = useRef(0);
  const tooSoon = () => Date.now() - movedAt.current < 350;
  // The picked card holds for a beat (fast), the screen lifts away (fast), then the next screen's
  // rows rise in (RISE, staggered). One move at a time. Reduce Motion: a cross-fade.
  const moving = useRef(false);
  // Answer taps wait too: a tap during a move, or the second half of a double tap, never changes an
  // answer behind the screen that's leaving (or answers the next one).
  const busy = () => moving.current || tooSoon();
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
  // The height screen's new question lands under its rulers: bring it up once they stop dragging (D15).
  const askGoal = step === 'agehgt' && noCut && !safeGoal;
  useEffect(() => {
    if (!askGoal) return;
    const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: !reduced }), 600);
    return () => clearTimeout(t);
  }, [askGoal, height, reduced]);
  // The screen whose answers were measured to fit; '' = none. Keyed so a screen's old measurement
  // never lets the panda in on the next screen before that one is measured.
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
  const goTo = (s: Step, hold = false) => move(() => setStep(s), hold);
  const back = () => {
    // Back out of Skip's run: the questions are theirs again.
    if (skipping) setSkipping(false);
    goTo(prevOf(step));
  };

  // ── Skip (C95): honest, and never past sex ─────────────────────────────────
  // Fills what's still empty with a default they can see ("default" on Building your plan and Your plan),
  // then asks the one answer the calorie math can't guess: male or female (C105).
  const skipToPlan = () => {
    if (busy()) return;
    haptic('soft');
    track('onboarding_step_answered', { step, skipped: true });
    const dflt: Defaulted = { ...defaulted };
    if (!picked) {
      setDirection('maintain');
      dflt.goal = true;
    }
    if (!dayType) {
      setDayType('light');
      dflt.day = true;
    }
    if (!daysPick) {
      setDaysPick('none');
      dflt.days = true;
    }
    if (doseAnswer === null) setDoseAnswer('no');
    setDefaulted(dflt);
    setSkipping(true);
    goTo(sex ? 'building' : 'sex');
  };

  // Reaching Your plan saves it, once (signed out, into the signed-out bucket). The save onto an
  // account is the claim effect's, after that account's data has loaded.
  // Already on an account whose stacks haven't arrived (D10): everything else is saved now and the stack goes
  // in when they do, so an older account never gets a second Stack 1.
  const inSession = !(signedIn && !session); // the session is a moment behind the id
  const stacksHere = stacksReady && inSession;
  useEffect(() => {
    if (step === 'done' && savedFor.current === null && dataHydrated && draftHydrated) save(!!localId && !stacksHere);
  }, [step, save, dataHydrated, draftHydrated, stacksHere, localId]);

  // Back on onboarding signed out (sign-in's "Create one" returns to this same screen): the
  // intro's link stopped draft writes, so they start again.
  useFocusEffect(
    useCallback(() => {
      if (!localId && step !== 'done') finished.current = false;
    }, [localId, step]),
  );

  // Android back walks to the previous question instead of leaving the app (C4 #10), like the
  // food builder. The intro falls through to the system (nothing before it); the last screen stays put.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (step === 'intro') return false;
        if (step !== 'done') back();
        return true;
      });
      return () => sub.remove();
      // back only reads step and the list
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [step, list, skipping]),
  );

  // A signup still waiting on its email confirmation goes to /verify-email first (see the gate in _layout).
  const leave = (exit: 'first_step' | 'home') => {
    track('onboarding_exit', { to: exit, skipped: skipping });
    setOnboarded(true);
    setDraft(null);
    setRun(null);
    if (!session && pendingEmail) {
      setPendingFirstStep('');
      router.replace('/verify-email');
      return;
    }
    // Home: their Hand is dealt with the lead card marked LOG THIS, and the tour points at it (the
    // guided first log). goTab, never replace: it lands on the one copy of the tabs that may already be under us.
    goTab('/');
  };

  // ── After Your plan: the Pro sheet, then Save your plan (C91 / C92) ────────
  // An account = a session, or an email sign-up waiting on its link (lib/localUserId).
  const hasAccount = !!localId;
  const [saveOpen, setSaveOpen] = useState(false);
  const [claiming, setClaiming] = useState(false);
  // 'pro': the Pro sheet is up (or about to be); 'account': Save your plan is up; '' = still on Your plan.
  const [after, setAfter] = useState<'' | 'pro' | 'account'>('');
  const sawPaywall = useRef(false);
  const dealLeft = useRef(false); // a double tap on the way out leaves once
  const exitDeal = () => {
    if (dealLeft.current) return;
    dealLeft.current = true;
    leave('first_step');
  };
  const askAccount = () => {
    setAfter('account');
    setSaveOpen(true);
    track('save_plan_shown', { from: 'first_step' });
  };
  // Your plan's button: the Pro sheet once (soft: "Start on free" closes it), then the account ask.
  const onPlanDone = () => {
    haptic('light');
    setAfter('pro');
    sawPaywall.current = false;
    // After a first log on Your plan, their one sheet is the after-log one ("Keep all of it"): opened
    // already by its moment, or now if it's still waiting. Never the after-plan sheet as well.
    const opened = firstLog === 'done'
      ? proOffer.firstLogSince > 0 && proOffer.offer(0, 'after_first_log')
      : proOffer.openAfterPlan();
    if (!opened) next();
    function next() {
      if (!hasAccount) askAccount();
      else exitDeal();
    }
  };
  // The Pro sheet closed (bought, or Start on free): on to Save your plan. Already Pro, in a free week or
  // shown before: presentPaywall opens nothing, so after a beat they move on anyway.
  useEffect(() => {
    if (after !== 'pro') return;
    if (paywallVisible) {
      sawPaywall.current = true;
      return;
    }
    const t = setTimeout(() => {
      if (!hasAccount) askAccount();
      else exitDeal();
    }, sawPaywall.current ? MOTION.duration.base : 600);
    return () => clearTimeout(t);
    // askAccount / exitDeal change identity every render; the inputs that matter are listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [after, paywallVisible, hasAccount]);
  // The account landed: wait for its own data (and its profile pull) to load, then put the plan
  // on it and forget the signed-out copy. Runs once per account (savedFor). On a bad connection the wait ends
  // after a few seconds (D10): they carry on, and only the stack waits for the account's own.
  const landed = accountDataReady && inSession && !(session && !profileReady);
  const [waitedOut, setWaitedOut] = useState(false);
  useEffect(() => {
    if (!claiming || !localId || landed) return;
    const t = setTimeout(() => setWaitedOut(true), ACCOUNT_WAIT_MS);
    return () => {
      clearTimeout(t);
      setWaitedOut(false);
    };
  }, [claiming, localId, landed]);
  useEffect(() => {
    if (!claiming || !localId || savedFor.current === localId) return;
    if (!dataHydrated || !draftHydrated || !(landed || waitedOut)) return;
    // An account that already finished onboarding wins (his 12-06 call): its data stays as it is,
    // the answers from this run are dropped, and they land on Home. Older accounts may lack the
    // server flag, so any body or stack already on the account counts too. (Not the phone's own
    // onboarded flag: on an upgraded phone it can carry over to a brand-new account.)
    const existing = session?.user?.user_metadata?.onboarded === true || !!demographics || protocols.length > 0;
    // A log made signed out on Your plan (this run, also before a relaunch) joins whichever account
    // this is, new or existing. Decided from the stored run mark, so it survives an app kill; no mark =
    // no-op, and older signed-out history on the phone is never carried (C134).
    if (carriedFor.current !== localId) {
      carriedFor.current = localId;
      void carrySignedOutLogs(localId);
    }
    if (existing) {
      savedFor.current = localId;
      forgetSignedOutPlan();
      setDraft(null);
      setSaveOpen(false);
      track('onboarding_exit', { to: 'account', skipped: skipping });
      enterApp();
      return;
    }
    // Their answers are strings in the units they picked; the account starts on its own default.
    if (unitsAtSave.current && unitSystem !== unitsAtSave.current) {
      setUnitSystem(unitsAtSave.current);
      return;
    }
    save(!stacksHere);
    forgetSignedOutPlan();
    setSaveOpen(false);
    setClaiming(false);
    exitDeal();
    // exitDeal changes identity every render; the inputs that matter are listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claiming, localId, dataHydrated, draftHydrated, landed, waitedOut, stacksHere, session, demographics, protocols.length, unitSystem, save]);

  // ── The last screen: the shutter finale, then their hand (Your plan) ───────
  const [finale, setFinale] = useState(false);
  useEffect(() => {
    if (step === 'done' && !reduced) setFinale(true);
  }, [step, reduced]);
  const endFinale = useCallback(() => setFinale(false), []);

  const lead: Pillar[] = focus.length ? focus : ['lift'];
  // The lead card (and the button's colour), START HERE: compounds → Dose, lose fat → Food, else
  // Lift (focusOf orders them that way). <TheDeal> below holds the data hooks, so the questions never run them.
  const partColor = handColors(accentKey);
  // No lift days picked is no reason to lead with something else: the starter day is ready (12-26).
  // Once it's logged, the card they logged, also if a changed answer now leads with another.
  const firstKey: HandKey = run?.done ? run.card : firstKeyOf(lead);

  // ── Shared bits ────────────────────────────────────────────────────────────
  // Regular Geist on the type ladder, sentence case, no small mono labels (his 12-17 call: they read "ancient").
  const em = (t: string) => <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.em }}>{t}</Text>;
  const title = (children: React.ReactNode) => <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.title, { color: colors.white }]}>{children}</Text>;
  const sub = (t: string) => <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.sub, { color: colors.mutedHi }]}>{t}</Text>;
  // Where a question's grey sub-line was cut (D8, L1-E: the filling cards say it now): the same gap, no words.
  const gap = () => <View style={s.subGap} />;
  const label = (t: string) => <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.label, { color: colors.text }]}>{t}</Text>;
  const note = (t: string, warn = false) => <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.note, { color: warn ? colors.amber : colors.mutedHi }]}>{t}</Text>;
  const wRange = RANGE[metric ? 'kg' : 'lb'];
  const unit = metric ? 'kg' : 'lb';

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
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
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
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      // ~40pt tall: the slop takes the touch target to 44.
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
  // A big answer card with a check: one main answer per screen, so it gets room (D4: more space, bigger type).
  const option = (t: string, subText: string, on: boolean, onPress: () => void) => (
    <Pressable
      key={t}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      style={[s.opt, { backgroundColor: on ? colors.emDim : colors.card, borderColor: on ? colors.em : colors.border }]}
    >
      <View style={{ flex: 1, minWidth: 0, gap: SPACE.xs }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.optTitle, { color: on ? colors.em : colors.white }]}>{t}</Text>
        {subText ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.optSub, { color: colors.mutedHi }]}>{subText}</Text> : null}
      </View>
      {check(on)}
    </Pressable>
  );
  // ft · lb ⇄ cm · kg. A number they set keeps its value in the other unit; an untouched ruler stays the average.
  const flipUnits = () => {
    haptic('tick');
    setUnitSystem(metric ? 'imperial' : 'metric');
    if (height && heightCm !== null) setHeight(metric ? feet(Math.round(heightCm / 2.54)) : String(heightCm));
    // To kg keeps one decimal (180 lb → 81.6 kg → 180 lb); to lb rounds to whole pounds.
    const flipW = (v: number) => String(metric ? Math.round(v * 2.20462) : Math.round((v / 2.20462) * 10) / 10);
    if (weight && +weight) setWeight(flipW(+weight));
    setGoalWeight((g) => (+g ? flipW(+g) : g));
  };
  const unitToggle = () => (
    <Pressable onPress={flipUnits} hitSlop={12} accessibilityRole="button" accessibilityLabel={metric ? 'Switch to feet and pounds' : 'Switch to centimetres and kilograms'} style={{ minHeight: 44, justifyContent: 'center' }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.link, { color: colors.em }]}>{metric ? 'Use ft and lb' : 'Use cm and kg'}</Text>
    </Pressable>
  );

  // ── Your plan so far (D4): the Hand's four cards above each question ──
  // C197 (his pick 12-20): Home's own cards, at Home's size. Each turns face up with Home's flip the
  // moment its answer is in, and lands on the finished look with the answer on it; when the last one
  // lands, all four shine. "Not right now" on dosing leaves the Ace face down.
  function soFar() {
    const has = (q: Step) => order(step) > order(q) || (q === step && ready);
    const waterUnits = metric ? 'ml' : 'oz';
    // An Off card (no dosing) has nothing to finish, so it doesn't hold back the four-card shine.
    const card = (key: HandKey, label: string, face: string | null, off = false): HandPart => ({
      key, label, n: face ? 1 : 0, goal: off ? 0 : 1, done: !!face, pips: 1, filled: face ? 1 : 0, onTap: noop, onHold: noop, ...(face ? { face } : {}),
    });
    const parts: HandPart[] = [
      card('dose', 'Dose', doseAnswer === 'no' && !keptStackShows ? null : doses || (doseAnswer === 'no' && keptStackShows) ? (shownStack.length ? (shownStack.length > 1 ? `${shownStack.length} picked` : shownStack[0]) : 'Yes') : null, doseAnswer === 'no' && !keptStackShows),
      card('lift', 'Lift', daysPick && (daysPick !== 'pick' || days.length > 0 || has('week')) ? ((liftKept ? shownLiftDays : days.length) ? `${liftKept ? shownLiftDays : days.length} days` : 'None yet') : null),
      card('food', 'Food', shownTargets && order(step) > order('sex') ? `${shownTargets.cal.toLocaleString()} kcal` : direction ? GOAL_NAME[direction] : null),
      card('water', 'Water', waterManual || (weight && weightKg) ? fmtWater(waterManual ? (water.plan.restOz ?? water.plan.manualOz) : autoGoal(weightKg, false).base, waterUnits) : null),
    ];
    return (
      <View style={s.soFar} accessible accessibilityLabel={`Your plan so far: ${parts.map((p) => `${p.label} ${p.face ?? (p.key === 'dose' && doseAnswer === 'no' && !keptStackShows ? 'off' : 'not set')}`).join(', ')}`}>
        <TodayHand parts={parts} day={0} intro />
      </View>
    );
  }

  // ── Screens ────────────────────────────────────────────────────────────────
  const screen = () => {
    switch (step) {
      case 'intro':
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
            {sub('About a minute of taps builds your plan: training, food and anything you dose.')}
          </>
        );
      case 'goal': {
        const helping = helpMode && !chosen;
        // 15+ lb over the average (men's row: sex comes later). Only on a weight they gave: never made up.
        const heavy = !!weight && (metric ? +weight * 2.20462 : +weight) >= AVG.male.lb + 15;
        return (
          <>
            {title('What are you going for?')}
            {gap()}
            <View style={s.dirs}>
              {DIRECTIONS.filter((d) => !low || !isCut(d.id)).map((d) => {
                const on = chosen === d.id;
                return (
                  <Pressable
                    key={d.id}
                    onPress={() => pickDirection(d.id)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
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
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.optSub, { color: colors.mutedHi }]}>One quick pick and we suggest a goal</Text>
              </Pressable>
            </View>
            {low && note(NO_CUT_LINE)}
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
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on }}
                        style={[s.dir, { backgroundColor: on ? colors.emDim : colors.card, borderColor: on ? colors.em : colors.border }]}
                      >
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.optTitle, { color: on ? colors.em : colors.white }]}>{w.l}</Text>
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.optSub, { color: colors.mutedHi }]}>{w.sub}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                {want && (
                  <Animated.View entering={reduced ? undefined : RISE}>
                    {label('Built for you. Tap one')}
                    <View style={s.sgs}>
                      {suggestGoals(want, heavy, low).map(([id, why], i) => (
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
          </>
        );
      }
      case 'weight': {
        // Their weight now, then the goal's own target: goal weight for a cut or a bulk, Maintain's band.
        const showGw = direction === 'fat' || direction === 'muscle';
        // Against their own weight only: the average would make the difference up.
        const delta = +goalWeight && +weight ? +goalWeight - +weight : null;
        const bandText = band === null
          ? 'Optional'
          : `${Math.round(+weightV - (metric ? BAND_KG[band] : BAND_LB[band]))} to ${Math.round(+weightV + (metric ? BAND_KG[band] : BAND_LB[band]))} ${unit}`;
        return (
          <>
            {title(showGw ? <>Your weight, and where you&apos;ll {em('land')}</> : 'Your weight')}
            {gap()}
            <View style={s.rowBetween}>
              <View />
              {unitToggle()}
            </View>
            <Ruler
              label="Weight now" value={+weightV} min={wRange[0]} max={wRange[1]} touched={!!weight} tag="average" typeable
              big={weightV} unit={unit} onChange={(v) => setWeight(String(v))}
            />
            {showGw && !!weight && (
              // Shown once their weight is set, never on a made-up number. Starts at their weight.
              <Ruler
                label="Goal weight"
                value={+goalWeight || +weightV}
                min={wRange[0]}
                max={wRange[1]}
                touched={!!goalWeight}
                typeable
                tag="Optional"
                big={String(+goalWeight || +weightV)}
                unit={unit}
                trailing={delta !== null ? `${delta > 0 ? '+' : ''}${delta} ${unit}` : undefined}
                onChange={(v) => setGoalWeight(String(v))}
              />
            )}
            {direction === 'maintain' && !!weight && (
              <View style={[s.target, { backgroundColor: colors.card, borderColor: colors.borderHi }]}>
                <View style={s.rowBetween}>
                  {label('Stay within')}
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.label, { color: band === null ? colors.mutedHi : colors.em }]}>{bandText}</Text>
                </View>
                <View style={[s.chips, { marginBottom: 0 }]}>
                  {BAND_LB.map((b, i) => chip(metric ? `±${BAND_KG[i]} kg` : `±${b} lb`, band === i, () => {
                    haptic('tick');
                    setBand(band === i ? null : (i as 0 | 1 | 2));
                  }))}
                </View>
              </View>
            )}
            {!weight && note('Drag the ruler to your weight, or tap the number to type it.')}
            {!!weight && !!goalWeight && !goalSideOk &&
              note(direction === 'fat' ? "A lose-fat goal sits under your weight now. This one won't be used." : "A build-muscle goal sits above your weight now. This one won't be used.", true)}
          </>
        );
      }
      case 'fact': {
        const f = FACT[direction === 'muscle' ? 'muscle' : 'fat'];
        const r1 = (n: number) => String(Math.round(n * 10) / 10);
        return (
          <>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.kick, { color: colors.em }]}>Did you know</Text>
            {title(<>{f.title}{em(f.em)}.</>)}
            {sub(f.body)}
            <View style={[s.factBox, { backgroundColor: colors.card, borderColor: colors.borderHi }]}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.label, { color: colors.mutedHi, marginBottom: 0 }]}>
                For you, at {weightV} {unit}{weight ? '' : ' (average)'}
              </Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.factBig, { color: colors.ink }]}>
                {r1(+weightV * f.lo)} to {r1(+weightV * f.hi)} {unit} a week
              </Text>
            </View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.source, { color: colors.mutedHi }]}>Source: {f.source}</Text>
          </>
        );
      }
      case 'dose':
        return (
          <>
            <View style={s.qhead}>
              <PillarArt pillar="cmpd" on={doses} />
            </View>
            {title('Anything you dose?')}
            {gap()}
            <View style={{ gap: SPACE.md }}>
              {option('Not right now', '', doseAnswer === 'no', () => pickDose('no'))}
              {option('Yes', '', doses, () => pickDose('yes'))}
            </View>
          </>
        );
      case 'dose-pick': {
        const q = query.trim().toLowerCase();
        const hits = q ? LIBRARY.map((c) => c.name).filter((n) => n.toLowerCase().includes(q)).slice(0, 5) : POPULAR;
        const exact = !q || LIBRARY.some((c) => c.name.toLowerCase() === q) || stack.some((c) => c.toLowerCase() === q);
        return (
          <>
            {title('What are you running?')}
            {/* The privacy promise where people decide whether to trust us with it (research #6). */}
            <View style={s.privacy}>
              <Icon name="shield" size={16} color={colors.em} />
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.privacyText, { color: colors.mutedHi }]}>Private to you. Never sold.</Text>
            </View>
            <FocusBox style={[s.search, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Icon name="search" size={16} color={colors.mutedHi} />
              <AppTextInput
                value={query}
                onChangeText={ruled(TEXT_RULES.compound, setQuery)}
                maxLength={TEXT_RULES.compound.max}
                placeholder={`Search ${LIBRARY.length} compounds`}
                placeholderTextColor={colors.mutedHi}
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="done"
                onSubmitEditing={() => {
                  if (!exact) addOwn();
                }}
                style={[s.searchInput, { color: colors.ink }]}
              />
            </FocusBox>
            {hint ? note(hint, true) : null}
            {!q && label('Most logged')}
            <View style={{ gap: SPACE.sm }}>
              {[...hits, ...stack.filter((c) => !hits.includes(c))].map((c) => {
                const on = stack.includes(c);
                return (
                  <Pressable
                    key={c}
                    onPress={() => pickCompound(c)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    style={[s.res, { backgroundColor: colors.card, borderColor: on ? colors.em : colors.border }]}
                  >
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.resText, { color: on ? colors.em : colors.text }]} numberOfLines={1}>{c}</Text>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.resMeta, { color: on ? colors.em : colors.mutedHi }]}>{on ? 'Added' : 'Add'}</Text>
                  </Pressable>
                );
              })}
              {!exact && (
                <Pressable onPress={addOwn} accessibilityRole="button" style={[s.res, { borderColor: colors.em, borderStyle: 'dashed', backgroundColor: 'transparent' }]}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.resText, { color: colors.em }]} numberOfLines={1}>
                    Add “{query.trim()}”
                  </Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.resMeta, { color: colors.mutedHi }]}>Your own</Text>
                </Pressable>
              )}
            </View>
            {note(stack.length ? `${stack.length} in Stack 1. You can add more later too.` : 'Nothing yet? Continue, and add them later from Library.')}
          </>
        );
      }
      case 'dose-often':
        return (
          <>
            {title('How often do you take them?')}
            {gap()}
            <View style={[s.stack, { borderColor: colors.borderHi }]}>
              {stack.map((c, i) => (
                <Animated.View
                  key={c}
                  entering={reduced ? undefined : FadeIn.duration(MOTION.duration.fast)}
                  style={[s.stackRow, { borderTopColor: colors.border, borderTopWidth: i ? 1 : 0 }]}
                >
                  <View style={s.rowBetween}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.resText, { color: colors.ink, fontFamily: fonts.bold, flex: 1 }]} numberOfLines={1}>
                      {c}
                    </Text>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.resMeta, { color: freqs[c] ? colors.mutedHi : colors.amber }]}>
                      {freqs[c] ? 'Set' : 'Or later'}
                    </Text>
                  </View>
                  <HowOftenRow scroll height={40} value={freqs[c] ?? ''} onPick={(f) => pickFreq(c, f)} />
                </Animated.View>
              ))}
            </View>
          </>
        );
      case 'week':
        return (
          <>
            {title('Your week')}
            {gap()}
            {label('Days you lift')}
            <View style={s.chips}>
              {DAY_PRESETS.map((d) => chip(d.l, daysPick === d.id, () => pickPreset(d.id)))}
            </View>
            {daysPick === 'pick' ? (
              <View>
                <View style={s.days}>
                  {DAY_LETTERS.map((d, i) => {
                    const on = days.includes(i);
                    return (
                      <Pressable
                        key={DAY_NAMES[i]}
                        onPress={() => pickDay(i)}
                        accessibilityRole="checkbox"
                        accessibilityLabel={DAY_NAMES[i]}
                        accessibilityState={{ checked: on }}
                        style={[s.day, { backgroundColor: on ? colors.em : colors.card, borderColor: on ? colors.em : colors.border }]}
                      >
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.dayText, { color: on ? onAccent : colors.mutedHi }]}>{d}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.quip, { color: colors.em }]}>{quip || 'Tap the days you train.'}</Text>
              </View>
            ) : daysPick ? (
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.quip, { color: colors.em }]}>{PRESET_SUB[daysPick]}{quip ? ` ${quip}` : ''}</Text>
            ) : (
              <View style={{ height: SPACE.md }} />
            )}
            {label('Outside the gym')}
            {seg(DAY_TYPES, dayType, pickDayType)}
            {dayType ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.quip, { color: colors.em }]}>{ACTIVITY_LINE[activityOf(dayType, trainingDays.length)]}</Text> : null}
          </>
        );
      case 'sex':
        return (
          <>
            {title('Male or female?')}
            {/* C105: required, and says why in one line. Never set for them. */}
            {sub('Sets your calorie math and your 3D body. Private to you.')}
            <View style={{ gap: SPACE.md }}>
              {option('Male', '', sex === 'male', () => {
                if (busy()) return;
                haptic('tick');
                setSex('male');
              })}
              {option('Female', '', sex === 'female', () => {
                if (busy()) return;
                haptic('tick');
                setSex('female');
              })}
            </View>
            {skipping && note('The one answer we can’t guess.')}
          </>
        );
      case 'agehgt': {
        const inches = inchesOf(heightV) ?? avg.in;
        const hRange = RANGE[metric ? 'cm' : 'in'];
        return (
          <>
            {title('Your age and height')}
            {gap()}
            <View style={s.rowBetween}>
              <View />
              {unitToggle()}
            </View>
            <View style={s.rulers}>
              <Ruler
                label="Age" value={+ageV} min={RANGE.age[0]} max={RANGE.age[1]} touched={!!age} tag="average" typeable
                big={ageV} unit="yrs" onChange={(v) => setAge(String(v))}
              />
              <Ruler
                label="Height" value={metric ? +heightV : inches} min={hRange[0]} max={hRange[1]} touched={!!height} tag="average"
                // Typing feet and inches as one number is a puzzle: type it in cm only.
                typeable={metric}
                big={metric ? heightV : `${feet(inches)}"`} unit={metric ? 'cm' : undefined}
                onChange={(v) => setHeight(metric ? String(v) : feet(v))}
              />
            </View>
            {hint || bodyRange || !age || !height ? note(hint || bodyRange || 'Drag each ruler to your number.', !!(hint || bodyRange)) : null}
            {noCut && (
              <View style={{ gap: SPACE.md }}>
                {note(NO_CUT_LINE)}
                {DIRECTIONS.filter((d) => !isCut(d.id)).map((d) => option(d.l, d.sub, safeGoal === d.id, () => {
                  if (busy()) return;
                  haptic('tick');
                  setSafeGoal(d.id);
                }))}
              </View>
            )}
          </>
        );
      }
      case 'name':
        return (
          <>
            {title('What should Kuma call you?')}
            {gap()}
            <NamePop name={name} reduced={reduced} />
            <AppTextInput
              value={name}
              onChangeText={ruled(TEXT_RULES.name, setName)}
              maxLength={TEXT_RULES.name.max}
              placeholder="Your first name"
              placeholderTextColor={colors.mutedHi}
              autoComplete="given-name"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={() => ready && onCta()}
              accessibilityLabel="Your first name"
              style={[s.field, { backgroundColor: colors.card, borderColor: name ? colors.em : colors.border, color: colors.ink }]}
            />
            {hint ? note(hint, true) : null}
          </>
        );
      case 'building': {
        const ty = DAY_TYPES.find((d) => d.id === dayType)?.l.toLowerCase();
        const inches = inchesOf(heightV) ?? avg.in;
        const lines: [string, string][] = [
          ['Goal', `${keptGoalName ? GOAL_NAME[keptGoalName] : direction ? GOAL_NAME[direction] : 'Maintain'}${goalWeightKg ? ` · ${+weightV} to ${keptGoalShown ?? +goalWeight} ${unit}` : ` · ${+weightV} ${unit}`}`],
          ['Week', `${shownLiftDays ? `${shownLiftDays} lift days` : 'No lift days yet'}${ty ? ` · ${ty}` : ''}`],
          ['Body', `${sex === 'female' ? 'Female' : 'Male'} · ${ageV} · ${metric ? `${heightV} cm` : `${feet(inches)}"`}`],
          ...((doses || stack1) && shownStack.length ? ([['Stack', shownStack.length > 1 ? `${shownStack[0]} + ${shownStack.length - 1} more` : shownStack[0]]] as [string, string][]) : []),
          ...(shownTargets ? ([['Day', `${shownTargets.cal.toLocaleString()} cal · ${shownTargets.p} g protein`]] as [string, string][]) : []),
        ];
        return (
          <>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.kick, { color: colors.em }]}>From your answers</Text>
            {title(<>Building {em('your plan')}{name.trim() ? `, ${name.trim()}` : ''}</>)}
            <View style={[s.stack, { borderColor: colors.borderHi }]}>
              {lines.map(([k, v], i) => (
                <Reveal key={k} delay={reduced ? 0 : 150 + i * 220}>
                  <View style={[s.buildRow, { borderTopColor: colors.border, borderTopWidth: i ? 1 : 0 }]}>
                    <Icon name="check" size={16} color={colors.em} strokeWidth={2.4} />
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.buildKey, { color: colors.mutedHi }]}>{k}</Text>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.buildVal, { color: colors.ink }]} numberOfLines={2}>{v}</Text>
                  </View>
                </Reveal>
              ))}
            </View>
            {(defaulted.goal || defaulted.day || defaulted.days) && note('Some answers use defaults. Change them in Goals and Gym Mode.')}
            {noCut && !safeGoal && note(NO_CUT_LINE)}
            {/* D8 (L1-A): the mark fills one pour per row, on the rows' own timing, and its dot lights at full. */}
            <View style={s.fillMark}>
              <ShutterFill size={150} rows={lines.length} start={210} every={220} />
            </View>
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
    // Only the new plan's pace has a date: targets they kept run at their own pace, so no date is promised.
    const until = !keepsOwn && planTargets?.projected ? shortDate(parseLocalDate(planTargets.projected)) : null;
    const bandW = direction === 'maintain' && band !== null ? (metric ? BAND_KG[band] : BAND_LB[band]) : null;
    const promise: PlanPromise | null = !direction || !bodyDemo || !+weightV
      ? null
      : direction === 'fat' || direction === 'muscle'
        ? goalWeightKg && !keptGoalDiffers && !keptPhaseOff && (until || keepsOwn) ? { lead: '', bold: `${+weightV} → ${+goalWeight} ${unit}`, tail: until ? ` by ${until}` : '' } : null
        : bandW !== null
          ? { lead: 'Stay within ', bold: `${Math.round(+weightV - bandW)} to ${Math.round(+weightV + bandW)} ${unit}`, tail: ', stronger each week' }
          : {
              lead: 'Hold about ',
              bold: `${+weightV} ${unit}`,
              tail: direction === 'both' ? ' while fat drops' : ', stronger each week',
            };
    return (
      <>
        <Reveal delay={base && base - 150}>
          {title(name.trim() ? <>{name.trim()}, here&apos;s {em('your plan')}</> : <>Here&apos;s {em('your plan')}</>)}
        </Reveal>
        <TheDeal
          onPlayRect={(part, rect) => setPlayed({ part, rect })}
          base={base} focus={focus} stack={shownStack} liftDays={shownLiftDays} firstKey={firstKey} weightKg={bodyDemo ? weightKg : null} avgWeight={!weight}
          direction={direction} planTargets={planTargets} metric={metric} promise={promise} avgBody={!!bodyDemo && avgBody}
          defaulted={defaulted} logged={firstLog === 'done' ? firstKey : null}
        />
      </>
    );
  }

  // ── Frame ──────────────────────────────────────────────────────────────────
  const screenKey = step;
  const kuma = onboardingLine({ step, name, direction: step === 'goal' ? chosen : direction, days: trainingDays.length, doses, sex });
  // The new screen mounts under the lifted-away one's fade: bring it back before it's drawn.
  useLayoutEffect(() => {
    away.value = 0;
  }, [screenKey, away]);
  // Rows rise in one after another as a screen arrives (the stagger only right after it lands, so a
  // row revealed later, like the goal weight, rises in at once).
  function rise(el: React.ReactNode) {
    if (!React.isValidElement(el)) return el;
    const kids = (el.props as { children?: React.ReactNode }).children;
    const rows = Array.isArray(kids) ? kids : [kids];
    const fresh = Date.now() - movedAt.current < MOTION.duration.base;
    return rows.map((k, i) =>
      k ? (
        <Animated.View key={`${screenKey}:${i}`} entering={fresh ? riseAt(Math.min(i, MOTION.staggerCap) * MOTION.stagger) : RISE}>
          {k}
        </Animated.View>
      ) : null,
    );
  }

  const gymLive = useGymLive();
  const gymBusy = useGymBusy();
  const ctaLabel =
    step === 'intro' ? 'Build my plan'
      : step === 'name' ? 'Build my plan'
        : step === 'building' ? 'See my plan'
            : step === 'done' && gymLive ? 'Back to your workout'
            : step === 'done' && firstLog !== 'done' ? (firstKey === 'lift' ? `Open your ${gymPlan.split === 'custom' ? dayName(gymPlan, nextDay(gymPlan) ?? 'full') : dayName(gymPlan, nextDay(gymPlan) ?? 'full').toLowerCase()} day` : FIRST_CTA[firstKey])
            : 'Continue';
  // An email sign-up waiting on its link has no account to buy on yet: its Pro sheet waits for its
  // first Home with a session (app/_layout.tsx), as before, even after a first log here.
  const verifying = !session && !!pendingEmail;
  function onCtaPlan() {
    if (verifying) {
      proOffer.deferUntilVerified();
      return exitDeal();
    }
    return onPlanDone();
  }
  // Anything logged since the card first opened (cardio too), so closing it empty isn't a log. The sheets
  // call onClose from their own closures: the latest answer is read from a ref, a beat later.
  const loggedNow = !!run && loggedAfter(run.at, { doses: doseLogs, foods: foodLogs, lifts: liftSessions, water: water.entries, waterHistory: {} });
  const latestLogged = useRef(false);
  latestLogged.current = loggedNow;
  // A second tap while the signed-out mark is being taken opens nothing twice.
  const opening = useRef(false);
  const openFirstLog = () => {
    if (opening.current) return;
    opening.current = true;
    haptic('light');
    const days = trainingDays.join();
    setRun(run && !run.done && run.days === days ? { ...run, card: firstKey } : { at: Date.now(), days, card: firstKey });
    // The Pro sheet waits for this log ("Keep all of it", lib/useOnboardingPaywall after_first_log):
    // the dose, meal and workout moments open it at their own beat; water opens it below.
    if (verifying) paywallBudget.spend();
    else proOffer.deferUntilFirstLog();
    setLogSource('onboarding');
    track('onboarding_first_log_opened', { card: firstKey });
    // Signed out: note what the bucket already holds, so the claim carries only this run's log (C134).
    // It grows out of the card they're told to start with, as every log on Home does.
    const show = () => fromCard(firstKey, () => { opening.current = false; setFirstLog('open'); });
    if (localId) show();
    else void markSignedOutRun().then(show, show);
  };
  const settleFirstLog = (logged?: boolean) => {
    setLogSource(null);
    const did = logged || latestLogged.current;
    const card = run?.card ?? firstKey;
    if (did) {
      track('onboarding_first_log', { card });
      setRun((r) => (r ? { ...r, done: true } : r));
      // Water has no moment of its own: its sheet opens as the pour settles.
      if (card === 'water' && proOffer.firstLogSince > 0) proOffer.offer(MOTION.duration.base, 'after_first_log');
    }
    setFirstLog((f) => (did ? 'done' : f === 'open' ? '' : f));
  };
  const closeFirstLog = (logged?: boolean) => quadClose(() => {
    setTimeout(() => {
      // Start opened Gym Mode over the plan: its sets are counted when the workout is over.
      if (gymState().workout) setFirstLog('');
      else settleFirstLog(logged);
    }, 60);
  });
  // A workout started here is over (its summary closed too), or they're back after an app kill: the first
  // log counts if it went in, once.
  const settleRef = useRef(settleFirstLog);
  settleRef.current = settleFirstLog;
  const counted = !!run?.done;
  const inRun = !!run && !run.done;
  useEffect(() => {
    if (step !== 'done' || firstLog !== '' || gymBusy) return;
    if (counted) setFirstLog('done');
    else if (loggedNow) settleRef.current();
  }, [step, firstLog, gymBusy, counted, loggedNow]);
  // Its sets are onboarding's log, also after a relaunch.
  useEffect(() => {
    if (!inRun || !gymBusy) return;
    setLogSource('onboarding');
    return () => setLogSource(null);
  }, [inRun, gymBusy]);
  // The card they start with, where it sits on Your plan.
  const [played, setPlayed] = useState<{ part: HandPart; rect: CardRect } | null>(null);
  const playedCard = played?.part.key === firstKey ? <PlayedCard part={played.part} rect={played.rect} still /> : undefined;
  // Log Dose's save, as Home's (app/(tabs)/index.tsx handleDoseSaved): the dose, Stack 1's blank filled
  // with what they logged, the first-dose ring, then the Pro sheet at its beat. The amount is theirs.
  const saveFirstDose = (dose: Dose & { siteId?: string }) => {
    recordDose(dose);
    const logged = `${dose.amount ?? ''}${dose.unit ?? ''}`.trim();
    if (logged && dose.amount) {
      firstDose.current = { compound: dose.peptide, dose: logged };
      (protocols || []).forEach((p) => {
        if (!p.items.some((it) => it.compound === dose.peptide && !it.dose)) return;
        updateProtocol(p.id, { items: p.items.map((it) => (it.compound === dose.peptide && !it.dose ? { ...it, dose: logged } : it)) });
      });
    }
    if (!verifying) showFirstDosePaywall();
    const line = [logged, dose.peptide].filter(Boolean).join(' · ');
    celebrate({ level: 'ring', title: 'First dose logged', body: line || 'Streak alive for today' });
    closeFirstLog(true);
  };
  function onCta() {
    if (!ready || tooSoon()) return;
    if (step === 'done') {
      if (gymLive) return openGym();
      if (firstLog !== 'done') return openFirstLog();
      return onCtaPlan();
    }
    track('onboarding_step_answered', { step, skipped: false });
    // Skip's run: past sex, straight to Building your plan.
    goTo(skipping && step === 'sex' ? 'building' : nextOf(step));
  }
  // The screen's own skip, where there's an honest default (C95).
  const footSkip: { l: string; go: () => void } | null =
    step === 'agehgt'
      ? {
          l: 'Skip, use averages',
          go: () => {
            if (busy()) return;
            haptic('soft');
            track('onboarding_step_answered', { step, skipped: true });
            goTo(nextOf(step));
          },
        }
      : step === 'name'
        ? {
            l: 'Skip, Kuma calls you “you”',
            go: () => {
              if (busy()) return;
              haptic('soft');
              setName('');
              track('onboarding_step_answered', { step, skipped: true });
              goTo('building');
            },
          }
        : step === 'goal' || step === 'weight' || step === 'fact' || step === 'dose' || step === 'dose-pick' || step === 'dose-often' || step === 'week'
          ? { l: 'Skip, use defaults', go: skipToPlan }
          : step === 'done' && firstLog !== 'done' && !gymLive
            ? { l: 'Later', go: () => { if (!ready || tooSoon() || after !== '') return; track('onboarding_first_log_skipped', { card: firstKey }); onCtaPlan(); } }
            : null;
  // Your plan's button is their first log, in the lead card's colour.
  const doneColor = partColor[firstKey];
  const doneAccent = firstKey === 'dose';
  const chapter = CHAPTER_OF[step];
  const chrome = chapter !== undefined;
  const question = chrome && step !== 'building';

  return (
    // colors.bg paints Light (Backdrop draws nothing there). On Dark Premium the intro is one
    // of the big moments, so it gets Iris (the full mark as dark glass); every other step is Obsidian.
    // One Backdrop, outside the ScrollView, so it never scrolls or remounts per step.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop kind={step === 'intro' ? 'iris' : 'obsidian'} low />
    <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
      <ShutterWatermark lit={lit} step={at} visible={chrome} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        // The first log's card is over the plan: a screen reader stays on the card, as on Home.
        importantForAccessibility={firstLog === 'open' ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={firstLog === 'open'}
      >
        <View style={s.head}>
          <Pressable
            onPress={back}
            disabled={step === 'intro' || step === 'done'}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={{ minWidth: 56, minHeight: 44, justifyContent: 'center', opacity: step === 'intro' || step === 'done' ? 0 : 1 }}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.headText, { color: colors.mutedHi }]}>Back</Text>
          </Pressable>
          {chrome ? (
            // The four chapters: a bar each, the current one lit, its name under it.
            <View style={s.chapters} accessibilityLabel={`${CHAPTERS[chapter]}, part ${chapter + 1} of ${CHAPTERS.length}`}>
              {CHAPTERS.map((c, i) => (
                <View key={c} style={s.chapter}>
                  <View style={[s.chapterBar, { backgroundColor: i <= chapter ? colors.em : colors.borderHi }]} />
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[s.chapterText, { color: i === chapter ? colors.ink : colors.mutedHi, fontFamily: i === chapter ? fonts.semibold : fonts.regular }]}>{c}</Text>
                </View>
              ))}
            </View>
          ) : (
            // C215 (his pick A, 12-20): Your plan's mark at 2x, the same as store shot 2.
            <View style={s.prog}>{step !== 'intro' && <DosrLogo size={step === 'done' ? 60 : 30} accent={colors.em} />}</View>
          )}
          <View style={{ minWidth: 56 }} />
        </View>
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
          {question && soFar()}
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
          {/* The panda lives in the footer, so it rides on the footer's top edge: above Continue on
              every phone (home-bar inset included) and up with the keyboard (run-through 12-07).
              He steps off where answers run under him (the measured fit, and always on the compound
              picker, whose list sits where he stands). On Your plan it's a short visit (2.2 s). */}
          <KumaGuide key={step === 'done' ? 'visit' : 'guide'} {...kuma} fits={step === 'done' || (peekFits === screenKey && step !== 'dose-pick')} leaveAfter={step === 'done' ? 2200 : undefined} reduced={reduced} />
          {/* Not ready = grey (secondary), not a half-faded green that still reads as "go" (run-through 12-07). */}
          <Btn
            label={ctaLabel}
            lines={1}
            onPress={onCta}
            // A moment or the Pro sheet on its way after the first log: Continue waits for it.
            disabled={!ready || after !== '' || firstLog === 'open' || (step === 'done' && (paywallVisible || sheetComing))}
            size="xl"
            kind={!ready && step !== 'done' ? 'secondary' : step === 'done' && !doneAccent ? 'color' : 'primary'}
            color={step === 'done' && !doneAccent ? partFill(doneColor) : undefined}
            textColor={step === 'done' && !doneAccent ? onPartColor(partFill(doneColor)) : undefined}
          />
          {step === 'intro' && !hasAccount && (
            <Pressable
              onPress={() => {
                haptic('light');
                void firstOpen().then((first_open) => track('intro_sign_in_tapped', { first_open }));
                // A half-answered draft never waits for the next person on this phone, and never follows
                // them into the account they sign in to (the draft key moves with the account).
                finished.current = true;
                setDraft(null);
                setRun(null);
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
          {footSkip && (
            <Pressable onPress={footSkip.go} accessibilityRole="button" style={s.homeLink}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.homeLinkText, { color: colors.mutedHi }]}>{footSkip.l}</Text>
            </Pressable>
          )}
        </View>
      </KeyboardAvoidingView>
      {finale && <ShutterFinale onDone={endFinale} />}
      {/* The lead card's own sheet, over Your plan: Home's own loggers. */}
      {firstLog === 'open' && firstKey === 'dose' && (
        <LogModal
          prefill={stack[0] ? { compound: stack[0] } : null}
          customCompounds={customCompounds}
          protocols={protocols}
          onClose={() => closeFirstLog()}
          onSave={saveFirstDose}
          above={playedCard}
          inFlow
        />
      )}
      {firstLog === 'open' && firstKey === 'food' && <QuickLogSheet inFlow above={playedCard} onClose={() => closeFirstLog()} />}
      {firstLog === 'open' && firstKey === 'lift' && <GymStartSheet above={playedCard} oneLift={firstPlanLift(gymPlan) ?? undefined} onClose={() => closeFirstLog()} />}
      {firstLog === 'open' && firstKey === 'water' && <WaterLite above={playedCard} onClose={() => closeFirstLog()} pour={pour} />}
      {saveOpen && (
        <SavePlanSheet
          onClose={() => {
            if (claiming) return; // the account is landing: the claim closes it
            // The ✕ or the disclaimer link: back on Your plan, whose button asks again.
            setSaveOpen(false);
            setAfter('');
          }}
          // C92: "Not now" goes into the app; the plan stays on this phone and Home's account nudges ask later.
          // C92 / C110: "Not now" = an anonymous account (lib/anonAuth.ts); the claim below saves the plan onto it.
          onNotNow={async () => {
            if (claiming) return null;
            const r = await startAnonymous();
            if (!r.ok) return r.error;
            track('save_plan_skipped');
            setClaiming(true);
            return null;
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

function TheDeal({ base, focus, stack, liftDays, firstKey, weightKg, avgWeight, direction, planTargets, metric, promise, avgBody, defaulted, logged, onPlayRect }: {
  /** Where the card being opened sits, so its logger grows out of it. */
  onPlayRect: (part: HandPart, rect: CardRect) => void;
  /** The card they just logged on Your plan (E3): it fills, and NEXT UP moves on. */
  logged?: HandKey | null;
  base: number;
  focus: Pillar[];
  stack: string[];
  /** E6: the lift days the save really leaves (a default plan they never chose counts as none). */
  liftDays: number;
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
  /** What Skip filled in (C95): one quiet line under the cards says some answers are defaults. */
  defaulted: Defaulted;
}) {
  const { colors, accentKey } = useTheme();
  const { gymPlan } = useGymSetup();
  const gym = useGymToday();
  const { liftSessions } = useLiftSessions();
  const nutrition = useNutrition();
  const water = useWater();
  const [open, setOpen] = useState<HandKey | null>(null);
  const partColor = handColors(accentKey);
  const liftDay = nextDay(gymPlan);
  const liftDayLifts = liftDay ? liftsFor(gymPlan, liftDay) : [];
  const liftFirst = liftDayLifts.length ? LIFT_EXERCISES.find((e) => e.id === firstPlanLift(gymPlan)) : undefined;
  const lifts = focus.includes('lift');
  // The lift days the save leaves (onboarding works them out once, for Building and the K card too).
  const starter = isStarter(gymPlan);
  const days = liftDays;
  // Their food targets: the ones they already had, else the plan's (the numbers onboarding just saved).
  const food: DayTargets | null = nutrition.hasTargets ? nutrition.targets : planTargets;
  const units = water.plan.units;
  // An off weekday reads Rest with nothing to finish, as Home does, unless a lift is their first log.
  const liftRest = lifts && gym.rest && (firstKey !== 'lift' || logged === 'lift');
  const parts: HandPart[] = [
    { key: 'dose', label: 'Dose', n: 0, goal: 0, pips: 1, filled: 0, onTap: noop, onHold: noop },
    // Home's own count, so the two agree. No split picked = the starter day's lifts.
    { ...liftFace(gym, liftSessions ?? [], localDateStr(), { asks: lifts && (!!days || starter), rest: liftRest }), live: false /* START HERE sits where the LIVE tag would */, onTap: noop, onHold: noop },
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
      goal: units === 'ml' ? Math.round(toUnit(water.goalOz, 'ml') / 100) / 10 : Math.round(water.goalOz),
    },
  ];
  // The logged card counts its log, as Home's card does (the lift card's count is already its own).
  if (logged && logged !== 'lift') {
    const i = parts.findIndex((p) => p.key === logged);
    const p = parts[i];
    parts[i] = logged === 'water'
      ? { ...p, n: units === 'ml' ? Math.round(toUnit(water.totalOz, 'ml') / 100) / 10 : Math.round(water.totalOz), drop: water.goalOz ? water.totalOz / water.goalOz : 0 }
      : { ...p, n: 1, goal: Math.max(1, p.goal), filled: 1, ...(logged === 'dose' ? { done: true } : {}) };
  }
  const n0 = (n: number) => Math.round(n).toLocaleString();
  const autoWater = water.plan.goalMode !== 'manual' && weightKg !== null;
  const firstSet = liftFirst ? liftDayLifts.find((l) => l.exerciseId === liftFirst.id) : undefined;
  // C195 (his pick N, 12-20): one big number per card and the fewest words around it ("glance and done").
  // The why sheets hold the rest. Order is the Hand's, A K Q J.
  const [waterNum, ...waterUnit] = fmtWater(water.goalOz, units).split(' ');
  const tiles: Record<HandKey, [string, string]> = {
    dose: stack.length ? [String(stack.length), stack.length === 1 ? stack[0] : 'in your stack'] : ['—', 'No stack yet'],
    lift: lifts && days ? [String(days), 'lift days a week'] : starter ? [String(liftDayLifts.length), 'lifts · starter day'] : ['—', 'No lift days yet'],
    food: food ? [n0(food.cal), `kcal · ${n0(food.p)} g protein`] : ['—', 'Set on Food'],
    water: [waterNum, `${waterUnit.join(' ')} ${water.goalOz !== water.goalRest ? 'today, a lift day' : 'a day'}`],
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
    const pace = metric ? `${(wk / LB_PER_KG).toFixed(1)} kg` : `${wk.toFixed(1)} lb`;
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
      title: `Why ${fmtWater(water.goalOz, units)}`,
      rows: water.plan.goalMode === 'manual'
        ? [['Set by you', 'on Water']]
        : [['Starting goal', fmtWater(water.goalRest, units)], ['Lift days', `+${fmtWater(water.auto.bonus, units)}`]],
      total: water.plan.goalMode === 'manual'
        ? ['Your day', fmtWater(water.goalRest, units)]
        : ['On a lift day', fmtWater(water.goalTraining, units)],
      line: water.plan.goalMode === 'manual' ? 'The goal you set yourself.' : 'A starting goal. Add your weight and it scales to your size.',
      lesson: 'how-much-water',
    };
  }
  if (autoWater && weightKg !== null) {
    why.water = {
      title: `Why ${fmtWater(water.goalOz, units)}`,
      rows: [
        [avgWeight ? 'Average weight' : 'Your weight', metric ? `${weightKg} kg` : `${Math.round(weightKg * LB_PER_KG)} lb`],
        [water.auto.capped ? 'Daily max' : metric ? '33 ml per kg' : '½ oz per lb', fmtWater(water.goalRest, units)],
        ...(water.auto.bonus ? [['Lift days', `+${fmtWater(water.auto.bonus, units)}`] as [string, string]] : []),
      ],
      total: ['On a lift day', fmtWater(water.goalTraining, units)],
      line: water.goalTraining >= AUTO_MAX_OZ ? 'Scales with your size, up to a daily max.' : 'Scales with your size, plus what a session sweats out.',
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

  // What Home will say next: the first other card that has something to finish today.
  const nextKey = DEAL_ORDER.find((k) => k !== firstKey && (parts.find((p) => p.key === k)?.goal ?? 0) > 0) ?? 'water';
  const tileBody = (k: HandKey) => (
    <View style={[s.planTile, { backgroundColor: mixColor(colors.cardHi, partColor[k], 0.06) }]}>
      <View style={s.planHead}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.planRank, { color: partColor[k] }]}>{RANK[k]}</Text>
        <Pip k={k} size={12} filled color={partColor[k]} />
        <View style={{ flex: 1 }} />
        {why[k] && (
          <View style={s.why}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.whyText, { color: colors.mutedHi }]}>why</Text>
            <Chev color={colors.mutedHi} size={10} />
          </View>
        )}
      </View>
      {/* E18 (his words): the card's answer in its suit colour, as the Hand above wears it. */}
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[s.planBig, { color: partColor[k] }]}>{tiles[k][0]}</Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8} style={[s.planUnit, { color: colors.ink }]}>{tiles[k][1]}</Text>
    </View>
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
        <TodayHand parts={parts} day={0} lit={logged ? { key: nextKey, tag: 'NEXT UP', quietOthers: false } : { key: firstKey, tag: 'START HERE', quietOthers: false }} still onPlayRect={(k, rect) => { const part = parts.find((p) => p.key === k); if (part) onPlayRect(part, rect); }} />
      </Later>
      <View style={s.planGrid}>
        {HAND_ORDER.map((k, i) => {
          const label = `${tiles[k][0] === '—' ? '' : `${tiles[k][0]} `}${tiles[k][1]}`;
          return (
            <Reveal key={k} delay={base && base + 900 + i * 120} style={s.planCell}>
              {why[k] ? (
                <Pressable onPress={() => show(k)} accessibilityRole="button" accessibilityLabel={`${label}. Why this`}>
                  {tileBody(k)}
                </Pressable>
              ) : (
                <View accessible accessibilityLabel={label}>{tileBody(k)}</View>
              )}
            </Reveal>
          );
        })}
      </View>
      {/* C95 + L2 O2/O3: what Skip filled in is said once, quietly, not in brackets on each card. */}
      {(defaulted.goal || defaulted.day || defaulted.days || avgBody) && (
        <Reveal delay={base && base + 1500}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.planNote, { color: colors.mutedHi }]}>Some answers use defaults. Change them in Goals and Gym Mode.</Text>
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
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACE.xl, minHeight: 56, gap: SPACE.sm },
  headText: { fontSize: SIZE.md, fontFamily: fonts.medium },
  prog: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.sm },
  // The four chapters (D4): a bar each, the name under it. Regular Geist, no mono step count (his 12-17 call).
  chapters: { flex: 1, flexDirection: 'row', gap: SPACE.xs },
  chapter: { flex: 1, gap: SPACE.xs },
  chapterBar: { height: 3, borderRadius: RADIUS.pill },
  chapterText: { fontSize: SIZE.xs, lineHeight: 14, textAlign: 'center' },
  body: { paddingHorizontal: SPACE.xl, paddingTop: SPACE.md, paddingBottom: SPACE.xl },
  foot: { paddingHorizontal: SPACE.xl, paddingTop: SPACE.sm, paddingBottom: SPACE.sm },
  // One main question a screen, set big (D4: more space, bigger type).
  title: { fontSize: SIZE.xxl, lineHeight: 34, letterSpacing: -0.8, fontFamily: fonts.bold, marginBottom: SPACE.sm },
  sub: { fontSize: SIZE.md, lineHeight: 22, fontFamily: fonts.regular, marginBottom: SPACE.xl },
  subGap: { height: SPACE.lg },
  kick: { fontSize: SIZE.sm, fontFamily: fonts.semibold, marginBottom: SPACE.xs },
  label: { fontSize: SIZE.sm, fontFamily: fonts.semibold, marginBottom: SPACE.sm },
  link: { fontSize: SIZE.sm, fontFamily: fonts.semibold },
  note: { fontSize: SIZE.sm, lineHeight: 20, fontFamily: fonts.regular, paddingTop: SPACE.md },
  quip: { fontSize: SIZE.sm, lineHeight: 20, fontFamily: fonts.medium, minHeight: 20, marginBottom: SPACE.lg },
  field: { borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.lg, fontSize: SIZE.lg, fontFamily: fonts.regular },
  ticker: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm, marginTop: SPACE.sm, marginBottom: SPACE.lg },
  tick: { borderWidth: 1, borderRadius: RADIUS.sm, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm },
  tickText: { fontSize: SIZE.sm, fontFamily: fonts.regular },
  opt: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderWidth: 1, borderRadius: RADIUS.lg, paddingVertical: SPACE.lg, paddingHorizontal: SPACE.lg, minHeight: 76 },
  optTitle: { fontSize: SIZE.lg, fontFamily: fonts.bold },
  optSub: { fontSize: SIZE.sm, lineHeight: 18, fontFamily: fonts.regular },
  check: { width: 22, height: 22, borderRadius: RADIUS.pill, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.xs, gap: SPACE.xs, marginBottom: SPACE.md },
  segBtn: { flex: 1, borderRadius: RADIUS.sm, paddingVertical: SPACE.md, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'transparent' },
  segText: { fontSize: SIZE.sm, fontFamily: fonts.bold },
  days: { flexDirection: 'row', gap: SPACE.xs, marginBottom: SPACE.md },
  day: { flex: 1, aspectRatio: 1, borderRadius: RADIUS.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontSize: SIZE.md, fontFamily: fonts.bold },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm, marginBottom: SPACE.sm },
  chip: { borderWidth: 1, borderRadius: RADIUS.pill, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.lg, minHeight: 40, justifyContent: 'center' },
  chipText: { fontSize: SIZE.md, fontFamily: fonts.bold },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rulers: { marginBottom: SPACE.sm },
  dirs: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm, marginBottom: SPACE.lg },
  dir: { flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.lg, gap: SPACE.xs, minHeight: 76 },
  // "Not sure? Build it for me": the fifth card, full width.
  dirWide: { flexBasis: '100%' },
  // Maintain's band box.
  target: { borderWidth: 1, borderRadius: RADIUS.md, paddingTop: SPACE.sm, paddingBottom: SPACE.md, paddingHorizontal: SPACE.md, marginBottom: SPACE.sm },
  sgs: { gap: SPACE.sm, marginBottom: SPACE.md },
  sg: { borderWidth: 1, borderRadius: RADIUS.lg, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, gap: SPACE.xs },
  rtag: { alignSelf: 'flex-start', borderRadius: RADIUS.sm, paddingHorizontal: SPACE.sm, paddingVertical: 2 /* own geometry: a tag, not a row */ },
  rtagText: { fontSize: SIZE.xs, fontFamily: fonts.bold },
  // The did-you-know number box and its source line.
  factBox: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.lg, gap: SPACE.xs },
  factBig: { fontSize: SIZE.xxl, fontFamily: fonts.bold, letterSpacing: -0.6 },
  source: { fontSize: SIZE.sm, lineHeight: 20, fontFamily: fonts.regular, marginTop: SPACE.md },
  qhead: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, marginBottom: SPACE.md },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginBottom: SPACE.lg },
  privacyText: { flex: 1, fontSize: SIZE.sm, lineHeight: 20, fontFamily: fonts.regular },
  search: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, marginBottom: SPACE.lg },
  searchInput: { flex: 1, fontSize: SIZE.md, fontFamily: fonts.regular, paddingVertical: SPACE.md },
  res: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, gap: SPACE.sm, minHeight: 52 },
  resText: { fontSize: SIZE.md, fontFamily: fonts.medium, flexShrink: 1 },
  resMeta: { fontSize: SIZE.sm, fontFamily: fonts.semibold },
  stack: { borderWidth: 1, borderRadius: RADIUS.lg, overflow: 'hidden' },
  stackRow: { gap: SPACE.sm, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md },
  // The Hand above each question (C197): its own top padding leaves room for the flip's lift and sparks.
  soFar: { marginBottom: SPACE.md },
  // Building your plan: a ticked line per answer.
  fillMark: { alignItems: 'center', marginTop: SPACE.xl },
  buildRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg },
  buildKey: { width: 52, fontSize: SIZE.sm, fontFamily: fonts.semibold },
  buildVal: { flex: 1, fontSize: SIZE.md, lineHeight: 20, fontFamily: fonts.medium },
  // Your plan's four cards (C195): 2 by 2, tinted like the Hand's waiting cards (C183), tall enough to
  // fill the screen down to Kuma. Every card with a "why" is a tap target well past 44 pt.
  planGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm, marginTop: SPACE.sm },
  planCell: { width: '48.5%' /* own geometry: two columns either side of the 8 gap, down to a 320 phone */ },
  planTile: { minHeight: 148 /* own geometry: fills to Kuma on a 390 phone */, borderRadius: RADIUS.md, padding: SPACE.md, gap: SPACE.xs },
  planHead: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  planRank: { fontSize: SIZE.md, fontFamily: fonts.black },
  // Own geometry: the plan's one big number, Geist SemiBold tabular like the Hand's counts.
  planBig: { fontSize: SIZE.display, lineHeight: 46, letterSpacing: -0.8, fontFamily: fonts.semibold, fontVariant: ['tabular-nums'], marginTop: SPACE.sm },
  planNote: { fontSize: SIZE.sm, lineHeight: 20, fontFamily: fonts.regular, paddingTop: SPACE.md },
  planUnit: { fontSize: SIZE.md, lineHeight: 20, fontFamily: fonts.semibold },
  why: { flexDirection: 'row', alignItems: 'center', gap: 2 /* own geometry */ },
  whyText: { fontSize: SIZE.sm, fontFamily: fonts.medium },
  promise: { minHeight: 44, justifyContent: 'center', marginBottom: SPACE.xs },
  promiseText: { fontSize: SIZE.md, lineHeight: 22, fontFamily: fonts.regular },
  rcptRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: SPACE.md },
  rcptLabel: { fontSize: SIZE.sm, fontFamily: fonts.bold, flexShrink: 1 },
  rcptValue: { fontSize: SIZE.sm, fontFamily: fonts.medium, flexShrink: 1, textAlign: 'right' },
  rcptTotal: { borderTopWidth: 1, paddingTop: SPACE.sm, marginTop: SPACE.xs },
  rcptTotalLabel: { fontSize: SIZE.sm, fontFamily: fonts.bold },
  whyLine: { fontSize: SIZE.sm, lineHeight: 20, fontFamily: fonts.regular },
  lessonRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  lessonText: { flex: 1, fontSize: SIZE.sm, fontFamily: fonts.regular },
  // A quiet text link under the button, 44pt tall so it's an honest tap target.
  homeLink: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  homeLinkText: { fontSize: SIZE.sm, fontFamily: fonts.bold },
});
