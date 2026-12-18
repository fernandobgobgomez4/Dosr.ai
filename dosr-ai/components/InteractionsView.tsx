// Interactions — stack conflict scanner, severity flags, recommended counters,
// plus a per-stack "AI scan". Ported fresh from the web build's
// InteractionsScreen + ScanStackModal (App.jsx.txt:8846, 4370).
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../lib/ThemeContext';
import { useOnAccent } from './nutrition/kit';
import { CARD_DEPTH } from '../lib/depth';
import { useStack } from '../lib/AppDataContext';
import type { Protocol } from '../lib/AppDataContext';
import { haptic } from '../lib/haptics';
import { fonts, RADIUS, SIZE, SPACE, TYPE } from '../lib/theme';
import { CATEGORIES } from '../lib/compounds';
import { cycleInfo } from '../lib/stackStats';
import { localDateStr } from '../lib/dates';
import {
  checkInteractions,
  recommendCounters,
  analyzeStack,
  sevColor,
  sevLabel,
  sevDim,
  sevLine,
  type Severity,
  type StackAnalysis,
} from '../lib/interactions';
import { Icon, type IconName } from './Icon';
import { LearnText } from './learn/LearnText';
import { LearnProgressContext, useLearnProgress } from '../lib/learn/progress';
import { COMPOUND_TERMS } from '../lib/learn/compoundTerms';
import { Mascot } from './Mascot';

// ── Scan-result section ──────────────────────────────────────────────────────
function ScanSection({
  title,
  icon,
  iconColor,
  children,
}: {
  title: string;
  icon: IconName;
  iconColor: string;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginBottom: SPACE.sm }}>
        <Icon name={icon} size={12} color={iconColor} strokeWidth={2} />
        <Text
          style={{
            ...TYPE.kicker,
            color: colors.mutedHi,
          }}
        >
          {title}
        </Text>
      </View>
      <View
        style={{
          backgroundColor: colors.card,
          ...CARD_DEPTH,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: RADIUS.lg,
          paddingVertical: SPACE.md,
          paddingHorizontal: SPACE.md,
        }}
      >
        {children}
      </View>
    </View>
  );
}

