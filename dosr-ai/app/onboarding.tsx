// Onboarding — fresh port of the web build's OnboardingFlow (App.jsx.txt:15856).
// A 7-step wizard: 0 welcome, 1 name + experience, 2 demographics, 3 goals,
// 4 current compounds, 5 starter protocol, 6 done. Reached after sign-up; on
// finish it persists the user's name, demographics + nutrition goals, seeds a
// "Stack 1" protocol, marks onboarding done, and enters the app.
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Animated, { FadeIn, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useTheme } from '../lib/ThemeContext';
import { useAppData } from '../lib/AppDataContext';
import { useOnboarded } from '../lib/onboardingFlag';
import { useSession } from '../lib/SessionContext';
import { usePendingEmail } from '../lib/pendingEmail';
import { fonts } from '../lib/theme';
import { compoundByName } from '../lib/compounds';
import { DosrLogo, DosrWordmark } from '../components/Brand';
import { Icon, type IconName } from '../components/Icon';
import { Bounce } from '../components/Bounce';
import { useSelectPop } from '../components/SelectPop';
import { useWinFeedback } from '../components/winFeedback';

// ── Data, ported verbatim from App.jsx.txt:14971+ ──────────────────────────
const STARTER_PROTOCOLS: Record<string, { l: string; sub: string; cmpds: string[] }> = {
  healing: { l: 'Healing Stack', sub: 'Tendon, gut, soft tissue', cmpds: ['BPC-157', 'TB-500'] },
  gh: { l: 'GH Optimization', sub: 'Pulse + release synergy', cmpds: ['Ipamorelin', 'CJC-1295 no DAC'] },
  cognition: { l: 'Cognitive', sub: 'Focus & anti-anxiety', cmpds: ['Selank', 'Semax'] },
  longevity: { l: 'Longevity', sub: 'Anti-aging + sleep', cmpds: ['Epithalon', 'DSIP'] },
  immune: { l: 'Immune', sub: 'Antiviral & immunity', cmpds: ['Thymosin Alpha-1', 'LL-37'] },
  recovery: { l: 'Full Recovery', sub: 'Multi-tissue regeneration', cmpds: ['BPC-157', 'TB-500', 'GHK-Cu'] },
};

const GOAL_OPTIONS = [
  { id: 'recovery', l: 'Recovery', ic: 'activity' as const },
  { id: 'healing', l: 'Healing', ic: 'heart' as const },
  { id: 'gh', l: 'GH Optimization', ic: 'spark' as const },
  { id: 'cognition', l: 'Cognition', ic: 'eye' as const },
  { id: 'sleep', l: 'Sleep', ic: 'clock' as const },
  { id: 'longevity', l: 'Anti-aging', ic: 'star' as const },
  { id: 'composition', l: 'Body Comp', ic: 'flame' as const },
  { id: 'immune', l: 'Immune', ic: 'shield' as const },
];

const COMMON_COMPOUNDS = [
  'BPC-157', 'TB-500', 'Ipamorelin', 'CJC-1295 no DAC', 'Selank', 'Thymosin Alpha-1',
  'DSIP', 'Epithalon', 'Melanotan II', 'PT-141', 'GHK-Cu', 'Semax', 'LL-37',
  'Tesamorelin', 'MOTS-c',
];

const EXP_OPTIONS = [
  { id: 'new', l: 'New to peptides', sub: 'Just researching or starting soon', ic: 'spark' as const },
  { id: 'some', l: 'Some experience', sub: 'Ran a cycle or two, learning the math', ic: 'book' as const },
  { id: 'adv', l: 'Advanced', sub: 'Multi-compound stacks, blends, blood work', ic: 'badge' as const },
];

const TOTAL = 7;

// Bounds for the height/weight boxes, per unit. Wide enough for real users at
// both ends — a 4'0" adult, a 250 lb bodybuilder — without accepting a typo
// (a stray extra digit) as a body stat. Only ever applied on blur/submit;
// clamping mid-keystroke is what made these fields impossible to edit.
const FIELD_LIMITS = {
  ft: { min: 4, max: 7 },
  in: { min: 0, max: 11 },
  cm: { min: 120, max: 250 },
  lb: { min: 60, max: 500 },
  kg: { min: 30, max: 225 },
} as const;

type FieldUnit = keyof typeof FIELD_LIMITS;

// Strip anything that isn't a digit. Deliberately does NOT parse: the field
// holds the raw string the user typed, INCLUDING '', so a box can actually be
// emptied. number-pad still lets a paste (or an Android IME) deliver letters.
const digitsOnly = (t: string) => t.replace(/[^0-9]/g, '');

// Parse + clamp. null means "not filled in yet" so callers can tell an empty
// box from a real number — the distinction the old `parseInt(t) || 5` erased.
const readField = (raw: string, unit: FieldUnit): number | null => {
  if (raw.trim() === '') return null;
  const n = parseInt(raw, 10);
  if (Number.isNaN(n)) return null;
  const { min, max } = FIELD_LIMITS[unit];
  return Math.min(max, Math.max(min, n));
};

