// Onboarding — 1.0.4 (lab EyViHUJiWgYTe1H4xQ95uR, v5, approved 10-29). Replaces
// the peptide-only 7-step wizard. Up to 8 screens:
//   welcome+name → here for → your level → about you → goal → [stack] → [food plan] → your file
// "Stack" shows only if Compounds was picked, "Food plan" only if Nutrition was.
// The shutter fills a blade per answer (header mark + the big watermark), the
// user's file builds in the strip under the header, the panda peeks once on
// "your level", and the end is the shutter finale instead of confetti.
//
// The last screen is the Deal (his 11-28 brief, lab To8kv2LXAML2kUFnW1gkEh): as the shutter
// opens, their hand is dealt, already set up from their answers, the card for what they came
// for first lit and tagged START HERE, with one row per card saying what it holds. The pinned
// button is their first step; "Go to Home" is a quiet link under it (C4 #1).
// Body and Goal are asked of everyone; a Compounds-only signup can skip either (11-29).
//
// What it saves: name (setUserName), body stats + activity + goal
// (setDemographics, which Nutrition and the 3D player read), picked compounds
// into "Stack 1" with NO dose (Home asks for it), any typed compound as a
// custom compound, and the rest (lib/profile.ts). It no longer writes
// nutritionGoals: Nutrition's own setup does that math.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { MOTION } from '../lib/motion';
import {
  BackHandler,
  Image,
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
import { Btn, Card, useOnAccent } from '../components/nutrition/kit';
import { useNutrition } from '../lib/nutritionPlan';
import { fmt as fmtWater, toUnit, useWater } from '../lib/water';
import { dayName as planDayName, isUntouched, liftsFor, nextDay, planFromAnswers, splitName, type HomeGear } from '../lib/gymPlan';
import { firstKeyOf } from '../lib/firstWeek';
import { useAppData } from '../lib/AppDataContext';
import { useOnboarded } from '../lib/onboardingFlag';
import { useSession } from '../lib/SessionContext';
import { usePendingEmail, usePendingFirstStep } from '../lib/pendingEmail';
import { useProfile, type GoalDirection, type Pillar } from '../lib/profile';
import { TEXT_RULES, applyRule, type TextRule } from '../lib/textRules';
import { LIBRARY } from '../lib/compounds';
import { LIFT_EXERCISES } from '../lib/lifts';
import { liftAnim } from '../lib/liftAnim';
import type { ActivityId, GoalId } from '../lib/demographics';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, TYPE } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { providerFirstName } from '../lib/socialAuth';
import { track } from '../lib/analytics';
import { useOnboardingPaywall } from '../lib/useOnboardingPaywall';
import { goTab } from '../lib/navigation';
import { useRevenueCat } from '../lib/RevenueCatContext';

import { AppTextInput, FocusBox } from '../components/Input';
import { HowOftenRow, freqId } from '../components/stacks/HowOften';
const PANDA = {
  neutral: require('../assets/mascot/peek-neutral.png'),
  look: require('../assets/mascot/peek-look.png'),
  blink: require('../assets/mascot/peek-blink.png'),
};

type Step = 'welcome' | 'focus' | 'level' | 'body' | 'goal' | 'stack' | 'plan' | 'done';
const STEP_NAME: Record<Step, string> = {
  welcome: 'welcome', focus: 'here for', level: 'your level', body: 'about you',
  goal: 'goal', stack: 'stack', plan: 'food plan', done: 'done',
};

// Counted from the catalog and the 3D export, so they never drift (C4 #36).
const LIFT_COUNT = LIFT_EXERCISES.length;
const LIFT_3D_COUNT = LIFT_EXERCISES.filter((e) => liftAnim(e.id)).length;
const PILLARS: { id: Pillar; l: string; sub: string }[] = [
  { id: 'lift', l: 'Lifting', sub: `${LIFT_COUNT} lifts, ${LIFT_3D_COUNT} in 3D. Plates, PRs, form.` },
  { id: 'food', l: 'Nutrition', sub: 'A plate that keeps pace. Macros, water.' },
  { id: 'cmpd', l: 'Compounds', sub: 'Anything you dose. Doses, sites, the math.' },
];
const LEVELS: Record<Pillar, [string, string, string]> = {
  lift: ['New', '1–3 yrs', '3+ yrs'],
  food: ['Never tracked', 'Tried it', 'Track daily'],
  cmpd: ['Starting', 'A cycle or two', 'Advanced'],
};
const FOCUS_QUIP = ['', 'One lane. Clean.', 'Two-for-one. Nice.', 'The full DOSR. Respect.'];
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
  { id: 'both', l: 'Both', sub: 'Recomp, slower' },
  { id: 'maintain', l: 'Maintain', sub: 'Hold and perform' },
];
const EXTRAS = ['Strength', 'Endurance', 'Recovery', 'Energy & sleep', 'Learn the basics', 'Look better'];
const DAY_TYPES: { id: 'sedentary' | 'light' | 'active'; l: string }[] = [
  { id: 'sedentary', l: 'Desk' },
  { id: 'light', l: 'On my feet' },
  { id: 'active', l: 'Physical job' },
];
const POPULAR = ['BPC-157', 'TB-500', 'Retatrutide', 'Tirzepatide'];
const DIRECTION_GOAL: Record<GoalDirection, GoalId> = { fat: 'cut', muscle: 'bulk', both: 'maintain', maintain: 'maintain' };
const PILLAR_TAG: Record<Pillar, string> = { lift: 'LIFT', food: 'FOOD', cmpd: 'CMPD' };
const RANK: Record<HandKey, string> = { dose: 'A', lift: 'K', food: 'Q', water: 'J' };
const DEAL_ORDER: HandKey[] = ['lift', 'food', 'dose', 'water'];
const noop = () => undefined;

