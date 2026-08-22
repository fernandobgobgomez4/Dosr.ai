// Streak flame — six-tier SVG flame counter + the detail sheet. Ported from
// the web build (App.jsx.txt:3560+). CSS flicker becomes a Reanimated loop;
// the zero state is a banked ember with a breathing core; the 365-tier plasma
// motes render static for now (TODO).
import React, { useEffect } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { useTheme } from '../lib/ThemeContext';
import { streakTier } from '../lib/streak';
import { Sparkles } from './Sparkles';
import { AnimatedNumber } from './AnimatedNumber';

type Palette = { core: string; mid: string; glow: string; num: string };

const PALETTES: Record<number, Palette> = {
  0: { core: '#3a3a44', mid: '#2a2a30', glow: 'transparent', num: '#6a6a72' },
  1: { core: '#fbbf24', mid: '#f97316', glow: 'rgba(251,146,60,0.45)', num: '#fff7ed' },
  7: { core: '#fbbf24', mid: '#dc2626', glow: 'rgba(220,38,38,0.55)', num: '#fef2f2' },
  30: { core: '#fde047', mid: '#b91c1c', glow: 'rgba(220,38,38,0.75)', num: '#ffffff' },
  90: { core: '#fde68a', mid: '#ea580c', glow: 'rgba(234,88,12,0.75)', num: '#fff7ed' },
  180: { core: '#dbeafe', mid: '#3b82f6', glow: 'rgba(59,130,246,0.7)', num: '#eff6ff' },
  365: { core: '#c4b5fd', mid: '#6366f1', glow: 'rgba(168,85,247,0.75)', num: '#f5f3ff' },
};

const OUTER_FLAME =
  'M28 4 C22 14, 14 18, 14 30 C14 42, 20 50, 28 50 C36 50, 42 42, 42 30 C42 24, 38 22, 36 18 C34 22, 32 22, 30 18 C29 14, 28 10, 28 4 Z';
const INNER_FLAME =
  'M28 18 C25 24, 22 28, 22 36 C22 42, 25 46, 28 46 C31 46, 34 42, 34 36 C34 30, 32 26, 28 18 Z';

// Zero-state ember. The body is a cold coal (dark grey, edge darker still) with
// a low band of warmth where a real flame would seat; the core is a deep ember
// orange whose opacity breathes, so the shape reads as a banked coal rather
// than an empty outline. Bounds for that breath:
const EMBER_BODY_CORE = '#2A2D31';
const EMBER_BODY_WARM = '#322A24';
const EMBER_BODY_EDGE = '#232629';
const EMBER_STROKE = '#3A3A40';
const EMBER_CORE = '#B4561E';
const EMBER_MIN = 0.18;
const EMBER_MAX = 0.4;

const AnimatedPath = Animated.createAnimatedComponent(Path);

