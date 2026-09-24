// Progress — body-weight trend with drag-to-scrub chart, progress photos,
// and a Lifts tab (1RM tracking, plateau detection, rep-max calculator).
// Ported fresh from the web build's ProgressScreen (App.jsx.txt:16782) plus
// its RepMaxCalc, LogLiftModal and CustomExerciseModal.
import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
  runOnJS,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Polygon,
  Polyline,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useRouter } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';
import { haptic } from '../../lib/haptics';
import { fonts } from '../../lib/theme';
import { useMascot } from '../../components/Mascot';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { Icon, type IconName } from '../../components/Icon';
import { SignedImage } from '../../components/SignedImage';
import { DatePickerField } from '../../components/DatePickerField';
import { Bounce } from '../../components/Bounce';
import { useSelectPop } from '../../components/SelectPop';
import { MOTION } from '../../lib/motion';
import { useWinFeedback } from '../../components/winFeedback';
import {
  LIFT_EXERCISES,
  LIFT_EQUIP_LABEL,
  estimate1RM,
  sessionVolume,
  sessionBest1RM,
  type CustomExercise,
  type LiftSession,
  type LiftSet,
  type WeightEntry,
} from '../../lib/lifts';
import { useAppData } from '../../lib/AppDataContext';
import { localDateStr, parseLocalDate } from '../../lib/dates';

// v-next: flip true once the Social PostComposer is wired so progress photos can
// be shared (see the TODO in the photo-card footer). Until then the "Share"
// button is a no-op stub, so we don't render it.
const SOCIAL_SHARE_ENABLED = false;

const kgToLb = (kg: number) => kg * 2.20462;
const lbToKg = (lb: number) => lb / 2.20462;
const todayStr = () => localDateStr();

// ── Weight chart — draggable line+area graph ─────────────────────────────────
function WeightChart({
  weights,
  probeIdx,
  onProbe,
  fmtW,
  weightUnit,
}: {
  weights: WeightEntry[];
  probeIdx: number | null;
  onProbe: (i: number | null) => void;
  fmtW: (kg: number, d?: number) => string;
  weightUnit: string;
}) {
  const { colors } = useTheme();
  const W = 320;
  const H = 130;
  const padL = 4;
  const padR = 4;
  const padT = 8;
  const padB = 22;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;
  const minW = Math.min(...weights.map((w) => w.kg)) - 0.5;
  const maxW = Math.max(...weights.map((w) => w.kg)) + 0.5;
  const xFor = (i: number) =>
    weights.length <= 1 ? padL + innerW / 2 : padL + (i / (weights.length - 1)) * innerW;
  const yFor = (kg: number) =>
    maxW === minW ? padT + innerH / 2 : padT + innerH - ((kg - minW) / (maxW - minW)) * innerH;

  const [cw, setCw] = useState(0);
  const probed =
    probeIdx != null && probeIdx >= 0 && probeIdx < weights.length ? weights[probeIdx] : null;

  // Map a local touch x into the nearest weight-log index — the web's
  // onChartProbe, which converts clientX into a data-point index.
  const probe = (px: number) => {
    if (cw <= 0) return;
    const ratio = Math.max(0, Math.min(1, px / cw));
    const idx = Math.round(
      (((ratio * W) - padL) / Math.max(1, innerW)) * Math.max(1, weights.length - 1),
    );
    onProbe(Math.max(0, Math.min(weights.length - 1, idx)));
  };
  const pan = Gesture.Pan()
    .onBegin((e) => runOnJS(probe)(e.x))
    .onUpdate((e) => runOnJS(probe)(e.x))
    .onFinalize(() => runOnJS(onProbe)(null));

  const linePts = weights.map((w, i) => `${xFor(i).toFixed(1)},${yFor(w.kg).toFixed(1)}`).join(' ');
  const polyPts = `${xFor(0).toFixed(1)},${(padT + innerH).toFixed(1)} ${linePts} ${xFor(
    weights.length - 1,
  ).toFixed(1)},${(padT + innerH).toFixed(1)}`;

  return (
    <GestureDetector gesture={pan}>
      <View
        style={{ width: '100%', aspectRatio: W / H }}
        onLayout={(e) => setCw(e.nativeEvent.layout.width)}
      >
        <Svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%">
          <Defs>
            <LinearGradient id="weightFill" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor={colors.em} stopOpacity={0.4} />
              <Stop offset="100%" stopColor={colors.em} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          {weights.length > 1 && (
            <>
              <Polygon points={polyPts} fill="url(#weightFill)" />
              <Polyline
                points={linePts}
                fill="none"
                stroke={colors.em}
                strokeWidth={1.8}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </>
          )}
          {weights.map((w, i) => (
            <Circle
              key={w.date}
              cx={xFor(i)}
              cy={yFor(w.kg)}
              r={probeIdx === i ? 4.5 : 2.5}
              fill={colors.em}
              opacity={probeIdx == null || probeIdx === i ? 1 : 0.45}
            />
          ))}
          {probed && probeIdx != null && (
            <>
              <Line
                x1={xFor(probeIdx)}
                y1={padT}
                x2={xFor(probeIdx)}
                y2={padT + innerH}
                stroke={colors.em}
                strokeWidth={1}
                strokeDasharray="3,3"
                opacity={0.6}
              />
              <SvgText
                x={xFor(probeIdx)}
                y={H - 6}
                fontSize={9}
                fill={colors.em}
                fontFamily={fonts.mono}
                fontWeight="700"
                textAnchor="middle"
              >
                {`${fmtW(probed.kg)}${weightUnit}`}
              </SvgText>
            </>
          )}
        </Svg>
      </View>
    </GestureDetector>
  );
}

// ── Lift 1RM chart — static line+area graph ──────────────────────────────────
function LiftChart({ rms }: { rms: number[] }) {
  const { colors } = useTheme();
  const W = 320;
  const H = 110;
  const padL = 6;
  const padR = 6;
  const padT = 8;
  const padB = 8;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;
  const minR = Math.max(0, Math.min(...rms) - 5);
  const maxR = Math.max(...rms) + 5;
  const xFor = (i: number) => (rms.length <= 1 ? padL + innerW / 2 : padL + (i / (rms.length - 1)) * innerW);
  const yFor = (r: number) =>
    maxR === minR ? padT + innerH / 2 : padT + innerH - ((r - minR) / (maxR - minR)) * innerH;
  const linePts = rms.map((r, i) => `${xFor(i).toFixed(1)},${yFor(r).toFixed(1)}`).join(' ');
  const polyPts = `${xFor(0).toFixed(1)},${(padT + innerH).toFixed(1)} ${linePts} ${xFor(
    rms.length - 1,
  ).toFixed(1)},${(padT + innerH).toFixed(1)}`;

  return (
    <View style={{ width: '100%', aspectRatio: W / H, marginTop: 6 }}>
      <Svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%">
        <Defs>
          <LinearGradient id="liftFill" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor={colors.em} stopOpacity={0.4} />
            <Stop offset="100%" stopColor={colors.em} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Polygon points={polyPts} fill="url(#liftFill)" />
        <Polyline
          points={linePts}
          fill="none"
          stroke={colors.em}
          strokeWidth={1.8}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {rms.map((r, i) => (
          <Circle
            key={i}
            cx={xFor(i)}
            cy={yFor(r)}
            r={i === rms.length - 1 ? 3.5 : 2.5}
            fill={colors.em}
          />
        ))}
      </Svg>
    </View>
  );
}