/** Day type + training days → the app's activity level, so nobody picks "Moderate" off a list. */
function activityOf(dayType: string | null, days: number): ActivityId {
  const base = dayType === 'active' ? 2 : dayType === 'light' ? 1 : 0;
  const score = base + (days >= 6 ? 2 : days >= 3 ? 1 : 0);
  return (['sedentary', 'light', 'moderate', 'active', 'athlete'] as const)[Math.min(score, 4)];
}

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
    nickname, setNickname, setUserName, protocols, addProtocol, customCompounds, addCustomCompound,
    setDemographics, unitSystem, setUnitSystem, gymPlan, setGymPlan,
  } = useAppData();
  const { setOnboarded } = useOnboarded();
  const { session } = useSession();
  const [pendingEmail] = usePendingEmail();
  const [, setPendingFirstStep] = usePendingFirstStep();
  const proOffer = useOnboardingPaywall();
  const [, setProfile] = useProfile();
  const metric = unitSystem === 'metric';

  // Text on an accent fill: the kit's one rule, dark on every accent, white on Crimson (C4 #21).
  const onAccent = useOnAccent();

  // ── Answers ────────────────────────────────────────────────────────────────
  // An Apple / Google account arrives with the provider's first name (when it
  // gave one); it only pre-fills the field, they can change or clear it.
  const [name, setName] = useState(() => nickname || providerFirstName(session?.user?.user_metadata));
  const [focus, setFocus] = useState<Pillar[]>([]);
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
  const [extras, setExtras] = useState<string[]>([]);
  const [goalWeight, setGoalWeight] = useState('');
  const [stack, setStack] = useState<string[]>([]);
  // How often each picked compound is taken (the Stacks strings); missing = later ("No schedule set").
  const [freqs, setFreqs] = useState<Record<string, string>>({});
  const [query, setQuery] = useState('');
  const [plan, setPlan] = useState<'now' | 'later' | null>(null);
  const [quip, setQuip] = useState('');
  const [hint, setHint] = useState('');

  // Body and Goal are asked of everyone (his 11-29 call: onboarding sets every user up with what
  // they need). Someone who picked ONLY Compounds gets a "Skip for now" under the button on both:
  // a skip clears that step's answers, so nothing is saved and nothing is made up. Everything
  // that reads demographics already handles none.
  const bodyOptional = focus.length === 1 && focus[0] === 'cmpd';
  const steps = useMemo<Step[]>(() => {
    const s: Step[] = ['welcome', 'focus', 'level', 'body', 'goal'];
    if (focus.includes('cmpd')) s.push('stack');
    if (focus.includes('food')) s.push('plan');
    s.push('done');
    return s;
  }, [focus]);
  const [index, setIndex] = useState(0);
  const step = steps[Math.min(index, steps.length - 1)];

  // ── Draft (audit 11-18 #9) ───────────────────────────────────────────────
  // The answers so far live on disk, so a killed app, a phone call or a trip to Mail to
  // confirm doesn't send them back to question one. Restored once, on the first hydrated
  // render; cleared when they leave the last screen. The finale ('done') is never restored into.
  type Draft = {
    name: string; focus: Pillar[]; level: Partial<Record<Pillar, 0 | 1 | 2>>; days: number[];
    trainsAt: typeof trainsAt; gear?: typeof gear; avoid: string[]; mixes: typeof mixes; sex: typeof sex; age: string;
    height: string; weight: string; dayType: typeof dayType; direction: GoalDirection | null;
    extras: string[]; goalWeight: string; stack: string[]; freqs?: Record<string, string>; plan: typeof plan; index: number;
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
    setName(draft.name || name); setFocus(draft.focus ?? []); setLevel(draft.level ?? {}); setDays(draft.days ?? []);
    setTrainsAt(draft.trainsAt ?? null); setGear(draft.gear ?? []); setAvoid(draft.avoid ?? []); setMixes(draft.mixes ?? null); setSex(draft.sex ?? null);
    setAge(draft.age ?? ''); setHeight(draft.height ?? ''); setWeight(draft.weight ?? ''); setDayType(draft.dayType ?? null);
    setDirection(draft.direction ?? null); setExtras(draft.extras ?? []); setGoalWeight(draft.goalWeight ?? '');
    setStack(draft.stack ?? []); setFreqs(draft.freqs ?? {}); setPlan(draft.plan ?? null);
    // Stop one short of the finale: 'done' saves on arrival, so they confirm it themselves.
    const f = draft.focus ?? [];
    const count = 5 + (f.includes('cmpd') ? 1 : 0) + (f.includes('food') ? 1 : 0) + 1; // = steps.length
    setIndex(Math.max(0, Math.min(draft.index ?? 0, count - 2)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on hydrate
  }, [draftHydrated]);
  const finished = useRef(false);
  useEffect(() => {
    if (!restored.current || finished.current || step === 'done') return;
    setDraft({
      name, focus, level, days, trainsAt, gear, avoid, mixes, sex, age, height, weight, dayType,
      direction, extras, goalWeight, stack, freqs, plan, index,
    });
  }, [name, focus, level, days, trainsAt, gear, avoid, mixes, sex, age, height, weight, dayType,
    direction, extras, goalWeight, stack, freqs, plan, index, step, setDraft]);
  // Funnel: which screen people reach (step name + position only, never an answer).
  useEffect(() => {
    if (step === 'done') track('onboarding_done');
    else track('onboarding_step', { step, index });
  }, [step, index]);
  const questions = steps.length - 2;
  const lit = step === 'done' ? 6 : Math.round((Math.max(0, index - 1) / questions) * 6);

  // ── Validation ─────────────────────────────────────────────────────────────
  const heightCm = metric ? (+height >= 120 && +height <= 230 ? +height : null) : imperialToCm(height);
  const weightKg = (() => {
    const n = +weight;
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
    if (out(age, 13, 100)) return 'Age should be between 13 and 100.';
    if (metric ? out(height, 120, 230) : height.trim().length >= 2 && heightCm === null) {
      return metric ? 'Height should be between 120 and 230 cm.' : "Height should be between 3'0\" and 8'11\". Like 5'10 or 70 (inches).";
    }
    if (metric ? out(weight, 30, 300) : out(weight, 67, 661)) return metric ? 'Weight should be between 30 and 300 kg.' : 'Weight should be between 67 and 661 lb.';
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
      case 'focus': return focus.length > 0;
      case 'level': return focus.every((f) => level[f] != null) && (!focus.includes('lift') || days.length > 0);
      case 'body': return !!sex && +age >= 13 && +age <= 100 && heightCm !== null && weightKg !== null && !!dayType;
      case 'goal': return !!direction;
      case 'plan': return plan !== null;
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
  const pickFocus = (p: Pillar) => {
    const on = !focus.includes(p);
    haptic(on ? 'medium' : 'soft');
    // Tap order is kept: the first pick is what Home, the Deal and the first step lead with.
    const next = on ? [...focus, p] : focus.filter((x) => x !== p);
    setFocus(next);
    // Turning a pillar off drops its answers, so the file card and the saved profile never keep them.
    if (!on) {
      setLevel((l) => { const { [p]: _gone, ...rest } = l; return rest; });
      if (p === 'lift') { setDays([]); setTrainsAt(null); }
      if (p === 'food') { setAvoid([]); setPlan(null); }
      if (p === 'cmpd') { setStack([]); setMixes(null); setQuery(''); }
    }
    setQuip(FOCUS_QUIP[next.length] ?? '');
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
  const pickExtra = (v: string) => {
    if (!extras.includes(v) && extras.length >= 2) return haptic('double');
    haptic(extras.includes(v) ? 'soft' : 'tick');
    setExtras(toggle(extras, v));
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

  // ── Save (entering the last screen) and leave ──────────────────────────────
  const saved = useRef(false);
  const save = useCallback(() => {
    if (saved.current) return;
    saved.current = true;
    finished.current = true;
    // The draft stays until they tap out (leave): `onboarded` is only set there, so a kill on
    // this screen brings them back to their last question, not question one (C4 #9).
    if (name.trim()) {
      setUserName(name.trim());
      // Sign-up no longer asks a nickname (11-05); the name they give here is it.
      if (!nickname.trim()) setNickname(name.trim());
    }
    // Answers typed before the pillar that asked for them was turned off aren't theirs to keep.
    if (sex && heightCm !== null && weightKg !== null && +age) {
      setDemographics({
        age: +age,
        gender: sex,
        heightCm,
        weightKg,
        activity: activityOf(dayType, days.length),
        ...(direction ? { goal: DIRECTION_GOAL[direction] } : {}),
      });
    }
    const gw = +goalWeight ? Math.round(metric ? +goalWeight : +goalWeight / 2.205) : null;
    // Only a Home answer counts; 'Nothing' and no answer both save as nothing.
    const homeGear = trainsAt === 'home' ? gear.filter((g): g is HomeGear => g !== 'none') : [];
    setProfile({
      focus, level, trainingDays: days, trainsAt, homeGear, avoid: avoid.filter((x) => x !== 'Nothing'),
      mixesOwn: mixes, direction, extras, goalWeightKg: gw,
      openedAt: new Date().toISOString(),
    });
    // Gym Mode starts on the split their days + Gym/Home (+ what they have at home) suit, unless they already have a plan.
    if (days.length) setGymPlan((p) => (isUntouched(p) ? planFromAnswers(days, trainsAt, homeGear, level.lift) : p));
    // Typed-in compounds join the library as customs so logging and the stack can find them.
    const known = new Set([...LIBRARY.map((c) => c.name.toLowerCase()), ...customCompounds.map((c) => c.name.toLowerCase())]);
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
    if (stack.length && !protocols.some((p) => p.name === 'Stack 1')) {
      addProtocol({
        name: 'Stack 1',
        items: stack.map((compound) => ({ compound, dose: '', freq: freqs[compound] ?? '' })),
        startDate: new Date().toISOString(),
      });
      stack.forEach((c) => {
        if (freqs[c]) track('schedule_set', { source: 'onboarding', freq: freqId(freqs[c]) });
      });
    }
  }, [name, sex, heightCm, weightKg, age, dayType, days, direction, goalWeight, metric, focus, level, trainsAt, gear, avoid,
    mixes, extras, stack, freqs, protocols, customCompounds, nickname, setNickname, setUserName, setDemographics, setProfile, addCustomCompound, addProtocol, setGymPlan]);

  // A tap in the first moment after a step change is the second half of a double tap (C4 #11).
  const movedAt = useRef(0);
  const tooSoon = () => Date.now() - movedAt.current < 350;
  const go = (i: number) => {
    movedAt.current = Date.now();
    setQuip('');
    setHint('');
    setIndex(Math.max(0, Math.min(i, steps.length - 1)));
  };
  useEffect(() => {
    if (step === 'done') save();
  }, [step, save]);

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
  const leave = (to: Route | undefined, exit: 'first_step' | 'home' | 'food_builder') => {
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

  // The Pro sheet opened over The Deal: their way out waits until it closes. If it never opens
  // (Pro confirmed in the meantime) they go after a beat instead of sitting on the Deal.
  const { paywallVisible } = useRevenueCat();
  const [afterPro, setAfterPro] = useState<{ to: Route | undefined; exit: 'first_step' | 'home' } | null>(null);
  const proOpened = useRef(false);
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  useEffect(() => {
    if (!afterPro) return;
    if (paywallVisible) {
      proOpened.current = true;
      return;
    }
    const out = () => {
      proOpened.current = false;
      setAfterPro(null);
      leaveRef.current(afterPro.to, afterPro.exit);
    };
    if (proOpened.current) {
      // A beat after the sheet slides away, so the route change never runs under it.
      const t = setTimeout(out, 250);
      return () => clearTimeout(t);
    }
    const t = setTimeout(out, 1500);
    return () => clearTimeout(t);
  }, [afterPro, paywallVisible]);

  // ── The last screen: the shutter finale, then their hand (the Deal) ────────
  const [finale, setFinale] = useState(false);
  useEffect(() => {
    if (step === 'done' && !reduced) setFinale(true);
  }, [step, reduced]);
  const endFinale = useCallback(() => setFinale(false), []);

  const order: Pillar[] = focus.length ? focus : ['lift'];
  // The first lift is the plan's own first lift, the same one The Deal names. A lift with no 3D
  // guide yet hands over to the next one in that day that has one, else Air Squat.
  const firstDay = nextDay(gymPlan);
  const firstLiftId = (firstDay ? liftsFor(gymPlan, firstDay) : []).find((l) => liftAnim(l.exerciseId))?.exerciseId ?? 'airsq';
  const firstLift = LIFT_EXERCISES.find((e) => e.id === firstLiftId);
  // They chose "Build it now": the builder IS the first step, so the card can't route around
  // it (audit 11-18 #5). The card then does exactly what the main button does.
  // `short`: the pinned button's label when the title is too long for one line (a long custom
  // compound name in "Log your last … dose").
  const first: { title: string; sub: string; to: Route; short?: string } =
    plan === 'now'
      ? { title: 'Build your food plan', sub: 'About two minutes: meals, water, then your targets', to: '/more/nutrition-onboarding' }
      : order[0] === 'lift'
      ? {
          title: 'Open your first lift in 3D',
          sub: `${firstLift?.l ?? 'Air Squat'} · watch it, then log a set`,
          to: { pathname: '/more/lift-guide', params: { id: firstLiftId } },
        }
      : order[0] === 'food'
        ? { title: 'Log your first meal', sub: 'Snap it, scan it or type it', to: '/more/food' }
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

  // The Deal's lead card (and the button's colour): the food builder if they chose it, else what
  // they came for first. <TheDeal> below holds the data hooks, so the questions never run them.
  const partColor = handColors(accentKey);
  const firstKey: HandKey = plan === 'now' ? 'food' : firstKeyOf(order);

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
      (v) => setLevel({ ...level, [p]: v }),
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
      case 'focus':
        return (
          <>
            {title(<>What are you here for, {em(firstName)}?</>)}
            {sub('Pick any. The rest stay a tap away.')}
            {quipLine}
            <View style={{ gap: SPACE.md }}>
              {PILLARS.map((p) => {
                const on = focus.includes(p.id);
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => pickFocus(p.id)}
                    style={[s.opt, { backgroundColor: on ? colors.emDim : colors.card, borderColor: on ? colors.em : colors.border }]}
                  >
                    <PillarArt pillar={p.id} on={on} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[s.optTitle, { color: on ? colors.em : colors.white }]}>{p.l}</Text>
                      <Text style={[s.optSub, { color: colors.mutedHi }]}>{p.sub}</Text>
                    </View>
                    {check(on)}
                  </Pressable>
                );
              })}
            </View>
            {note('Sets what Home leads with and which Learn path opens first.')}
          </>
        );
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
        const fields = [
          { k: 'Age', v: age, set: setAge, rule: TEXT_RULES.digits3, ph: '28', kb: 'number-pad' as const },
          {
            k: 'Height', v: height, set: setHeight, rule: metric ? TEXT_RULES.digits3 : TEXT_RULES.height,
            ph: metric ? '178' : "5'10", kb: metric ? ('number-pad' as const) : ('numbers-and-punctuation' as const),
          },
          { k: metric ? 'Kg' : 'Lb', v: weight, set: setWeight, rule: TEXT_RULES.digits3, ph: metric ? '82' : '180', kb: 'number-pad' as const },
        ];
        return (
          <>
            {title('About you')}
            {sub('Asked once. Nutrition builds your numbers from this, and the 3D player shows the matching body.')}
            <View style={s.rowBetween}>
              {label('Body')}
              <Pressable
                onPress={() => {
                  haptic('tick');
                  setUnitSystem(metric ? 'imperial' : 'metric');
                  setHeight('');
                  setWeight('');
                  setGoalWeight('');
                }}
                hitSlop={8}
              >
                <Text style={[s.label, { color: colors.em }]}>{metric ? 'cm · kg' : 'ft · lb'} ⇄</Text>
              </Pressable>
            </View>
            {seg([{ id: 'male', l: 'Male' }, { id: 'female', l: 'Female' }] as const, sex, setSex)}
            <View style={s.nums}>
              {fields.map((f) => (
                <FocusBox key={f.k} style={[s.num, { backgroundColor: colors.card, borderColor: colors.borderHi }]}>
                  <Text style={[s.numLabel, { color: colors.mutedHi }]}>{f.k}</Text>
                  <AppTextInput
                    value={f.v}
                    onChangeText={ruled(f.rule, f.set)}
                    maxLength={f.rule.max}
                    placeholder={f.ph}
                    placeholderTextColor={colors.muted}
                    keyboardType={f.kb}
                    style={[s.numInput, { color: colors.white }]}
                  />
                </FocusBox>
              ))}
            </View>
            {label('Outside the gym, your day is mostly')}
            {seg(DAY_TYPES, dayType, setDayType)}
            {dayType ? <Text style={[s.quip, { color: colors.em }]}>activity → {activityOf(dayType, days.length)}</Text> : null}
            {note(hint || bodyRange || 'No calorie number here on purpose. Nutrition does that math when the plan is built.', !!(hint || bodyRange))}
          </>
        );
      }
      case 'goal': {
        const showGw = direction === 'fat' || direction === 'muscle';
        const delta = +goalWeight && +weight ? +goalWeight - +weight : null;
        const unit = metric ? 'kg' : 'lb';
        return (
          <>
            {title('What are you going for?')}
            {sub('One direction, then up to two extras.')}
            <View style={s.dirs}>
              {DIRECTIONS.map((d) => {
                const on = direction === d.id;
                return (
                  <Pressable
                    key={d.id}
                    onPress={() => {
                      haptic(on ? 'soft' : 'medium');
                      setDirection(d.id);
                      if (d.id !== 'fat' && d.id !== 'muscle') setGoalWeight('');
                    }}
                    style={[s.dir, { backgroundColor: on ? colors.emDim : colors.card, borderColor: on ? colors.em : colors.border }]}
                  >
                    <Text style={[s.optTitle, { color: on ? colors.em : colors.white }]}>{d.l}</Text>
                    <Text style={[s.optSub, { color: colors.mutedHi }]}>{d.sub}</Text>
                  </Pressable>
                );
              })}
            </View>
            {showGw && (
              <FocusBox style={[s.gw, { backgroundColor: colors.card, borderColor: colors.borderHi }]}>
                <Text style={[s.optSub, { color: colors.mutedHi }]}>Goal weight</Text>
                <AppTextInput
                  value={goalWeight}
                  onChangeText={ruled(TEXT_RULES.digits3, setGoalWeight)}
                  maxLength={3}
                  keyboardType="number-pad"
                  placeholderTextColor={colors.muted}
                  style={[s.gwInput, { color: colors.white }]}
                />
                <Text style={[s.optSub, { color: colors.mutedHi }]}>{unit}</Text>
                <Text style={[s.gwDelta, { color: colors.em }]}>
                  {delta !== null ? `${delta > 0 ? '+' : ''}${delta} ${unit}` : 'optional'}
                </Text>
              </FocusBox>
            )}
            {label('Also')}
            <View style={s.chips}>{EXTRAS.map((v) => chip(v, extras.includes(v), () => pickExtra(v)))}</View>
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
      case 'plan':
        return (
          <>
            {title('Build your food plan now?')}
            {sub('About two minutes. Your stats and training days are already in.')}
            <View style={{ gap: SPACE.md }}>
              {(
                [
                  { id: 'now', l: 'Build it now', sub: 'Meals, water, then your targets' },
                  { id: 'later', l: 'Later', sub: 'A Build-your-plan card waits on Food' },
                ] as const
              ).map((o) => {
                const on = plan === o.id;
                return (
                  <Pressable
                    key={o.id}
                    onPress={() => {
                      haptic(on ? 'soft' : 'medium');
                      setPlan(o.id);
                    }}
                    style={[s.opt, { backgroundColor: on ? colors.emDim : colors.card, borderColor: on ? colors.em : colors.border }]}
                  >
                    {o.id === 'now' ? (
                      <PillarArt pillar="food" on={on} />
                    ) : (
                      <View style={{ width: 64, alignItems: 'center' }}>
                        <Icon name="clock" size={26} color={colors.mutedHi} />
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={[s.optTitle, { color: on ? colors.em : colors.white }]}>{o.l}</Text>
                      <Text style={[s.optSub, { color: colors.mutedHi }]}>{o.sub}</Text>
                    </View>
                    {check(on)}
                  </Pressable>
                );
              })}
            </View>
          </>
        );
      case 'done':
        return doneScreen();
    }
  };

  function doneScreen() {
    const base = reduced ? 0 : 1150; // the hand is dealt as the shutter opens
    return (
      <>
        <Reveal delay={base && base - 150}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.em, marginBottom: SPACE.xs }]}>Built from your answers</Text>
          {title(name.trim() ? <>{name.trim()}, here&apos;s {em('your hand')}</> : <>Here&apos;s {em('your hand')}</>)}
        </Reveal>
        <TheDeal base={base} focus={focus} stack={stack} plan={plan} firstKey={firstKey} fromWeight={weightKg !== null} />
      </>
    );
  }

  // ── Frame ──────────────────────────────────────────────────────────────────
  const strip = [(name.trim() || '—').toUpperCase()];
  if (focus.length) strip.push(focus.map((f) => PILLAR_TAG[f]).join('+'));
  if (days.length) strip.push(`${days.length}×/WK`);
  if (sex) strip.push(`${sex[0].toUpperCase()} ${age || '?'}`);
  if (weight) strip.push(`${weight}${metric ? 'KG' : 'LB'}`);
  if (direction) strip.push((DIRECTIONS.find((d) => d.id === direction)?.l ?? '').toUpperCase());
  if (stack.length) strip.push(`${stack.length} IN STACK`);

  const ctaLabel =
    step === 'welcome'
      ? name.trim() ? `Let's go, ${name.trim()}` : "Let's go"
      : step === 'stack'
        ? stack.length ? 'Continue' : 'Skip for now'
        : step === 'done'
          ? first.short && first.title.length > 26 ? first.short : first.title
          : 'Continue';
  // The Pro sheet (queue #49, his 11-28 call: right after the plan reveal, once). Leaving The
  // Deal by either button opens it over the Deal; their first step (or Home) follows once it
  // closes, so it never stacks on top of the first log. The food path keeps the 11-18 placement:
  // the builder offers it when the plan saves. Email sign-ups have no account until they
  // confirm, so theirs waits for their first Home after that (app/_layout.tsx).
  const verifying = !session && !!pendingEmail;
  const exitDeal = (to: Route | undefined, exit: 'first_step' | 'home') => {
    if (afterPro) return; // already on its way out
    if (verifying) {
      proOffer.deferUntilVerified();
      leave(to, exit);
      return;
    }
    if (proOffer.offer(0, 'after_deal')) setAfterPro({ to, exit });
    else leave(to, exit);
  };
  const onCta = () => {
    if (!ready || tooSoon()) return;
    if (step === 'done') {
      if (plan === 'now') {
        if (verifying) proOffer.deferUntilVerified();
        else proOffer.defer();
        leave('/more/nutrition-onboarding', 'food_builder');
      } else exitDeal(first.to, 'first_step');
      return;
    }
    go(index + 1);
  };
  // Compounds-only: Body or Goal skipped. Its answers are cleared (a half-typed body is never
  // saved as theirs), then on to the next step.
  const skipStep = () => {
    if (tooSoon()) return;
    haptic('light');
    if (step === 'body') {
      setSex(null); setAge(''); setHeight(''); setWeight(''); setDayType(null);
    } else {
      setDirection(null); setExtras([]); setGoalWeight('');
    }
    go(index + 1);
  };
  const goHome = () => {
    if (!ready || tooSoon()) return;
    haptic('light');
    exitDeal(undefined, 'home');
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
          {bodyOptional && (step === 'body' || step === 'goal') && (
            <Pressable onPress={skipStep} accessibilityRole="button" style={s.homeLink}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.homeLinkText, { color: colors.mutedHi }]}>Skip for now</Text>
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

// ── The Deal: their hand, set up from their answers ───────────────────────────
// Every number comes from what the app already works out: the Gym Mode plan's next day, the food
// plan's meals and targets (only once they're theirs: hasTargets), the water goal from their
// weight. A dose amount is never shown: onboarding never asks one.
function TheDeal({ base, focus, stack, plan, firstKey, fromWeight }: {
  base: number;
  focus: Pillar[];
  stack: string[];
  plan: 'now' | 'later' | null;
  firstKey: HandKey;
  fromWeight: boolean;
}) {
  const { colors, accentKey } = useTheme();
  const { gymPlan } = useAppData();
  const nutrition = useNutrition();
  const water = useWater();
  const partColor = handColors(accentKey);
  const liftDay = nextDay(gymPlan);
  const liftDayLifts = liftDay ? liftsFor(gymPlan, liftDay) : [];
  const liftFirst = liftDayLifts[0] ? LIFT_EXERCISES.find((e) => e.id === liftDayLifts[0].exerciseId) : undefined;
  const lifts = focus.includes('lift');
  // The plan's own weekdays, so the row always matches the plan they'll get (a saved one included).
  const days = gymPlan.days.filter(Boolean).length;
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
          plate: nutrition.hasTargets ? plateOf(nutrition.eaten, nutrition.targets) ?? undefined : undefined,
        }
      : { key: 'food', label: 'Food', n: 0, goal: 0, pips: 1, filled: 0, onTap: noop, onHold: noop },
    {
      key: 'water', label: 'Water', n: 0, done: false, drop: 0, pips: 1, filled: 0, onTap: noop, onHold: noop,
      // In the water page's unit: oz as is, ml as litres to one decimal (as Home does).
      goal: water.plan.units === 'ml' ? Math.round(toUnit(water.goalRest, 'ml') / 100) / 10 : Math.round(water.goalRest),
    },
  ];
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const rows: Record<HandKey, [string, string]> = {
    lift: lifts
      ? [
          days ? `${splitName(gymPlan)} · ${plural(days, 'day')} a week` : splitName(gymPlan),
          liftDay && liftFirst ? `Starts with ${planDayName(gymPlan, liftDay)} · ${liftFirst.l} first` : 'Ready when you log a lift',
        ]
      : ['Your lift plan', 'Ready when you log a lift'],
    food: nutrition.hasTargets
      ? [`${Math.round(nutrition.targets.cal).toLocaleString()} kcal · ${Math.round(nutrition.targets.p)} g protein`, 'Your daily targets']
      : plan === 'now'
        ? ['Your food plan', 'Built next, in about two minutes']
        : ['Your food plan', 'Two minutes whenever you want it'],
    dose: stack.length
      ? [stack.length > 1 ? `${stack[0]} + ${stack.length - 1} more` : stack[0], 'Stack 1 · your first log sets the dose']
      : ['Your stack', 'Add one anytime from Library'],
    water: [`${fmtWater(water.goalRest, water.plan.units)} a day`, fromWeight ? 'From your weight · one tap per glass' : 'A starting goal · one tap per glass'],
  };
  const order: HandKey[] = [firstKey, ...DEAL_ORDER.filter((k) => k !== firstKey)];
  return (
    <>
      <Later ms={base}>
        <TodayHand parts={parts} day={0} lit={{ key: firstKey, tag: 'START HERE', quietOthers: false }} still />
      </Later>
      <Card pad={SPACE.lg} style={{ gap: SPACE.md, marginTop: SPACE.sm }}>
        {order.map((k, i) => (
          <Reveal key={k} delay={base && base + 900 + i * 120}>
            <View style={s.dealRow}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.dealRank, { color: partColor[k] }]}>{RANK[k]}</Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.dealTitle, { color: k === firstKey ? colors.white : colors.text }]} numberOfLines={2}>
                  {rows[k][0]}
                </Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[s.dealSub, { color: colors.mutedHi }]}>{rows[k][1]}</Text>
              </View>
            </View>
          </Reveal>
        ))}
      </Card>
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
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, height: 48 },
  headText: { fontSize: SIZE.sm, fontFamily: fonts.regular },
  prog: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  progText: { fontSize: SIZE.xs, fontFamily: fonts.mono },
  // 22 side gutter kept: the three-up segments ("A cycle or two") already run edge to edge at 375pt.
  strip: { marginHorizontal: 22, borderWidth: 1, borderStyle: 'dashed', borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md },
  stripText: { fontSize: SIZE.xs, fontFamily: fonts.mono, letterSpacing: 0.4 },
  body: { paddingHorizontal: 22, paddingTop: SPACE.lg, paddingBottom: 20 },
  foot: { paddingHorizontal: 22, paddingTop: SPACE.sm, paddingBottom: SPACE.sm },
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
  seg: { flexDirection: 'row', borderWidth: 1, borderRadius: RADIUS.md, padding: 3, gap: 3, marginBottom: SPACE.md },
  segBtn: { flex: 1, borderRadius: RADIUS.sm, paddingVertical: SPACE.sm, alignItems: 'center', borderWidth: 1, borderColor: 'transparent' },
  // own geometry: three-up cells of about 95pt on a 375pt phone; 13 truncates "A cycle or two".
  segText: { fontSize: 12, fontFamily: fonts.bold },
  days: { flexDirection: 'row', gap: SPACE.xs, marginBottom: SPACE.md },
  day: { flex: 1, aspectRatio: 1, borderRadius: RADIUS.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontSize: SIZE.xs, fontFamily: fonts.mono, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: SPACE.md },
  chip: { borderWidth: 1, borderRadius: RADIUS.pill, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md },
  chipText: { fontSize: SIZE.sm, fontFamily: fonts.bold },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  nums: { flexDirection: 'row', gap: SPACE.sm, marginBottom: SPACE.lg },
  num: { flex: 1, borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md },
  numLabel: { fontSize: SIZE.xs, letterSpacing: 1, textTransform: 'uppercase', fontFamily: fonts.mono },
  numInput: { fontSize: SIZE.lg, fontFamily: fonts.mono, fontWeight: '700', paddingVertical: 2, paddingHorizontal: 0 },
  dirs: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm, marginBottom: SPACE.lg },
  dir: { flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.md, gap: SPACE.xs },
  gw: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, marginBottom: SPACE.md },
  gwInput: { width: 64, fontSize: SIZE.lg, fontFamily: fonts.mono, fontWeight: '700', paddingVertical: 2 },
  gwDelta: { marginLeft: 'auto', fontSize: SIZE.xs, fontFamily: fonts.mono },
  search: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, marginBottom: SPACE.sm },
  searchInput: { flex: 1, fontSize: SIZE.md, fontFamily: fonts.regular, paddingVertical: SPACE.md },
  res: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, gap: SPACE.sm },
  resText: { fontSize: SIZE.sm, fontFamily: fonts.regular, flexShrink: 1 },
  resMeta: { fontSize: SIZE.xs, fontFamily: fonts.mono },
  stack: { borderWidth: 1, borderRadius: RADIUS.lg, overflow: 'hidden' },
  stackHead: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md },
  stackRow: { gap: SPACE.sm, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, borderTopWidth: 1 },
  empty: { fontSize: SIZE.sm, fontFamily: fonts.regular, padding: SPACE.md, borderTopWidth: 1 },
  dealRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md },
  // Own geometry: the rank sits in a fixed column so the rows line up, like a card's corner.
  dealRank: { width: 22, fontSize: SIZE.lg, fontFamily: fonts.black, textAlign: 'center' },
  dealTitle: { fontSize: SIZE.md, fontFamily: fonts.bold },
  dealSub: { fontSize: SIZE.xs, fontFamily: fonts.mono, marginTop: 2 },
  // A quiet text link under the button, 44pt tall so it's an honest tap target.
  homeLink: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  homeLinkText: { fontSize: SIZE.sm, fontFamily: fonts.bold },
  bubbleText: { fontSize: SIZE.sm, lineHeight: 17, fontFamily: fonts.regular },
  peek: { position: 'absolute', right: 18, bottom: 60 },
  peekBubble: { position: 'absolute', right: 112, bottom: 96, maxWidth: 180, borderWidth: 1, borderRadius: RADIUS.lg, borderBottomRightRadius: 4, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md },
});
