// Serum Levels — modelled drug concentration over time. Embeddable: no
// SafeAreaView/header/scroll wrapper (the parent screen owns those). Ported
// from the web build's PharmacokineticsScreen (App.jsx:9281).
import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Text,
  View,
} from 'react-native';
import { Pressable } from './Pressable';
import Svg, {
  Defs,
  Line,
  Pattern,
  Polyline,
  Rect,
  Text as SvgText,
  G,
} from 'react-native-svg';
import { useTheme } from '../lib/ThemeContext';
import { useOnAccent } from './nutrition/kit';
import { CARD_DEPTH } from '../lib/depth';
import { useDoses, useStack, useBodyLogs, usePrefs } from '../lib/AppDataContext';
import { usePersistentState } from '../lib/storage';
import { useLocalUserId, scopedKey } from '../lib/localUserId';
import { fonts, RADIUS, SCRIM, SIZE, SPACE, TYPE } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { LIBRARY } from '../lib/compounds';
import { buildDoseSchedule, concentrationAt, sampleTimes } from '../lib/pk';
import { Icon } from './Icon';
import { Mascot } from './Mascot';

import { AppTextInput, FocusBox } from './Input';
// 8-color deterministic palette — matches App.jsx:9317.
const COMPOUND_COLORS = [
  '#10b981',
  '#a78bfa',
  '#22d3ee',
  '#fbbf24',
  '#ef4444',
  '#f59e0b',
  '#34d399',
  '#22d3ee',
];

// Chart geometry (matches App.jsx:9310).
const W = 320;
const H = 180;
const PAD_L = 14;
const PAD_R = 10;
const PAD_T = 14;
const PAD_B = 22;
const INNER_W = W - PAD_L - PAD_R;
const INNER_H = H - PAD_T - PAD_B;
const SAMPLES = 240; // plus a sample at every dose (pk.ts sampleTimes, C7 #27)

