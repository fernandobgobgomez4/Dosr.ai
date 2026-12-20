// Streak flame — the Signature flame + the detail sheet.
//
// The flame is one unbroken pen stroke: it starts at the logo's dot, runs
// round the flame and back into its heart, like an artist signing (Ember Lab,
// claude.ai/artifact/5mz7KvZq3hFBTsWjnK5cca, concept C). Dormant (no streak)
// is the same stroke as a faint pencil line, with the dot waiting in ember
// orange and a slow ping. The first kept day inks the stroke in.
//
// One drawing, two states, so neither can drift from the other. Flat colours
// only (no gradient, no glow, per engineering-conventions); every animation is
// a transform, an opacity or a dash offset, all on the UI thread.
import React, { useEffect, useRef, useState } from 'react';
import { MOTION } from '../lib/motion';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { stopLoop, useCalmMotion } from '../lib/useCalmMotion';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '../lib/ThemeContext';
import { useRevenueCat } from '../lib/RevenueCatContext';
import { MAX_FREEZES, streakTier, type StreakDetail } from '../lib/streak';
import { parseLocalDate } from '../lib/dates';
import { Sparkles } from './Sparkles';
import { AnimatedNumber } from './AnimatedNumber';
import { ACCENTS, RADIUS, SIZE, SPACE, fonts } from '../lib/theme';

// The signature, in a 100×100 box. It starts at the dot (50,86) and ends at
// (51.2,82.2), inside the flame's heart. SIG_LEN is its measured length (279).
export const SIG =
  'M50 86 C38 86 30.5 76 30.5 63 C30.5 49 41 42.5 44.5 30 C46.6 38 50.5 41.5 55 43.2 C55 33 53 24 57.5 14 C64 27 72 40 72 58 C72 75 62 86 50 86 C44 86 40 81 40 74.5 C40 66.5 47 62 50 53.5 C53.4 61.5 58.5 66 58.5 73.5 C58.5 79 55 82.2 51.2 82.2';
export const SIG_LEN = 280;
export const EMBER = '#c2410c';

// Ink per tier, keyed by tier.min. The light theme gets deeper inks so the
// line holds on white. `num` colours the day count under the flame.
export type Ink = { line: string; heart: string; num: string };
export const INKS: Record<number, { dark: Ink; light: Ink }> = {
  1: { dark: { line: '#fb923c', heart: '#fed7aa', num: '#fff7ed' }, light: { line: '#f97316', heart: '#f97316', num: '#9a3412' } },
  3: { dark: { line: '#f97316', heart: '#fcd34d', num: '#fff7ed' }, light: { line: '#ea580c', heart: '#ea580c', num: '#9a3412' } },
  7: { dark: { line: '#ef4444', heart: '#fde047', num: '#fef2f2' }, light: { line: '#dc2626', heart: '#dc2626', num: '#991b1b' } },
  14: { dark: { line: '#dc2626', heart: '#fde68a', num: '#fef2f2' }, light: { line: '#b91c1c', heart: '#b91c1c', num: '#7f1d1d' } },
  30: { dark: { line: '#60a5fa', heart: '#eff6ff', num: '#eff6ff' }, light: { line: '#2563eb', heart: '#2563eb', num: '#1e3a8a' } },
  // A two-month streak earns a special reward mint, on purpose (C218): it stays mint whatever accent you pick.
  60: { dark: { line: '#5be49b', heart: '#e8f0ea', num: '#ecfdf5' }, light: { line: '#059669', heart: '#059669', num: '#065f46' } },
};

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const EASE_INK = Easing.bezier(0.65, 0, 0.35, 1);

