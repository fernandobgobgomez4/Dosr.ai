// Onboarding — 1.0.4 (lab EyViHUJiWgYTe1H4xQ95uR, v5, approved 10-29), reshaped 12-05 to
// "goal → plan" (lab WVVZpbZvfs9zSWB5VW9Fv9, option B, Fernando's picks). Up to 6 screens:
//   welcome+name → goal (+ "anything you dose?") → your level → about you → [stack] → your plan
// The goal screen folds in the old "Here for" screen: what they came for is worked out from the
// goal (every goal = lifting + food) and the Compounds toggle. "Stack" shows only with Compounds.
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
// "Go to Home" is a quiet link under it (C4 #1). A Compounds-only signup (no goal) can skip
// About you (11-29).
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
// What it saves: name (setUserName), body stats + activity + goal
// (setDemographics, which Nutrition and the 3D player read), picked compounds
// into "Stack 1" with NO dose (Home asks for it), any typed compound as a
// custom compound, the food plan + targets (only if they have none yet), and the rest
// (lib/profile.ts).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { updatePersistentValue, usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { MOTION } from '../lib/motion';
import {
  BackHandler,
  Image,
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
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Backdrop } from '../components/Backdrop';
import { Pressable } from '../components/Pressable';
import { Icon } from '../components/Icon';
import { PillarArt } from '../components/onboarding/PillarArt';
import { ShutterFinale, ShutterMark, ShutterOpen, ShutterWatermark } from '../components/onboarding/Shutter';
import { TodayHand, handColors, onPartColor, type HandKey, type HandPart } from '../components/home/TodayHand';
import { plateOf } from '../components/home/HandFaces';
import { useTheme } from '../lib/ThemeContext';
import { A, Btn, Card, Chev, Sheet, SheetTitle, Tile, useOnAccent } from '../components/nutrition/kit';
import {
  DEFAULT_PLAN as NUTRITION_DEFAULT_PLAN, NUTRITION_PLAN_KEY, PHASES, dayTargets, useHasTargets, useNutrition,
  type DayTargets, type NutritionPlan, type Phase,
} from '../lib/nutritionPlan';
import { TRAINING_BONUS_OZ, fmt as fmtWater, toUnit, useWater } from '../lib/water';
import {
  dayName as planDayName, isUntouched, liftsFor, nextDay, planFromAnswers, splitName,
  type GymPlan, type HomeGear,
} from '../lib/gymPlan';
import { localDateStr, parseLocalDate } from '../lib/dates';
import { BUNDLED_LESSONS } from '../lib/learn/content';
import { firstKeyOf } from '../lib/firstWeek';
import { useAppData } from '../lib/AppDataContext';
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
import { SavePlanSheet } from '../components/onboarding/SavePlanSheet';

import { AppTextInput, FocusBox } from '../components/Input';
import { HowOftenRow, freqId } from '../components/stacks/HowOften';
const PANDA = {
  neutral: require('../assets/mascot/peek-neutral.png'),
  look: require('../assets/mascot/peek-look.png'),
  blink: require('../assets/mascot/peek-blink.png'),
};