// ── Rep-max calculator — inline collapsible card ─────────────────────────────
function RepMaxCalc({ weightUnit }: { weightUnit: string }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [weight, setWeight] = useState('100');
  const [reps, setReps] = useState('5');

  const w = parseFloat(weight) || 0;
  const r = parseInt(reps, 10) || 0;

  const epley1RM = r >= 1 ? w * (1 + r / 30) : 0;
  const brzycki1RM = r >= 1 && r < 37 ? (w * 36) / (37 - r) : 0;
  const lombardi1RM = r >= 1 ? w * Math.pow(r, 0.1) : 0;
  const avg1RM = r >= 1 ? Math.round((epley1RM + brzycki1RM + lombardi1RM) / 3) : 0;

  const targetRepRanges = [1, 2, 3, 5, 8, 10, 12];
  const weightForReps = (target: number) =>
    avg1RM > 0 ? Math.round((avg1RM / (1 + target / 30)) * 2) / 2 : 0;

  const valid = w > 0 && r > 0 && r < 37;

  return (
    <View
      style={{
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 13,
        overflow: 'hidden',
      }}
    >
      <Pressable
        onPress={() => {
          haptic('tick');
          setOpen((o) => !o);
        }}
        style={{
          paddingVertical: 12,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <View
            style={{
              width: 30,
              height: 30,
              borderRadius: 8,
              backgroundColor: colors.emDim,
              borderWidth: 1,
              borderColor: colors.emLine,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="calc" size={15} color={colors.em} strokeWidth={2} />
          </View>
          <View>
            <Text
              style={{
                fontSize: 12.5,
                color: colors.white,
                fontWeight: '700',
                fontFamily: fonts.bold,
                letterSpacing: -0.125,
              }}
            >
              Rep max calculator
            </Text>
            <Text
              style={{
                fontSize: 10.5,
                color: colors.mutedHi,
                fontFamily: fonts.mono,
                marginTop: 1,
                fontWeight: '500',
              }}
            >
              Estimate 1RM and target weights
            </Text>
          </View>
        </View>
        <Icon name="chevR" size={13} color={colors.mutedHi} />
      </Pressable>

      {open && (
        <Animated.View
          entering={FadeIn.duration(240)}
          style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 10 }}
        >
          {/* Inputs */}
          <View style={{ flexDirection: 'row', gap: 7 }}>
            {[
              { l: `Weight (${weightUnit})`, v: weight, set: setWeight, kb: 'decimal-pad' as const },
              { l: 'Reps', v: reps, set: setReps, kb: 'number-pad' as const },
            ].map((f) => (
              <View key={f.l} style={{ flex: 1 }}>
                <Text
                  style={{
                    fontSize: 9.5,
                    color: colors.mutedHi,
                    fontWeight: '700',
                    fontFamily: fonts.bold,
                    letterSpacing: 0.95,
                    textTransform: 'uppercase',
                    marginBottom: 5,
                  }}
                >
                  {f.l}
                </Text>
                <TextInput
                  value={f.v}
                  onChangeText={f.set}
                  keyboardType={f.kb}
                  style={{
                    backgroundColor: colors.bg,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 9,
                    paddingVertical: 9,
                    paddingHorizontal: 11,
                    color: colors.white,
                    fontSize: 15,
                    fontWeight: '700',
                    fontFamily: fonts.mono,
                    textAlign: 'center',
                  }}
                />
              </View>
            ))}
          </View>

          {valid ? (
            <>
              {/* Headline 1RM */}
              <View
                style={{
                  backgroundColor: colors.emDim,
                  borderWidth: 1,
                  borderColor: colors.emLine,
                  borderRadius: 11,
                  paddingVertical: 11,
                  paddingHorizontal: 13,
                }}
              >
                <Text
                  style={{
                    fontSize: 9.5,
                    color: colors.em,
                    fontWeight: '700',
                    fontFamily: fonts.bold,
                    letterSpacing: 0.95,
                    textTransform: 'uppercase',
                  }}
                >
                  Estimated 1RM
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5, marginTop: 3 }}>
                  <Text
                    style={{
                      fontSize: 30,
                      color: colors.em,
                      fontWeight: '800',
                      fontFamily: fonts.mono,
                      letterSpacing: -0.9,
                    }}
                  >
                    {avg1RM}
                  </Text>
                  <Text style={{ fontSize: 12, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}>
                    {weightUnit} avg
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 11, marginTop: 7, flexWrap: 'wrap' }}>
                  <Text style={{ fontSize: 10, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
                    Epley {Math.round(epley1RM)}
                  </Text>
                  <Text style={{ fontSize: 10, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
                    · Brzycki {Math.round(brzycki1RM)}
                  </Text>
                  <Text style={{ fontSize: 10, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
                    · Lombardi {Math.round(lombardi1RM)}
                  </Text>
                </View>
              </View>

              {/* Estimated max at rep ranges */}
              <View>
                <Text
                  style={{
                    fontSize: 9.5,
                    color: colors.mutedHi,
                    fontWeight: '700',
                    fontFamily: fonts.bold,
                    letterSpacing: 0.95,
                    textTransform: 'uppercase',
                    marginBottom: 6,
                  }}
                >
                  Estimated max at
                </Text>
                <View style={{ flexDirection: 'row', gap: 4 }}>
                  {targetRepRanges.map((t) => (
                    <View
                      key={t}
                      style={{
                        flex: 1,
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: 7,
                        paddingVertical: 7,
                        paddingHorizontal: 2,
                        alignItems: 'center',
                      }}
                    >
                      <Text style={{ fontSize: 9, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.mono }}>
                        {t}RM
                      </Text>
                      <Text
                        style={{
                          fontSize: 11,
                          color: colors.white,
                          fontWeight: '800',
                          fontFamily: fonts.mono,
                          marginTop: 2,
                          letterSpacing: -0.22,
                        }}
                      >
                        {weightForReps(t)}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>

              <Text style={{ fontSize: 9.5, color: colors.mutedHi, fontFamily: fonts.regular, lineHeight: 14.25, fontWeight: '500' }}>
                Estimates are most accurate at 2–10 reps. Above 10 reps the formulas diverge
                significantly.
              </Text>
            </>
          ) : (
            <Text
              style={{
                fontSize: 11,
                color: colors.mutedHi,
                textAlign: 'center',
                paddingVertical: 8,
                fontFamily: fonts.regular,
              }}
            >
              Enter weight and reps (1–36) to calculate.
            </Text>
          )}
        </Animated.View>
      )}
    </View>
  );
}

// ── Custom exercise bottom sheet ─────────────────────────────────────────────
const MUSCLES = [
  'Chest', 'Shoulders', 'Triceps', 'Back', 'Biceps', 'Forearms', 'Quads',
  'Hamstrings', 'Glutes', 'Calves', 'Core', 'Cardio', 'Other',
];
const EQUIPS = [
  { id: 'barbell', l: 'Barbell' },
  { id: 'dumbbell', l: 'Dumbbell' },
  { id: 'machine', l: 'Machine' },
  { id: 'cable', l: 'Cable' },
  { id: 'bw', l: 'Bodyweight' },
];

function CustomExerciseSheet({
  onClose,
  onSave,
}: {
  onClose: () => void;
  onSave: (ex: CustomExercise) => void;
}) {
  const { colors } = useTheme();
  const [name, setName] = useState('');
  const [muscle, setMuscle] = useState('Chest');
  const [equip, setEquip] = useState('barbell');
  const valid = name.trim().length >= 2;

  const muscleToCat = (m: string) =>
    ['Chest', 'Shoulders', 'Triceps'].includes(m)
      ? 'push'
      : ['Back', 'Biceps', 'Forearms'].includes(m)
        ? 'pull'
        : ['Quads', 'Hamstrings', 'Glutes', 'Calves'].includes(m)
          ? 'legs'
          : 'core';

  const save = () => {
    if (!valid) return;
    haptic('medium');
    onSave({
      id: `cu_${Date.now()}`,
      l: name.trim(),
      cat: muscleToCat(muscle),
      muscle,
      equip,
    });
  };

  const labelStyle = {
    fontSize: 10,
    color: colors.mutedHi,
    fontWeight: '700' as const,
    fontFamily: fonts.bold,
    letterSpacing: 1,
    textTransform: 'uppercase' as const,
    marginBottom: 6,
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: colors.border,
              maxHeight: '85%',
            }}
          >
            <ScrollView
              contentContainerStyle={{ paddingTop: 22, paddingHorizontal: 20, paddingBottom: 28 }}
              keyboardShouldPersistTaps="handled"
            >
              <View
                style={{
                  width: 40,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: colors.border,
                  alignSelf: 'center',
                  marginBottom: 16,
                }}
              />
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  marginBottom: 18,
                }}
              >
                <View>
                  <Text
                    style={{
                      fontSize: 11,
                      color: colors.mutedHi,
                      fontWeight: '600',
                      fontFamily: fonts.bold,
                      letterSpacing: 1.1,
                      textTransform: 'uppercase',
                    }}
                  >
                    Custom
                  </Text>
                  <Text
                    style={{
                      fontSize: 22,
                      fontWeight: '800',
                      color: colors.white,
                      fontFamily: fonts.bold,
                      letterSpacing: -0.55,
                      marginTop: 2,
                    }}
                  >
                    Add exercise
                  </Text>
                </View>
                <Pressable
                  onPress={onClose}
                  hitSlop={6}
                  style={{
                    backgroundColor: colors.sub,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 9,
                    width: 36,
                    height: 36,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="x" size={14} color={colors.muted} />
                </Pressable>
              </View>

              <View style={{ marginBottom: 14 }}>
                <Text style={labelStyle}>Exercise name</Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="e.g. Cable Pullover, Trap Bar Carry"
                  placeholderTextColor={colors.muted}
                  autoFocus
                  style={{
                    backgroundColor: colors.bg,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 10,
                    paddingVertical: 11,
                    paddingHorizontal: 13,
                    color: colors.white,
                    fontSize: 13.5,
                    fontFamily: fonts.regular,
                    fontWeight: '500',
                  }}
                />
              </View>

              <View style={{ marginBottom: 14 }}>
                <Text style={labelStyle}>Muscle group</Text>
                <View style={{ flexDirection: 'row', gap: 5, flexWrap: 'wrap' }}>
                  {MUSCLES.map((m) => {
                    const sel = muscle === m;
                    return (
                      <Pressable
                        key={m}
                        onPress={() => setMuscle(m)}
                        hitSlop={6}
                        style={{
                          backgroundColor: sel ? colors.emDim : colors.card,
                          borderWidth: 1,
                          borderColor: sel ? colors.emLine : colors.border,
                          borderRadius: 8,
                          paddingVertical: 9,
                          paddingHorizontal: 12,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 11.5,
                            fontWeight: '700',
                            fontFamily: fonts.bold,
                            color: sel ? colors.em : colors.text,
                          }}
                        >
                          {m}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={{ marginBottom: 18 }}>
                <Text style={labelStyle}>Equipment</Text>
                <View style={{ flexDirection: 'row', gap: 5 }}>
                  {EQUIPS.map((eq) => {
                    const sel = equip === eq.id;
                    return (
                      <Pressable
                        key={eq.id}
                        onPress={() => setEquip(eq.id)}
                        hitSlop={6}
                        style={{
                          flex: 1,
                          backgroundColor: sel ? colors.emDim : colors.card,
                          borderWidth: 1,
                          borderColor: sel ? colors.emLine : colors.border,
                          borderRadius: 8,
                          paddingVertical: 10,
                          paddingHorizontal: 2,
                          alignItems: 'center',
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 10.5,
                            fontWeight: '700',
                            fontFamily: fonts.bold,
                            color: sel ? colors.em : colors.text,
                          }}
                        >
                          {eq.l}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <Bounce
                onPress={save}
                disabled={!valid}
                haptic={null}
                style={{
                  backgroundColor: valid ? colors.em : colors.sub,
                  paddingVertical: 16,
                  minHeight: 52,
                  borderRadius: 11,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 7,
                }}
              >
                {valid && <Icon name="check" size={15} color="#000" strokeWidth={3} />}
                <Text
                  style={{
                    fontSize: 15,
                    fontWeight: '800',
                    fontFamily: fonts.bold,
                    color: valid ? '#000' : colors.muted,
                    letterSpacing: -0.13,
                  }}
                >
                  Save exercise
                </Text>
              </Bounce>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Log lift bottom sheet ────────────────────────────────────────────────────
const EQUIP_FILTERS = [
  { id: 'all', l: 'All' },
  { id: 'barbell', l: 'Barbell' },
  { id: 'dumbbell', l: 'Dumbbell' },
  { id: 'machine', l: 'Machine' },
  { id: 'cable', l: 'Cable' },
  { id: 'bw', l: 'Bodyweight' },
];

function LogLiftSheet({
  unitSystem,
  customExercises,
  addCustomExercise,
  initial,
  onClose,
  onSave,
}: {
  unitSystem: string;
  customExercises: CustomExercise[];
  addCustomExercise: (ex: CustomExercise) => void;
  initial?: LiftSession;
  onClose: () => void;
  onSave: (session: Omit<LiftSession, 'id'>) => void;
}) {
  const { colors } = useTheme();
  const [exerciseId, setExerciseId] = useState(initial?.exerciseId ?? 'bench');
  const [date, setDate] = useState(initial?.date ?? todayStr());
  const [sets, setSets] = useState<{ weight: string; reps: string }[]>(
    initial
      ? initial.sets.map((set) => ({
          weight: set.weight
            ? String(Math.round((unitSystem === 'imperial' ? kgToLb(set.weight) : set.weight) * 10) / 10)
            : '',
          reps: String(set.reps),
        }))
      : [
          { weight: '', reps: '' },
          { weight: '', reps: '' },
          { weight: '', reps: '' },
        ],
  );
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [search, setSearch] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [equipFilter, setEquipFilter] = useState('all');
  const [showCustom, setShowCustom] = useState(false);

  const isImperial = unitSystem === 'imperial';
  const weightUnit = isImperial ? 'lb' : 'kg';

  const allExercises = [
    ...LIFT_EXERCISES,
    ...customExercises.map((e) => ({ ...e, custom: true })),
  ];
  const exercise = allExercises.find((e) => e.id === exerciseId);
  const filteredExercises = allExercises.filter((e) => {
    if (equipFilter !== 'all' && e.equip !== equipFilter) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      e.l.toLowerCase().includes(q) ||
      e.muscle.toLowerCase().includes(q) ||
      (LIFT_EQUIP_LABEL[e.equip] || '').toLowerCase().includes(q)
    );
  });

  const updateSet = (i: number, field: 'weight' | 'reps', value: string) =>
    setSets((prev) => prev.map((s, idx) => (idx === i ? { ...s, [field]: value } : s)));
  const addSet = () => {
    const last = sets[sets.length - 1];
    setSets((prev) => [...prev, { weight: last?.weight || '', reps: last?.reps || '' }]);
  };
  const removeSet = (i: number) => {
    if (sets.length <= 1) return;
    setSets((prev) => prev.filter((_, idx) => idx !== i));
  };

  const isBodyweight = exercise?.equip === 'bw';

  // Validation reads inputs in display units, converts to kg for storage.
  // Bodyweight exercises let users leave the weight field blank — that saves
  // as 0 added load (just bodyweight × reps). Non-bodyweight needs weight > 0.
  const validSets: LiftSet[] = sets
    .map((s) => ({
      rawWeight: s.weight,
      weightDisplay: parseFloat(s.weight),
      reps: parseInt(s.reps, 10),
    }))
    .filter((s) => {
      if (isNaN(s.reps) || s.reps <= 0) return false;
      if (isBodyweight) return s.rawWeight.trim() === '' || !isNaN(s.weightDisplay);
      return !isNaN(s.weightDisplay) && s.weightDisplay > 0;
    })
    .map((s) => {
      const blank = isBodyweight && s.rawWeight.trim() === '';
      const displayKg = blank
        ? 0
        : isImperial
          ? lbToKg(s.weightDisplay)
          : s.weightDisplay;
      return { weight: parseFloat(displayKg.toFixed(2)), reps: s.reps };
    });
  const canSave = validSets.length > 0;

  const toDisplay = (kg: number) => (isImperial ? kgToLb(kg) : kg);
  const previewBest = sessionBest1RM(validSets);
  const previewVol = sessionVolume(validSets);

  const save = () => {
    if (!canSave) return;
    haptic('success');
    onSave({ date, exerciseId, sets: validSets, notes });
  };

  const IS = {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 9,
    paddingVertical: 10,
    paddingHorizontal: 12,
    color: colors.white,
    fontSize: 13,
    fontFamily: fonts.regular,
    fontWeight: '500' as const,
  };
  const LS = {
    fontSize: 10,
    color: colors.mutedHi,
    fontWeight: '700' as const,
    fontFamily: fonts.bold,
    letterSpacing: 1,
    textTransform: 'uppercase' as const,
    marginBottom: 5,
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: colors.border,
              maxHeight: '92%',
            }}
          >
            <ScrollView
              contentContainerStyle={{ paddingTop: 22, paddingHorizontal: 20, paddingBottom: 28 }}
              keyboardShouldPersistTaps="handled"
            >
              <View
                style={{
                  width: 40,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: colors.border,
                  alignSelf: 'center',
                  marginBottom: 16,
                }}
              />
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  marginBottom: 14,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontSize: 11,
                      color: colors.mutedHi,
                      fontWeight: '600',
                      fontFamily: fonts.bold,
                      letterSpacing: 1.1,
                      textTransform: 'uppercase',
                    }}
                  >
                    Log lift
                  </Text>
                  <Text
                    style={{
                      fontSize: 19,
                      fontWeight: '800',
                      color: colors.white,
                      fontFamily: fonts.bold,
                      letterSpacing: -0.475,
                      marginTop: 2,
                    }}
                  >
                    {exercise?.l || 'Pick an exercise'}
                  </Text>
                </View>
                <Pressable
                  onPress={onClose}
                  hitSlop={6}
                  style={{
                    backgroundColor: colors.sub,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 9,
                    width: 36,
                    height: 36,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="x" size={13} color={colors.muted} />
                </Pressable>
              </View>

              {pickerOpen ? (
                <>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 9 }}>
                    <Pressable
                      onPress={() => {
                        setPickerOpen(false);
                        setSearch('');
                      }}
                      hitSlop={6}
                      style={{
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: 8,
                        paddingVertical: 12,
                        paddingHorizontal: 16,
                        minHeight: 44,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <Icon name="chevL" size={11} color={colors.mutedHi} />
                      <Text style={{ fontSize: 14, fontWeight: '700', fontFamily: fonts.bold, color: colors.mutedHi }}>
                        Back
                      </Text>
                    </Pressable>
                    <TextInput
                      value={search}
                      onChangeText={setSearch}
                      placeholder="Search exercises, muscle, equipment…"
                      placeholderTextColor={colors.muted}
                      autoFocus
                      style={[IS, { flex: 1, paddingVertical: 9 }]}
                    />
                  </View>
                  <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap', marginBottom: 9 }}>
                    {EQUIP_FILTERS.map((f) => {
                      const sel = equipFilter === f.id;
                      return (
                        <Pressable
                          key={f.id}
                          onPress={() => setEquipFilter(f.id)}
                          hitSlop={6}
                          style={{
                            backgroundColor: sel ? colors.emDim : 'transparent',
                            borderWidth: 1,
                            borderColor: sel ? colors.emLine : colors.border,
                            borderRadius: 7,
                            paddingVertical: 9,
                            paddingHorizontal: 12,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12.5,
                              fontWeight: '700',
                              fontFamily: fonts.bold,
                              color: sel ? colors.em : colors.mutedHi,
                            }}
                          >
                            {f.l}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <View style={{ gap: 5 }}>
                    <Pressable
                      onPress={() => setShowCustom(true)}
                      style={{
                        backgroundColor: colors.emDim,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        borderStyle: 'dashed',
                        borderRadius: 9,
                        paddingVertical: 12,
                        paddingHorizontal: 16,
                        minHeight: 44,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                      }}
                    >
                      <Icon name="plus" size={13} color={colors.em} strokeWidth={2.5} />
                      <Text style={{ fontSize: 14, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>
                        Add custom exercise
                      </Text>
                    </Pressable>
                    {filteredExercises.map((e) => {
                      const isSel = e.id === exerciseId;
                      return (
                        <Pressable
                          key={e.id}
                          onPress={() => {
                            setExerciseId(e.id);
                            setPickerOpen(false);
                            setSearch('');
                          }}
                          style={{
                            backgroundColor: colors.card,
                            borderWidth: 1,
                            borderColor: isSel ? colors.emLine : colors.border,
                            borderRadius: 9,
                            paddingVertical: 9,
                            paddingHorizontal: 11,
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <View style={{ flex: 1 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Text
                                style={{
                                  fontSize: 12,
                                  color: colors.white,
                                  fontWeight: '700',
                                  fontFamily: fonts.bold,
                                  letterSpacing: -0.06,
                                }}
                              >
                                {e.l}
                              </Text>
                              {e.custom && (
                                <View
                                  style={{
                                    backgroundColor: 'rgba(167,139,250,0.15)',
                                    borderWidth: 1,
                                    borderColor: 'rgba(167,139,250,0.35)',
                                    paddingVertical: 1,
                                    paddingHorizontal: 5,
                                    borderRadius: 3,
                                  }}
                                >
                                  <Text
                                    style={{
                                      fontSize: 8,
                                      color: colors.violet,
                                      fontWeight: '700',
                                      fontFamily: fonts.bold,
                                      letterSpacing: 0.48,
                                    }}
                                  >
                                    CUSTOM
                                  </Text>
                                </View>
                              )}
                            </View>
                            <Text
                              style={{
                                fontSize: 10,
                                color: colors.mutedHi,
                                fontFamily: fonts.mono,
                                marginTop: 1,
                                fontWeight: '500',
                              }}
                            >
                              {e.muscle} · {LIFT_EQUIP_LABEL[e.equip] || e.equip}
                            </Text>
                          </View>
                          {isSel && <Icon name="check" size={13} color={colors.em} strokeWidth={2.5} />}
                        </Pressable>
                      );
                    })}
                    {filteredExercises.length === 0 && (
                      <Text
                        style={{
                          fontSize: 11,
                          color: colors.mutedHi,
                          textAlign: 'center',
                          paddingVertical: 24,
                          fontFamily: fonts.regular,
                        }}
                      >
                        No exercises match &quot;{search}&quot;
                      </Text>
                    )}
                  </View>
                </>
              ) : (
                <View style={{ gap: 11 }}>
                  <Pressable
                    onPress={() => setPickerOpen(true)}
                    style={{
                      backgroundColor: colors.cardHi,
                      borderWidth: 1,
                      borderColor: colors.emLine,
                      borderRadius: 14,
                      paddingVertical: 13,
                      paddingLeft: 16,
                      paddingRight: 12,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 11,
                      overflow: 'hidden',
                    }}
                  >
                    <View
                      style={{
                        position: 'absolute',
                        left: 0,
                        top: 12,
                        bottom: 12,
                        width: 3,
                        backgroundColor: colors.em,
                        borderTopRightRadius: 2,
                        borderBottomRightRadius: 2,
                      }}
                    />
                    <View
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 10,
                        backgroundColor: colors.emDim,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon name="trend" size={19} color={colors.em} strokeWidth={2} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        style={{
                          fontSize: 9.5,
                          fontWeight: '700',
                          fontFamily: fonts.bold,
                          color: colors.em,
                          letterSpacing: 1.05,
                          textTransform: 'uppercase',
                        }}
                      >
                        Exercise
                      </Text>
                      <Text
                        style={{
                          fontWeight: '800',
                          color: colors.white,
                          fontSize: 15.5,
                          fontFamily: fonts.bold,
                          letterSpacing: -0.23,
                          marginTop: 1,
                        }}
                      >
                        {exercise?.l || 'Pick exercise'}
                      </Text>
                      {exercise && (
                        <Text style={{ fontSize: 10.5, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500', marginTop: 1 }}>
                          {exercise.muscle} · {LIFT_EQUIP_LABEL[exercise.equip] || exercise.equip}
                        </Text>
                      )}
                    </View>
                    <View
                      style={{
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: 9,
                        paddingVertical: 7,
                        paddingHorizontal: 11,
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', fontFamily: fonts.bold, color: colors.text }}>
                        Change
                      </Text>
                    </View>
                  </Pressable>

                  <View>
                    <Text style={LS}>Date</Text>
                    <DatePickerField value={date} onChange={setDate} />
                  </View>

                  <View>
                    <View
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'baseline',
                        marginBottom: 6,
                      }}
                    >
                      <Text style={LS}>Sets</Text>
                      <Text style={{ fontSize: 10, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
                        weight × reps
                      </Text>
                    </View>
                    <View style={{ gap: 5 }}>
                      {sets.map((s, i) => (
                        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                          <View
                            style={{
                              width: 22,
                              height: 22,
                              borderRadius: 11,
                              backgroundColor: colors.emDim,
                              borderWidth: 1,
                              borderColor: colors.emLine,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Text style={{ fontSize: 10, color: colors.em, fontFamily: fonts.mono, fontWeight: '800' }}>
                              {i + 1}
                            </Text>
                          </View>
                          <TextInput
                            value={s.weight}
                            onChangeText={(v) => updateSet(i, 'weight', v)}
                            keyboardType="decimal-pad"
                            placeholder={isBodyweight ? 'bw +' : weightUnit}
                            placeholderTextColor={colors.muted}
                            style={[
                              IS,
                              { flex: 1, paddingVertical: 9, textAlign: 'center', fontFamily: fonts.mono, fontWeight: '700' },
                            ]}
                          />
                          <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 13, fontWeight: '600' }}>
                            ×
                          </Text>
                          <TextInput
                            value={s.reps}
                            onChangeText={(v) => updateSet(i, 'reps', v)}
                            keyboardType="number-pad"
                            placeholder="reps"
                            placeholderTextColor={colors.muted}
                            style={[
                              IS,
                              { flex: 1, paddingVertical: 9, textAlign: 'center', fontFamily: fonts.mono, fontWeight: '700' },
                            ]}
                          />
                          <Pressable
                            onPress={() => removeSet(i)}
                            hitSlop={8}
                            style={{
                              backgroundColor: colors.card,
                              borderWidth: 1,
                              borderColor: colors.border,
                              borderRadius: 7,
                              paddingVertical: 9,
                              paddingHorizontal: 9,
                            }}
                          >
                            <Icon name="x" size={11} color={colors.muted} />
                          </Pressable>
                        </View>
                      ))}
                    </View>
                    <Pressable
                      onPress={addSet}
                      style={{
                        marginTop: 7,
                        backgroundColor: colors.emDim,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        borderStyle: 'dashed',
                        borderRadius: 9,
                        paddingVertical: 12,
                        minHeight: 44,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 5,
                      }}
                    >
                      <Icon name="plus" size={11} color={colors.em} strokeWidth={2.4} />
                      <Text style={{ fontSize: 14, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>
                        Add set
                      </Text>
                    </Pressable>
                  </View>

                  {validSets.length > 0 && (
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {[
                        { l: '1RM est.', v: `${Math.round(toDisplay(previewBest))}${weightUnit}`, c: colors.em },
                        { l: 'Volume', v: `${Math.round(toDisplay(previewVol))}${weightUnit}`, c: colors.white },
                        { l: 'Sets', v: String(validSets.length), c: colors.white },
                      ].map((t) => (
                        <View
                          key={t.l}
                          style={{
                            flex: 1,
                            backgroundColor: colors.card,
                            borderWidth: 1,
                            borderColor: colors.border,
                            borderRadius: 9,
                            paddingVertical: 9,
                            paddingHorizontal: 10,
                            alignItems: 'center',
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 9,
                              color: colors.mutedHi,
                              fontWeight: '700',
                              fontFamily: fonts.bold,
                              letterSpacing: 0.72,
                              textTransform: 'uppercase',
                            }}
                          >
                            {t.l}
                          </Text>
                          <Text style={{ fontSize: 14, color: t.c, fontWeight: '800', fontFamily: fonts.mono, marginTop: 3 }}>
                            {t.v}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}

                  <View>
                    <Text style={LS}>Notes (optional)</Text>
                    <TextInput
                      value={notes}
                      onChangeText={setNotes}
                      placeholder="How did it feel? RPE, form notes…"
                      placeholderTextColor={colors.muted}
                      multiline
                      style={[IS, { minHeight: 56, textAlignVertical: 'top' }]}
                    />
                  </View>

                  <Bounce
                    onPress={save}
                    disabled={!canSave}
                    haptic={null}
                    style={{
                      backgroundColor: canSave ? colors.em : colors.card,
                      borderWidth: canSave ? 0 : 1,
                      borderColor: colors.border,
                      paddingVertical: 16,
                      minHeight: 52,
                      borderRadius: 11,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 15,
                        fontWeight: '800',
                        fontFamily: fonts.bold,
                        color: canSave ? '#000' : colors.mutedHi,
                        letterSpacing: -0.13,
                      }}
                    >
                      {canSave ? 'Save session' : 'Add at least one set'}
                    </Text>
                  </Bounce>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>

      {showCustom && (
        <CustomExerciseSheet
          onClose={() => setShowCustom(false)}
          onSave={(ex) => {
            addCustomExercise(ex);
            setExerciseId(ex.id);
            setShowCustom(false);
            setPickerOpen(false);
            setSearch('');
          }}
        />
      )}
    </Modal>
  );
}

// ── Log weight bottom sheet ──────────────────────────────────────────────────
function WeightSheet({
  initial,
  weightUnit,
  onClose,
  onSubmit,
}: {
  initial: string;
  weightUnit: string;
  onClose: () => void;
  onSubmit: (v: string, date: string) => void;
}) {
  const { colors } = useTheme();
  const [draft, setDraft] = useState(initial);
  // Defaults to today, but the user can edit it to log a past day.
  const [date, setDate] = useState(todayStr());

  const parsed = parseFloat(draft);
  const valid = !isNaN(parsed) && parsed > 0;
  const submit = () => {
    if (!valid) return;
    haptic('success');
    onSubmit(draft, date);
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: colors.border,
              paddingTop: 22,
              paddingHorizontal: 20,
              paddingBottom: 28,
            }}
          >
            <View
              style={{
                width: 40,
                height: 4,
                borderRadius: 2,
                backgroundColor: colors.border,
                alignSelf: 'center',
                marginBottom: 16,
              }}
            />
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                marginBottom: 14,
                gap: 10,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    fontSize: 11,
                    color: colors.mutedHi,
                    fontWeight: '600',
                    fontFamily: fonts.bold,
                    letterSpacing: 1.1,
                    textTransform: 'uppercase',
                  }}
                >
                  Body
                </Text>
                <Text
                  style={{
                    fontSize: 19,
                    fontWeight: '800',
                    color: colors.white,
                    fontFamily: fonts.bold,
                    letterSpacing: -0.475,
                    marginTop: 2,
                  }}
                >
                  Log weight
                </Text>
              </View>
              <Pressable
                onPress={onClose}
                hitSlop={6}
                style={{
                  backgroundColor: colors.sub,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 9,
                  width: 36,
                  height: 36,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="x" size={13} color={colors.muted} />
              </Pressable>
            </View>
            <Text
              style={{
                fontSize: 10,
                color: colors.mutedHi,
                fontWeight: '700',
                fontFamily: fonts.bold,
                letterSpacing: 1,
                textTransform: 'uppercase',
                marginBottom: 6,
              }}
            >
              Date
            </Text>
            <View style={{ marginBottom: 10 }}>
              <DatePickerField value={date} onChange={setDate} />
            </View>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              keyboardType="decimal-pad"
              autoFocus
              placeholder={weightUnit}
              placeholderTextColor={colors.muted}
              onSubmitEditing={submit}
              style={{
                backgroundColor: colors.bg,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: 11,
                paddingVertical: 14,
                paddingHorizontal: 14,
                color: colors.white,
                fontSize: 24,
                fontFamily: fonts.mono,
                fontWeight: '800',
                textAlign: 'center',
              }}
            />
            <Bounce
              onPress={submit}
              disabled={!valid}
              haptic={null}
              style={{
                marginTop: 12,
                backgroundColor: valid ? colors.em : colors.card,
                borderWidth: valid ? 0 : 1,
                borderColor: colors.border,
                paddingVertical: 16,
                minHeight: 52,
                borderRadius: 11,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: '800',
                  fontFamily: fonts.bold,
                  color: valid ? '#000' : colors.mutedHi,
                  letterSpacing: -0.13,
                }}
              >
                {valid ? 'Save' : `Enter a ${weightUnit} value`}
              </Text>
            </Bounce>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Tracked-lift selector chip ───────────────────────────────────────────────
// Extracted so useSelectPop is called once per chip (a hook can't run inside a
// .map() loop). The outer Pressable + grid layout stay unchanged; only the
// inner content scale-pops on the false→true select transition.
function TrackedLiftChip({
  summary,
  selected,
  weightUnit,
  toDisplay,
  onPress,
}: {
  summary: { ex: { id: string; l: string }; best1RM: number };
  selected: boolean;
  weightUnit: string;
  toDisplay: (kg: number) => number;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const popStyle = useSelectPop(selected);
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={{
        width: '31.5%',
        backgroundColor: selected ? colors.emDim : colors.card,
        borderWidth: 1,
        borderColor: selected ? colors.emLine : colors.border,
        borderRadius: 9,
        paddingVertical: 9,
        paddingHorizontal: 8,
        alignItems: 'center',
        gap: 2,
      }}
    >
      <Animated.View style={[{ alignItems: 'center', gap: 2 }, popStyle]}>
        <Text
          numberOfLines={2}
          style={{
            fontSize: 11,
            fontWeight: '700',
            fontFamily: fonts.bold,
            color: selected ? colors.em : colors.mutedHi,
            textAlign: 'center',
          }}
        >
          {summary.ex.l}
        </Text>
        <Text
          style={{
            fontSize: 10,
            color: selected ? colors.em : colors.muted,
            fontFamily: fonts.mono,
            fontWeight: '600',
            textAlign: 'center',
          }}
        >
          {Math.round(toDisplay(summary.best1RM))}
          {weightUnit}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

// ── Screen ───────────────────────────────────────────────────────────────────
export default function ProgressScreen() {
  const { colors } = useTheme();
  const { say } = useMascot();
  const win = useWinFeedback();
  const router = useRouter();

  // weights / liftSessions / customExercises / progressPhotos / unitSystem live
  // in AppDataContext now so the Supabase mirror can observe + sync them (same
  // AsyncStorage keys as before).
  const {
    weights, setWeights, liftSessions, setLiftSessions, customExercises, setCustomExercises,
    progressPhotos, setProgressPhotos, unitSystem,
  } = useAppData();

  const [tab, setTab] = useState<'body' | 'lifts'>('body');
  const [probeIdx, setProbeIdx] = useState<number | null>(null);
  const [showWeightModal, setShowWeightModal] = useState(false);
  const [showLiftLog, setShowLiftLog] = useState(false);
  const [editingSession, setEditingSession] = useState<LiftSession | null>(null);
  const [showAllSessions, setShowAllSessions] = useState(false);
  const [focusedExercise, setFocusedExercise] = useState('bench');
  // Full-screen photo viewer — index into photosNewest, null = closed.
  const [viewerIdx, setViewerIdx] = useState<number | null>(null);
  const photosNewest = [...progressPhotos].reverse();

  const isImperial = unitSystem === 'imperial';
  const toDisplay = (kg: number) => (isImperial ? kgToLb(kg) : kg);
  const fmtW = (kg: number, decimals = 1) => toDisplay(kg).toFixed(decimals);
  const weightUnit = isImperial ? 'lb' : 'kg';
  const today = todayStr();

  const hasWeights = weights.length > 0;
  const trend = hasWeights ? weights[weights.length - 1].kg - weights[0].kg : 0;
  const latestKg = hasWeights ? weights[weights.length - 1].kg : null;
  const probed =
    probeIdx != null && probeIdx >= 0 && probeIdx < weights.length ? weights[probeIdx] : null;

  // Insert a weight at a given date (replacing any same-date entry), then fire
  // a trend-aware mascot line — the web's App-level logWeight (App.jsx:18875).
  const logWeight = (kg: number, dateStr: string) => {
    const priorEntries = weights.filter((w) => w.date !== dateStr);
    const prior = priorEntries.length > 0 ? priorEntries[priorEntries.length - 1] : null;
    setWeights((prev) => {
      const filtered = prev.filter((w) => w.date !== dateStr);
      return [...filtered, { date: dateStr, kg }].sort((a, b) => a.date.localeCompare(b.date));
    });
    const unit = isImperial ? 'lb' : 'kg';
    const fmt = (v: number) => (isImperial ? v * 2.20462 : v).toFixed(1);
    win.small({ title: 'Weight logged', body: `${fmt(kg)} ${unit}` });
    if (!prior) {
      say(`Logged ${fmt(kg)} ${unit}. Few more days and I'll show you the trend.`, {
        duration: 5000,
        pose: 'happy',
        urgent: true,
      });
    } else {
      const delta = kg - prior.kg;
      const absDelta = Math.abs(delta);
      if (absDelta < 0.2) {
        say(`Holding steady at ${fmt(kg)} ${unit}.`, { duration: 4500, pose: 'thinking', urgent: true });
      } else if (delta < 0) {
        say(`${fmt(kg)} ${unit} — down ${fmt(absDelta)} since last check-in.`, {
          duration: 5000,
          pose: 'proud',
          urgent: true,
        });
      } else {
        say(`${fmt(kg)} ${unit} — up ${fmt(absDelta)} since last check-in.`, {
          duration: 5000,
          pose: 'thinking',
          urgent: true,
        });
      }
    }
  };

  const submitWeight = (raw: string, dateStr: string) => {
    const v = parseFloat(raw);
    if (!isNaN(v) && v > 0) {
      const kg = isImperial ? lbToKg(v) : v;
      logWeight(parseFloat(kg.toFixed(2)), dateStr || today);
      setShowWeightModal(false);
    }
  };

  const addCustomExercise = (ex: CustomExercise) =>
    setCustomExercises((prev) => [...prev, ex]);

  // Pick an image from the library, copy it into the app's document directory
  // so the URI survives reloads (the web stored a base64 dataURL instead).
  const onAddPhoto = async () => {
    haptic('light');
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const asset = res.assets[0];
    let uri = asset.uri;
    try {
      const ext = (asset.uri.split('.').pop() || 'jpg').split('?')[0];
      const dest = `${FileSystem.documentDirectory}progress_${Date.now()}.${ext}`;
      await FileSystem.copyAsync({ from: asset.uri, to: dest });
      uri = dest;
    } catch {
      // Copy failed — fall back to the picker URI.
    }
    setProgressPhotos((prev) => [
      ...prev,
      { id: `p_${Date.now()}`, dataUrl: uri, date: today, weightKg: latestKg },
    ]);
    win.small({ title: 'Photo added', body: 'Progress photo saved' });
  };

  const removeProgressPhoto = (id: string) => {
    const photo = progressPhotos.find((p) => p.id === id);
    if (photo && photo.dataUrl.startsWith('file://')) {
      FileSystem.deleteAsync(photo.dataUrl, { idempotent: true }).catch(() => {});
    }
    setProgressPhotos((prev) => prev.filter((p) => p.id !== id));
  };

  // Built-ins plus the user's own lifts. Every id -> exercise lookup on this
  // screen must go through this, not LIFT_EXERCISES — a custom lift missed by
  // a lookup falls back to its raw `cu_<timestamp>` id and shows up as that.
  const allLiftExercises = [...LIFT_EXERCISES, ...customExercises];

  // Per-exercise summaries for the Lifts tab.
  const exerciseSummary = allLiftExercises.map((ex) => {
    const exSessions = liftSessions.filter((s) => s.exerciseId === ex.id);
    if (exSessions.length === 0)
      return {
        ex,
        sessions: [] as LiftSession[],
        best1RM: 0,
        lastDate: null as string | null,
        totalVolume: 0,
      };
    const all1RMs = exSessions.flatMap((s) => s.sets.map((set) => estimate1RM(set.weight, set.reps)));
    const best1RM = Math.max(0, ...all1RMs);
    const lastDate = exSessions[exSessions.length - 1].date;
    const totalVolume = exSessions.reduce((sum, s) => sum + sessionVolume(s.sets), 0);
    return { ex, sessions: exSessions, best1RM, lastDate, totalVolume };
  });
  const tracked = exerciseSummary.filter((s) => s.sessions.length > 0);
  const focused = exerciseSummary.find((s) => s.ex.id === focusedExercise) || tracked[0];

  const detectPlateau = (sessions: LiftSession[]) => {
    if (sessions.length < 4) return false;
    const recent = sessions.slice(-4).map((s) => sessionBest1RM(s.sets));
    const best = Math.max(...recent.slice(0, -1));
    return recent[recent.length - 1] <= best;
  };

  const focusedRMs = focused?.sessions.map((s) => sessionBest1RM(s.sets)) || [];

  const kicker = {
    fontSize: 10,
    color: colors.mutedHi,
    fontWeight: '700' as const,
    fontFamily: fonts.bold,
    letterSpacing: 1.2,
    textTransform: 'uppercase' as const,
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 172, gap: 12 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Screen header — centered per user request (web is left-aligned). */}
        <View style={{ position: 'relative', marginBottom: 2 }}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: 36,
              height: 36,
              borderRadius: 10,
              backgroundColor: colors.sub,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="chevL" size={16} color={colors.muted} strokeWidth={2} />
          </Pressable>
          <Text
            style={{
              fontSize: 11,
              color: colors.mutedHi,
              fontWeight: '600',
              fontFamily: fonts.bold,
              letterSpacing: 1.1,
              textTransform: 'uppercase',
              textAlign: 'center',
            }}
          >
            How you&apos;re doing
          </Text>
          <Text
            style={{
              fontSize: 28,
              fontWeight: '800',
              color: colors.white,
              fontFamily: fonts.bold,
              lineHeight: 30.8,
              marginTop: 3,
              letterSpacing: -0.84,
              textAlign: 'center',
            }}
          >
            Progress
          </Text>
        </View>

        {/* Tab strip */}
        <View
          style={{
            flexDirection: 'row',
            gap: 4,
            backgroundColor: colors.card,
            padding: 4,
            borderRadius: 11,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          {[
            { id: 'body', l: 'Body', ic: 'body' as IconName },
            { id: 'lifts', l: 'Lifts', ic: 'vial' as IconName },
          ].map((t) => {
            const active = tab === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => setTab(t.id as 'body' | 'lifts')}
                hitSlop={6}
                style={{
                  flex: 1,
                  backgroundColor: active ? colors.em : 'transparent',
                  borderRadius: 8,
                  paddingVertical: 12,
                  paddingHorizontal: 4,
                  minHeight: 44,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                }}
              >
                <Icon
                  name={t.ic}
                  size={11}
                  color={active ? '#000' : colors.mutedHi}
                  strokeWidth={active ? 2.2 : 1.8}
                />
                <Text
                  style={{
                    fontSize: 10.5,
                    fontWeight: '700',
                    fontFamily: fonts.bold,
                    color: active ? '#000' : colors.mutedHi,
                  }}
                >
                  {t.l}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Animated.View key={tab} entering={FadeIn.duration(280)} style={{ gap: 12 }}>
          {tab === 'body' && (
            <>
              {/* Weight hero card */}
              <Animated.View
                entering={FadeInDown.duration(360).delay(0)}
                style={{
                  backgroundColor: colors.cardHi,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 14,
                  paddingTop: 14,
                  paddingHorizontal: 14,
                  paddingBottom: 10,
                }}
              >
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    marginBottom: 9,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        fontSize: 10,
                        color: colors.mutedHi,
                        fontWeight: '700',
                        fontFamily: fonts.bold,
                        letterSpacing: 1,
                        textTransform: 'uppercase',
                      }}
                    >
                      {probed
                        ? parseLocalDate(probed.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                        : 'Latest weight'}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5, marginTop: 3 }}>
                      {hasWeights ? (
                        <AnimatedNumber
                          value={toDisplay(probed ? probed.kg : (latestKg as number))}
                          format={(n) => Math.round(n * 10) / 10}
                          style={{
                            fontSize: 30,
                            color: colors.white,
                            fontWeight: '800',
                            fontFamily: fonts.bold,
                            letterSpacing: -0.9,
                          }}
                        />
                      ) : (
                        <Text
                          style={{
                            fontSize: 30,
                            color: colors.white,
                            fontWeight: '800',
                            fontFamily: fonts.bold,
                            letterSpacing: -0.9,
                          }}
                        >
                          —
                        </Text>
                      )}
                      <Text style={{ fontSize: 13, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}>
                        {weightUnit}
                      </Text>
                    </View>
                    {hasWeights && weights.length > 1 ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 5 }}>
                        <Icon
                          name="trend"
                          size={11}
                          color={trend < 0 ? '#10b981' : trend > 0 ? '#fb7185' : colors.mutedHi}
                        />
                        <Text
                          style={{
                            fontSize: 11,
                            color: trend < 0 ? '#10b981' : trend > 0 ? '#fb7185' : colors.mutedHi,
                            fontWeight: '700',
                            fontFamily: fonts.mono,
                          }}
                        >
                          {trend > 0 ? '+' : ''}
                          {(isImperial ? kgToLb(trend) : trend).toFixed(1)} {weightUnit} · {weights.length}d log
                        </Text>
                      </View>
                    ) : (
                      <Text
                        style={{
                          fontSize: 11,
                          color: colors.mutedHi,
                          marginTop: 5,
                          fontFamily: fonts.regular,
                          fontWeight: '500',
                        }}
                      >
                        {hasWeights
                          ? 'Log another day to see your trend.'
                          : 'Log your first weight to start tracking.'}
                      </Text>
                    )}
                  </View>
                  <Pressable
                    onPress={() => {
                      haptic('light');
                      setShowWeightModal(true);
                    }}
                    hitSlop={6}
                    style={{
                      backgroundColor: colors.em,
                      borderRadius: 9,
                      paddingVertical: 12,
                      paddingHorizontal: 16,
                      minHeight: 44,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <Icon name="plus" size={11} color="#000" strokeWidth={2.5} />
                    <Text style={{ fontSize: 14, fontWeight: '800', fontFamily: fonts.bold, color: '#000', letterSpacing: -0.11 }}>
                      Log
                    </Text>
                  </Pressable>
                </View>

                {hasWeights ? (
                  <WeightChart
                    weights={weights}
                    probeIdx={probeIdx}
                    onProbe={setProbeIdx}
                    fmtW={fmtW}
                    weightUnit={weightUnit}
                  />
                ) : (
                  <View style={{ height: 130, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ color: colors.mutedHi, fontSize: 11, fontFamily: fonts.regular }}>
                      No data yet — your graph appears after the first log.
                    </Text>
                  </View>
                )}
                {hasWeights && (
                  <Text
                    style={{
                      fontSize: 9.5,
                      color: colors.muted,
                      fontFamily: fonts.regular,
                      textAlign: 'center',
                      marginTop: 4,
                      letterSpacing: 0.38,
                    }}
                  >
                    Drag across the line to scrub day-to-day
                  </Text>
                )}
              </Animated.View>

              {/* Progress photos */}
              <Animated.View entering={FadeInDown.duration(360).delay(55)}>
                {/* Centered per user request (web is a left/right row). */}
                <View style={{ alignItems: 'center', marginBottom: 7 }}>
                  <Text
                    style={{
                      fontSize: 10,
                      color: colors.mutedHi,
                      fontWeight: '700',
                      fontFamily: fonts.bold,
                      letterSpacing: 1.2,
                      textTransform: 'uppercase',
                      textAlign: 'center',
                    }}
                  >
                    Progress photos
                  </Text>
                  {progressPhotos.length > 0 && (
                    <Text
                      style={{
                        fontSize: 10,
                        color: colors.mutedHi,
                        fontFamily: fonts.mono,
                        fontWeight: '500',
                        marginTop: 2,
                        textAlign: 'center',
                      }}
                    >
                      {progressPhotos.length} saved
                    </Text>
                  )}
                </View>

                {progressPhotos.length === 0 ? (
                  <View
                    style={{
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderStyle: 'dashed',
                      borderRadius: 13,
                      paddingVertical: 22,
                      paddingHorizontal: 16,
                      alignItems: 'center',
                    }}
                  >
                    <View
                      style={{
                        width: 54,
                        height: 54,
                        borderRadius: 13,
                        backgroundColor: colors.emDim,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: 9,
                      }}
                    >
                      <Icon name="camera" size={24} color={colors.em} strokeWidth={1.9} />
                    </View>
                    <Text
                      style={{
                        fontSize: 13,
                        color: colors.text,
                        fontWeight: '700',
                        fontFamily: fonts.bold,
                        letterSpacing: -0.195,
                      }}
                    >
                      Take a progress photo
                    </Text>
                    <Text
                      style={{
                        fontSize: 11,
                        color: colors.mutedHi,
                        marginTop: 3,
                        fontFamily: fonts.regular,
                        lineHeight: 16.5,
                        textAlign: 'center',
                      }}
                    >
                      I&apos;ll keep them here side-by-side so you can see the change over time.
                    </Text>
                    <Pressable
                      onPress={onAddPhoto}
                      hitSlop={6}
                      style={{
                        marginTop: 11,
                        backgroundColor: colors.emDim,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        borderRadius: 9,
                        paddingVertical: 12,
                        paddingHorizontal: 16,
                        minHeight: 44,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <Icon name="plus" size={11} color={colors.em} strokeWidth={2.4} />
                      <Text style={{ fontSize: 14, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>
                        Add photo
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {photosNewest.map((p, pi) => (
                      <Animated.View
                        key={p.id}
                        entering={FadeInDown.duration(MOTION.duration.base)}
                        exiting={FadeOut.duration(MOTION.duration.fast)}
                        layout={LinearTransition.springify()}
                        style={{
                          width: '48.5%',
                          backgroundColor: colors.card,
                          borderWidth: 1,
                          borderColor: colors.border,
                          borderRadius: 11,
                          overflow: 'hidden',
                        }}
                      >
                        {/* Tap to open the full-screen viewer */}
                        <Pressable
                          onPress={() => {
                            haptic('tick');
                            setViewerIdx(pi);
                          }}
                        >
                          <SignedImage
                            path={p.dataUrl}
                            style={{ width: '100%', aspectRatio: 1 }}
                            contentFit="cover"
                          />
                        </Pressable>
                        <View style={{ paddingVertical: 7, paddingHorizontal: 9 }}>
                          <Text
                            style={{
                              fontSize: 10.5,
                              color: colors.white,
                              fontWeight: '700',
                              fontFamily: fonts.mono,
                              letterSpacing: -0.05,
                            }}
                          >
                            {parseLocalDate(p.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                          </Text>
                          {p.weightKg != null && (
                            <Text style={{ fontSize: 9.5, color: colors.em, fontFamily: fonts.mono, fontWeight: '600', marginTop: 1 }}>
                              {fmtW(p.weightKg)} {weightUnit}
                            </Text>
                          )}
                        </View>
                        <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.sub }}>
                          {SOCIAL_SHARE_ENABLED && (
                            <>
                              <Pressable
                                // TODO: wire to the Social PostComposer once screen 4 (Social) is converted.
                                onPress={() => haptic('light')}
                                style={{
                                  flex: 1,
                                  paddingVertical: 12,
                                  minHeight: 44,
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: 4,
                                }}
                              >
                                <Icon name="send" size={10} color={colors.em} strokeWidth={2.2} />
                                <Text style={{ fontSize: 10.5, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>
                                  Share
                                </Text>
                              </Pressable>
                              <View style={{ width: 1, backgroundColor: colors.sub }} />
                            </>
                          )}
                          <Pressable
                            onPress={() => {
                              haptic('medium');
                              removeProgressPhoto(p.id);
                            }}
                            style={{
                              flex: 1,
                              paddingVertical: 12,
                              minHeight: 44,
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 4,
                            }}
                          >
                            <Icon name="x" size={10} color={colors.muted} strokeWidth={2.2} />
                            <Text style={{ fontSize: 10.5, fontWeight: '700', fontFamily: fonts.bold, color: colors.muted }}>
                              Remove
                            </Text>
                          </Pressable>
                        </View>
                      </Animated.View>
                    ))}
                    {/* Add-another tile */}
                    <Pressable
                      onPress={onAddPhoto}
                      style={{
                        width: '48.5%',
                        aspectRatio: 1,
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderStyle: 'dashed',
                        borderRadius: 11,
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 7,
                      }}
                    >
                      <View
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: 9,
                          backgroundColor: colors.emDim,
                          borderWidth: 1,
                          borderColor: colors.emLine,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Icon name="plus" size={16} color={colors.em} strokeWidth={2.4} />
                      </View>
                      <Text style={{ color: colors.em, fontFamily: fonts.bold, fontWeight: '700', fontSize: 11 }}>
                        Add photo
                      </Text>
                    </Pressable>
                  </View>
                )}
              </Animated.View>
            </>
          )}

          {tab === 'lifts' && (
            <>
              {/* Log session CTA */}
              <Animated.View entering={FadeInDown.duration(360).delay(0)}>
                <Pressable
                  onPress={() => {
                    haptic('light');
                    setShowLiftLog(true);
                  }}
                  style={{
                    backgroundColor: colors.em,
                    borderRadius: 11,
                    paddingVertical: 16,
                    paddingHorizontal: 14,
                    minHeight: 52,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 7,
                  }}
                >
                  <Icon name="plus" size={15} color="#000" strokeWidth={2.5} />
                  <Text style={{ fontSize: 15, fontWeight: '800', fontFamily: fonts.bold, color: '#000', letterSpacing: -0.125 }}>
                    Log a lift
                  </Text>
                </Pressable>
              </Animated.View>

              <Animated.View entering={FadeInDown.duration(360).delay(55)}>
                <RepMaxCalc weightUnit={weightUnit} />
              </Animated.View>

              {/* Focused exercise card */}
              {focused && focused.sessions.length > 0 && (
                <Animated.View
                  entering={FadeInDown.duration(360).delay(110)}
                  style={{
                    backgroundColor: colors.cardHi,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 14,
                    paddingTop: 14,
                    paddingHorizontal: 14,
                    paddingBottom: 10,
                  }}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      marginBottom: 8,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontSize: 10,
                          color: colors.mutedHi,
                          fontWeight: '700',
                          fontFamily: fonts.bold,
                          letterSpacing: 1,
                          textTransform: 'uppercase',
                        }}
                      >
                        {focused.ex.muscle} · 1RM est.
                      </Text>
                      <Text
                        style={{
                          fontSize: 24,
                          color: colors.white,
                          fontWeight: '800',
                          fontFamily: fonts.bold,
                          letterSpacing: -0.72,
                          marginTop: 3,
                        }}
                      >
                        {focused.ex.l}
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 5 }}>
                        <AnimatedNumber
                          value={toDisplay(focused.best1RM)}
                          style={{
                            fontSize: 30,
                            color: colors.em,
                            fontWeight: '800',
                            fontFamily: fonts.mono,
                            letterSpacing: -0.9,
                          }}
                        />
                        <Text style={{ fontSize: 13, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}>
                          {weightUnit}
                        </Text>
                      </View>
                    </View>
                    {detectPlateau(focused.sessions) && (
                      <View
                        style={{
                          backgroundColor: 'rgba(251,191,36,0.1)',
                          borderWidth: 1,
                          borderColor: 'rgba(251,191,36,0.3)',
                          paddingVertical: 4,
                          paddingHorizontal: 7,
                          borderRadius: 5,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 9,
                            color: '#fbbf24',
                            fontWeight: '800',
                            fontFamily: fonts.bold,
                            letterSpacing: 0.54,
                            textTransform: 'uppercase',
                          }}
                        >
                          Stalling
                        </Text>
                      </View>
                    )}
                  </View>
                  {focusedRMs.length > 1 && <LiftChart rms={focusedRMs} />}
                  <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
                    {[
                      { l: 'Sessions', v: String(focused.sessions.length) },
                      {
                        l: 'Last',
                        v: focused.lastDate
                          ? `${Math.round((Date.now() - new Date(focused.lastDate).getTime()) / 86400000)}d`
                          : '—',
                      },
                      {
                        l: `Volume ${weightUnit}`,
                        v: Math.round(toDisplay(focused.totalVolume)).toLocaleString(),
                      },
                    ].map((s) => (
                      <View
                        key={s.l}
                        style={{
                          flex: 1,
                          backgroundColor: colors.surface,
                          borderWidth: 1,
                          borderColor: colors.border,
                          borderRadius: 8,
                          paddingVertical: 7,
                          paddingHorizontal: 6,
                          alignItems: 'center',
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 9,
                            color: colors.mutedHi,
                            fontWeight: '700',
                            fontFamily: fonts.bold,
                            letterSpacing: 0.72,
                            textTransform: 'uppercase',
                          }}
                        >
                          {s.l}
                        </Text>
                        <Text style={{ fontSize: 13, color: colors.white, fontWeight: '800', fontFamily: fonts.mono, marginTop: 3 }}>
                          {s.v}
                        </Text>
                      </View>
                    ))}
                  </View>
                </Animated.View>
              )}

              {/* Exercise selector */}
              <Animated.View entering={FadeInDown.duration(360).delay(165)}>
                <Text style={[kicker, { marginBottom: 7, textAlign: 'center' }]}>Tracked lifts</Text>
                {tracked.length === 0 ? (
                  <View
                    style={{
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderStyle: 'dashed',
                      borderRadius: 12,
                      paddingVertical: 18,
                      paddingHorizontal: 16,
                      alignItems: 'center',
                    }}
                  >
                    <Text
                      style={{ fontSize: 12, color: colors.text, fontWeight: '600', fontFamily: fonts.regular, textAlign: 'center' }}
                    >
                      Log a lift and I&apos;ll track your numbers here.
                    </Text>
                    <Text
                      style={{
                        fontSize: 10.5,
                        color: colors.mutedHi,
                        marginTop: 3,
                        fontFamily: fonts.regular,
                        lineHeight: 15.75,
                        textAlign: 'center',
                      }}
                    >
                      Tap &quot;Log a lift&quot; above whenever you&apos;re done with a set.
                    </Text>
                  </View>
                ) : (
                  // Centered 3-up tile grid (user request): a single tracked
                  // lift centers; up to three sit per row, then wrap to a new
                  // row. justifyContent centers any partial last row too.
                  <View
                    style={{
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      justifyContent: 'center',
                      gap: 5,
                    }}
                  >
                    {tracked.map((s) => (
                      <TrackedLiftChip
                        key={s.ex.id}
                        summary={s}
                        selected={s.ex.id === focusedExercise}
                        weightUnit={weightUnit}
                        toDisplay={toDisplay}
                        onPress={() => {
                          haptic('tick');
                          setFocusedExercise(s.ex.id);
                        }}
                      />
                    ))}
                  </View>
                )}
              </Animated.View>

              {/* Recent sessions */}
              {liftSessions.length > 0 && (
                <Animated.View entering={FadeInDown.duration(360).delay(220)}>
                  <Text style={[kicker, { marginBottom: 7, textAlign: 'center' }]}>Recent sessions</Text>
                  <View style={{ gap: 5 }}>
                    {[...liftSessions]
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .slice(0, showAllSessions ? undefined : 6)
                      .map((s) => {
                        const ex = allLiftExercises.find((e) => e.id === s.exerciseId);
                        const best = sessionBest1RM(s.sets);
                        const vol = sessionVolume(s.sets);
                        const daysAgo = Math.round((Date.now() - new Date(s.date).getTime()) / 86400000);
                        const dayLabel = daysAgo === 0 ? 'Today' : daysAgo === 1 ? 'Yesterday' : `${daysAgo}d ago`;
                        return (
                          <Animated.View
                            key={s.id}
                            entering={FadeInDown.duration(MOTION.duration.base)}
                            exiting={FadeOut.duration(MOTION.duration.fast)}
                            layout={LinearTransition.springify()}
                            style={{
                              backgroundColor: colors.card,
                              borderWidth: 1,
                              borderColor: colors.border,
                              borderRadius: 9,
                              paddingVertical: 9,
                              paddingHorizontal: 11,
                              position: 'relative',
                            }}
                          >
                            <Pressable
                              onPress={() => {
                                haptic('light');
                                setEditingSession(s);
                                setShowLiftLog(true);
                              }}
                              style={{ paddingRight: 22 }}
                            >
                              <View
                                style={{
                                  flexDirection: 'row',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  marginBottom: 4,
                                }}
                              >
                                <Text
                                  style={{
                                    fontSize: 12,
                                    color: colors.white,
                                    fontWeight: '700',
                                    fontFamily: fonts.bold,
                                    letterSpacing: -0.06,
                                  }}
                                >
                                  {ex?.l || s.exerciseId}
                                </Text>
                                <Text style={{ fontSize: 10, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500' }}>
                                  {dayLabel}
                                </Text>
                              </View>
                              <View style={{ flexDirection: 'row', gap: 5, flexWrap: 'wrap' }}>
                                {s.sets.map((set, i) => (
                                  <View
                                    key={i}
                                    style={{
                                      backgroundColor: colors.surface,
                                      borderWidth: 1,
                                      borderColor: colors.border,
                                      paddingVertical: 2,
                                      paddingHorizontal: 6,
                                      borderRadius: 4,
                                    }}
                                  >
                                    <Text style={{ fontSize: 10, color: colors.text, fontFamily: fonts.mono, fontWeight: '600' }}>
                                      {Math.round(toDisplay(set.weight) * 10) / 10}×{set.reps}
                                    </Text>
                                  </View>
                                ))}
                              </View>
                              <View style={{ flexDirection: 'row', gap: 11, marginTop: 5 }}>
                                <Text style={{ fontSize: 9.5, color: colors.em, fontFamily: fonts.mono, fontWeight: '700' }}>
                                  1RM est. {Math.round(toDisplay(best))}
                                  {weightUnit}
                                </Text>
                                <Text style={{ fontSize: 9.5, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
                                  vol {Math.round(toDisplay(vol))}
                                  {weightUnit}
                                </Text>
                              </View>
                            </Pressable>
                            <Pressable
                              onPress={() => {
                                Alert.alert(
                                  'Delete session?',
                                  `${ex?.l || s.exerciseId} — ${dayLabel}`,
                                  [
                                    { text: 'Cancel', style: 'cancel' },
                                    {
                                      text: 'Delete',
                                      style: 'destructive',
                                      onPress: () => {
                                        setLiftSessions((prev) => prev.filter((x) => x.id !== s.id));
                                        haptic('light');
                                      },
                                    },
                                  ],
                                );
                              }}
                              hitSlop={8}
                              style={{
                                position: 'absolute',
                                top: 8,
                                right: 8,
                                width: 20,
                                height: 20,
                                borderRadius: 5,
                                backgroundColor: colors.surface,
                                borderWidth: 1,
                                borderColor: colors.border,
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <Icon name="x" size={11} color={colors.muted} />
                            </Pressable>
                          </Animated.View>
                        );
                      })}
                  </View>
                  {liftSessions.length > 6 && (
                    <Pressable
                      onPress={() => {
                        haptic('tick');
                        setShowAllSessions((v) => !v);
                      }}
                      style={{ marginTop: 8, alignItems: 'center' }}
                    >
                      <Text style={{ fontSize: 10.5, color: colors.em, fontFamily: fonts.bold, fontWeight: '700' }}>
                        {showAllSessions ? 'Show recent' : `Show all ${liftSessions.length} sessions`}
                      </Text>
                    </Pressable>
                  )}
                </Animated.View>
              )}
            </>
          )}
        </Animated.View>
      </ScrollView>

      {showWeightModal && (
        <WeightSheet
          initial={hasWeights ? fmtW(latestKg as number) : ''}
          weightUnit={weightUnit}
          onClose={() => setShowWeightModal(false)}
          onSubmit={submitWeight}
        />
      )}

      {showLiftLog && (
        <LogLiftSheet
          unitSystem={unitSystem}
          customExercises={customExercises}
          addCustomExercise={addCustomExercise}
          initial={editingSession ?? undefined}
          onClose={() => {
            setShowLiftLog(false);
            setEditingSession(null);
          }}
          onSave={(session) => {
            if (editingSession) {
              // Editing an existing session — replace in place, keep the
              // same id, skip the PR-detection mascot messages below.
              setLiftSessions((prev) =>
                prev.map((x) => (x.id === editingSession.id ? { id: editingSession.id, ...session } : x)),
              );
              setShowLiftLog(false);
              setEditingSession(null);
              haptic('medium');
              return;
            }
            // PR detection — compare the new session's best 1RM against the
            // prior max for the same exercise, then fire the mascot.
            const prior = liftSessions.filter((s) => s.exerciseId === session.exerciseId);
            const priorBest =
              prior.length > 0 ? Math.max(...prior.map((s) => sessionBest1RM(s.sets))) : 0;
            const newBest = sessionBest1RM(session.sets);
            setLiftSessions((prev) =>
              [...prev, { id: `ls_${Date.now()}`, ...session }].sort((a, b) =>
                a.date.localeCompare(b.date),
              ),
            );
            setShowLiftLog(false);
            const allEx = allLiftExercises;
            const ex = allEx.find((e) => e.id === session.exerciseId);
            const liftName = ex?.l || session.exerciseId;
            const setCount = `${session.sets.length} ${session.sets.length === 1 ? 'set' : 'sets'}`;
            // Log confirmation: a PR gets Ring → Shutter, every other session the
            // Shutter. Either owns the success haptic, on the frame it completes.
            if (newBest > priorBest && priorBest > 0) {
              const unit = isImperial ? 'lb' : 'kg';
              const fmt = (v: number) => (isImperial ? v * 2.20462 : v).toFixed(1);
              win.milestone({
                title: 'New PR',
                body: `${liftName} · est. 1RM ${fmt(newBest)} ${unit}`,
                pose: 'celebrating',
              });
              say(`New PR on ${ex?.l || session.exerciseId} — est. 1RM ${fmt(newBest)} ${unit}.`, {
                duration: 6000,
                pose: 'celebrating',
                urgent: true,
              });
            } else {
              win.small({ title: 'Lift logged', body: `${liftName} · ${setCount}` });
            }
            if (priorBest === 0) {
              say(
                `First ${ex?.l || session.exerciseId} session logged. Few more and I'll show your trend.`,
                { duration: 5000, pose: 'happy', urgent: true },
              );
            }
          }}
        />
      )}

      {/* Full-screen progress-photo viewer — tap a grid photo to open; flip
          through with the edge chevrons. */}
      {viewerIdx != null && photosNewest[viewerIdx] && (
        <Modal visible transparent animationType="fade" onRequestClose={() => setViewerIdx(null)}>
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.97)' }}>
            <SignedImage
              path={photosNewest[viewerIdx].dataUrl}
              style={{ flex: 1 }}
              contentFit="contain"
            />

            {/* Close */}
            <Pressable
              onPress={() => {
                haptic('tick');
                setViewerIdx(null);
              }}
              hitSlop={8}
              style={{
                position: 'absolute',
                top: 54,
                right: 18,
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: 'rgba(255,255,255,0.1)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="x" size={16} color="#fff" strokeWidth={2.4} />
            </Pressable>

            {/* Prev / next — newest-first list, so "left" goes to the newer photo */}
            {viewerIdx > 0 && (
              <Pressable
                onPress={() => {
                  haptic('tick');
                  setViewerIdx(viewerIdx - 1);
                }}
                hitSlop={10}
                style={{
                  position: 'absolute',
                  left: 12,
                  top: '50%',
                  marginTop: -22,
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  backgroundColor: 'rgba(255,255,255,0.1)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="chevL" size={18} color="#fff" strokeWidth={2.4} />
              </Pressable>
            )}
            {viewerIdx < photosNewest.length - 1 && (
              <Pressable
                onPress={() => {
                  haptic('tick');
                  setViewerIdx(viewerIdx + 1);
                }}
                hitSlop={10}
                style={{
                  position: 'absolute',
                  right: 12,
                  top: '50%',
                  marginTop: -22,
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  backgroundColor: 'rgba(255,255,255,0.1)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="chevR" size={18} color="#fff" strokeWidth={2.4} />
              </Pressable>
            )}

            {/* Caption — date, weight, position */}
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 46, alignItems: 'center', gap: 3 }}>
              <Text style={{ fontSize: 14, color: '#fff', fontWeight: '800', fontFamily: fonts.bold, letterSpacing: -0.2 }}>
                {parseLocalDate(photosNewest[viewerIdx].date).toLocaleDateString('en-US', {
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </Text>
              <Text style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.7)', fontFamily: fonts.mono, fontWeight: '600' }}>
                {photosNewest[viewerIdx].weightKg != null
                  ? `${fmtW(photosNewest[viewerIdx].weightKg as number)} ${weightUnit} · `
                  : ''}
                {viewerIdx + 1} / {photosNewest.length}
              </Text>
            </View>
          </View>
        </Modal>
      )}
    </SafeAreaView>
  );
}