export function StreakFlame({
  count = 0,
  size = 56,
  anchor = 'center',
  onPress,
}: {
  count?: number;
  size?: number;
  /** 'end' pins the flame to the right edge so it sits in the same spot lit
   *  or dormant; the wide "Log your first dose" pill then grows leftward
   *  instead of dragging the flame off to its middle. */
  anchor?: 'center' | 'end';
  onPress?: () => void;
}) {
  const { colors, themeKey } = useTheme();
  const reduced = useReducedMotion();
  const calm = useCalmMotion();
  const tier = streakTier(count);
  const lit = count > 0;
  const light = themeKey === 'light';
  const ink = lit ? INKS[tier.min]?.[light ? 'light' : 'dark'] : null;
  const pencil = light ? '#d6d6dc' : '#2e2e37';

  // inked: 0 = pencil only, 1 = fully inked. Lighting up while on screen draws
  // the stroke in; mounting already lit shows it drawn.
  const inked = useSharedValue(lit ? 1 : 0);
  // Ignition, as the ink closes: the flame swells from its base and a ring of
  // heat leaves the heart. One-shot, so the scale can't pixelate the SVG.
  const flare = useSharedValue(1);
  const heat = useSharedValue(0);
  const wasLit = useRef(lit);
  // A paywall or the Pro welcome over the screen would hide the moment, so a
  // flame that lights under one keeps its pencil line and ignites once it's gone.
  const { paywallVisible, welcomeVisible } = useRevenueCat();
  const covered = paywallVisible || welcomeVisible;
  const [waiting, setWaiting] = useState(false);
  const ignite = () => {
    inked.value = 0;
    inked.value = reduced ? 1 : withTiming(1, { duration: 1250, easing: EASE_INK });
    if (!reduced) {
      flare.value = withDelay(
        1100,
        withSequence(
          withTiming(1.16, { duration: 160, easing: Easing.out(Easing.quad) }),
          withSpring(1, MOTION.character.mascot),
        ),
      );
      heat.value = 0;
      heat.value = withDelay(1100, withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) }));
    }
  };
  useEffect(() => {
    if (lit && !wasLit.current) {
      if (covered) {
        inked.value = 0;
        setWaiting(true);
      } else ignite();
    } else if (!lit) {
      inked.value = 0;
      setWaiting(false);
    } else if (!waiting) {
      inked.value = 1;
    }
    wasLit.current = lit;
    // ignite and waiting are read at the moment lit flips; only that edge matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lit, reduced, inked, flare, heat]);
  useEffect(() => {
    if (waiting && !covered && lit) {
      setWaiting(false);
      ignite();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, covered, lit]);
  const strokeProps = useAnimatedProps(() => ({ strokeDashoffset: SIG_LEN * (1 - inked.value) }));

  // Lit: a slow sway about the flame's base. Dormant: the dot pings.
  // Both are idle loops: they hold still in Low Power Mode / Reduce Motion.
  const loop = useSharedValue(0);
  useEffect(() => {
    if (calm) {
      stopLoop(loop, lit ? 0.5 : 0);
      return;
    }
    loop.value = 0;
    loop.value = lit
      ? withRepeat(withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.ease) }), -1, true)
      : withRepeat(withTiming(1, { duration: 2800, easing: Easing.out(Easing.ease) }), -1, false);
  }, [lit, calm, loop]);
  const swayStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${lit ? -1.4 + 2.8 * loop.value : 0}deg` }, { scale: flare.value }],
  }));
  const heatProps = useAnimatedProps(() => ({
    r: 4 + 30 * heat.value,
    opacity: heat.value > 0 && heat.value < 1 ? 0.55 * (1 - heat.value) : 0,
  }));
  const pingProps = useAnimatedProps(() => ({
    r: 3.4 * (0.6 + 1.8 * loop.value),
    opacity: 0.9 * (1 - loop.value),
  }));

  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={`${count}-day streak — ${tier.label}`}
      style={{ alignItems: anchor === 'end' ? 'flex-end' : 'center' }}
    >
      <Animated.View style={[{ width: size, height: size, transformOrigin: '50% 86%' }, swayStyle]}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          {/* the pencil line: the whole signature, faint, waiting to be inked */}
          {(!lit || waiting) && (
            <Path d={SIG} fill="none" stroke={pencil} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
          )}
          {ink && (
            <>
              <AnimatedPath
                d={SIG}
                fill="none"
                stroke={ink.line}
                strokeWidth={3.4}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={[SIG_LEN, SIG_LEN]}
                animatedProps={strokeProps}
              />
              <AnimatedCircle cx={50} cy={86} fill="none" stroke={ink.line} strokeWidth={2} animatedProps={heatProps} />
              <Circle cx={51.2} cy={82.2} r={2.1} fill={ink.heart} />
              <Circle cx={50} cy={86} r={3.6} fill={ink.heart} />
            </>
          )}
          {!lit && (
            <>
              {!calm && (
                <AnimatedCircle cx={50} cy={86} fill="none" stroke={EMBER} strokeWidth={1.2} animatedProps={pingProps} />
              )}
              <Circle cx={50} cy={86} r={3.4} fill={EMBER} />
            </>
          )}
        </Svg>
      </Animated.View>
      {count === 0 ? (
        // Inviting zero state — an accent pill CTA instead of a muted whisper.
        <View
          style={[styles.zeroPill, { backgroundColor: colors.emDim, borderColor: colors.emLine }]}
        >
          <Text style={[styles.zeroLabel, { color: colors.em }]}>Log your first dose</Text>
        </View>
      ) : (
        <View style={[styles.countRow, anchor === 'end' && { width: size }]}>
          <AnimatedNumber
            value={count}
            style={[styles.countNum, { color: ink?.num ?? colors.ink }]}
          />
          <Text style={[styles.countUnit, { color: colors.mutedHi }]}>
            {count === 1 ? 'day' : 'days'}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

export function StreakDetailModal({
  count,
  longest,
  detail,
  onClose,
}: {
  count: number;
  longest: number;
  /** Freezes and the 45-day count (lib/streak.ts StreakDetail). */
  detail?: StreakDetail;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const tier = streakTier(count);
  const next = tier.next;
  const prev = tier.min;
  const progressPct = next == null ? 100 : Math.min(100, ((count - prev) / (next - prev)) * 100);
  const startedAt = new Date(Date.now() - Math.max(0, count - 1) * 86400000);
  const startedLabel = startedAt.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const milestone = count >= 7;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, { backgroundColor: colors.scrim }]} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={[styles.grabber, { backgroundColor: colors.border }]} />
          {milestone && (
            <View style={styles.sheetConfetti} pointerEvents="none">
              <Sparkles count={24} duration={1800} colors={[ACCENTS.amber.hi, '#f97316', colors.em, '#fff']} />
            </View>
          )}
          <View style={styles.flameWrap}>
            <StreakFlame count={count} size={72} />
          </View>
          <View style={styles.statRow}>
            <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.statLabel, { color: colors.mutedHi }]}>CURRENT</Text>
              <Text style={[styles.statValue, { color: colors.ink }]}>{count}d</Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.statLabel, { color: colors.mutedHi }]}>LONGEST</Text>
              <Text style={[styles.statValue, { color: colors.ink }]}>
                {Math.max(count, longest || 0)}d
              </Text>
            </View>
          </View>
          <View style={[styles.nextCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {next != null ? (
              <>
                <View style={styles.nextHeader}>
                  <Text style={[styles.statLabel, { color: colors.mutedHi }]}>NEXT TIER</Text>
                  <Text style={[styles.nextCount, { color: colors.ink }]}>
                    {count} / {next}
                  </Text>
                </View>
                <View style={[styles.track, { backgroundColor: colors.bg }]}>
                  <View
                    style={[styles.fill, { width: `${progressPct}%`, backgroundColor: colors.em }]}
                  />
                </View>
                <Text style={[styles.nextNote, { color: colors.muted }]}>
                  {next - count} day{next - count !== 1 ? 's' : ''} to the {next}-day milestone
                </Text>
              </>
            ) : (
              <>
                <Text style={[styles.maxTitle, { color: colors.ink }]}>Maximum tier reached</Text>
                <Text style={[styles.nextNote, { color: colors.muted }]}>
                  You&apos;re at plasma. Keep going — every day still counts.
                </Text>
              </>
            )}
          </View>
          {detail && (
            <View style={[styles.nextCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.nextHeader}>
                <Text style={[styles.statLabel, { color: colors.mutedHi }]}>FREEZES</Text>
                <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                  {Array.from({ length: MAX_FREEZES }, (_, i) => ( // index key: static list (freeze slots)
                    <View key={i} style={{ width: 14, height: 14, borderRadius: 4, borderWidth: 1.5, borderColor: colors.cyan, backgroundColor: i < detail.freezes ? colors.cyan : 'transparent' }} />
                  ))}
                </View>
              </View>
              <Text style={[styles.nextNote, { color: colors.muted }]}>
                {detail.frozen.length
                  ? `A freeze covered ${detail.frozen.map((d) => parseLocalDate(d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })).join(', ')}. `
                  : ''}
                Every 7 days you keep earns one. A missed day spends it instead of ending your streak.
              </Text>
              <Text style={[styles.nextNote, { color: colors.muted, marginTop: SPACE.sm }]}>
                Missed one? Log it with its real day (Log Dose → When) and the streak repairs itself.
              </Text>
            </View>
          )}
          {detail && (
            <Text style={[styles.started, { color: colors.mutedHi }]}>
              {detail.keptLast45} of the last 45 days kept · started {startedLabel}
            </Text>
          )}
          {!detail && <Text style={[styles.started, { color: colors.muted }]}>Started {startedLabel}</Text>}
          <Pressable
            style={[styles.closeBtn, { backgroundColor: colors.sub, borderColor: colors.border }]}
            onPress={onClose}
          >
            <Text style={[styles.closeText, { color: colors.ink }]}>Close</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  zeroPill: { borderWidth: 1, borderRadius: RADIUS.sm, paddingVertical: 4, paddingHorizontal: SPACE.md, marginTop: SPACE.xs },
  zeroLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', textAlign: 'center', fontFamily: fonts.bold },
  countRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: SPACE.xs, marginTop: 2 },
  countNum: { fontSize: SIZE.lg, fontWeight: '800', letterSpacing: -0.4, fontFamily: fonts.extrabold },
  countUnit: { fontSize: 10, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase', fontFamily: fonts.semibold },
  backdrop: { flex: 1, justifyContent: 'flex-end' }, // + colors.scrim where it renders (E9)
  sheet: { borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet, borderWidth: 1, paddingHorizontal: 20 /* own geometry: screen gutter */, paddingTop: SPACE.xl, paddingBottom: 28 /* own geometry: scroll-end clearance */ },
  grabber: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: SPACE.lg },
  sheetConfetti: { position: 'absolute', left: '50%', top: 80, width: 0, height: 0 },
  flameWrap: { alignItems: 'center', marginBottom: SPACE.lg },
  statRow: { flexDirection: 'row', gap: SPACE.md, marginBottom: SPACE.md },
  statCard: { flex: 1, borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, paddingVertical: SPACE.md },
  statLabel: { fontSize: 9.5, fontWeight: '700', letterSpacing: 1, fontFamily: fonts.bold, }, // own geometry: label in the two-up stat tiles
  statValue: { fontSize: SIZE.xl, fontWeight: '800', letterSpacing: -0.4, marginTop: SPACE.xs, fontFamily: fonts.extrabold },
  nextCard: { borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, paddingVertical: SPACE.md, marginBottom: SPACE.md },
  nextHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: SPACE.sm },
  nextCount: { fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold },
  track: { width: '100%', height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  nextNote: { fontSize: SIZE.xs, marginTop: SPACE.sm, fontFamily: fonts.regular },
  maxTitle: { fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold },
  started: { fontSize: SIZE.xs, textAlign: 'center', marginBottom: SPACE.md, fontFamily: fonts.regular },
  closeBtn: { borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.md, alignItems: 'center' },
  closeText: { fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold },
});