type Step = 'welcome' | 'goal' | 'level' | 'body' | 'stack' | 'done';
// Funnel names (onboarding_step). 'done' is Your plan, tracked as onboarding_done.
const STEP_NAME: Record<Step, string> = {
  welcome: 'welcome', goal: 'goal', level: 'your level', body: 'about you', stack: 'stack', done: 'done',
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
const SKIP = ['Nothing', 'Seed oils', 'Meat', 'Dairy', 'Gluten', 'Seafood', 'Nuts'];
// Asked only of Home trainers: what the plan can use. Nothing (or no answer) = a bodyweight day.
const GEAR: { id: HomeGear | 'none'; l: string }[] = [
  { id: 'none', l: 'Nothing' }, { id: 'bar', l: 'Pull-up bar' }, { id: 'weights', l: 'Dumbbells or kettlebells' },
];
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
  const {
    nickname, setNickname, setUserName, protocols, setProtocols, addProtocol, customCompounds, setCustomCompounds, addCustomCompound,
    demographics,
    setDemographics, unitSystem, setUnitSystem, gymPlan, setGymPlan, nutritionGoals, setNutritionGoals,
    hydrated: dataHydrated,
  } = useAppData();
  // Food targets they already have (a plan built, or their own goals) are never overwritten.
  const hadTargets = useHasTargets();
  const { setOnboarded } = useOnboarded();
  const { session, profileReady } = useSession();
  const [pendingEmail] = usePendingEmail();
  const [, setPendingFirstStep] = usePendingFirstStep();
  const proOffer = useOnboardingPaywall();
  const { isPaid, entitlementsKnown } = useRevenueCat();
  const [, setProfile] = useProfile();
  const metric = unitSystem === 'metric';

  // Text on an accent fill: the kit's one rule, dark on every accent, white on Crimson (C4 #21).
  const onAccent = useOnAccent();

  // ── Answers ────────────────────────────────────────────────────────────────
  // An Apple / Google account arrives with the provider's first name (when it
  // gave one); it only pre-fills the field, they can change or clear it.
  const [name, setName] = useState(() => nickname || providerFirstName(session?.user?.user_metadata));
  // "Anything you dose?" on the goal screen.
  const [doses, setDoses] = useState(false);
  const [level, setLevel] = useState<Partial<Record<Pillar, 0 | 1 | 2>>>({});
  const [days, setDays] = useState<number[]>([]);
  const [trainsAt, setTrainsAt] = useState<'gym' | 'home' | 'both' | null>(null);
  const [gear, setGear] = useState<(HomeGear | 'none')[]>([]);
  const [avoid, setAvoid] = useState<string[]>([]);
  const [mixes, setMixes] = useState<'yes' | 'premixed' | 'notyet' | null>(null);
  const [sex, setSex] = useState<'male' | 'female' | null>(null);
  const [age, setAge] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [dayType, setDayType] = useState<'sedentary' | 'light' | 'active' | null>(null);
  const [direction, setDirection] = useState<GoalDirection | null>(null);
  const [goalWeight, setGoalWeight] = useState('');
  const [stack, setStack] = useState<string[]>([]);
  // How often each picked compound is taken (the Stacks strings); missing = later ("No schedule set").
  const [freqs, setFreqs] = useState<Record<string, string>>({});
  const [query, setQuery] = useState('');
  const [quip, setQuip] = useState('');
  const [hint, setHint] = useState('');

  const focus = useMemo(() => focusOf(direction, doses), [direction, doses]);
  // About you is asked of everyone (his 11-29 call: onboarding sets every user up with what
  // they need). 12-06 round 2: About you has no skip link of its own any more (the Compounds-only
  // "Skip for now" became "Skip, use averages" for everyone, then went). The header Skip (his 12-05
  // pick) still jumps straight to Your plan, on the rulers' averages: that's the "avg body" path.
  const steps = useMemo<Step[]>(() => {
    const s: Step[] = ['welcome', 'goal', 'level', 'body'];
    if (doses) s.push('stack');
    s.push('done');
    return s;
  }, [doses]);
  const [index, setIndex] = useState(0);
  const step = steps[Math.min(index, steps.length - 1)];

  // ── Draft (audit 11-18 #9) ───────────────────────────────────────────────
  // The answers so far live on disk, so a killed app, a phone call or a trip to Mail to
  // confirm doesn't send them back to question one. Restored once, on the first hydrated
  // render; cleared when they leave the last screen. The finale ('done') is never restored into.
  // v2 = the goal-first order (12-05). A v1 draft (focus + "Here for" first) keeps its answers and
  // goes back to the goal screen, since its step positions no longer line up.
  type Draft = {
    v?: 2; name: string; doses?: boolean; focus?: Pillar[]; level: Partial<Record<Pillar, 0 | 1 | 2>>; days: number[];
    trainsAt: typeof trainsAt; gear?: typeof gear; avoid: string[]; mixes: typeof mixes; sex: typeof sex; age: string;
    height: string; weight: string; dayType: typeof dayType; direction: GoalDirection | null;
    goalWeight: string; stack: string[]; freqs?: Record<string, string>; index: number;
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
    const v2 = draft.v === 2;
    const d = v2 ? !!draft.doses : (draft.focus ?? []).includes('cmpd');
    setName(draft.name || name); setDoses(d); setLevel(draft.level ?? {}); setDays(draft.days ?? []);
    setTrainsAt(draft.trainsAt ?? null); setGear(draft.gear ?? []); setAvoid(draft.avoid ?? []); setMixes(draft.mixes ?? null); setSex(draft.sex ?? null);
    setAge(draft.age ?? ''); setHeight(draft.height ?? ''); setWeight(draft.weight ?? ''); setDayType(draft.dayType ?? null);
    setDirection(draft.direction ?? null); setGoalWeight(draft.goalWeight ?? '');
    setStack(draft.stack ?? []); setFreqs(draft.freqs ?? {});
    // Stop one short of the finale: 'done' saves on arrival, so they confirm it themselves.
    const count = 4 + (d ? 1 : 0) + 1; // = steps.length
    setIndex(Math.max(0, Math.min(v2 ? draft.index ?? 0 : Math.min(draft.index ?? 0, 1), count - 2)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on hydrate
  }, [draftHydrated]);
  const finished = useRef(false);
  useEffect(() => {
    if (!restored.current || finished.current || step === 'done') return;
    setDraft({
      v: 2, name, doses, level, days, trainsAt, gear, avoid, mixes, sex, age, height, weight, dayType,
      direction, goalWeight, stack, freqs, index,
    });
  }, [name, doses, level, days, trainsAt, gear, avoid, mixes, sex, age, height, weight, dayType,
    direction, goalWeight, stack, freqs, index, step, setDraft]);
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
    if (metric ? out(weightV, 30, 300) : out(weightV, 67, 661)) return metric ? 'Weight should be between 30 and 300 kg.' : 'Weight should be between 67 and 661 lb.';
    return '';
  })();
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
      case 'goal': return !!direction || doses;
      case 'level': return focus.every((f) => level[f] != null) && (!focus.includes('lift') || days.length > 0);
      case 'body': return !!sex && !!age && !!height && !!weight && +ageV >= 13 && +ageV <= 100 && heightCm !== null && weightKg !== null && !!dayType;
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
  // A goal tapped again clears it (a Compounds-only signup can undo a stray tap).
  const pickDirection = (d: GoalDirection) => {
    const on = direction === d;
    haptic(on ? 'soft' : 'medium');
    setDirection(on ? null : d);
    if (on || (d !== 'fat' && d !== 'muscle')) setGoalWeight('');
  };
  // Turning Compounds off drops its answers, so the file strip and the saved profile never keep them.
  const toggleDoses = () => {
    const on = !doses;
    haptic(on ? 'medium' : 'soft');
    setDoses(on);
    if (!on) {
      setLevel((l) => { const { cmpd: _gone, ...rest } = l; return rest; });
      setStack([]); setFreqs({}); setMixes(null); setQuery('');
    }
  };
  const pickDay = (d: number) => {
    haptic(days.includes(d) ? 'soft' : 'tick');
    const next = toggle(days, d).sort((a, b) => a - b);
    setDays(next);
    setQuip(DAYS_QUIP[next.length] ?? '');
  };
  const pickGear = (v: HomeGear | 'none') => {
    haptic(gear.includes(v) ? 'soft' : 'tick');
    if (v === 'none') return setGear(gear.includes('none') ? [] : ['none']);
    setGear(toggle(gear.filter((x) => x !== 'none'), v));
  };
  const pickAvoid = (v: string) => {
    haptic(avoid.includes(v) ? 'soft' : 'tick');
    if (v === 'Nothing') return setAvoid(avoid.includes('Nothing') ? [] : ['Nothing']);
    setAvoid(toggle(avoid.filter((x) => x !== 'Nothing'), v));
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
  // The goal ruler comes before About you, so an accidental drag can land on the wrong side of the
  // weight they give later: a lose-fat goal above it, or a build-muscle one below, isn't kept.
  const goalSideOk = direction === 'fat' ? +goalWeight < +weightV : direction === 'muscle' ? +goalWeight > +weightV : true;
  const goalWeightKg = +goalWeight && goalSideOk ? Math.round(metric ? +goalWeight : +goalWeight / 2.205) : null;
  const ageN = +ageV;
  const bodyDemo = useMemo<Demographics | null>(
    () =>
      sex && heightCm !== null && weightKg !== null && ageN
        ? {
            age: ageN, gender: sex, heightCm, weightKg,
            activity: activityOf(dayType, trainingDays.length),
            ...(direction ? { goal: DIRECTION_GOAL[direction] } : {}),
          }
        : null,
    [sex, heightCm, weightKg, ageN, dayType, trainingDays.length, direction],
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
    // Only a Home answer counts; 'Nothing' and no answer both save as nothing.
    const homeGear = lifts && trainsAt === 'home' ? gear.filter((g): g is HomeGear => g !== 'none') : [];
    const ownLevel = Object.fromEntries(focus.flatMap((f) => (level[f] != null ? [[f, level[f]]] : []))) as Profile['level'];
    setProfile({
      focus, level: ownLevel, trainingDays, trainsAt: lifts ? trainsAt : null, homeGear,
      avoid: eats ? avoid.filter((x) => x !== 'Nothing') : [],
      // "Also" extras were cut with the old goal screen (read nowhere, lab 12-05).
      mixesOwn: doses ? mixes : null, direction, extras: [], goalWeightKg,
      openedAt: new Date().toISOString(),
    });
    // Gym Mode starts on the split their days + Gym/Home (+ what they have at home) suit, unless they already have a plan.
    if (trainingDays.length) setGymPlan((p) => (fresh || isUntouched(p) ? planFromAnswers(trainingDays, trainsAt, homeGear, level.lift) : p));
    // Their food targets, from the plan (replaces the 9-screen builder in onboarding, 12-05). Written
    // as the builder's savePlan does (plan + the synced goals), minus the "builder done" flag, so
    // Food still offers "Fine-tune your meals". Targets they already have are left alone.
    if (foodPlan && planTargets && (fresh || !hadTargets)) {
      updatePersistentValue<NutritionPlan>(scopedKey(NUTRITION_PLAN_KEY, localId), () => foodPlan, NUTRITION_DEFAULT_PLAN);
      setNutritionGoals((g) => ({ ...g, cal: planTargets.cal, p: planTargets.p, c: planTargets.c, f: planTargets.f }));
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
          id: 1000 + Date.now() + i, name: c, cat: 'peptide', cls: '', hl: '—', risk: 'Low',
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
  }, [name, bodyDemo, trainingDays, direction, goalWeightKg, focus, level, lifts, eats, doses, trainsAt, gear, avoid,
    mixes, stack, freqs, protocols, customCompounds, nickname, foodPlan, planTargets, hadTargets, localId, unitSystem, setNickname, setUserName,
    setDemographics, setProfile, addCustomCompound, addProtocol, setProtocols, setCustomCompounds, setGymPlan, setNutritionGoals]);

  // A tap in the first moment after a step change is the second half of a double tap (C4 #11).
  const movedAt = useRef(0);
  const tooSoon = () => Date.now() - movedAt.current < 350;
  const go = (i: number) => {
    movedAt.current = Date.now();
    setQuip('');
    setHint('');
    setIndex(Math.max(0, Math.min(i, steps.length - 1)));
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
        if (step !== 'done') go(index - 1);
        return true;
      });
      return () => sub.remove();
      // go only reads `steps`, which moves with index/step
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [index, step]),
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
    else if (ex?.kind === 'pro' && session && entitlementsKnown && !isPaid) proOffer.openFromPlan();
    // exitDeal / proOffer change identity every render; the inputs that matter are listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claiming, localId, dataHydrated, draftHydrated, session, profileReady, demographics,
    protocols.length, unitSystem, pendingExit, proOffer.ready, entitlementsKnown, isPaid, save]);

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
              sub: mixes === 'yes'
                ? 'Today or earlier. The calculator does the draw for you'
                : 'Today or earlier. Your streak and site rotation start here',
              to: { pathname: '/', params: { openLog: '1', compound: stack[0] } },
            }
          : { title: 'Log your first dose', sub: 'The calculator does the draw for you', to: '/?openLog=1' };

  // The lead card (and the button's colour), START HERE: compounds → Dose, lose fat → Food, else
  // Lift (focusOf orders them that way). <TheDeal> below holds the data hooks, so the questions never run them.
  const partColor = handColors(accentKey);
  const firstKey: HandKey = firstKeyOf(order);

  // ── Shared bits ────────────────────────────────────────────────────────────
  const firstName = name.trim() || 'you';
  const em = (t: string) => <Text style={{ color: colors.em }}>{t}</Text>;
  const title = (children: React.ReactNode) => <Text style={[s.title, { color: colors.white }]}>{children}</Text>;
  const sub = (t: string) => <Text style={[s.sub, { color: colors.mutedHi }]}>{t}</Text>;
  const label = (t: string) => <Text style={[s.label, { color: colors.mutedHi }]}>{t}</Text>;
  const note = (t: string, warn = false) => <Text style={[s.note, { color: warn ? colors.amber : colors.muted }]}>{t}</Text>;
  const quipLine = quip ? <Text style={[s.quip, { color: colors.em }]}>{quip}</Text> : <View style={{ height: 18 }} />;

  function seg<T extends string | number>(options: readonly { id: T; l: string }[], value: T | null | undefined, onPick: (v: T) => void) {
    return (
      <View style={[s.seg, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {options.map((o) => {
          const on = value === o.id;
          return (
            <Pressable
              key={String(o.id)}
              onPress={() => {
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
      style={[s.chip, { backgroundColor: on ? colors.emDim : colors.card, borderColor: on ? colors.em : colors.border }]}
    >
      <Text style={[s.chipText, { color: on ? colors.em : colors.text }]}>{text}</Text>
    </Pressable>
  );
  const check = (on: boolean) => (
    <View style={[s.check, { borderColor: on ? colors.em : colors.borderHi, backgroundColor: on ? colors.em : 'transparent' }]}>
      {on && <Icon name="check" size={12} color={onAccent} strokeWidth={3} />}
    </View>
  );
  const block = (heading: string, children: React.ReactNode) => (
    <View style={[s.block, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[s.blockTitle, { color: colors.white }]}>{heading}</Text>
      {children}
    </View>
  );
  const levelSeg = (p: Pillar) =>
    seg(
      LEVELS[p].map((l, i) => ({ id: i as 0 | 1 | 2, l })),
      level[p],
      (v) => {
        setLevel({ ...level, [p]: v });
        // A new lifter has no training days yet, so Continue would wait on a guess.
        // Start them on Mon/Wed/Fri (his 12-06 call, a placeholder until the lift rework
        // with Alex); they can still change them. Never overwrites days already tapped.
        if (p === 'lift' && v === 0 && days.length === 0) {
          const start = [0, 2, 4];
          setDays(start);
          setQuip(DAYS_QUIP[start.length] ?? '');
        }
      },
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
                  <Text style={[s.tickText, { color: colors.mutedHi }]}>
                    <Text style={{ color: colors.white, fontFamily: fonts.bold }}>{n}</Text> {l}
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
              onSubmitEditing={() => ready && go(index + 1)}
              style={[s.field, { backgroundColor: colors.card, borderColor: name ? colors.em : colors.border, color: colors.white }]}
            />
            {note(hint || "Your name is what the coach calls you. That's it.", !!hint)}
          </>
        );
      case 'goal': {
        // Folds in the old "Here for" screen (lab 12-05, option B): one direction, plus compounds.
        const showGw = direction === 'fat' || direction === 'muscle';
        // Against their own weight only: an average would make the difference up.
        const delta = +goalWeight && +weight ? +goalWeight - +weight : null;
        const unit = metric ? 'kg' : 'lb';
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
                    <Text style={[s.optTitle, { color: on ? colors.em : colors.white }]}>{d.l}</Text>
                    <Text style={[s.optSub, { color: colors.mutedHi }]}>{d.sub}</Text>
                  </Pressable>
                );
              })}
            </View>
            {showGw && (
              // A ruler (12-06): starts at their weight (or the average), optional until dragged.
              <Ruler
                label="Goal weight"
                value={+goalWeight || +weightV}
                min={RANGE[metric ? 'kg' : 'lb'][0]}
                max={RANGE[metric ? 'kg' : 'lb'][1]}
                touched={!!goalWeight}
                typeable
                tag="optional"
                big={String(+goalWeight || +weightV)}
                unit={unit}
                trailing={delta !== null ? `${delta > 0 ? '+' : ''}${delta} ${unit}` : undefined}
                onChange={(v) => setGoalWeight(String(v))}
              />
            )}
            {label('Anything you dose?')}
            <Pressable
              onPress={toggleDoses}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: doses }}
              style={[s.opt, { backgroundColor: doses ? colors.emDim : colors.card, borderColor: doses ? colors.em : colors.border }]}
            >
              <PillarArt pillar="cmpd" on={doses} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[s.optTitle, { color: doses ? colors.em : colors.white }]}>Compounds</Text>
                <Text style={[s.optSub, { color: colors.mutedHi }]}>Doses, sites, the math.</Text>
              </View>
              {check(doses)}
            </Pressable>
          </>
        );
      }
      case 'level':
        return (
          <>
            {title('Where are you starting?')}
            {sub('So Learn starts at your level, not at zero.')}
            {quipLine}
            {focus.includes('lift') &&
              block(
                'Lifting',
                <>
                  {levelSeg('lift')}
                  {label('Days you train · tap them')}
                  <View style={s.days}>
                    {DAY_LETTERS.map((d, i) => {
                      const on = days.includes(i);
                      return (
                        <Pressable
                          key={DAY_NAMES[i]}
                          onPress={() => pickDay(i)}
                          accessibilityLabel={DAY_NAMES[i]}
                          style={[s.day, { backgroundColor: on ? colors.em : colors.card, borderColor: on ? colors.em : colors.border }]}
                        >
                          <Text style={[s.dayText, { color: on ? onAccent : colors.mutedHi }]}>{d}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  {seg([{ id: 'gym', l: 'Gym' }, { id: 'home', l: 'Home' }, { id: 'both', l: 'Both' }] as const, trainsAt, setTrainsAt)}
                  {trainsAt === 'home' && (
                    <>
                      {label('What do you have at home?')}
                      <View style={s.chips}>{GEAR.map((g) => chip(g.l, gear.includes(g.id), () => pickGear(g.id)))}</View>
                    </>
                  )}
                </>,
              )}
            {focus.includes('food') &&
              block(
                'Nutrition',
                <>
                  {levelSeg('food')}
                  {label('Foods you skip')}
                  <View style={s.chips}>{SKIP.map((v) => chip(v, avoid.includes(v), () => pickAvoid(v)))}</View>
                </>,
              )}
            {focus.includes('cmpd') &&
              block(
                'Compounds',
                <>
                  {levelSeg('cmpd')}
                  {label('Do you mix your own vials?')}
                  {seg([{ id: 'yes', l: 'Yes' }, { id: 'premixed', l: 'Pre-mixed' }, { id: 'notyet', l: 'Not yet' }] as const, mixes, setMixes)}
                </>,
              )}
          </>
        );
      case 'body': {
        const inches = inchesOf(heightV) ?? avg.in;
        const hRange = RANGE[metric ? 'cm' : 'in'];
        const wRange = RANGE[metric ? 'kg' : 'lb'];
        return (
          <>
            {title('About you')}
            {sub("Asked once. Your plan's numbers come from this, and the 3D player shows the matching body.")}
            <View style={s.rowBetween}>
              {label('Body')}
              <Pressable
                onPress={() => {
                  haptic('tick');
                  setUnitSystem(metric ? 'imperial' : 'metric');
                  // A dragged ruler keeps its number in the other unit; an untouched one stays the average.
                  if (height && heightCm !== null) setHeight(metric ? feet(Math.round(heightCm / 2.54)) : String(heightCm));
                  if (weight && +weight) setWeight(String(Math.round(metric ? +weight * 2.205 : +weight / 2.205)));
                  // The goal weight was typed a screen or two back: convert it instead of losing it.
                  setGoalWeight((g) => (+g ? String(Math.round(metric ? +g * 2.205 : +g / 2.205)) : g));
                }}
                hitSlop={8}
              >
                <Text style={[s.label, { color: colors.em }]}>{metric ? 'cm · kg' : 'ft · lb'} ⇄</Text>
              </Pressable>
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
              <Ruler
                label="Weight" value={+weightV} min={wRange[0]} max={wRange[1]} touched={!!weight} tag="avg" typeable
                big={weightV} unit={metric ? 'kg' : 'lb'} onChange={(v) => setWeight(String(v))}
              />
            </View>
            {label('Outside the gym, your day is mostly')}
            {seg(DAY_TYPES, dayType, setDayType)}
            {dayType ? <Text style={[s.quip, { color: colors.em }]}>activity → {activityOf(dayType, trainingDays.length)}</Text> : null}
            {note(
              hint || bodyRange || (!age || !height || !weight ? 'Drag each ruler to your number, or tap the number.' : 'Your plan does the math on the last screen.'),
              !!(hint || bodyRange),
            )}
          </>
        );
      }
      case 'stack': {
        const q = query.trim().toLowerCase();
        const hits = q ? LIBRARY.map((c) => c.name).filter((n) => n.toLowerCase().includes(q)).slice(0, 5) : POPULAR;
        const exact = !q || LIBRARY.some((c) => c.name.toLowerCase() === q) || stack.some((c) => c.toLowerCase() === q);
        return (
          <>
            {title('Running anything now?')}
            {sub('Optional. Search the library, or add your own. You set each dose on Home.')}
            {/* The privacy promise where people decide whether to trust us with it (research #6). */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginBottom: SPACE.md }}>
              <Icon name="shield" size={12} color={colors.em} />
              <Text style={{ flex: 1, fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.regular }}>Private to you. Never sold. Name them however you like.</Text>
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
                    <Text style={[s.resText, { color: on ? colors.em : colors.text }]}>{c}</Text>
                    <Text style={[s.resMeta, { color: colors.mutedHi }]}>{on ? 'added' : '+ add'}</Text>
                  </Pressable>
                );
              })}
              {!exact && (
                <Pressable onPress={addOwn} style={[s.res, { borderColor: colors.em, borderStyle: 'dashed', backgroundColor: 'transparent' }]}>
                  <Text style={[s.resText, { color: colors.em }]} numberOfLines={1}>
                    + Add “{query.trim()}”
                  </Text>
                  <Text style={[s.resMeta, { color: colors.mutedHi }]}>custom</Text>
                </Pressable>
              )}
            </View>
            <View style={[s.stack, { borderColor: colors.borderHi }]}>
              <View style={[s.stackHead, { backgroundColor: colors.surface }]}>
                <Text style={[s.label, { color: colors.mutedHi, marginBottom: 0 }]}>Stack 1</Text>
                <Text style={[s.label, { color: colors.mutedHi, marginBottom: 0 }]}>{stack.length}</Text>
              </View>
              {stack.length ? (
                stack.map((c) => (
                  <Animated.View
                    key={c}
                    entering={reduced ? undefined : FadeIn.duration(MOTION.duration.fast)}
                    style={[s.stackRow, { borderTopColor: colors.border }]}
                  >
                    <View style={s.rowBetween}>
                      <Text style={[s.resText, { color: colors.white, flex: 1 }]} numberOfLines={1}>
                        {c}
                      </Text>
                      <Text style={[s.resMeta, { color: freqs[c] ? colors.mutedHi : colors.amber }]}>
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
                <Text style={[s.empty, { color: colors.muted, borderTopColor: colors.border }]}>Nothing yet. That&apos;s fine.</Text>
              )}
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
    const unit = metric ? 'kg' : 'lb';
    const until = planTargets?.projected
      ? parseLocalDate(planTargets.projected).toLocaleDateString(undefined, {
          month: 'short', day: 'numeric',
          ...(parseLocalDate(planTargets.projected).getFullYear() !== new Date().getFullYear() ? { year: 'numeric' as const } : {}),
        })
      : null;
    const promise: PlanPromise | null = !direction || !bodyDemo || !+weightV
      ? null
      : direction === 'fat' || direction === 'muscle'
        ? until && +goalWeight ? { lead: '', bold: `${+weightV} → ${+goalWeight} ${unit}`, tail: ` by ${until}` } : null
        : { lead: 'Hold about ', bold: `${+weightV} ${unit}`, tail: direction === 'both' ? ' while fat drops' : ', stronger each week' };
    // "Pro adds to this plan" (12-06, option B): free users with a known entitlement, never an
    // email sign-up still waiting on the link (their sheet waits for an account, app/_layout.tsx).
    // No account yet = can't be paying yet, so they show (his 12-06 call); a tap asks for the account first.
    const showPro = (!hasAccount || (entitlementsKnown && !isPaid)) && !(!session && !!pendingEmail);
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
  const strip = [(name.trim() || '—').toUpperCase()];
  if (direction) strip.push(GOAL_NAME[direction].toUpperCase());
  if (doses) strip.push(stack.length ? `CMPD ${stack.length}` : 'CMPD');
  if (trainingDays.length) strip.push(`${trainingDays.length}×/WK`);
  if (sex) strip.push(`${sex[0].toUpperCase()} ${ageV}`);
  if (weight) strip.push(`${weight}${metric ? 'KG' : 'LB'}`);

  const ctaLabel =
    step === 'welcome'
      ? name.trim() ? `Let's go, ${name.trim()}` : "Let's go"
      : step === 'stack'
        ? stack.length ? 'Continue' : 'Skip for now'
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
    // A ruler being typed into blurs (and clamps) before the step changes under it.
    Keyboard.dismiss();
    if (step === 'done') {
      if (!hasAccount) askAccount({ kind: 'leave', to: first.to, exit: 'first_step' });
      else exitDeal(first.to, 'first_step');
      return;
    }
    go(index + 1);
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
            onPress={() => go(index - 1)}
            disabled={index === 0 || step === 'done'}
            hitSlop={10}
            style={{ width: 56, opacity: index === 0 || step === 'done' ? 0 : 1 }}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.headText, { color: colors.mutedHi }]}>Back</Text>
          </Pressable>
          <View style={s.prog}>
            {step !== 'welcome' && <ShutterMark size={30} lit={lit} />}
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.progText, { color: colors.mutedHi }]}>
              {step === 'welcome' ? '' : step === 'done' ? 'done' : `${index} of ${questions} · ${STEP_NAME[step]}`}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              haptic('soft');
              skipped.current = true;
              go(steps.length - 1);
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
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.stripText, { color: colors.mutedHi }]} numberOfLines={1}>
              FILE · <Text style={{ color: colors.em, fontFamily: fonts.bold }}>{strip[0]}</Text>
              {strip
                .slice(1)
                .map((b) => ` · ${b}`)
                .join('')}
            </Text>
          </View>
        )}
        <ScrollView
          key={step}
          style={{ flex: 1 }}
          contentContainerStyle={s.body}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View entering={reduced ? undefined : FadeIn.duration(MOTION.duration.nav)}>{screen()}</Animated.View>
        </ScrollView>
        <View style={s.foot}>
          {/* The kit's edge button (the 11-21 standard pick), the same on every step. */}
          <Btn
            label={ctaLabel}
            lines={1}
            onPress={onCta}
            disabled={!ready}
            size="xl"
            kind={step === 'done' && !doneAccent ? 'color' : 'primary'}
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
                I already have an account · <Text style={{ color: colors.em }}>Sign in</Text>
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
      {step === 'level' && <PandaPeek name={name.trim()} reduced={reduced} />}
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
function perMuscle(plan: GymPlan, days: number): number | null {
  switch (plan.split) {
    case 'fb': case 'home': case 'cal': return days;
    case 'ul': case 'ap': return Math.max(1, Math.floor(days / 2));
    case 'ppl': return Math.max(1, Math.floor(days / 3));
    case 'bro': return 1;
    default: return null;
  }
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
  const { gymPlan } = useAppData();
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
        ['Protein', metric ? `${(perLb * LB_PER_KG).toFixed(1)} g × ${weightKg} kg` : `${perLb} g × ${Math.round(weightKg * LB_PER_KG)} lb`],
      ],
      total: ['Your day', `${n0(food.cal)} kcal · ${n0(food.p)} g`],
      line: phase === 'recomp'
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
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.dealTitle, { color: k === firstKey ? colors.white : colors.text }]} numberOfLines={2}>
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
              <Text style={{ color: colors.white, fontFamily: fonts.bold }}>{promise.bold}</Text>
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
          <PlanProRows focus={focus} onPress={onPro} />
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