export function SerumLevelsView() {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C7 #17)
  const { doses } = useDoses();
  const { protocols, customCompounds } = useStack();
  const { weights } = useBodyLogs();
  const { unitSystem } = usePrefs();
  const { userId } = useLocalUserId();

  // Body weight that scales the PK model. null = no manual override — follow
  // the user's latest LOGGED weight from the Progress screen automatically
  // (that disconnect was why the old chip "made no sense": it showed a number
  // unrelated to the weight you actually track). Manual override persists in kg.
  const [weightOverrideKg, setWeightOverrideKg] = usePersistentState<number | null>(
    scopedKey('pkWeightKg', userId),
    null,
  );
  const [editingWeight, setEditingWeight] = useState(false);
  const [draftWeight, setDraftWeight] = useState('');
  const [windowDays, setWindowDays] = useState<3 | 7 | 14>(7);
  const [activeCompound, setActiveCompound] = useState<string | null>(null);

  const latestLoggedKg = useMemo(() => {
    if (!weights || weights.length === 0) return null;
    return [...weights].sort((a, b) => a.date.localeCompare(b.date))[weights.length - 1].kg;
  }, [weights]);
  const weightKg = weightOverrideKg ?? latestLoggedKg ?? 82;
  const synced = weightOverrideKg == null && latestLoggedKg != null;

  const isImperial = unitSystem === 'imperial';
  const wUnit = isImperial ? 'lb' : 'kg';
  const toDisplay = (kg: number) => (isImperial ? Math.round(kg * 2.20462) : Math.round(kg));
  const wDisplay = toDisplay(weightKg);

  const openWeightEditor = () => {
    haptic('tick');
    setDraftWeight(String(wDisplay));
    setEditingWeight(true);
  };
  const saveWeight = () => {
    const n = parseFloat(draftWeight.replace(',', '.'));
    if (!isNaN(n) && n > 0) {
      const kg = isImperial ? n / 2.20462 : n;
      setWeightOverrideKg(Math.max(30, Math.min(300, Math.round(kg * 10) / 10)));
      haptic('light');
    }
    setEditingWeight(false);
  };

  // Build events + sample concentration curves whenever inputs change.
  const { events, compounds, samples, maxC } = useMemo(() => {
    const events = buildDoseSchedule(doses, protocols, windowDays, windowDays, customCompounds);
    const compounds = [...new Set(events.map((e) => e.compound))];
    const samples = sampleTimes(events, -windowDays * 24, windowDays * 24, SAMPLES).map((t) => ({
      t,
      ...concentrationAt(events, t, weightKg),
    }));
    const maxC = Math.max(0.001, ...samples.map((s) => s.total));
    return { events, compounds, samples, maxC };
  }, [doses, protocols, weightKg, windowDays, customCompounds]);

  const totalHours = windowDays * 24 * 2;
  const xFor = (t: number) => PAD_L + ((t + windowDays * 24) / totalHours) * INNER_W;
  const yFor = (c: number) => PAD_T + INNER_H - (c / maxC) * INNER_H;
  const nowX = xFor(0);
  const colorFor = (i: number) => COMPOUND_COLORS[i % COMPOUND_COLORS.length];

  // Per-compound peak inside the window.
  const compoundPeaks = compounds.map((c) => {
    let peak = 0;
    let peakT = 0;
    samples.forEach((s) => {
      const v = s.byCompound[c] || 0;
      if (v > peak) {
        peak = v;
        peakT = s.t;
      }
    });
    return { compound: c, peak, peakT };
  });

  const kicker = {
    fontSize: SIZE.xs,
    color: colors.mutedHi,
    fontFamily: fonts.semibold,
    letterSpacing: 1.1,
    textTransform: 'uppercase' as const,
  };

  return (
    <View style={{ gap: SPACE.md }}>
      {/* Header */}
      <View>
        <Text style={kicker}>Pharmacokinetics</Text>
        <Text
          style={{
            fontSize: SIZE.xxl,
            color: colors.white,
            fontFamily: fonts.extrabold,
            lineHeight: 30.8,
            marginTop: SPACE.xs,
            letterSpacing: -0.84,
          }}
        >
          Serum Levels
        </Text>
      </View>

      {/* Body-weight chip — the real input that scales the serum-level model.
          Tap Edit for an inline stepper. (No Apple Health sync: real HealthKit
          is iOS-native work that needs a dev/EAS build — deferred, not faked.) */}
      <View
        style={{
          backgroundColor: colors.card,
          ...CARD_DEPTH,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: RADIUS.lg,
          paddingVertical: SPACE.md,
          paddingHorizontal: SPACE.md,
          flexDirection: 'row',
          alignItems: 'center',
          gap: SPACE.md,
        }}
      >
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
          <Icon name="trend" size={14} color={colors.em} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={{
              fontSize: SIZE.sm,
              color: colors.white,
              fontFamily: fonts.bold,
              letterSpacing: -0.115,
            }}
          >
            Body weight · {wDisplay} {wUnit}
          </Text>
          <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.regular, marginTop: 1 }}>
            {synced ? 'Synced from your logged weight' : 'Used to model your serum levels'}
          </Text>
        </View>
        <Pressable
          onPress={openWeightEditor}
          hitSlop={6}
          style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.sm, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontSize: SIZE.md, fontFamily: fonts.bold, color: colors.text }}>Edit</Text>
        </Pressable>
      </View>

      {/* Body-weight editor — direct entry + a sync-back chip, instead of the
          old one-pound-per-tap stepper. */}
      {editingWeight && (
        <Modal visible transparent animationType="slide" onRequestClose={() => setEditingWeight(false)}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <View style={{ flex: 1, backgroundColor: SCRIM, justifyContent: 'flex-end' }}>
              <Pressable style={{ flex: 1 }} onPress={() => setEditingWeight(false)} />
              <View
                style={{
                  backgroundColor: colors.surface,
                  borderTopLeftRadius: RADIUS.sheet,
                  borderTopRightRadius: RADIUS.sheet,
                  borderWidth: 1,
                  borderColor: colors.border,
                  // own geometry: 20 side gutter and 32 bottom (home indicator) are the sheet's frame
                  paddingHorizontal: 20, // own geometry: screen gutter 20
                  paddingTop: SPACE.lg,
                  paddingBottom: 32, // own geometry: scroll-end clearance
                  gap: SPACE.md,
                }}
              >
                <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center' }} />
                <View>
                  <Text style={{ fontSize: SIZE.lg, color: colors.white, fontFamily: fonts.extrabold, letterSpacing: -0.45 }}>
                    Body weight
                  </Text>
                  <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.regular, marginTop: 2 }}>
                    Scales the serum-level model. Heavier body, lower modelled concentration.
                  </Text>
                </View>

                <FocusBox
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: SPACE.sm,
                    backgroundColor: colors.bg,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: RADIUS.md,
                    paddingHorizontal: SPACE.lg,
                  }}
                >
                  <AppTextInput
                    maxLength={8}
                    value={draftWeight}
                    onChangeText={setDraftWeight}
                    keyboardType="decimal-pad"
                    autoFocus
                    placeholder={String(wDisplay)}
                    placeholderTextColor={colors.muted}
                    style={{
                      flex: 1,
                      paddingVertical: SPACE.lg,
                      fontSize: SIZE.xl,
                      fontWeight: '800',
                      fontFamily: fonts.mono,
                      color: colors.white,
                      letterSpacing: -0.4,
                    }}
                  />
                  <Text style={{ fontSize: SIZE.sm, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '700' }}>
                    {wUnit}
                  </Text>
                </FocusBox>

                {latestLoggedKg != null && (
                  <Pressable
                    onPress={() => {
                      haptic('light');
                      setWeightOverrideKg(null);
                      setEditingWeight(false);
                    }}
                    hitSlop={6}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: SPACE.sm,
                      backgroundColor: colors.emDim,
                      borderWidth: 1,
                      borderColor: colors.emLine,
                      borderRadius: RADIUS.md,
                      paddingVertical: SPACE.md,
                      minHeight: 44,
                    }}
                  >
                    <Icon name="trend" size={14} color={colors.em} />
                    <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.em }}>
                      Use my logged weight ({toDisplay(latestLoggedKg)} {wUnit})
                    </Text>
                  </Pressable>
                )}

                <Pressable
                  onPress={saveWeight}
                  style={{
                    backgroundColor: colors.em,
                    borderRadius: RADIUS.md,
                    paddingVertical: SPACE.lg,
                    minHeight: 52,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontSize: SIZE.md, fontFamily: fonts.extrabold, color: onAccent, letterSpacing: -0.13 }}>
                    Save
                  </Text>
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      )}

      {events.length === 0 ? (
        <View
          style={{
            backgroundColor: colors.card,
            ...CARD_DEPTH,
            borderWidth: 1,
            borderColor: colors.border,
            borderStyle: 'dashed',
            borderRadius: RADIUS.lg,
            paddingTop: SPACE.xl,
            paddingHorizontal: SPACE.lg,
            paddingBottom: SPACE.xl,
            alignItems: 'center',
          }}
        >
          <View style={{ marginBottom: SPACE.md }}>
            <Mascot pose="empty" size={84} />
          </View>
          <Text
            style={{
              fontSize: SIZE.sm,
              color: colors.text,
              fontFamily: fonts.bold,
              letterSpacing: -0.13,
              textAlign: 'center',
            }}
          >
            No dose data
          </Text>
          <Text
            style={{
              fontSize: SIZE.xs,
              color: colors.mutedHi,
              marginTop: SPACE.xs,
              fontFamily: fonts.regular,
              lineHeight: 17.25,
              textAlign: 'center',
            }}
          >
            Log a dose or start a stack to see{'\n'}your serum concentration curves.
          </Text>
        </View>
      ) : (
        <>
          {/* Chart card */}
          <View
            style={{
              backgroundColor: colors.card,
              ...CARD_DEPTH,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: RADIUS.lg,
              // own geometry: the chart's frame; the SVG width comes from this padding
              paddingTop: SPACE.lg,
              paddingHorizontal: SPACE.md,
              paddingBottom: SPACE.sm,
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: SPACE.md,
                paddingLeft: SPACE.xs,
              }}
            >
              <Text
                style={{
                  fontSize: 10, // own geometry: shares a tight row with the three window pills
                  flexShrink: 1,
                  color: colors.mutedHi,
                  fontWeight: '700',
                  fontFamily: fonts.bold,
                  letterSpacing: 1.2,
                  textTransform: 'uppercase',
                }}
              >
                Concentration · {windowDays * 2}d window
              </Text>
              <View style={{ flexDirection: 'row', gap: SPACE.xs }}>
                {([3, 7, 14] as const).map((d) => {
                  const active = windowDays === d;
                  return (
                    <Pressable
                      key={d}
                      onPress={() => setWindowDays(d)}
                      hitSlop={6}
                      style={{
                        backgroundColor: active ? colors.em : colors.surface,
                        borderWidth: 1,
                        borderColor: active ? 'transparent' : colors.border,
                        // own geometry: the 3d / 7d / 14d pills keep their size
                        borderRadius: 7,
                        paddingVertical: SPACE.sm,
                        paddingHorizontal: 12,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12.5, // own geometry: pill label
                          fontWeight: '700',
                          fontFamily: fonts.mono,
                          color: active ? onAccent : colors.mutedHi,
                          letterSpacing: -0.05,
                        }}
                      >
                        {d}d
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={{ width: '100%', aspectRatio: W / H }}>
              <Svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%">
                <Defs>
                  <Pattern
                    id="future-stripes"
                    width={6}
                    height={6}
                    patternUnits="userSpaceOnUse"
                    patternTransform="rotate(45)"
                  >
                    <Line
                      x1={0}
                      y1={0}
                      x2={0}
                      y2={6}
                      stroke={colors.muted}
                      strokeWidth={0.5}
                      opacity={0.15}
                    />
                  </Pattern>
                </Defs>

                {/* Y gridlines */}
                {[0.25, 0.5, 0.75, 1].map((p) => (
                  <Line
                    key={p}
                    x1={PAD_L}
                    y1={PAD_T + INNER_H * (1 - p)}
                    x2={W - PAD_R}
                    y2={PAD_T + INNER_H * (1 - p)}
                    stroke={colors.border}
                    strokeWidth={0.5}
                    opacity={0.4}
                  />
                ))}
                {/* X baseline */}
                <Line
                  x1={PAD_L}
                  y1={PAD_T + INNER_H}
                  x2={W - PAD_R}
                  y2={PAD_T + INNER_H}
                  stroke={colors.border}
                  strokeWidth={0.7}
                />
                {/* NOW line */}
                <Line
                  x1={nowX}
                  y1={PAD_T}
                  x2={nowX}
                  y2={PAD_T + INNER_H}
                  stroke={colors.em}
                  strokeWidth={1}
                  strokeDasharray="3,3"
                  opacity={0.7}
                />
                <SvgText
                  x={nowX}
                  y={PAD_T - 4}
                  fontSize={8}
                  fill={colors.em}
                  fontFamily="GeistMono-Regular"
                  textAnchor="middle"
                  fontWeight="700"
                >
                  NOW
                </SvgText>
                {/* Day markers */}
                {[-windowDays, -Math.floor(windowDays / 2), 0, Math.ceil(windowDays / 2), windowDays].map( // index key: static list (day markers, values can repeat)
                  (d, i) => {
                    if (d === 0) return null;
                    const x = xFor(d * 24);
                    return (
                      <G key={`d${i}`}>
                        <Line
                          x1={x}
                          y1={PAD_T + INNER_H}
                          x2={x}
                          y2={PAD_T + INNER_H + 3}
                          stroke={colors.mutedHi}
                          strokeWidth={0.5}
                        />
                        <SvgText
                          x={x}
                          y={H - 6}
                          fontSize={8}
                          fill={colors.mutedHi}
                          fontFamily="GeistMono-Regular"
                          textAnchor="middle"
                        >
                          {d > 0 ? `+${d}d` : `${d}d`}
                        </SvgText>
                      </G>
                    );
                  },
                )}
                {/* Per-compound curves */}
                {compounds.map((c, ci) => {
                  const col = colorFor(ci);
                  const isFocused = activeCompound === null || activeCompound === c;
                  const points = samples
                    .map((s) => `${xFor(s.t).toFixed(1)},${yFor(s.byCompound[c] || 0).toFixed(1)}`)
                    .join(' ');
                  return (
                    <Polyline
                      key={c}
                      points={points}
                      fill="none"
                      stroke={col}
                      strokeWidth={1.6}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity={isFocused ? 1 : 0.18}
                    />
                  );
                })}
                {/* Total faint dashed line */}
                {activeCompound === null && (
                  <Polyline
                    points={samples
                      .map((s) => `${xFor(s.t).toFixed(1)},${yFor(s.total).toFixed(1)}`)
                      .join(' ')}
                    fill="none"
                    stroke={colors.white}
                    strokeWidth={0.7}
                    strokeDasharray="2,3"
                    opacity={0.35}
                  />
                )}
                {/* Future-stripe overlay */}
                <Rect
                  x={nowX}
                  y={PAD_T}
                  width={W - PAD_R - nowX}
                  height={INNER_H}
                  fill="url(#future-stripes)"
                />
              </Svg>
            </View>

            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingHorizontal: SPACE.xs,
                marginTop: SPACE.xs,
              }}
            >
              {/* own geometry: chart axis labels under the curve */}
              <Text style={{ fontSize: 9, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
                past
              </Text>
              <Text style={{ fontSize: 9, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
                projected
              </Text>
            </View>
          </View>

          {/* Legend */}
          <Text
            style={{
              ...TYPE.kicker,
              color: colors.mutedHi,
              marginTop: 2,
            }}
          >
            Active compounds · {compounds.length}
          </Text>
          <View style={{ gap: SPACE.sm }}>
            {compoundPeaks.map((cp, ci) => {
              const cmp = LIBRARY.find((c) => c.name === cp.compound) ?? customCompounds.find((c) => c.name === cp.compound);
              const col = colorFor(ci);
              const isActive = activeCompound === cp.compound;
              const peakOffsetH = cp.peakT;
              // C7 #38: "now" within an hour either way; days past 48 h.
              const span = (h: number) => (h >= 48 ? `${Math.round(h / 24)}d` : `${Math.round(h)}h`);
              const peakLabel =
                Math.abs(peakOffsetH) < 1
                  ? 'peaks now'
                  : peakOffsetH < 0
                    ? `peaked ${span(-peakOffsetH)} ago`
                    : `peaks in ${span(peakOffsetH)}`;
              return (
                <Pressable
                  key={cp.compound}
                  onPress={() => setActiveCompound(isActive ? null : cp.compound)}
                  style={{
                    backgroundColor: isActive ? colors.cardHi : colors.card,
                    borderWidth: 1,
                    borderColor: isActive ? `${col}66` : colors.border,
                    borderRadius: RADIUS.md,
                    paddingVertical: SPACE.md,
                    paddingHorizontal: SPACE.md,
                    overflow: 'hidden',
                  }}
                >
                  <View
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: 11,
                      bottom: 11,
                      width: 3,
                      backgroundColor: col,
                      borderTopRightRadius: 2,
                      borderBottomRightRadius: 2,
                    }}
                  />
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      paddingLeft: SPACE.sm,
                      gap: SPACE.sm,
                    }}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        style={{
                          fontSize: SIZE.sm,
                          color: colors.white,
                          fontFamily: fonts.bold,
                          letterSpacing: -0.13,
                        }}
                      >
                        {cp.compound}
                      </Text>
                      <Text
                        style={{
                          fontSize: SIZE.xs,
                          color: colors.mutedHi,
                          marginTop: 2,
                          fontFamily: fonts.mono,
                          fontWeight: '500',
                        }}
                      >
                        t½ {cmp?.hl || '?'} · {peakLabel}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text
                        style={{
                          fontSize: SIZE.sm,
                          color: col,
                          fontWeight: '800',
                          fontFamily: fonts.mono,
                          letterSpacing: -0.13,
                        }}
                      >
                        {/* The model is mg/kg (pk.ts: doseMg / weightKg); the label is μg/kg, so ×1000 (C7 #2). */}
                        {(cp.peak * 1000).toFixed(cp.peak * 1000 >= 1 ? 1 : 3)}
                      </Text>
                      <Text
                        style={{
                          fontSize: 8, // own geometry: unit caption under the peak number (units never shrink; 11 would outgrow the number)
                          color: colors.mutedHi,
                          letterSpacing: 0.48,
                          textTransform: 'uppercase',
                          marginTop: 1,
                          fontFamily: fonts.bold,
                        }}
                      >
                        peak μg/kg
                      </Text>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>

          {/* Methodology footnote */}
          <View
            style={{
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: RADIUS.md,
              paddingVertical: SPACE.md,
              paddingHorizontal: SPACE.md,
              flexDirection: 'row',
              gap: SPACE.sm,
              alignItems: 'flex-start',
            }}
          >
            <View style={{ marginTop: 1 }}>
              <Icon name="warn" size={12} color={colors.amber} />
            </View>
            <Text
              style={{
                fontSize: SIZE.xs,
                color: colors.mutedHi,
                fontFamily: fonts.regular,
                lineHeight: 15,
                flex: 1,
              }}
            >
              First-order single-compartment model with linear weight scaling. For visualization only — not
              clinical guidance. IU-based compounds use approximate mass conversion.
            </Text>
          </View>
        </>
      )}
    </View>
  );
}