export function StreakFlame({
  count = 0,
  size = 56,
  onPress,
}: {
  count?: number;
  size?: number;
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  const tier = streakTier(count);
  const pal = PALETTES[tier.min];
  const dim = tier.min === 0;
  const uid = `flame_${tier.min}`;

  // Flicker loop — replaces the web build's CSS keyframes. Lit tiers bob
  // vertically at 1500ms. The zero-state (dim) ember holds still and instead
  // breathes its CORE opacity at 2200ms (see emberProps below), so it reads as
  // a coal with a fading glow rather than the whole glyph pulsing in and out.
  const flicker = useSharedValue(0);
  useEffect(() => {
    flicker.value = withRepeat(
      withTiming(1, { duration: dim ? 2200 : 1500, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [dim, flicker]);
  const flameStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: dim ? 0 : -1.5 * flicker.value }],
    // The dim body sits at a constant near-full opacity — only the core below
    // breathes. Anything less here and the coal itself flickers.
    opacity: dim ? 0.95 : 1,
  }));
  const emberProps = useAnimatedProps(() => ({
    opacity: EMBER_MIN + (EMBER_MAX - EMBER_MIN) * flicker.value,
  }));

  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={`${count}-day streak — ${tier.label}`}
      style={{ alignItems: 'center' }}
    >
      <Animated.View style={[{ width: size, height: size }, flameStyle]}>
        <Svg width={size} height={size} viewBox="0 0 56 56">
          <Defs>
            {dim ? (
              // Centred low (cy 72%) so the warm stop lands at the flame base.
              <RadialGradient id={uid} cx="50%" cy="72%" r="62%">
                <Stop offset="0%" stopColor={EMBER_BODY_CORE} />
                <Stop offset="45%" stopColor={EMBER_BODY_WARM} />
                <Stop offset="100%" stopColor={EMBER_BODY_EDGE} />
              </RadialGradient>
            ) : (
              <RadialGradient id={uid} cx="50%" cy="65%" r="55%">
                <Stop offset="0%" stopColor={pal.core} stopOpacity={1} />
                <Stop offset="65%" stopColor={pal.mid} stopOpacity={0.95} />
                <Stop offset="100%" stopColor={pal.mid} stopOpacity={0} />
              </RadialGradient>
            )}
          </Defs>
          <Path
            d={OUTER_FLAME}
            fill={`url(#${uid})`}
            stroke={dim ? EMBER_STROKE : pal.mid}
            strokeWidth={dim ? 1 : 0}
            strokeLinejoin="round"
          />
          {dim ? (
            <AnimatedPath d={INNER_FLAME} fill={EMBER_CORE} animatedProps={emberProps} />
          ) : (
            <Path d={INNER_FLAME} fill={pal.core} opacity={0.9} />
          )}
          {tier.min === 365 && <Circle cx={28} cy={34} r={6} fill={pal.core} opacity={0.55} />}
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
        <View style={styles.countRow}>
          <AnimatedNumber
            value={count}
            style={[styles.countNum, { color: pal.num }]}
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
  onClose,
}: {
  count: number;
  longest: number;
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
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={[styles.grabber, { backgroundColor: colors.border }]} />
          {milestone && (
            <View style={styles.sheetConfetti} pointerEvents="none">
              <Sparkles count={24} duration={1800} colors={['#fbbf24', '#f97316', colors.em, '#fff']} />
            </View>
          )}
          <View style={styles.flameWrap}>
            <StreakFlame count={count} size={72} />
          </View>
          <View style={styles.statRow}>
            <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.statLabel, { color: colors.mutedHi }]}>CURRENT</Text>
              <Text style={[styles.statValue, { color: colors.white }]}>{count}d</Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.statLabel, { color: colors.mutedHi }]}>LONGEST</Text>
              <Text style={[styles.statValue, { color: colors.white }]}>
                {Math.max(count, longest || 0)}d
              </Text>
            </View>
          </View>
          <View style={[styles.nextCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {next != null ? (
              <>
                <View style={styles.nextHeader}>
                  <Text style={[styles.statLabel, { color: colors.mutedHi }]}>NEXT TIER</Text>
                  <Text style={[styles.nextCount, { color: colors.white }]}>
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
                <Text style={[styles.maxTitle, { color: colors.white }]}>Maximum tier reached</Text>
                <Text style={[styles.nextNote, { color: colors.muted }]}>
                  You&apos;re at plasma. Keep going — every day still counts.
                </Text>
              </>
            )}
          </View>
          <Text style={[styles.started, { color: colors.muted }]}>Started {startedLabel}</Text>
          <Pressable
            style={[styles.closeBtn, { backgroundColor: colors.sub, borderColor: colors.border }]}
            onPress={onClose}
          >
            <Text style={[styles.closeText, { color: colors.white }]}>Close</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  zeroPill: { borderWidth: 1, borderRadius: 7, paddingVertical: 4, paddingHorizontal: 10, marginTop: 3 },
  zeroLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', textAlign: 'center' },
  countRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 3, marginTop: 2 },
  countNum: { fontSize: 18, fontWeight: '800', letterSpacing: -0.4 },
  countUnit: { fontSize: 10, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, paddingHorizontal: 20, paddingTop: 22, paddingBottom: 28 },
  grabber: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
  sheetConfetti: { position: 'absolute', left: '50%', top: 80, width: 0, height: 0 },
  flameWrap: { alignItems: 'center', marginBottom: 18 },
  statRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  statCard: { flex: 1, borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 12 },
  statLabel: { fontSize: 9.5, fontWeight: '700', letterSpacing: 1, },
  statValue: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4, marginTop: 4 },
  nextCard: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 12, marginBottom: 12 },
  nextHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 },
  nextCount: { fontSize: 12, fontWeight: '700' },
  track: { width: '100%', height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  nextNote: { fontSize: 11, marginTop: 6 },
  maxTitle: { fontSize: 13, fontWeight: '700' },
  started: { fontSize: 11, textAlign: 'center', marginBottom: 14 },
  closeBtn: { borderWidth: 1, borderRadius: 11, paddingVertical: 12, alignItems: 'center' },
  closeText: { fontSize: 13, fontWeight: '700' },
});