// The panda's visit: peeks up over the button on "your level", says hi, ducks away by itself.
function PandaPeek({ name, reduced }: { name: string; reduced: boolean }) {
  const { colors } = useTheme();
  const [frame, setFrame] = useState<keyof typeof PANDA>('neutral');
  const y = useSharedValue(140);
  const say = useSharedValue(0);
  const shown = useRef(false);
  useEffect(() => {
    if (shown.current || reduced) return;
    shown.current = true;
    y.value = withDelay(450, withSequence(withSpring(42, MOTION.character.peek), withDelay(3700, withTiming(160, { duration: 380 }))));
    say.value = withDelay(900, withSequence(withTiming(1, { duration: 280 }), withDelay(3100, withTiming(0, { duration: 280 }))));
    const timers = [
      setTimeout(() => haptic('soft'), 500),
      setTimeout(() => setFrame('look'), 1700),
      setTimeout(() => setFrame('blink'), 2500),
      setTimeout(() => setFrame('neutral'), 2650),
    ];
    return () => timers.forEach(clearTimeout);
  }, [reduced, y, say]);
  const body = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const bubble = useAnimatedStyle(() => ({ opacity: say.value, transform: [{ translateY: 6 * (1 - say.value) }] }));
  if (reduced) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[s.peekBubble, { backgroundColor: colors.cardHi, borderColor: colors.borderHi }, bubble]}>
        <Text style={[s.bubbleText, { color: colors.text }]}>
          Psst{name ? `, ${name}` : ''}. I&apos;m the coach. You&apos;ll see me around.
        </Text>
      </Animated.View>
      <Animated.View style={[s.peek, body]}>
        <Image source={PANDA[frame]} style={{ width: 104, height: 99 }} resizeMode="contain" />
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 /* own geometry: screen gutter 20 */, height: 48 },
  headText: { fontSize: SIZE.sm, fontFamily: fonts.regular },
  prog: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  progText: { fontSize: SIZE.xs, fontFamily: fonts.mono },
  // 22 side gutter kept: the three-up segments ("A cycle or two") already run edge to edge at 375pt.
  strip: { marginHorizontal: SPACE.xl, borderWidth: 1, borderStyle: 'dashed', borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md },
  stripText: { fontSize: SIZE.xs, fontFamily: fonts.mono, letterSpacing: 0.4 },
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
  block: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.md, paddingBottom: 2, marginBottom: SPACE.md },
  blockTitle: { fontSize: SIZE.sm, fontFamily: fonts.bold, marginBottom: SPACE.sm },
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
  bubbleText: { fontSize: SIZE.sm, lineHeight: 17, fontFamily: fonts.regular },
  peek: { position: 'absolute', right: 18, bottom: 60 },
  peekBubble: { position: 'absolute', right: 112, bottom: 96, maxWidth: 180, borderWidth: 1, borderRadius: RADIUS.lg, borderBottomRightRadius: 4, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md },
});