// Sliding loading bar — RN port of the web build's shimmer keyframe
// (App.jsx:4410). The web's `linear-gradient(90deg, transparent, #22d3ee,
// transparent)` translates a soft cyan band across a 200×3 track. Here the
// 100×3 SVG inner band carries the gradient and Reanimated drives the slide.
const SHIMMER_TRACK_W = 200;
const SHIMMER_BAND_W = 100;
function ShimmerBar() {
  const { colors } = useTheme();
  const x = useSharedValue(-SHIMMER_BAND_W);
  useEffect(() => {
    x.value = withRepeat(
      withTiming(SHIMMER_TRACK_W, { duration: 1400, easing: Easing.linear }),
      -1,
    );
  }, [x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View
      style={{
        width: SHIMMER_TRACK_W,
        height: 3,
        backgroundColor: colors.card,
        borderRadius: 2,
        overflow: 'hidden',
        marginTop: SPACE.lg,
      }}
    >
      <Animated.View style={[{ width: SHIMMER_BAND_W, height: 3 }, style]}>
        <Svg width={SHIMMER_BAND_W} height={3}>
          <Defs>
            <SvgLinearGradient id="shimmerGrad" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={colors.cyan} stopOpacity={0} />
              <Stop offset="0.5" stopColor={colors.cyan} stopOpacity={1} />
              <Stop offset="1" stopColor={colors.cyan} stopOpacity={0} />
            </SvgLinearGradient>
          </Defs>
          <Rect width={SHIMMER_BAND_W} height={3} fill="url(#shimmerGrad)" />
        </Svg>
      </Animated.View>
    </View>
  );
}

// ── Per-stack AI scan modal ──────────────────────────────────────────────────
function ScanStackModal({ stack, onClose }: { stack: Protocol; onClose: () => void }) {
  const { colors } = useTheme();
  const [stage, setStage] = useState<'scanning' | 'results'>('scanning');
  const [analysis, setAnalysis] = useState<StackAnalysis | null>(null);
  const itemCount = Array.isArray(stack.items) ? stack.items.length : 0;

  useEffect(() => {
    const timer = setTimeout(() => {
      setAnalysis(analyzeStack(stack));
      setStage('results');
      haptic('medium');
    }, 1500);
    return () => clearTimeout(timer);
  }, [stack]);

  const verdictColors = (vc: 'green' | 'amber' | 'red') =>
    vc === 'green'
      ? { bg: 'rgba(16,185,129,0.10)', line: 'rgba(16,185,129,0.35)', fg: colors.green }
      : vc === 'amber'
        ? { bg: colors.amberDim, line: colors.amberLine, fg: colors.amber }
        : { bg: colors.redDim, line: colors.redLine, fg: colors.red };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: RADIUS.sheet,
            borderTopRightRadius: RADIUS.sheet,
            borderWidth: 1,
            borderColor: colors.border,
            maxHeight: '92%',
          }}
        >
          {/* own geometry: 20 side gutter and 28 bottom are the sheet's frame (4 off the scale either way) */}
          <ScrollView contentContainerStyle={{ paddingTop: SPACE.xl, paddingHorizontal: 20 /* own geometry: screen gutter */, paddingBottom: 28 /* own geometry: scroll-end clearance */ }}>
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
                marginBottom: SPACE.lg,
              }}
            >
              <View style={{ flexShrink: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                  <Icon name="spark" size={13} color={colors.cyan} strokeWidth={2.2} />
                  <Text
                    style={{
                      fontSize: SIZE.xs,
                      color: colors.cyan,
                      fontFamily: fonts.bold,
                      letterSpacing: 1.1,
                      textTransform: 'uppercase',
                    }}
                  >
                    AI scan
                  </Text>
                </View>
                <Text
                  style={{
                    fontSize: SIZE.lg,
                    color: colors.ink,
                    fontFamily: fonts.extrabold,
                    letterSpacing: -0.475,
                    marginTop: 2,
                  }}
                >
                  {stack.name}
                </Text>
                <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, marginTop: 1, fontWeight: '500' }}>
                  {itemCount} compound{itemCount !== 1 ? 's' : ''}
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

            {stage === 'scanning' && (
              <View style={{ paddingTop: 40 /* own geometry: above the scale */, paddingBottom: SPACE.xl, alignItems: 'center' }}>
                {/* own geometry: paddingTop 40 / bottom 20 frame the mascot */}
                <Mascot pose="scanning" size={96} />
                <Text
                  style={{ fontSize: SIZE.md, color: colors.ink, fontFamily: fonts.bold, letterSpacing: -0.21, marginTop: SPACE.lg }}
                >
                  Analyzing your stack…
                </Text>
                <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.medium, marginTop: SPACE.xs }}>
                  Cross-referencing {itemCount} compound{itemCount !== 1 ? 's' : ''}
                </Text>
                <ShimmerBar />
              </View>
            )}

            {stage === 'results' && analysis && (
              <View style={{ gap: SPACE.md }}>
                {/* Verdict */}
                {(() => {
                  const vc = verdictColors(analysis.verdictColor);
                  return (
                    <View
                      style={{
                        backgroundColor: vc.bg,
                        borderWidth: 1,
                        borderColor: vc.line,
                        borderRadius: RADIUS.lg,
                        paddingVertical: SPACE.md,
                        paddingHorizontal: SPACE.md,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: SPACE.sm,
                      }}
                    >
                      <Icon name={analysis.verdictColor === 'green' ? 'check' : 'warn'} size={SIZE.lg} color={vc.fg} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: SIZE.sm, color: vc.fg, fontFamily: fonts.extrabold }}>
                          {analysis.verdict}
                        </Text>
                        <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.regular, marginTop: 2, lineHeight: 15 }}>
                          {analysis.verdictDetail}
                        </Text>
                      </View>
                    </View>
                  );
                })()}

                {/* Composition */}
                <ScanSection title="Composition" icon="vial" iconColor={colors.violet}>
                  {/* own geometry: the category pills keep their size and their 5 gap */}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs, marginBottom: SPACE.sm }}>
                    {Object.entries(analysis.composition).map(([cat, count]) => {
                      const c = CATEGORIES.find((x) => x.id === cat);
                      const col = c?.c || colors.muted;
                      return (
                        <View
                          key={cat}
                          style={{
                            backgroundColor: `${col}1a`,
                            borderWidth: 1,
                            borderColor: `${col}33`,
                            paddingVertical: SPACE.xs,
                            paddingHorizontal: SPACE.sm,
                            borderRadius: 5,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 10,
                              color: col,
                              fontWeight: '700',
                              fontFamily: fonts.bold,
                              letterSpacing: 0.5,
                              textTransform: 'uppercase',
                            }}
                          >
                            {count} × {c?.l || cat}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                  <Text style={{ fontSize: SIZE.xs, color: colors.text, fontFamily: fonts.regular, lineHeight: 17 }}>
                    {analysis.compositionNote}
                  </Text>
                </ScanSection>

                {/* Benefits */}
                <ScanSection title="What this should do" icon="trend" iconColor={colors.green}>
                  <View style={{ gap: SPACE.xs }}>
                    {analysis.benefits.map((b, i) => ( // index key: items have no identity (scan result text, read-only)
                      <View key={i} style={{ flexDirection: 'row', gap: SPACE.sm }}>
                        <Text style={{ color: colors.green, fontSize: SIZE.xs, fontFamily: fonts.regular }}>✓</Text>
                        <Text style={{ flex: 1, fontSize: SIZE.xs, color: colors.text, fontFamily: fonts.medium, lineHeight: 17 }}>
                          {b}
                        </Text>
                      </View>
                    ))}
                  </View>
                </ScanSection>

                {/* Side effects */}
                <ScanSection title="Side effects to watch" icon="warn" iconColor={colors.red}>
                  <View style={{ gap: SPACE.xs }}>
                    {analysis.sideEffects.map((s, i) => ( // index key: items have no identity (scan result text, read-only)
                      <View key={i} style={{ flexDirection: 'row', gap: SPACE.sm }}>
                        <Text style={{ color: colors.red, fontSize: SIZE.xs, fontFamily: fonts.regular }}>•</Text>
                        <Text style={{ flex: 1, fontSize: SIZE.xs, color: colors.text, fontFamily: fonts.medium, lineHeight: 17 }}>
                          {s}
                        </Text>
                      </View>
                    ))}
                  </View>
                </ScanSection>

                {/* Cycle length. Hidden when nothing could be scanned (C7 #35). */}
                {analysis.known > 0 && (
                <ScanSection title="Length commonly described" icon="cal" iconColor={colors.cyan}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.sm, marginBottom: SPACE.xs }}>
                    {/* own geometry: the weeks number never shrinks, and 28 would outweigh the 18pt sheet title */}
                    <Text style={{ fontSize: 24, color: colors.ink, fontWeight: '800', fontFamily: fonts.mono, letterSpacing: -0.72 }}>
                      {analysis.cycleLength.weeks === '∞' ? 'Ongoing' : String(analysis.cycleLength.weeks)}
                    </Text>
                    <Text style={{ fontSize: SIZE.sm, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}>
                      {analysis.cycleLength.weeks === '∞' ? '' : 'weeks'}
                    </Text>
                  </View>
                  <Text style={{ fontSize: SIZE.xs, color: colors.text, fontFamily: fonts.medium, lineHeight: 16.5 }}>
                    {analysis.cycleLength.note}
                  </Text>
                </ScanSection>
                )}

                {/* Concerns */}
                {analysis.concerns.length > 0 && (
                  <ScanSection title="Specific concerns" icon="warn" iconColor={colors.red}>
                    <View style={{ gap: SPACE.sm }}>
                      {analysis.concerns.map((c, i) => ( // index key: items have no identity (scan result text, read-only)
                        <View
                          key={i}
                          style={{
                            backgroundColor: colors.redDim,
                            borderWidth: 1,
                            borderColor: colors.redLine,
                            borderRadius: RADIUS.md,
                            paddingVertical: SPACE.sm,
                            paddingHorizontal: SPACE.md,
                          }}
                        >
                          <Text style={{ fontSize: SIZE.xs, color: colors.red, fontFamily: fonts.extrabold, marginBottom: SPACE.xs }}>
                            {c.title}
                          </Text>
                          <Text style={{ fontSize: SIZE.xs, color: colors.text, fontFamily: fonts.medium, lineHeight: 15.75 }}>
                            {c.detail}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </ScanSection>
                )}

                {/* Disclaimer */}
                <View
                  style={{
                    backgroundColor: 'rgba(34,211,238,0.06)',
                    borderWidth: 1,
                    borderColor: 'rgba(34,211,238,0.18)',
                    borderRadius: RADIUS.md,
                    paddingVertical: SPACE.sm,
                    paddingHorizontal: SPACE.md,
                    flexDirection: 'row',
                    alignItems: 'flex-start',
                    gap: SPACE.sm,
                  }}
                >
                  <Icon name="warn" size={11} color={colors.cyan} />
                  <Text style={{ flex: 1, fontSize: SIZE.xs, color: colors.cyan, fontFamily: fonts.semibold, lineHeight: 15 }}>
                    This analysis is pattern-matched against our compound interaction database. It
                    is for informational purposes only and is not medical advice.
                  </Text>
                </View>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// ── Stack picker sheet ───────────────────────────────────────────────────────
function StackPickerSheet({
  protocols,
  onClose,
  onPick,
}: {
  protocols: Protocol[];
  onClose: () => void;
  onPick: (stack: Protocol) => void;
}) {
  const { colors } = useTheme();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: RADIUS.sheet,
            borderTopRightRadius: RADIUS.sheet,
            borderWidth: 1,
            borderColor: colors.border,
            maxHeight: '80%',
          }}
        >
          {/* own geometry: 20 side gutter is the sheet's frame (4 off the scale either way) */}
          <ScrollView contentContainerStyle={{ paddingTop: SPACE.xl, paddingHorizontal: 20 /* own geometry: screen gutter 20 */, paddingBottom: SPACE.xl }}>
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
                marginBottom: SPACE.lg,
              }}
            >
              <View style={{ flexShrink: 1 }}>
                <Text
                  style={{
                    fontSize: SIZE.xs,
                    color: colors.mutedHi,
                    fontFamily: fonts.semibold,
                    letterSpacing: 1.1,
                    textTransform: 'uppercase',
                  }}
                >
                  Scan a stack
                </Text>
                <Text
                  style={{
                    fontSize: SIZE.lg,
                    color: colors.ink,
                    fontFamily: fonts.extrabold,
                    letterSpacing: -0.475,
                    marginTop: 2,
                  }}
                >
                  Pick which one to audit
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
            {/* own geometry: gap 6 between the stacked stack rows */}
            <View style={{ gap: SPACE.sm }}>
              {protocols.map((stack) => {
                const compounds = (Array.isArray(stack.items) ? stack.items : []).map((i) => i.compound);
                const flags = checkInteractions(compounds);
                const worst: Severity | null = flags.some((f) => f.severity === 'high')
                  ? 'high'
                  : flags.some((f) => f.severity === 'medium')
                    ? 'medium'
                    : flags.length > 0
                      ? 'low'
                      : null;
                const itemCount = Array.isArray(stack.items) ? stack.items.length : 0;
                return (
                  <Pressable
                    key={stack.id}
                    onPress={() => onPick(stack)}
                    style={{
                      backgroundColor: colors.card,
                      ...CARD_DEPTH,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: RADIUS.md,
                      paddingVertical: SPACE.md,
                      paddingHorizontal: SPACE.md,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: SPACE.md,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: SIZE.sm, color: colors.ink, fontFamily: fonts.bold, letterSpacing: -0.13 }}>
                        {stack.name}
                      </Text>
                      <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, marginTop: 1, fontWeight: '500' }}>
                        {itemCount} compound{itemCount !== 1 ? 's' : ''}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                      {worst && (
                        <View
                          style={{
                            backgroundColor: sevDim(worst),
                            borderWidth: 1,
                            borderColor: sevLine(worst),
                            // own geometry: the severity badge keeps its size
                            paddingVertical: SPACE.xs,
                            paddingHorizontal: 8,
                            borderRadius: 5,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 9.5, // own geometry: badge label
                              color: sevColor(worst),
                              fontWeight: '800',
                              fontFamily: fonts.extrabold,
                              letterSpacing: 0.5,
                              textTransform: 'uppercase',
                            }}
                          >
                            {flags.length} {sevLabel(worst).toLowerCase()}
                          </Text>
                        </View>
                      )}
                      <Icon name="chevR" size={13} color={colors.mutedHi} />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// ── Screen ───────────────────────────────────────────────────────────────────
export function InteractionsView() {
  // One learn-progress copy for every underlined term here (Got it on one clears the rest).
  const learn = useLearnProgress();
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C7 #17)
  const { protocols } = useStack();
  const [pickStack, setPickStack] = useState(false);
  const [scanningStack, setScanningStack] = useState<Protocol | null>(null);

  // Every stack that isn't finished (C7 #30): ongoing, running, or planned to start
  // later (a planned insulin + GLP-1 flags before day 1). A finished insulin stack no
  // longer flags against a new GLP-1.
  const myCompounds = useMemo(() => {
    const today = localDateStr();
    const running = protocols.filter((p) => {
      const cycle = cycleInfo(p, today);
      return !cycle || !cycle.done;
    });
    return [...new Set(running.flatMap((p) => (Array.isArray(p.items) ? p.items : []).map((i) => i.compound)))];
  }, [protocols]);
  // No labs store yet (Bloodwork screen unbuilt) — the one labs-gated rule
  // simply won't fire until then.
  const myInteractions = useMemo(() => checkInteractions(myCompounds, { labs: {} }), [myCompounds]);
  const sevWeight: Record<Severity, number> = { high: 0, medium: 1, low: 2 };
  const myInteractionsSorted = [...myInteractions].sort(
    (a, b) => sevWeight[a.severity] - sevWeight[b.severity],
  );
  const counters = useMemo(() => recommendCounters(myCompounds), [myCompounds]);
  const hasHigh = myInteractions.some((i) => i.severity === 'high');

  const kicker = { ...TYPE.kicker, color: colors.mutedHi };

  return (
    <LearnProgressContext.Provider value={learn}>
    <View style={{ gap: SPACE.md }}>

        {/* Disclaimer — informational, not medical advice (covers the flags + paired-compounds below) */}
        <View
          style={{
            backgroundColor: 'rgba(34,211,238,0.06)',
            borderWidth: 1,
            borderColor: 'rgba(34,211,238,0.18)',
            borderRadius: RADIUS.md,
            paddingVertical: SPACE.sm,
            paddingHorizontal: SPACE.md,
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: SPACE.sm,
          }}
        >
          <Icon name="warn" size={11} color={colors.cyan} />
          <Text style={{ flex: 1, fontSize: SIZE.xs, color: colors.cyan, fontFamily: fonts.semibold, lineHeight: 15 }}>
            These flags and suggestions are generated by automated pattern-matching against our compound
            database. They&apos;re educational information — not medical advice or dosing instructions. Confirm
            anything you act on, especially prescription compounds, with a qualified healthcare professional.
          </Text>
        </View>

        {/* Status */}
        <View>
          <Text style={kicker}>Stack conflicts</Text>
          <Text style={{ fontSize: SIZE.sm, color: colors.text, fontFamily: fonts.medium, marginTop: 2 }}>
            {protocols.length === 0
              ? "Build a stack first — I'll scan it for conflicts."
              : `${myCompounds.length} compound${myCompounds.length !== 1 ? 's' : ''} across ${protocols.length} stack${protocols.length !== 1 ? 's' : ''}`}
          </Text>
        </View>

        {/* Scan CTA */}
        {protocols.length > 0 && (
          <Pressable
            onPress={() => {
              haptic('light');
              setPickStack(true);
            }}
            style={{
              backgroundColor: colors.em,
              borderRadius: RADIUS.md,
              paddingVertical: SPACE.lg,
              minHeight: 52,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: SPACE.sm,
            }}
          >
            <Icon name="spark" size={15} color={onAccent} strokeWidth={2.4} />
            <Text style={{ fontSize: SIZE.md, fontFamily: fonts.extrabold, color: onAccent, letterSpacing: -0.13 }}>
              Scan one of your stacks
            </Text>
          </Pressable>
        )}

        {/* Summary card */}
        <View
          style={{
            backgroundColor: colors.cardHi,
            borderWidth: 1,
            borderColor: hasHigh ? colors.redLine : colors.border,
            borderRadius: RADIUS.lg,
            paddingVertical: SPACE.lg,
            paddingHorizontal: SPACE.lg,
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <View style={{ flexShrink: 1 }}>
            <Text style={kicker}>Across all stacks</Text>
            <Text
              style={{ fontSize: SIZE.lg, color: colors.ink, fontFamily: fonts.extrabold, marginTop: SPACE.xs, letterSpacing: -0.45 }}
            >
              {myInteractions.length} flag{myInteractions.length !== 1 ? 's' : ''} found
            </Text>
            <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular }}>
              From {myCompounds.length} compound{myCompounds.length !== 1 ? 's' : ''}
            </Text>
          </View>
          {/* own geometry: the severity counts are a tight row, gap kept */}
          <View style={{ flexDirection: 'row', gap: SPACE.md }}>
            {(['high', 'medium', 'low'] as Severity[]).map((s) => {
              const n = myInteractions.filter((i) => i.severity === s).length;
              if (n === 0) return null;
              return (
                <View key={s} style={{ alignItems: 'center' }}>
                  <Text style={{ fontSize: SIZE.lg, color: sevColor(s), fontWeight: '800', fontFamily: fonts.mono }}>
                    {n}
                  </Text>
                  <Text
                    style={{
                      fontSize: 8.5, // own geometry: count caption under the number
                      color: sevColor(s),
                      fontWeight: '700',
                      fontFamily: fonts.bold,
                      letterSpacing: 0.5,
                      textTransform: 'uppercase',
                      marginTop: 1,
                    }}
                  >
                    {sevLabel(s)}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Counter recommendations */}
        {counters.length > 0 && (
          <View
            style={{
              backgroundColor: colors.emDim,
              borderWidth: 1,
              borderColor: colors.emLine,
              borderRadius: RADIUS.lg,
              paddingVertical: SPACE.md,
              paddingHorizontal: SPACE.lg,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginBottom: SPACE.md }}>
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: RADIUS.sm,
                  backgroundColor: colors.emDim,
                  borderWidth: 1,
                  borderColor: colors.emLine,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="spark" size={12} color={colors.em} strokeWidth={2.2} />
              </View>
              <Text
                style={{
                  fontSize: SIZE.xs,
                  color: colors.em,
                  fontFamily: fonts.bold,
                  letterSpacing: 1.1,
                  textTransform: 'uppercase',
                }}
              >
                Commonly Paired Compounds
              </Text>
            </View>
            {/* own geometry: gap 6 between the stacked pairing rows */}
            <View style={{ gap: SPACE.sm }}>
              {counters.map((r, i) => ( // index key: items have no identity (derived suggestions, read-only)
                <View
                  key={i}
                  style={{
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: RADIUS.md,
                    paddingVertical: SPACE.sm,
                    paddingHorizontal: SPACE.md,
                  }}
                >
                  <Text style={{ fontSize: SIZE.sm, color: colors.ink, fontFamily: fonts.bold, letterSpacing: -0.12 }}>
                    {r.compound}
                  </Text>
                  <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular, lineHeight: 15 }}>
                    {r.reason}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Flags */}
        <View>
          <Text style={[kicker, { marginBottom: SPACE.sm }]}>Flags in your stacks</Text>
          <View style={{ gap: SPACE.sm }}>
            {myInteractionsSorted.length === 0 ? (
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
                <Text
                  style={{ fontSize: SIZE.sm, color: colors.text, fontFamily: fonts.bold, letterSpacing: -0.13, textAlign: 'center' }}
                >
                  {protocols.length === 0 ? 'Nothing to scan yet.' : 'No conflicts found in your stacks.'}
                </Text>
                <Text
                  style={{ fontSize: SIZE.xs, color: colors.mutedHi, marginTop: SPACE.xs, fontFamily: fonts.regular, lineHeight: 17, textAlign: 'center' }}
                >
                  {protocols.length === 0
                    ? "Build a stack from Home or Library and I'll start watching for conflicts."
                    : "I'll flag anything I spot — supplement clashes, timing issues, or compound interactions."}
                </Text>
              </View>
            ) : (
              myInteractionsSorted.map((i) => (
                <View
                  key={i.id}
                  style={{
                    backgroundColor: colors.card,
                    ...CARD_DEPTH,
                    borderWidth: 1,
                    borderColor: sevLine(i.severity),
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
                      top: 12,
                      bottom: 12,
                      width: 3,
                      backgroundColor: sevColor(i.severity),
                      borderTopRightRadius: 2,
                      borderBottomRightRadius: 2,
                      opacity: 0.85,
                    }}
                  />
                  <View style={{ paddingLeft: SPACE.sm }}>
                    <View
                      style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: SPACE.sm, marginBottom: SPACE.sm }}
                    >
                      <Text
                        style={{ flex: 1, fontSize: SIZE.sm, color: colors.ink, fontFamily: fonts.bold, letterSpacing: -0.13 }}
                      >
                        {i.title}
                      </Text>
                      {/* own geometry: the tag and severity badges keep their sizes, padding, corners and gaps */}
                      <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        {i.category === 'supplement' && (
                          <View
                            style={{
                              backgroundColor: 'rgba(52,211,153,0.12)',
                              borderWidth: 1,
                              borderColor: 'rgba(52,211,153,0.3)',
                              paddingVertical: 2.5,
                              paddingHorizontal: SPACE.sm,
                              borderRadius: 4,
                            }}
                          >
                            <Text
                              style={{ fontSize: 8.5, color: colors.greenHi, fontFamily: fonts.bold, letterSpacing: 0.51, textTransform: 'uppercase' }}
                            >
                              Supp
                            </Text>
                          </View>
                        )}
                        {i.category === 'timing' && (
                          <View
                            style={{
                              backgroundColor: 'rgba(167,139,250,0.12)',
                              borderWidth: 1,
                              borderColor: 'rgba(167,139,250,0.3)',
                              paddingVertical: 2.5,
                              paddingHorizontal: SPACE.sm,
                              borderRadius: 4,
                            }}
                          >
                            <Text
                              style={{ fontSize: 8.5, color: colors.violet, fontFamily: fonts.bold, letterSpacing: 0.51, textTransform: 'uppercase' }}
                            >
                              Timing
                            </Text>
                          </View>
                        )}
                        {i.timingHours != null && (
                          <View
                            style={{
                              backgroundColor: colors.surface,
                              borderWidth: 1,
                              borderColor: colors.border,
                              paddingVertical: 2.5,
                              paddingHorizontal: SPACE.sm,
                              borderRadius: 4,
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: SPACE.xs,
                            }}
                          >
                            <Icon name="clock" size={9} color={colors.cyan} strokeWidth={2} />
                            <Text style={{ fontSize: 8.5, color: colors.cyan, fontWeight: '700', fontFamily: fonts.mono }}>
                              {i.timingHours}h
                            </Text>
                          </View>
                        )}
                        <View
                          style={{
                            backgroundColor: sevDim(i.severity),
                            borderWidth: 1,
                            borderColor: sevLine(i.severity),
                            paddingVertical: SPACE.xs,
                            paddingHorizontal: SPACE.sm,
                            borderRadius: 5,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 9,
                              color: sevColor(i.severity),
                              fontWeight: '700',
                              fontFamily: fonts.bold,
                              letterSpacing: 0.45,
                              textTransform: 'uppercase',
                            }}
                          >
                            {sevLabel(i.severity)}
                          </Text>
                        </View>
                      </View>
                    </View>
                    <LearnText terms={COMPOUND_TERMS}
                      style={{ fontSize: SIZE.xs, color: colors.text, lineHeight: 17, fontFamily: fonts.regular, opacity: 0.88, marginBottom: SPACE.sm }}>{i.detail}</LearnText>
                    <View
                      style={{
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: RADIUS.sm,
                        paddingVertical: SPACE.sm,
                        paddingHorizontal: SPACE.sm,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: SIZE.xs,
                          color: colors.mutedHi,
                          fontFamily: fonts.bold,
                          letterSpacing: 0.9,
                          textTransform: 'uppercase',
                          marginBottom: SPACE.xs,
                        }}
                      >
                        Commonly discussed
                      </Text>
                      <LearnText terms={COMPOUND_TERMS} style={{ fontSize: SIZE.xs, color: colors.text, lineHeight: 16.5, fontFamily: fonts.regular }}>{i.counter}</LearnText>
                    </View>
                  </View>
                </View>
              ))
            )}
          </View>
        </View>
      {pickStack && (
        <StackPickerSheet
          protocols={protocols}
          onClose={() => setPickStack(false)}
          onPick={(stack) => {
            setPickStack(false);
            setScanningStack(stack);
            haptic('medium');
          }}
        />
      )}
      {scanningStack && (
        <ScanStackModal stack={scanningStack} onClose={() => setScanningStack(null)} />
      )}
    </View>
    </LearnProgressContext.Provider>
  );
}