type NutritionGoals = { cal: number; p: number; c: number; f: number; fib: number; water: number };

// One progress pill in the header — the active step's pill widens to 18px.
function StepDot({ index, step }: { index: number; step: number }) {
  const { colors } = useTheme();
  const w = useSharedValue(index === step ? 18 : 5);
  React.useEffect(() => {
    w.value = withTiming(index === step ? 18 : 5, { duration: 240 });
  }, [index, step, w]);
  const style = useAnimatedStyle(() => ({ width: w.value }));
  return (
    <Animated.View
      style={[
        { height: 5, borderRadius: 3, backgroundColor: index <= step ? colors.em : colors.sub },
        style,
      ]}
    />
  );
}

// Draggable age slider — the stand-in for the web build's <input type="range">.
// The web has no built-in equivalent in React Native, so this is hand-built on
// gesture-handler: a 6px track, a fill, and a draggable thumb. 0–100 range.
function AgeSlider({
  value,
  onChange,
  accentColor,
  trackColor,
}: {
  value: number;
  onChange: (v: number) => void;
  accentColor: string;
  trackColor: string;
}) {
  const { colors } = useTheme();
  const [w, setW] = useState(0);
  const trackW = Math.max(0, w - 22); // inset by the thumb radius on each side

  const setFromX = (x: number) => {
    if (trackW <= 0) return;
    const t = Math.max(0, Math.min(1, (x - 11) / trackW));
    onChange(Math.round(t * 100));
  };

  const pan = Gesture.Pan()
    .onBegin((e) => runOnJS(setFromX)(e.x))
    .onUpdate((e) => runOnJS(setFromX)(e.x));

  const pct = value / 100;

  return (
    <GestureDetector gesture={pan}>
      <View
        style={{ height: 28, justifyContent: 'center' }}
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
      >
        <View
          style={{
            marginHorizontal: 11,
            height: 6,
            borderRadius: 3,
            backgroundColor: trackColor,
          }}
        >
          <View
            style={{
              height: 6,
              borderRadius: 3,
              width: pct * trackW,
              backgroundColor: accentColor,
            }}
          />
        </View>
        <View
          style={{
            position: 'absolute',
            left: pct * trackW,
            width: 22,
            height: 22,
            borderRadius: 11,
            backgroundColor: accentColor,
            borderWidth: 3,
            borderColor: colors.bg,
          }}
        />
      </View>
    </GestureDetector>
  );
}

