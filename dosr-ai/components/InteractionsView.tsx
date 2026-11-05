// Interactions — stack conflict scanner, severity flags, recommended counters,
// plus a per-stack "AI scan". Ported fresh from the web build's
// InteractionsScreen + ScanStackModal (App.jsx.txt:8846, 4370).
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../lib/ThemeContext';
import { CARD_DEPTH } from '../lib/depth';
import { useAppData } from '../lib/AppDataContext';
import type { Protocol } from '../lib/AppDataContext';
import { haptic } from '../lib/haptics';
import { fonts } from '../lib/theme';
import { CATEGORIES } from '../lib/compounds';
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
import { GlossaryText } from './Glossary';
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
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 7 }}>
        <Icon name={icon} size={12} color={iconColor} strokeWidth={2} />
        <Text
          style={{
            fontSize: 10,
            color: colors.mutedHi,
            fontWeight: '700',
            fontFamily: fonts.bold,
            letterSpacing: 1.2,
            textTransform: 'uppercase',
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
          borderRadius: 10,
          paddingVertical: 11,
          paddingHorizontal: 12,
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
        marginTop: 18,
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
      ? { bg: 'rgba(16,185,129,0.10)', line: 'rgba(16,185,129,0.35)', fg: '#10b981' }
      : vc === 'amber'
        ? { bg: 'rgba(251,191,36,0.10)', line: 'rgba(251,191,36,0.35)', fg: '#fbbf24' }
        : { bg: 'rgba(251,113,133,0.10)', line: 'rgba(251,113,133,0.35)', fg: '#fb7185' };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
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
          <ScrollView contentContainerStyle={{ paddingTop: 22, paddingHorizontal: 20, paddingBottom: 28 }}>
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
              <View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Icon name="spark" size={13} color={colors.cyan} strokeWidth={2.2} />
                  <Text
                    style={{
                      fontSize: 11,
                      color: colors.cyan,
                      fontWeight: '700',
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
                    fontSize: 19,
                    fontWeight: '800',
                    color: colors.white,
                    fontFamily: fonts.extrabold,
                    letterSpacing: -0.475,
                    marginTop: 2,
                  }}
                >
                  {stack.name}
                </Text>
                <Text style={{ fontSize: 11, color: colors.mutedHi, fontFamily: fonts.mono, marginTop: 1, fontWeight: '500' }}>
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
                  borderRadius: 10,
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
              <View style={{ paddingTop: 40, paddingBottom: 20, alignItems: 'center' }}>
                <Mascot pose="scanning" size={96} />
                <Text
                  style={{ fontSize: 14, color: colors.white, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.21, marginTop: 18 }}
                >
                  Analyzing your stack…
                </Text>
                <Text style={{ fontSize: 11, color: colors.mutedHi, fontFamily: fonts.medium, marginTop: 5, fontWeight: '500' }}>
                  Cross-referencing {itemCount} compound{itemCount !== 1 ? 's' : ''}
                </Text>
                <ShimmerBar />
              </View>
            )}

            {stage === 'results' && analysis && (
              <View style={{ gap: 13 }}>
                {/* Verdict */}
                {(() => {
                  const vc = verdictColors(analysis.verdictColor);
                  return (
                    <View
                      style={{
                        backgroundColor: vc.bg,
                        borderWidth: 1,
                        borderColor: vc.line,
                        borderRadius: 12,
                        paddingVertical: 12,
                        paddingHorizontal: 13,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <Text style={{ fontSize: 18, fontFamily: fonts.regular }}>
                        {analysis.verdictColor === 'green' ? '✓' : '⚠'}
                      </Text>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 12.5, color: vc.fg, fontWeight: '800', fontFamily: fonts.extrabold }}>
                          {analysis.verdict}
                        </Text>
                        <Text style={{ fontSize: 10.5, color: colors.mutedHi, fontFamily: fonts.regular, marginTop: 2, lineHeight: 14.7 }}>
                          {analysis.verdictDetail}
                        </Text>
                      </View>
                    </View>
                  );
                })()}

                {/* Composition */}
                <ScanSection title="Composition" icon="vial" iconColor="#a78bfa">
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginBottom: 7 }}>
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
                            paddingVertical: 3,
                            paddingHorizontal: 7,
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
                  <Text style={{ fontSize: 11, color: colors.text, fontFamily: fonts.regular, lineHeight: 17 }}>
                    {analysis.compositionNote}
                  </Text>
                </ScanSection>

                {/* Benefits */}
                <ScanSection title="What this should do" icon="trend" iconColor="#10b981">
                  <View style={{ gap: 5 }}>
                    {analysis.benefits.map((b, i) => (
                      <View key={i} style={{ flexDirection: 'row', gap: 7 }}>
                        <Text style={{ color: '#10b981', fontSize: 11.5, fontFamily: fonts.regular }}>✓</Text>
                        <Text style={{ flex: 1, fontSize: 11.5, color: colors.text, fontFamily: fonts.medium, lineHeight: 17.25, fontWeight: '500' }}>
                          {b}
                        </Text>
                      </View>
                    ))}
                  </View>
                </ScanSection>

                {/* Side effects */}
                <ScanSection title="Side effects to watch" icon="warn" iconColor="#fb7185">
                  <View style={{ gap: 5 }}>
                    {analysis.sideEffects.map((s, i) => (
                      <View key={i} style={{ flexDirection: 'row', gap: 7 }}>
                        <Text style={{ color: '#fb7185', fontSize: 11.5, fontFamily: fonts.regular }}>•</Text>
                        <Text style={{ flex: 1, fontSize: 11.5, color: colors.text, fontFamily: fonts.medium, lineHeight: 17.25, fontWeight: '500' }}>
                          {s}
                        </Text>
                      </View>
                    ))}
                  </View>
                </ScanSection>

                {/* Cycle length */}
                <ScanSection title="Safe to run for" icon="check" iconColor="#22d3ee">
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginBottom: 4 }}>
                    <Text style={{ fontSize: 24, color: colors.white, fontWeight: '800', fontFamily: fonts.mono, letterSpacing: -0.72 }}>
                      {String(analysis.cycleLength.weeks)}
                    </Text>
                    <Text style={{ fontSize: 13, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}>
                      weeks max
                    </Text>
                  </View>
                  <Text style={{ fontSize: 11, color: colors.text, fontFamily: fonts.medium, lineHeight: 16.5, fontWeight: '500' }}>
                    {analysis.cycleLength.note}
                  </Text>
                </ScanSection>

                {/* Concerns */}
                {analysis.concerns.length > 0 && (
                  <ScanSection title="Specific concerns" icon="warn" iconColor="#fb7185">
                    <View style={{ gap: 7 }}>
                      {analysis.concerns.map((c, i) => (
                        <View
                          key={i}
                          style={{
                            backgroundColor: 'rgba(251,113,133,0.06)',
                            borderWidth: 1,
                            borderColor: 'rgba(251,113,133,0.2)',
                            borderRadius: 8,
                            paddingVertical: 8,
                            paddingHorizontal: 11,
                          }}
                        >
                          <Text style={{ fontSize: 11, color: '#fb7185', fontWeight: '800', fontFamily: fonts.extrabold, marginBottom: 3 }}>
                            {c.title}
                          </Text>
                          <Text style={{ fontSize: 10.5, color: colors.text, fontFamily: fonts.medium, lineHeight: 15.75, fontWeight: '500' }}>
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
                    borderRadius: 9,
                    paddingVertical: 8,
                    paddingHorizontal: 11,
                    flexDirection: 'row',
                    alignItems: 'flex-start',
                    gap: 7,
                  }}
                >
                  <Icon name="warn" size={11} color="#22d3ee" />
                  <Text style={{ flex: 1, fontSize: 10, color: '#22d3ee', fontFamily: fonts.semibold, fontWeight: '600', lineHeight: 14.5 }}>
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
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            borderWidth: 1,
            borderColor: colors.border,
            maxHeight: '80%',
          }}
        >
          <ScrollView contentContainerStyle={{ paddingTop: 22, paddingHorizontal: 20, paddingBottom: 24 }}>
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
              <View>
                <Text
                  style={{
                    fontSize: 11,
                    color: colors.mutedHi,
                    fontWeight: '600',
                    fontFamily: fonts.semibold,
                    letterSpacing: 1.1,
                    textTransform: 'uppercase',
                  }}
                >
                  Scan a stack
                </Text>
                <Text
                  style={{
                    fontSize: 19,
                    fontWeight: '800',
                    color: colors.white,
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
                  borderRadius: 10,
                  width: 36,
                  height: 36,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="x" size={13} color={colors.muted} />
              </Pressable>
            </View>
            <View style={{ gap: 6 }}>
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
                      borderRadius: 11,
                      paddingVertical: 11,
                      paddingHorizontal: 13,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 13, color: colors.white, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.13 }}>
                        {stack.name}
                      </Text>
                      <Text style={{ fontSize: 10.5, color: colors.mutedHi, fontFamily: fonts.mono, marginTop: 1, fontWeight: '500' }}>
                        {itemCount} compound{itemCount !== 1 ? 's' : ''}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      {worst && (
                        <View
                          style={{
                            backgroundColor: sevDim(worst),
                            borderWidth: 1,
                            borderColor: sevLine(worst),
                            paddingVertical: 3,
                            paddingHorizontal: 8,
                            borderRadius: 5,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 9.5,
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
  const { colors } = useTheme();
  const { protocols } = useAppData();
  const [pickStack, setPickStack] = useState(false);
  const [scanningStack, setScanningStack] = useState<Protocol | null>(null);

  const myCompounds = useMemo(
    () => [...new Set(protocols.flatMap((p) => (Array.isArray(p.items) ? p.items : []).map((i) => i.compound)))],
    [protocols],
  );
  // No labs store yet (Bloodwork screen unbuilt) — the one labs-gated rule
  // simply won't fire until then.
  const myInteractions = useMemo(() => checkInteractions(myCompounds, { labs: {} }), [myCompounds]);
  const sevWeight: Record<Severity, number> = { high: 0, medium: 1, low: 2 };
  const myInteractionsSorted = [...myInteractions].sort(
    (a, b) => sevWeight[a.severity] - sevWeight[b.severity],
  );
  const counters = useMemo(() => recommendCounters(myCompounds), [myCompounds]);
  const hasHigh = myInteractions.some((i) => i.severity === 'high');

  const kicker = {
    fontSize: 10,
    color: colors.mutedHi,
    fontWeight: '700' as const,
    fontFamily: fonts.bold,
    letterSpacing: 1.2,
    textTransform: 'uppercase' as const,
  };

  return (
    <View style={{ gap: 12 }}>

        {/* Disclaimer — informational, not medical advice (covers the flags + paired-compounds below) */}
        <View
          style={{
            backgroundColor: 'rgba(34,211,238,0.06)',
            borderWidth: 1,
            borderColor: 'rgba(34,211,238,0.18)',
            borderRadius: 9,
            paddingVertical: 8,
            paddingHorizontal: 11,
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: 7,
          }}
        >
          <Icon name="warn" size={11} color="#22d3ee" />
          <Text style={{ flex: 1, fontSize: 10, color: '#22d3ee', fontFamily: fonts.semibold, fontWeight: '600', lineHeight: 14.5 }}>
            These flags and suggestions are generated by automated pattern-matching against our compound
            database. They&apos;re educational information — not medical advice or dosing instructions. Confirm
            anything you act on, especially prescription compounds, with a qualified healthcare professional.
          </Text>
        </View>

        {/* Status */}
        <View>
          <Text style={kicker}>Stack conflicts</Text>
          <Text style={{ fontSize: 13, color: colors.text, fontFamily: fonts.medium, marginTop: 2, fontWeight: '500' }}>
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
              borderRadius: 11,
              paddingVertical: 16,
              minHeight: 52,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
            }}
          >
            <Icon name="spark" size={15} color="#000" strokeWidth={2.4} />
            <Text style={{ fontSize: 15, fontWeight: '800', fontFamily: fonts.extrabold, color: '#000', letterSpacing: -0.13 }}>
              Scan one of your stacks
            </Text>
          </Pressable>
        )}

        {/* Summary card */}
        <View
          style={{
            backgroundColor: colors.cardHi,
            borderWidth: 1,
            borderColor: hasHigh ? 'rgba(251,113,133,0.32)' : colors.border,
            borderRadius: 16,
            paddingVertical: 15,
            paddingHorizontal: 16,
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <View>
            <Text style={kicker}>Across all stacks</Text>
            <Text
              style={{ fontSize: 18, fontWeight: '800', color: colors.white, fontFamily: fonts.extrabold, marginTop: 3, letterSpacing: -0.45 }}
            >
              {myInteractions.length} flag{myInteractions.length !== 1 ? 's' : ''} found
            </Text>
            <Text style={{ fontSize: 11, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular }}>
              From {myCompounds.length} compound{myCompounds.length !== 1 ? 's' : ''}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {(['high', 'medium', 'low'] as Severity[]).map((s) => {
              const n = myInteractions.filter((i) => i.severity === s).length;
              if (n === 0) return null;
              return (
                <View key={s} style={{ alignItems: 'center' }}>
                  <Text style={{ fontSize: 18, color: sevColor(s), fontWeight: '800', fontFamily: fonts.mono }}>
                    {n}
                  </Text>
                  <Text
                    style={{
                      fontSize: 8.5,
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
              borderRadius: 14,
              paddingVertical: 13,
              paddingHorizontal: 14,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 7,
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
                  fontSize: 11,
                  color: colors.em,
                  fontWeight: '700',
                  fontFamily: fonts.bold,
                  letterSpacing: 1.1,
                  textTransform: 'uppercase',
                }}
              >
                Commonly Paired Compounds
              </Text>
            </View>
            <View style={{ gap: 6 }}>
              {counters.map((r, i) => (
                <View
                  key={i}
                  style={{
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 10,
                    paddingVertical: 9,
                    paddingHorizontal: 11,
                  }}
                >
                  <Text style={{ fontSize: 12, color: colors.white, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.12 }}>
                    {r.compound}
                  </Text>
                  <Text style={{ fontSize: 10.5, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular, lineHeight: 14.7 }}>
                    {r.reason}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Flags */}
        <View>
          <Text style={[kicker, { marginBottom: 7 }]}>Flags in your stacks</Text>
          <View style={{ gap: 7 }}>
            {myInteractionsSorted.length === 0 ? (
              <View
                style={{
                  backgroundColor: colors.card,
                  ...CARD_DEPTH,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderStyle: 'dashed',
                  borderRadius: 14,
                  paddingTop: 22,
                  paddingHorizontal: 16,
                  paddingBottom: 24,
                  alignItems: 'center',
                }}
              >
                <Text
                  style={{ fontSize: 13, color: colors.text, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.13, textAlign: 'center' }}
                >
                  {protocols.length === 0 ? 'Nothing to scan yet.' : 'No conflicts found in your stacks.'}
                </Text>
                <Text
                  style={{ fontSize: 11.5, color: colors.mutedHi, marginTop: 3, fontFamily: fonts.regular, lineHeight: 17.25, textAlign: 'center' }}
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
                    borderRadius: 12,
                    paddingVertical: 12,
                    paddingHorizontal: 13,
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
                  <View style={{ paddingLeft: 7 }}>
                    <View
                      style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 6 }}
                    >
                      <Text
                        style={{ flex: 1, fontSize: 13, color: colors.white, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.13 }}
                      >
                        {i.title}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        {i.category === 'supplement' && (
                          <View
                            style={{
                              backgroundColor: 'rgba(132,204,22,0.12)',
                              borderWidth: 1,
                              borderColor: 'rgba(132,204,22,0.3)',
                              paddingVertical: 2.5,
                              paddingHorizontal: 6,
                              borderRadius: 4,
                            }}
                          >
                            <Text
                              style={{ fontSize: 8.5, color: '#84cc16', fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.51, textTransform: 'uppercase' }}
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
                              paddingHorizontal: 6,
                              borderRadius: 4,
                            }}
                          >
                            <Text
                              style={{ fontSize: 8.5, color: '#a78bfa', fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.51, textTransform: 'uppercase' }}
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
                              paddingHorizontal: 6,
                              borderRadius: 4,
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 3,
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
                            paddingVertical: 3,
                            paddingHorizontal: 7,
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
                    <Text
                      style={{ fontSize: 11.5, color: colors.text, lineHeight: 17.25, fontFamily: fonts.regular, opacity: 0.88, marginBottom: 6 }}
                    >
                      <GlossaryText>{i.detail}</GlossaryText>
                    </Text>
                    <View
                      style={{
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: 8,
                        paddingVertical: 7,
                        paddingHorizontal: 10,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 9,
                          color: colors.mutedHi,
                          fontWeight: '700',
                          fontFamily: fonts.bold,
                          letterSpacing: 0.9,
                          textTransform: 'uppercase',
                          marginBottom: 3,
                        }}
                      >
                        Counter
                      </Text>
                      <Text style={{ fontSize: 11.5, color: colors.text, lineHeight: 16.675, fontFamily: fonts.regular }}>
                        <GlossaryText>{i.counter}</GlossaryText>
                      </Text>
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
  );
}
