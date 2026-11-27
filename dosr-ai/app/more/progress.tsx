// Progress — body-weight trend with drag-to-scrub chart, progress photos,
// and a Lifts tab (top-weight tracking, plateau detection, rep-max calculator).
// Ported fresh from the web build's ProgressScreen (App.jsx.txt:16782) plus
// its RepMaxCalc, LogLiftModal and CustomExerciseModal.
import React, { useState } from 'react';
import { listLayout } from '../../lib/motionAnims';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Pressable } from '../../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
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
import { useOnAccent } from '../../components/nutrition/kit';
import { CARD_DEPTH } from '../../lib/depth';
import { haptic } from '../../lib/haptics';
import { undoable } from '../../lib/dialogs';
import { C, fonts, RADIUS, SCRIM, SIZE, SPACE, TYPE } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { useMascot } from '../../components/Mascot';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { Icon, type IconName } from '../../components/Icon';
import { SignedImage } from '../../components/SignedImage';
import { DatePickerField } from '../../components/DatePickerField';
import { Bounce } from '../../components/Bounce';
import { MOTION } from '../../lib/motion';
import { useWinFeedback } from '../../components/winFeedback';
import {
  LIFT_EXERCISES,
  fmtLiftSet,
  sessionVolume,
  sessionBest1RM,
  sessionTopWeight,
  type CustomExercise,
  type LiftSession,
  type WeightEntry,
} from '../../lib/lifts';
import { useAppData } from '../../lib/AppDataContext';
import { localDateStr, parseLocalDate } from '../../lib/dates';
import { LogLiftSheet } from '../../components/lifts/LogLiftSheet';
import { ThisWeekHero, TrackedPreviewCard } from '../../components/lifts/LiftsOverview';
import { parseNum } from '../../lib/numericField';
import { deleteProgressPhotoCloud } from '../../lib/progressSync';

import { AppTextInput } from '../../components/Input';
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