// One ft/cm or lb/kg toggle button. Its own component so useSelectPop is called
// once per button (not inside the unitToggle .map()), giving a scale-pop on the
// false→true select transition. Outer Pressable + layout stay unchanged.
function UnitButton({
  unit,
  selected,
  onPick,
}: {
  unit: string;
  selected: boolean;
  onPick: (u: string) => void;
}) {
  const { colors } = useTheme();
  const popStyle = useSelectPop(selected);
  return (
    <Pressable
      onPress={() => onPick(unit)}
      hitSlop={6}
      style={{
        backgroundColor: selected ? colors.em : 'transparent',
        borderRadius: 5,
        paddingVertical: 9,
        paddingHorizontal: 12,
      }}
    >
      <Animated.View style={popStyle}>
        <Text
          style={{
            color: selected ? '#000' : colors.mutedHi,
            fontSize: 10,
            fontWeight: '800',
            fontFamily: fonts.mono,
            letterSpacing: 0.4,
          }}
        >
          {unit.toUpperCase()}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

// One goal-selection chip. Its own component so useSelectPop is called once per
// chip (not inside the goals .map()); the chip content scale-pops on select.
function GoalChip({
  goal,
  selected,
  onToggle,
}: {
  goal: { id: string; l: string; ic: IconName };
  selected: boolean;
  onToggle: (id: string) => void;
}) {
  const { colors } = useTheme();
  const popStyle = useSelectPop(selected);
  return (
    <Pressable
      onPress={() => onToggle(goal.id)}
      style={{
        flexBasis: '47%',
        flexGrow: 1,
        backgroundColor: selected ? colors.emDim : colors.card,
        borderWidth: 1,
        borderColor: selected ? colors.em : colors.border,
        borderRadius: 13,
        paddingVertical: 14,
        paddingHorizontal: 12,
        alignItems: 'center',
      }}
    >
      <Animated.View style={[{ alignItems: 'center' }, popStyle]}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 11,
            backgroundColor: selected ? colors.em : colors.sub,
            borderWidth: 1,
            borderColor: selected ? colors.em : colors.border,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={goal.ic} size={19} color={selected ? '#000' : colors.mutedHi} strokeWidth={2} />
        </View>
        <Text
          style={{
            fontSize: 12,
            color: selected ? colors.em : colors.text,
            fontWeight: '700',
            fontFamily: fonts.bold,
            marginTop: 6,
            letterSpacing: -0.12,
          }}
        >
          {goal.l}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

export default function Onboarding() {
  const { colors } = useTheme();
  const router = useRouter();
  const { setUserName, nickname, protocols, addProtocol, setNutritionGoals, setDemographics } =
    useAppData();
  const { setOnboarded } = useOnboarded();
  const { session } = useSession();
  const [pendingEmail] = usePendingEmail();

  // Where onboarding hands off. A signup pending email confirmation has no
  // session, and this is the first moment the confirm prompt can be shown
  // without the startup gate stealing the route: `username` is set (sign-up
  // step 1) and `onboarded` has just been set true, so the gate falls through
  // every branch. Anyone with a session goes straight Home — an unconfirmed
  // signed-in user is caught by VerifyEmailBanner instead.
  const handoffRoute = (): string =>
    !session && pendingEmail ? '/verify-email' : '/';
  const win = useWinFeedback();

  const [step, setStep] = useState(0);
  const [name, setName] = useState(nickname || '');
  const [exp, setExp] = useState<string | null>(null);
  const [goals, setGoals] = useState<string[]>([]);
  const [current, setCurrent] = useState<string[]>([]);
  const [starter, setStarter] = useState<string | null>(null);

  // Demographics
  const [age, setAge] = useState(28);
  const [gender, setGender] = useState<string | null>(null);
  // Height/weight are held as the RAW STRING being typed, not as numbers. A
  // numeric state forces the box to re-render whatever the last parse produced,
  // so backspacing to empty wrote the default straight back in — the field
  // could never be cleared. Parsing and clamping happen on blur and on submit.
  const [heightUnit, setHeightUnit] = useState<'ft' | 'cm'>('ft');
  const [heightFt, setHeightFt] = useState('5');
  const [heightIn, setHeightIn] = useState('10');
  const [heightCm, setHeightCm] = useState('178');
  const [weightUnit, setWeightUnit] = useState<'lb' | 'kg'>('lb');
  const [weightLb, setWeightLb] = useState('180');
  const [weightKg, setWeightKg] = useState('82');

  // Blur commits: normalize what's there (drop leading zeros, clamp into
  // range), but leave an empty box empty — snapping a blank field back to a
  // default on blur is the same silent overwrite, just later.
  const commitField =
    (raw: string, unit: FieldUnit, set: (v: string) => void) => () => {
      const n = readField(raw, unit);
      set(n === null ? '' : String(n));
    };

  // Resolved body stats in the units the app actually stores (cm/kg), or null
  // while the active fields aren't usable yet. Inches left blank counts as 0 so
  // a flat "6 ft" is a complete answer; feet itself is required.
  const ftValue = readField(heightFt, 'ft');
  const inValue = readField(heightIn, 'in');
  const resolvedHeightCm =
    heightUnit === 'ft'
      ? ftValue === null
        ? null
        : Math.round((ftValue * 12 + (inValue ?? 0)) * 2.54)
      : readField(heightCm, 'cm');
  const resolvedWeightKg =
    weightUnit === 'lb'
      ? (() => {
          const lb = readField(weightLb, 'lb');
          return lb === null ? null : Math.round(lb / 2.205);
        })()
      : readField(weightKg, 'kg');
  const bodyStatsReady = resolvedHeightCm !== null && resolvedWeightKg !== null;

  const next = () => setStep((s) => Math.min(TOTAL - 1, s + 1));
  const back = () => setStep((s) => Math.max(0, s - 1));

  const toggleGoal = (id: string) =>
    setGoals((g) => (g.includes(id) ? g.filter((x) => x !== id) : [...g, id]));
  const toggleCmp = (n: string) =>
    setCurrent((c) => (c.includes(n) ? c.filter((x) => x !== n) : [...c, n]));

  // Mifflin-St Jeor BMR → TDEE → macro targets. Takes the already-resolved
  // cm/kg rather than re-deriving them, so it can't disagree with what finish()
  // stores in demographics.
  const computeNutritionGoals = (cm: number, kg: number): NutritionGoals => {
    const bmr =
      gender === 'female'
        ? 10 * kg + 6.25 * cm - 5 * age - 161
        : 10 * kg + 6.25 * cm - 5 * age + 5;
    const tdee = Math.round(bmr * 1.55); // moderate activity
    return {
      cal: tdee,
      p: Math.round(kg * 2),
      c: Math.round((tdee * 0.4) / 4),
      f: Math.round((tdee * 0.3) / 9),
      fib: 35,
      water: 8,
    };
  };

  const finish = () => {
    // Step 2's Continue is gated on bodyStatsReady, so these are populated by
    // the time finish() is reachable; the fallbacks are purely defensive and
    // match the previous defaults.
    const cm = resolvedHeightCm ?? 178;
    const kg = resolvedWeightKg ?? 82;
    setUserName(name.trim());
    setDemographics({ age, gender: gender as 'male' | 'female' | null, heightCm: cm, weightKg: kg });
    if (gender) setNutritionGoals(computeNutritionGoals(cm, kg));
    // Seed Stack 1 with whatever the user is already running, or the starter.
    // Skipped if a "Stack 1" already exists: finish() is reachable more than
    // once (re-run onboarding, a redirect bouncing back into it), and each pass
    // used to append another identical protocol.
    const compounds = current.length ? current : starter ? STARTER_PROTOCOLS[starter].cmpds : [];
    const hasStackOne = protocols.some((p) => p.name === 'Stack 1');
    if (compounds.length > 0 && !hasStackOne) {
      const items = compounds.map((nm) => {
        const cmp = compoundByName(nm);
        const dose =
          cmp?.unit === 'mcg'
            ? '250mcg'
            : cmp?.unit === 'mg'
              ? '10mg'
              : cmp?.unit === 'IU'
                ? '2IU'
                : '100mg';
        return { compound: nm, dose, freq: 'Daily' };
      });
      addProtocol({ name: 'Stack 1', items, startDate: new Date().toISOString() });
    }
    setOnboarded(true);
    win.big({
      title: 'Welcome to DOSR-AI!',
      icon: 'spark',
      confetti: true,
      line: "You're all set — let's get started.",
    });
    router.replace(handoffRoute() as Parameters<typeof router.replace>[0]);
  };

  const onSkip = () => {
    setOnboarded(true);
    router.replace(handoffRoute() as Parameters<typeof router.replace>[0]);
  };

  // ── Shared styles ──────────────────────────────────────────────────────────
  const stepTitle = {
    fontSize: 24,
    fontWeight: '800' as const,
    fontFamily: fonts.bold,
    color: colors.white,
    letterSpacing: -0.72,
    lineHeight: 27.6,
    marginBottom: 8,
  };
  const stepSub = {
    fontSize: 13,
    color: colors.mutedHi,
    fontFamily: fonts.regular,
    marginBottom: 22,
  };
  const fieldLabel = {
    fontSize: 10,
    color: colors.mutedHi,
    fontWeight: '700' as const,
    fontFamily: fonts.bold,
    letterSpacing: 1,
    textTransform: 'uppercase' as const,
  };
  const numBox = {
    flex: 1,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 11,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row' as const,
    alignItems: 'baseline' as const,
    gap: 6,
  };
  const numInput = {
    flex: 1,
    color: colors.white,
    fontSize: 22,
    fontFamily: fonts.bold,
    fontWeight: '800' as const,
    letterSpacing: -0.44,
    padding: 0,
  };
  const unitSuffix = {
    fontSize: 12,
    color: colors.mutedHi,
    fontWeight: '600' as const,
    fontFamily: fonts.mono,
  };

  // Accent-fill CTA — the web's gradient button reduced to a solid accent fill.
  const primaryBtn = (label: string, onPress: () => void, disabled = false, withArrow = false) => (
    <Bounce
      onPress={onPress}
      disabled={disabled}
      style={{
        width: '100%',
        backgroundColor: disabled ? colors.sub : colors.em,
        paddingVertical: 16,
        minHeight: 52,
        borderRadius: 13,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
      }}
    >
      <Text
        style={{
          fontSize: 15,
          fontWeight: '800',
          fontFamily: fonts.bold,
          letterSpacing: -0.14,
          color: disabled ? colors.muted : '#000',
        }}
      >
        {label}
      </Text>
      {withArrow && (
        <Icon name="arrowR" size={16} color={disabled ? colors.muted : '#000'} strokeWidth={2.5} />
      )}
    </Bounce>
  );

  // Unit toggle (ft/cm, lb/kg).
  const unitToggle = (units: string[], selected: string, onPick: (u: string) => void) => (
    <View
      style={{
        flexDirection: 'row',
        gap: 3,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 8,
        padding: 3,
      }}
    >
      {units.map((u) => (
        <UnitButton key={u} unit={u} selected={selected === u} onPick={onPick} />
      ))}
    </View>
  );

  const under18 = age < 18;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* Header — back chevron, 7 progress pills, Skip */}
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingHorizontal: 22,
            paddingTop: 22,
            paddingBottom: 16,
          }}
        >
          <Pressable
            onPress={back}
            disabled={step === 0}
            hitSlop={6}
            style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: step === 0 ? 0 : 1,
            }}
          >
            <Icon name="chevL" size={18} color={colors.mutedHi} />
          </Pressable>
          <View style={{ flexDirection: 'row', gap: 5 }}>
            {Array.from({ length: TOTAL }).map((_, i) => (
              <StepDot key={i} index={i} step={step} />
            ))}
          </View>
          <Pressable
            onPress={onSkip}
            hitSlop={6}
            style={{
              paddingVertical: 12,
              paddingHorizontal: 16,
              minHeight: 44,
              justifyContent: 'center',
            }}
          >
            <Text
              style={{
                color: colors.mutedHi,
                fontSize: 12,
                fontWeight: '700',
                fontFamily: fonts.bold,
                letterSpacing: 0.48,
              }}
            >
              Skip
            </Text>
          </Pressable>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 8, paddingBottom: 32 }}
          keyboardShouldPersistTaps="handled"
        >
          <Animated.View key={step} entering={FadeIn.duration(400)}>
            {/* ── Step 0 — welcome ─────────────────────────────────────── */}
            {step === 0 && (
              <View style={{ alignItems: 'center', paddingTop: 40 }}>
                <View style={{ marginBottom: 18 }}>
                  <DosrLogo size={140} />
                </View>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'baseline',
                    justifyContent: 'center',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <Text
                    style={{
                      fontSize: 32,
                      fontWeight: '700',
                      color: '#E8F0EA',
                      fontFamily: fonts.bold,
                      letterSpacing: -1.28,
                      lineHeight: 33.6,
                    }}
                  >
                    Welcome to
                  </Text>
                  <DosrWordmark size={32} />
                </View>
                <Text
                  style={{
                    fontSize: 14,
                    color: colors.mutedHi,
                    fontFamily: fonts.regular,
                    marginTop: 14,
                    lineHeight: 21.7,
                    maxWidth: 280,
                    textAlign: 'center',
                  }}
                >
                  The most precise peptide tracker built for serious researchers. Let&apos;s set
                  you up in under a minute.
                </Text>
                <View style={{ marginTop: 36, width: '100%' }}>
                  {primaryBtn('Get Started', next, false, true)}
                </View>
              </View>
            )}

            {/* ── Step 1 — name + experience ───────────────────────────── */}
            {step === 1 && (
              <View>
                <Text style={stepTitle}>What should we call you?</Text>
                <Text style={stepSub}>And how experienced are you with peptides?</Text>

                <View style={{ position: 'relative', marginBottom: 20 }}>
                  <TextInput
                    value={name}
                    onChangeText={setName}
                    placeholder="Your name"
                    placeholderTextColor={colors.muted}
                    autoFocus
                    maxLength={40}
                    style={{
                      width: '100%',
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: name.trim() ? colors.em : colors.border,
                      borderRadius: 11,
                      paddingVertical: 14,
                      paddingHorizontal: 15,
                      color: colors.white,
                      fontSize: 14,
                      fontFamily: fonts.regular,
                      fontWeight: '500',
                    }}
                  />
                  {!name.trim() && (
                    <View
                      style={{
                        position: 'absolute',
                        right: 14,
                        top: 0,
                        bottom: 0,
                        justifyContent: 'center',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 9.5,
                          color: colors.muted,
                          fontWeight: '700',
                          fontFamily: fonts.bold,
                          letterSpacing: 0.76,
                          textTransform: 'uppercase',
                        }}
                      >
                        Required
                      </Text>
                    </View>
                  )}
                </View>

                <Text style={[fieldLabel, { marginBottom: 10 }]}>Experience Level</Text>
                <View style={{ gap: 8 }}>
                  {EXP_OPTIONS.map((o) => {
                    const sel = exp === o.id;
                    return (
                      <Pressable
                        key={o.id}
                        onPress={() => setExp(o.id)}
                        style={{
                          backgroundColor: sel ? colors.cardHi : colors.card,
                          borderWidth: 1,
                          borderColor: sel ? colors.em : colors.border,
                          borderRadius: 13,
                          paddingVertical: 14,
                          paddingHorizontal: 15,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 13,
                        }}
                      >
                        <View
                          style={{
                            width: 38,
                            height: 38,
                            borderRadius: 10,
                            backgroundColor: sel ? colors.em : colors.sub,
                            borderWidth: 1,
                            borderColor: sel ? colors.em : colors.border,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Icon name={o.ic} size={17} color={sel ? '#000' : colors.mutedHi} strokeWidth={2} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text
                            style={{
                              fontSize: 14,
                              fontWeight: '700',
                              color: colors.white,
                              fontFamily: fonts.bold,
                              letterSpacing: -0.21,
                            }}
                          >
                            {o.l}
                          </Text>
                          <Text
                            style={{
                              fontSize: 11.5,
                              color: colors.mutedHi,
                              fontFamily: fonts.regular,
                              marginTop: 2,
                              lineHeight: 16.1,
                            }}
                          >
                            {o.sub}
                          </Text>
                        </View>
                        {sel && (
                          <View
                            style={{
                              width: 20,
                              height: 20,
                              borderRadius: 10,
                              backgroundColor: colors.em,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Icon name="check" size={12} color="#000" strokeWidth={3} />
                          </View>
                        )}
                      </Pressable>
                    );
                  })}
                </View>

                <View style={{ marginTop: 28 }}>
                  {primaryBtn('Continue', next, !name.trim() || !exp)}
                </View>
              </View>
            )}

            {/* ── Step 2 — demographics ────────────────────────────────── */}
            {step === 2 && (
              <View>
                <Text style={stepTitle}>About you</Text>
                <Text style={stepSub}>So we can personalize calories, macros, and dose math.</Text>

                {/* Age */}
                <View style={{ marginBottom: 20 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                      marginBottom: 9,
                    }}
                  >
                    <Text style={fieldLabel}>Age</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
                      <Text
                        style={{
                          fontSize: 28,
                          color: under18 ? '#fb7185' : colors.white,
                          fontWeight: '800',
                          fontFamily: fonts.bold,
                          letterSpacing: -0.84,
                        }}
                      >
                        {age}
                      </Text>
                      <Text
                        style={{
                          fontSize: 11,
                          color: colors.mutedHi,
                          fontWeight: '600',
                          fontFamily: fonts.mono,
                        }}
                      >
                        yrs
                      </Text>
                    </View>
                  </View>
                  <AgeSlider
                    value={age}
                    onChange={setAge}
                    accentColor={under18 ? '#fb7185' : colors.em}
                    trackColor={colors.sub}
                  />
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      marginTop: 5,
                    }}
                  >
                    {['0', '50', '100'].map((t) => (
                      <Text
                        key={t}
                        style={{
                          fontSize: 9.5,
                          color: colors.mutedHi,
                          fontFamily: fonts.mono,
                          fontWeight: '600',
                        }}
                      >
                        {t}
                      </Text>
                    ))}
                  </View>
                  {under18 && (
                    <View
                      style={{
                        marginTop: 10,
                        paddingVertical: 9,
                        paddingHorizontal: 11,
                        backgroundColor: 'rgba(251,113,133,0.1)',
                        borderWidth: 1,
                        borderColor: 'rgba(251,113,133,0.3)',
                        borderRadius: 9,
                        flexDirection: 'row',
                        alignItems: 'flex-start',
                        gap: 8,
                      }}
                    >
                      <Icon name="warn" size={13} color="#fb7185" strokeWidth={2} />
                      <Text
                        style={{
                          flex: 1,
                          fontSize: 11,
                          color: '#fb7185',
                          fontFamily: fonts.bold,
                          fontWeight: '600',
                          lineHeight: 15.95,
                        }}
                      >
                        You must be 18 or older to use DOSR-AI. Please adjust your age to
                        continue.
                      </Text>
                    </View>
                  )}
                </View>

                {/* Gender */}
                <View style={{ marginBottom: 20 }}>
                  <Text style={[fieldLabel, { marginBottom: 9 }]}>Gender</Text>
                  <View style={{ flexDirection: 'row', gap: 7 }}>
                    {[
                      { id: 'male', l: 'Male', e: '♂' },
                      { id: 'female', l: 'Female', e: '♀' },
                    ].map((g) => {
                      const sel = gender === g.id;
                      return (
                        <Pressable
                          key={g.id}
                          onPress={() => setGender(g.id)}
                          hitSlop={6}
                          style={{
                            flex: 1,
                            backgroundColor: sel ? colors.em : colors.card,
                            borderWidth: 1,
                            borderColor: sel ? 'transparent' : colors.border,
                            borderRadius: 11,
                            paddingVertical: 12,
                            paddingHorizontal: 6,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 6,
                          }}
                        >
                          <Text style={{ fontSize: 16, color: sel ? '#000' : colors.text }}>
                            {g.e}
                          </Text>
                          <Text
                            style={{
                              fontSize: 12.5,
                              fontWeight: '800',
                              fontFamily: fonts.bold,
                              letterSpacing: -0.125,
                              color: sel ? '#000' : colors.text,
                            }}
                          >
                            {g.l}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {/* Height */}
                <View style={{ marginBottom: 20 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 9,
                    }}
                  >
                    <Text style={fieldLabel}>Height</Text>
                    {unitToggle(['ft', 'cm'], heightUnit, (u) => setHeightUnit(u as 'ft' | 'cm'))}
                  </View>
                  {heightUnit === 'ft' ? (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <View style={numBox}>
                        <TextInput
                          keyboardType="number-pad"
                          value={heightFt}
                          onChangeText={(t) => setHeightFt(digitsOnly(t))}
                          onBlur={commitField(heightFt, 'ft', setHeightFt)}
                          selectTextOnFocus
                          maxLength={1}
                          placeholder="5"
                          placeholderTextColor={colors.muted}
                          style={numInput}
                        />
                        <Text style={unitSuffix}>ft</Text>
                      </View>
                      <View style={numBox}>
                        <TextInput
                          keyboardType="number-pad"
                          value={heightIn}
                          onChangeText={(t) => setHeightIn(digitsOnly(t))}
                          onBlur={commitField(heightIn, 'in', setHeightIn)}
                          selectTextOnFocus
                          maxLength={2}
                          placeholder="0"
                          placeholderTextColor={colors.muted}
                          style={numInput}
                        />
                        <Text style={unitSuffix}>in</Text>
                      </View>
                    </View>
                  ) : (
                    <View style={numBox}>
                      <TextInput
                        keyboardType="number-pad"
                        value={heightCm}
                        onChangeText={(t) => setHeightCm(digitsOnly(t))}
                        onBlur={commitField(heightCm, 'cm', setHeightCm)}
                        selectTextOnFocus
                        maxLength={3}
                        placeholder="178"
                        placeholderTextColor={colors.muted}
                        style={numInput}
                      />
                      <Text style={unitSuffix}>cm</Text>
                    </View>
                  )}
                </View>

                {/* Weight */}
                <View style={{ marginBottom: 24 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 9,
                    }}
                  >
                    <Text style={fieldLabel}>Weight</Text>
                    {unitToggle(['lb', 'kg'], weightUnit, (u) => setWeightUnit(u as 'lb' | 'kg'))}
                  </View>
                  {weightUnit === 'lb' ? (
                    <View style={numBox}>
                      <TextInput
                        keyboardType="number-pad"
                        value={weightLb}
                        onChangeText={(t) => setWeightLb(digitsOnly(t))}
                        onBlur={commitField(weightLb, 'lb', setWeightLb)}
                        selectTextOnFocus
                        maxLength={3}
                        placeholder="180"
                        placeholderTextColor={colors.muted}
                        style={numInput}
                      />
                      <Text style={unitSuffix}>lb</Text>
                    </View>
                  ) : (
                    <View style={numBox}>
                      <TextInput
                        keyboardType="number-pad"
                        value={weightKg}
                        onChangeText={(t) => setWeightKg(digitsOnly(t))}
                        onBlur={commitField(weightKg, 'kg', setWeightKg)}
                        selectTextOnFocus
                        maxLength={3}
                        placeholder="82"
                        placeholderTextColor={colors.muted}
                        style={numInput}
                      />
                      <Text style={unitSuffix}>kg</Text>
                    </View>
                  )}
                </View>

                {/* Age guard */}
                {under18 && (
                  <View
                    style={{
                      backgroundColor: 'rgba(239,68,68,0.1)',
                      borderWidth: 1,
                      borderColor: 'rgba(239,68,68,0.32)',
                      borderRadius: 10,
                      paddingVertical: 10,
                      paddingHorizontal: 12,
                      marginBottom: 14,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <Icon name="warn" size={14} color="#ef4444" />
                    <Text
                      style={{
                        fontSize: 11.5,
                        color: '#ef4444',
                        fontFamily: fonts.bold,
                        fontWeight: '700',
                      }}
                    >
                      You must be 18 or older to use DOSR.
                    </Text>
                  </View>
                )}

                {/* Blank height/weight blocks Continue rather than being
                    back-filled with a default — 5'10"/180 lb silently standing
                    in for a real body stat would feed the whole TDEE/macro
                    calculation. Says why, so the disabled button isn't a
                    mystery. */}
                {!under18 && !bodyStatsReady && (
                  <View
                    style={{
                      backgroundColor: 'rgba(251,191,36,0.1)',
                      borderWidth: 1,
                      borderColor: 'rgba(251,191,36,0.3)',
                      borderRadius: 10,
                      paddingVertical: 10,
                      paddingHorizontal: 12,
                      marginBottom: 14,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <Icon name="warn" size={14} color="#fbbf24" />
                    <Text
                      style={{
                        flex: 1,
                        fontSize: 11.5,
                        color: '#fbbf24',
                        fontFamily: fonts.bold,
                        fontWeight: '600',
                        lineHeight: 16,
                      }}
                    >
                      {heightUnit === 'ft'
                        ? 'Enter your height (4–7 ft) and weight to continue.'
                        : 'Enter your height (120–250 cm) and weight to continue.'}
                    </Text>
                  </View>
                )}

                {primaryBtn('Continue', next, under18 || !gender || !bodyStatsReady)}
              </View>
            )}

            {/* ── Step 3 — goals ───────────────────────────────────────── */}
            {step === 3 && (
              <View>
                <Text style={stepTitle}>What are your goals?</Text>
                <Text style={stepSub}>Select all that apply — we&apos;ll tailor your dashboard.</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>
                  {GOAL_OPTIONS.map((g) => (
                    <GoalChip
                      key={g.id}
                      goal={g}
                      selected={goals.includes(g.id)}
                      onToggle={toggleGoal}
                    />
                  ))}
                </View>
                <Text
                  style={{
                    marginTop: 24,
                    fontSize: 11,
                    color: colors.mutedHi,
                    fontFamily: fonts.regular,
                    textAlign: 'center',
                  }}
                >
                  {goals.length} selected
                </Text>
                <View style={{ marginTop: 16 }}>
                  {primaryBtn('Continue', next, goals.length === 0)}
                </View>
              </View>
            )}

            {/* ── Step 4 — current compounds ───────────────────────────── */}
            {step === 4 && (
              <View>
                <Text style={stepTitle}>Currently running anything?</Text>
                <Text style={stepSub}>
                  Tap any compounds you&apos;re already on. Skip if starting fresh.
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {COMMON_COMPOUNDS.map((n) => {
                    const sel = current.includes(n);
                    return (
                      <Pressable
                        key={n}
                        onPress={() => toggleCmp(n)}
                        hitSlop={6}
                        style={{
                          backgroundColor: sel ? colors.emDim : colors.card,
                          borderWidth: 1,
                          borderColor: sel ? colors.em : colors.border,
                          borderRadius: 9,
                          paddingVertical: 9,
                          paddingHorizontal: 13,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '600',
                            fontFamily: fonts.regular,
                            color: sel ? colors.em : colors.text,
                            letterSpacing: -0.12,
                          }}
                        >
                          {n}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={{ marginTop: 24 }}>{primaryBtn('Continue', next)}</View>
              </View>
            )}

            {/* ── Step 5 — starter protocol ────────────────────────────── */}
            {step === 5 && (
              <View>
                <Text style={stepTitle}>Starter protocol?</Text>
                <Text style={stepSub}>
                  We&apos;ll pre-fill your library with these compounds. You can change anything
                  later.
                </Text>
                <View style={{ gap: 9 }}>
                  {Object.entries(STARTER_PROTOCOLS).map(([k, p]) => {
                    const sel = starter === k;
                    return (
                      <Pressable
                        key={k}
                        onPress={() => setStarter(sel ? null : k)}
                        style={{
                          backgroundColor: sel ? colors.cardHi : colors.card,
                          borderWidth: 1,
                          borderColor: sel ? colors.em : colors.border,
                          borderRadius: 13,
                          paddingVertical: 13,
                          paddingHorizontal: 14,
                        }}
                      >
                        <View
                          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}
                        >
                          <View style={{ flex: 1 }}>
                            <Text
                              style={{
                                fontSize: 14,
                                fontWeight: '700',
                                color: colors.white,
                                fontFamily: fonts.bold,
                                letterSpacing: -0.21,
                              }}
                            >
                              {p.l}
                            </Text>
                            <Text
                              style={{
                                fontSize: 11.5,
                                color: colors.mutedHi,
                                fontFamily: fonts.regular,
                                marginTop: 1.5,
                              }}
                            >
                              {p.sub}
                            </Text>
                            <View
                              style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 8 }}
                            >
                              {p.cmpds.map((c) => (
                                <Text
                                  key={c}
                                  style={{
                                    fontSize: 9.5,
                                    fontFamily: fonts.mono,
                                    color: sel ? colors.em : colors.mutedHi,
                                    backgroundColor: sel ? colors.emDim : colors.surface,
                                    paddingVertical: 2,
                                    paddingHorizontal: 7,
                                    borderRadius: 5,
                                    fontWeight: '600',
                                    letterSpacing: 0.19,
                                    overflow: 'hidden',
                                  }}
                                >
                                  {c}
                                </Text>
                              ))}
                            </View>
                          </View>
                          {sel && (
                            <View
                              style={{
                                width: 20,
                                height: 20,
                                borderRadius: 10,
                                backgroundColor: colors.em,
                                alignItems: 'center',
                                justifyContent: 'center',
                                marginLeft: 8,
                              }}
                            >
                              <Icon name="check" size={12} color="#000" strokeWidth={3} />
                            </View>
                          )}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={{ marginTop: 24 }}>{primaryBtn('Continue', next)}</View>
              </View>
            )}

            {/* ── Step 6 — done ────────────────────────────────────────── */}
            {step === 6 && (
              <View style={{ alignItems: 'center', paddingTop: 40 }}>
                <View
                  style={{
                    width: 80,
                    height: 80,
                    borderRadius: 40,
                    backgroundColor: colors.em,
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: 18,
                  }}
                >
                  <Icon name="check" size={38} color="#000" strokeWidth={3} />
                </View>
                <Text
                  style={{
                    fontSize: 28,
                    fontWeight: '800',
                    color: colors.white,
                    fontFamily: fonts.bold,
                    letterSpacing: -0.84,
                  }}
                >
                  You&apos;re all set!
                </Text>
                <Text
                  style={{
                    fontSize: 13,
                    color: colors.mutedHi,
                    fontFamily: fonts.regular,
                    marginTop: 10,
                    lineHeight: 20.15,
                    maxWidth: 280,
                    textAlign: 'center',
                  }}
                >
                  Your dashboard is configured around your goals. Tap below to start tracking.
                </Text>

                {/* Summary */}
                <View
                  style={{
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 14,
                    paddingVertical: 14,
                    paddingHorizontal: 16,
                    marginTop: 24,
                    width: '100%',
                  }}
                >
                  <Text style={[fieldLabel, { marginBottom: 10 }]}>Your setup</Text>
                  <View style={{ gap: 7 }}>
                    {[
                      { l: 'Name', v: name || 'Friend' },
                      {
                        l: 'Experience',
                        v: exp === 'new' ? 'New' : exp === 'some' ? 'Some experience' : 'Advanced',
                      },
                      { l: 'Goals', v: goals.length ? `${goals.length} selected` : '—' },
                      {
                        l: 'Starting',
                        v: `${
                          current.length || (starter ? STARTER_PROTOCOLS[starter].cmpds.length : 0)
                        } compounds`,
                      },
                    ].map((s) => (
                      <View
                        key={s.l}
                        style={{
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 11.5,
                            color: colors.mutedHi,
                            fontFamily: fonts.regular,
                            fontWeight: '600',
                          }}
                        >
                          {s.l}
                        </Text>
                        <Text
                          style={{
                            fontSize: 12.5,
                            color: colors.white,
                            fontFamily: fonts.bold,
                            fontWeight: '700',
                            letterSpacing: -0.125,
                          }}
                        >
                          {s.v}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>

                <View style={{ marginTop: 28, width: '100%' }}>
                  {primaryBtn('Open my dashboard', finish, false, true)}
                </View>
              </View>
            )}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