// ── Rep-max calculator — inline collapsible card ─────────────────────────────
function RepMaxCalc({ weightUnit }: { weightUnit: string }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  // Opens empty (Fernando 11-18: nothing pre-filled).
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');

  const w = parseNum(weight) || 0;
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
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: RADIUS.lg,
        overflow: 'hidden',
      }}
    >
      <Pressable
        onPress={() => {
          haptic('tick');
          setOpen((o) => !o);
        }}
        style={{
          paddingVertical: SPACE.md,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
          <View
            style={{
              width: 30,
              height: 30,
              borderRadius: RADIUS.sm,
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
                fontSize: SIZE.sm,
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
                fontSize: SIZE.xs,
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
          entering={FadeIn.duration(MOTION.duration.nav)}
          style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 10 }}
        >
          {/* Inputs */}
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            {[
              { l: `Weight (${weightUnit})`, v: weight, set: setWeight, kb: 'decimal-pad' as const },
              { l: 'Reps', v: reps, set: setReps, kb: 'number-pad' as const },
            ].map((f) => (
              <View key={f.l} style={{ flex: 1 }}>
                <Text
                  style={{
                    fontSize: SIZE.xs,
                    color: colors.mutedHi,
                    fontWeight: '700',
                    fontFamily: fonts.bold,
                    letterSpacing: 0.95,
                    textTransform: 'uppercase',
                    marginBottom: SPACE.xs,
                  }}
                >
                  {f.l}
                </Text>
                <AppTextInput
                  placeholder="0"
                  maxLength={80}
                  value={f.v}
                  onChangeText={f.set}
                  keyboardType={f.kb}
                  style={{
                    backgroundColor: colors.bg,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: RADIUS.md,
                    paddingVertical: SPACE.sm,
                    paddingHorizontal: SPACE.md,
                    color: colors.white,
                    fontSize: SIZE.md,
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
                  borderRadius: RADIUS.md,
                  paddingVertical: SPACE.md,
                  paddingHorizontal: SPACE.md,
                }}
              >
                <Text
                  style={{
                    fontSize: SIZE.xs,
                    color: colors.em,
                    fontWeight: '700',
                    fontFamily: fonts.bold,
                    letterSpacing: 0.95,
                    textTransform: 'uppercase',
                  }}
                >
                  Estimated 1RM
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.xs, marginTop: SPACE.xs }}>
                  <Text
                    style={{
                      fontSize: SIZE.xxl,
                      color: colors.em,
                      fontWeight: '800',
                      fontFamily: fonts.mono,
                      letterSpacing: -0.9,
                    }}
                  >
                    {avg1RM}
                  </Text>
                  <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}>
                    {weightUnit} avg
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: SPACE.md, marginTop: SPACE.sm, flexWrap: 'wrap' }}>
                  <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
                    Epley {Math.round(epley1RM)}
                  </Text>
                  <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
                    · Brzycki {Math.round(brzycki1RM)}
                  </Text>
                  <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
                    · Lombardi {Math.round(lombardi1RM)}
                  </Text>
                </View>
              </View>

              {/* Estimated max at rep ranges */}
              <View>
                <Text
                  style={{
                    fontSize: SIZE.xs,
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
                <View style={{ flexDirection: 'row', gap: SPACE.xs }}>
                  {targetRepRanges.map((t) => (
                    <View
                      key={t}
                      style={{
                        flex: 1,
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: RADIUS.sm,
                        paddingVertical: SPACE.sm,
                        paddingHorizontal: 2,
                        alignItems: 'center',
                      }}
                    >
                      <Text style={{ fontSize: 9 /* own geometry: seven flex cells share one row */, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.mono }}>
                        {t}RM
                      </Text>
                      <Text
                        style={{
                          fontSize: SIZE.xs,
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

              <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.medium, lineHeight: 14.25, fontWeight: '500' }}>
                Estimates are most accurate at 2–10 reps. Above 10 reps the formulas diverge
                significantly.
              </Text>
            </>
          ) : (
            <Text
              style={{
                fontSize: SIZE.xs,
                color: colors.mutedHi,
                textAlign: 'center',
                paddingVertical: SPACE.sm,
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

  const parsed = parseNum(draft);
  const valid = !isNaN(parsed) && parsed > 0;
  const submit = () => {
    if (!valid) return;
    haptic('success');
    onSubmit(draft, date);
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, backgroundColor: SCRIM, justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: RADIUS.sheet,
              borderTopRightRadius: RADIUS.sheet,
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
                marginBottom: SPACE.lg,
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
                    fontSize: SIZE.xs,
                    color: colors.mutedHi,
                    fontWeight: '600',
                    fontFamily: fonts.semibold,
                    letterSpacing: 1.1,
                    textTransform: 'uppercase',
                  }}
                >
                  Body
                </Text>
                <Text
                  style={{
                    fontSize: SIZE.lg,
                    fontWeight: '800',
                    color: colors.white,
                    fontFamily: fonts.extrabold,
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
                  borderRadius: RADIUS.md,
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
                fontSize: SIZE.xs,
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
            <AppTextInput
              maxLength={8}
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
                borderRadius: RADIUS.md,
                paddingVertical: 14,
                paddingHorizontal: 14,
                color: colors.white,
                fontSize: SIZE.xl,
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
                marginTop: SPACE.md,
                backgroundColor: valid ? colors.em : colors.card,
                borderWidth: valid ? 0 : 1,
                borderColor: colors.border,
                paddingVertical: SPACE.lg,
                minHeight: 52,
                borderRadius: RADIUS.md,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text
                style={{
                  fontSize: SIZE.md,
                  fontWeight: '800',
                  fontFamily: fonts.extrabold,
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

// ── Screen ───────────────────────────────────────────────────────────────────
// Since 11-05 (wheel rework) this one screen serves three places:
//   'tab'    — the Progress tab: body (weight, photos). No back button.
//   'lifts'  — the Lifts wedge on the More wheel: your training, lifts only.
//   'legacy' — /more/progress, both, kept so old links and the tour still land.
export type ProgressMode = 'tab' | 'lifts' | 'legacy';

export default function ProgressRoute() {
  return <ProgressScreen mode="legacy" />;
}

export function ProgressScreen({ mode }: { mode: ProgressMode }) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C2 #8)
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

  // Lifts is the tab people come here for, so it's first and where Progress
  // opens (cofounder feedback 2026-09-28). Nothing routes here expecting Body.
  const [tab, setTab] = useState<'body' | 'lifts'>(mode === 'tab' ? 'body' : 'lifts');
  const [probeIdx, setProbeIdx] = useState<number | null>(null);
  const [showWeightModal, setShowWeightModal] = useState(false);
  const [showLiftLog, setShowLiftLog] = useState(false);
  const [editingSession, setEditingSession] = useState<LiftSession | null>(null);
  const [showAllSessions, setShowAllSessions] = useState(false);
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
      say(`Logged ${fmt(kg)} ${unit}. A few more days and I'll show you the trend.`, {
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
    const v = parseNum(raw);
    if (!isNaN(v) && v > 0) {
      const kg = isImperial ? lbToKg(v) : v;
      logWeight(parseNum(kg.toFixed(2)), dateStr || today);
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
    // Gone from the cloud too, or the next pull brings it back (11-19).
    if (photo) void deleteProgressPhotoCloud(photo);
    setProgressPhotos((prev) => prev.filter((p) => p.id !== id));
  };

  // Built-ins plus the user's own lifts. Every id -> exercise lookup on this
  // screen must go through this, not LIFT_EXERCISES — a custom lift missed by
  // a lookup falls back to its raw `cu_<timestamp>` id and shows up as that.
  const allLiftExercises = [...LIFT_EXERCISES, ...customExercises];

  const kicker = { ...TYPE.kicker, color: colors.mutedHi };

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the fixed
    // Obsidian backdrop sits over it, outside the ScrollView, so it never scrolls or re-renders with it.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.lg, paddingBottom: 172, gap: SPACE.md }}
        showsVerticalScrollIndicator={false}
      >
        {/* Screen header — centered per user request (web is left-aligned). */}
        <View style={{ position: 'relative', marginBottom: 2, minHeight: mode === 'tab' ? 0 : 36 }}>
          {mode !== 'tab' && (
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
              borderRadius: RADIUS.md,
              backgroundColor: colors.sub,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="chevL" size={16} color={colors.muted} strokeWidth={2} />
          </Pressable>
          )}
          <Text
            style={{
              fontSize: SIZE.xs,
              color: colors.mutedHi,
              fontWeight: '600',
              fontFamily: fonts.semibold,
              letterSpacing: 1.1,
              textTransform: 'uppercase',
              textAlign: 'center',
            }}
          >
            {mode === 'lifts' ? 'Your training' : 'How you’re doing'}
          </Text>
          <Text
            style={{
              fontSize: SIZE.xxl,
              fontWeight: '800',
              color: colors.white,
              fontFamily: fonts.extrabold,
              lineHeight: 30.8,
              marginTop: SPACE.xs,
              letterSpacing: -0.84,
              textAlign: 'center',
            }}
          >
            {mode === 'lifts' ? 'Lifts' : 'Progress'}
          </Text>
        </View>

        {/* Tab strip — only on the legacy combined screen; the tab and the wedge each show one side. */}
        {mode === 'legacy' && (
        <View
          style={{
            flexDirection: 'row',
            gap: SPACE.xs,
            backgroundColor: colors.card,
            ...CARD_DEPTH,
            padding: SPACE.xs,
            borderRadius: RADIUS.md,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          {[
            { id: 'lifts', l: 'Lifts', ic: 'vial' as IconName },
            { id: 'body', l: 'Body', ic: 'body' as IconName },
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
                  borderRadius: RADIUS.sm,
                  paddingVertical: SPACE.md,
                  paddingHorizontal: SPACE.xs,
                  minHeight: 44,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: SPACE.xs,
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
                    fontSize: SIZE.xs,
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
        )}

        <Animated.View key={tab} entering={FadeIn.duration(MOTION.duration.nav)} style={{ gap: SPACE.md }}>
          {tab === 'body' && (
            <>
              {/* Weight hero card */}
              <Animated.View
                entering={FadeInDown.duration(MOTION.duration.base).delay(0)}
                style={{
                  backgroundColor: colors.cardHi,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: RADIUS.lg,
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
                    marginBottom: SPACE.sm,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        fontSize: SIZE.xs,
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
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.xs, marginTop: SPACE.xs }}>
                      {hasWeights ? (
                        <AnimatedNumber
                          value={toDisplay(probed ? probed.kg : (latestKg as number))}
                          format={(n) => Math.round(n * 10) / 10}
                          style={{
                            fontSize: SIZE.xxl,
                            color: colors.white,
                            fontWeight: '800',
                            fontFamily: fonts.extrabold,
                            letterSpacing: -0.9,
                          }}
                        />
                      ) : (
                        <Text
                          style={{
                            fontSize: SIZE.xxl,
                            color: colors.white,
                            fontWeight: '800',
                            fontFamily: fonts.extrabold,
                            letterSpacing: -0.9,
                          }}
                        >
                          —
                        </Text>
                      )}
                      <Text style={{ fontSize: SIZE.sm, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}>
                        {weightUnit}
                      </Text>
                    </View>
                    {hasWeights && weights.length > 1 ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, marginTop: SPACE.xs }}>
                        <Icon
                          name="trend"
                          size={11}
                          color={trend < 0 ? C.em : trend > 0 ? C.red : colors.mutedHi}
                        />
                        <Text
                          style={{
                            fontSize: SIZE.xs,
                            color: trend < 0 ? C.em : trend > 0 ? C.red : colors.mutedHi,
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
                          fontSize: SIZE.xs,
                          color: colors.mutedHi,
                          marginTop: SPACE.xs,
                          fontFamily: fonts.medium,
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
                      borderRadius: RADIUS.md,
                      paddingVertical: SPACE.md,
                      paddingHorizontal: SPACE.lg,
                      minHeight: 44,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <Icon name="plus" size={11} color="#000" strokeWidth={2.5} />
                    <Text style={{ fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.extrabold, color: '#000', letterSpacing: -0.11 }}>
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
                    <Text style={{ color: colors.mutedHi, fontSize: SIZE.xs, fontFamily: fonts.regular }}>
                      No data yet — your graph appears after the first log.
                    </Text>
                  </View>
                )}
                {hasWeights && (
                  <Text
                    style={{
                      fontSize: SIZE.xs,
                      color: colors.muted,
                      fontFamily: fonts.regular,
                      textAlign: 'center',
                      marginTop: SPACE.xs,
                      letterSpacing: 0.38,
                    }}
                  >
                    Drag across the line to scrub day-to-day
                  </Text>
                )}
              </Animated.View>

              {/* Progress photos */}
              <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(55)}>
                {/* Centered per user request (web is a left/right row). */}
                <View style={{ alignItems: 'center', marginBottom: SPACE.sm }}>
                  <Text
                    style={{
                      fontSize: SIZE.xs,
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
                        fontSize: SIZE.xs,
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
                      ...CARD_DEPTH,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderStyle: 'dashed',
                      borderRadius: RADIUS.lg,
                      paddingVertical: 22,
                      paddingHorizontal: SPACE.lg,
                      alignItems: 'center',
                    }}
                  >
                    <View
                      style={{
                        width: 54,
                        height: 54,
                        borderRadius: RADIUS.lg,
                        backgroundColor: colors.emDim,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: SPACE.sm,
                      }}
                    >
                      <Icon name="camera" size={24} color={colors.em} strokeWidth={1.9} />
                    </View>
                    <Text
                      style={{
                        fontSize: SIZE.sm,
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
                        fontSize: SIZE.xs,
                        color: colors.mutedHi,
                        marginTop: SPACE.xs,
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
                        marginTop: SPACE.md,
                        backgroundColor: colors.emDim,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        borderRadius: RADIUS.md,
                        paddingVertical: SPACE.md,
                        paddingHorizontal: SPACE.lg,
                        minHeight: 44,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <Icon name="plus" size={11} color={colors.em} strokeWidth={2.4} />
                      <Text style={{ fontSize: SIZE.md, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>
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
                        layout={listLayout()}
                        style={{
                          width: '48.5%',
                          backgroundColor: colors.card,
                          ...CARD_DEPTH,
                          borderWidth: 1,
                          borderColor: colors.border,
                          borderRadius: RADIUS.md,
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
                        <View style={{ paddingVertical: SPACE.sm, paddingHorizontal: SPACE.sm }}>
                          <Text
                            style={{
                              fontSize: SIZE.xs,
                              color: colors.white,
                              fontWeight: '700',
                              fontFamily: fonts.mono,
                              letterSpacing: -0.05,
                            }}
                          >
                            {parseLocalDate(p.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                          </Text>
                          {p.weightKg != null && (
                            <Text style={{ fontSize: SIZE.xs, color: colors.em, fontFamily: fonts.mono, fontWeight: '600', marginTop: 1 }}>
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
                                  paddingVertical: SPACE.md,
                                  minHeight: 44,
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: SPACE.xs,
                                }}
                              >
                                <Icon name="send" size={10} color={colors.em} strokeWidth={2.2} />
                                <Text style={{ fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>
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
                              paddingVertical: SPACE.md,
                              minHeight: 44,
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: SPACE.xs,
                            }}
                          >
                            <Icon name="x" size={10} color={colors.muted} strokeWidth={2.2} />
                            <Text style={{ fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.bold, color: colors.muted }}>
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
                        ...CARD_DEPTH,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderStyle: 'dashed',
                        borderRadius: RADIUS.md,
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: SPACE.sm,
                      }}
                    >
                      <View
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: RADIUS.md,
                          backgroundColor: colors.emDim,
                          borderWidth: 1,
                          borderColor: colors.emLine,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Icon name="plus" size={16} color={colors.em} strokeWidth={2.4} />
                      </View>
                      <Text style={{ color: colors.em, fontFamily: fonts.bold, fontWeight: '700', fontSize: SIZE.xs }}>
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
              {/* This week: volume, the training calendar, streak, latest PR */}
              <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(0)}>
                <ThisWeekHero
                  sessions={liftSessions}
                  exercises={allLiftExercises}
                  toDisplay={toDisplay}
                  unit={weightUnit}
                  onOpenLift={(id) => router.push({ pathname: '/more/lift', params: { id } })}
                />
              </Animated.View>

              {/* Log session CTA */}
              <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(55)}>
                <Pressable
                  onPress={() => {
                    haptic('light');
                    setShowLiftLog(true);
                  }}
                  style={{
                    backgroundColor: colors.em,
                    borderRadius: RADIUS.md,
                    paddingVertical: SPACE.lg,
                    paddingHorizontal: 14,
                    minHeight: 52,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: SPACE.sm,
                  }}
                >
                  <Icon name="plus" size={15} color={onAccent} strokeWidth={2.5} />
                  <Text style={{ fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.extrabold, color: onAccent, letterSpacing: -0.125 }}>
                    Log a lift
                  </Text>
                </Pressable>
              </Animated.View>

              {/* Tracked lifts: three most recent, opens the full list */}
              <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(110)}>
                <TrackedPreviewCard
                  sessions={liftSessions}
                  exercises={allLiftExercises}
                  toDisplay={toDisplay}
                  onOpenList={() => router.push('/more/lifts')}
                />
              </Animated.View>

              <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(165)}>
                <RepMaxCalc weightUnit={weightUnit} />
              </Animated.View>

              {/* Recent sessions */}
              {liftSessions.length > 0 && (
                <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(220)}>
                  <Text style={[kicker, { marginBottom: SPACE.sm, textAlign: 'center' }]}>Recent sessions</Text>
                  <View style={{ gap: SPACE.xs }}>
                    {[...liftSessions]
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .slice(0, showAllSessions ? undefined : 3) // 3 (11-09): Tracked Lifts holds the rest
                      .map((s) => {
                        const ex = allLiftExercises.find((e) => e.id === s.exerciseId);
                        const top = sessionTopWeight(s.sets);
                        const vol = sessionVolume(s.sets);
                        const daysAgo = Math.round((parseLocalDate(localDateStr()).getTime() - parseLocalDate(s.date).getTime()) / 86400000);
                        const dayLabel = daysAgo === 0 ? 'Today' : daysAgo === 1 ? 'Yesterday' : `${daysAgo}d ago`;
                        return (
                          <Animated.View
                            key={s.id}
                            entering={FadeInDown.duration(MOTION.duration.base)}
                            exiting={FadeOut.duration(MOTION.duration.fast)}
                            layout={listLayout()}
                            style={{
                              backgroundColor: colors.card,
                              borderWidth: 1,
                              borderColor: colors.border,
                              borderRadius: RADIUS.md,
                              paddingVertical: SPACE.sm,
                              paddingHorizontal: SPACE.md,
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
                                  marginBottom: SPACE.xs,
                                }}
                              >
                                <Text
                                  style={{
                                    fontSize: SIZE.sm,
                                    color: colors.white,
                                    fontWeight: '700',
                                    fontFamily: fonts.bold,
                                    letterSpacing: -0.06,
                                  }}
                                >
                                  {ex?.l || s.exerciseId}
                                </Text>
                                <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500' }}>
                                  {dayLabel}
                                </Text>
                              </View>
                              <View style={{ flexDirection: 'row', gap: SPACE.xs, flexWrap: 'wrap' }}>
                                {s.sets.map((set, i) => ( // index key: items have no identity (sets, read-only)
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
                                    <Text style={{ fontSize: SIZE.xs, color: colors.text, fontFamily: fonts.mono, fontWeight: '600' }}>
                                      {fmtLiftSet(set, (kg) => Math.round(toDisplay(kg) * 10) / 10)}
                                    </Text>
                                  </View>
                                ))}
                              </View>
                              <View style={{ flexDirection: 'row', gap: SPACE.md, marginTop: SPACE.xs }}>
                                <Text style={{ fontSize: SIZE.xs, color: colors.em, fontFamily: fonts.mono, fontWeight: '700' }}>
                                  top {top > 0 ? `${Math.round(toDisplay(top) * 10) / 10}${weightUnit}` : 'bw'}
                                </Text>
                                <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
                                  vol {Math.round(toDisplay(vol))}
                                  {weightUnit}
                                </Text>
                              </View>
                            </Pressable>
                            <Pressable
                              onPress={() => {
                                // One tap, then Undo for 5 s (Fernando 11-18, "1-B").
                                const at = liftSessions.findIndex((x) => x.id === s.id);
                                setLiftSessions((prev) => prev.filter((x) => x.id !== s.id));
                                haptic('light');
                                undoable({ label: 'Session deleted', restore: () => setLiftSessions((prev) => (prev.some((x) => x.id === s.id) ? prev : at >= 0 && at <= prev.length ? [...prev.slice(0, at), s, ...prev.slice(at)] : [...prev, s])) });
                              }}
                              // 20 px box + 12 each side = a 44 px target, the minimum (C2 #35).
                              hitSlop={12}
                              accessibilityRole="button"
                              accessibilityLabel="Delete session"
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
                  {liftSessions.length > 3 && (
                    <Pressable
                      onPress={() => {
                        haptic('tick');
                        setShowAllSessions((v) => !v);
                      }}
                      style={{ marginTop: SPACE.sm, alignItems: 'center' }}
                    >
                      <Text style={{ fontSize: SIZE.xs, color: colors.em, fontFamily: fonts.bold, fontWeight: '700' }}>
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
          sessions={liftSessions}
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
                `First ${ex?.l || session.exerciseId} session logged. A few more and I'll show your trend.`,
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
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.97)' }}>{/* the photo viewer's stage, not a sheet scrim: kept near-black so the photo reads */}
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
                borderRadius: RADIUS.pill,
                backgroundColor: 'rgba(255,255,255,0.1)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="x" size={16} color={C.white} strokeWidth={2.4} />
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
                  borderRadius: RADIUS.pill,
                  backgroundColor: 'rgba(255,255,255,0.1)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="chevL" size={18} color={C.white} strokeWidth={2.4} />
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
                  borderRadius: RADIUS.pill,
                  backgroundColor: 'rgba(255,255,255,0.1)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="chevR" size={18} color={C.white} strokeWidth={2.4} />
              </Pressable>
            )}

            {/* Caption — date, weight, position */}
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 46, alignItems: 'center', gap: SPACE.xs }}>
              <Text style={{ fontSize: SIZE.md, color: C.white, fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: -0.2 }}>
                {parseLocalDate(photosNewest[viewerIdx].date).toLocaleDateString('en-US', {
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </Text>
              <Text style={{ fontSize: SIZE.xs, color: 'rgba(255,255,255,0.7)', fontFamily: fonts.mono, fontWeight: '600' }}>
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
    </View>
  );
}
