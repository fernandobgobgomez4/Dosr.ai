// Habit flame — "F1 · Solid fire" on the weeks 2-9 card (lab: DOSR-AI habit
// builder lab v3). The signature flame's silhouette in three flat layers
// (tier ink outside, a warm middle, the tier's heart colour inside). It grows in
// with the dial's rev, each layer sways at its own speed and embers drift up.
// When the day seals it leaps layer by layer, two rings burst out, sparks fly,
// and it settles a size bigger. Flat shapes only: no gradient, no glow.
import React, { useEffect, useRef } from 'react';
import { MOTION } from '../../lib/motion';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { stopLoop, useCalmMotion } from '../../lib/useCalmMotion';

const OUTER = 'M50 88 C36 88 28 77 28 63 C28 49 39 42 43.5 28 C46 37 50 41 54.5 43 C54.5 32 52.5 22 57.5 10 C65 25 74 39 74 58 C74 76 63 88 50 88 Z';
const INNER = 'M50 88 C43 88 38.5 82.5 38.5 75 C38.5 66 46 61 50 51 C54 60 61 65.5 61 75 C61 82 56.5 88 50 88 Z';
const CORE = 'M50 88 C46 88 43.5 85 43.5 80.5 C43.5 75.5 47.5 72.5 50 67 C52.5 72.5 56.5 75.5 56.5 80.5 C56.5 85 54 88 50 88 Z';
const ORIGIN = '50% 88%';

function Layer({ d, fill, size, delay, leapDelay, swayMs, seal, reduced, calm }: {
  d: string; fill: string; size: number; delay: number; leapDelay: number; swayMs: number; seal: number; reduced: boolean; calm: boolean;
}) {
  const grow = useSharedValue(reduced ? 1 : 0);
  const sway = useSharedValue(0.5);
  const leapX = useSharedValue(1);
  const leapY = useSharedValue(1);
  useEffect(() => {
    if (reduced) return;
    grow.value = withDelay(delay, withSpring(1, MOTION.character.flameGrow));
  }, [reduced, delay, grow]);
  // The sway is an idle loop: it holds still in Low Power Mode / Reduce Motion.
  useEffect(() => {
    if (calm) {
      stopLoop(sway, 0.5);
      return;
    }
    sway.value = 0;
    sway.value = withDelay(delay + 400, withRepeat(withTiming(1, { duration: swayMs, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [calm, delay, swayMs, sway]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (reduced || !seal) return;
    const at = leapDelay; // outer -> middle -> core
    leapX.value = withDelay(at, withSequence(withTiming(1.18, { duration: 220 }), withTiming(0.94, { duration: 220 }), withSpring(1.06, MOTION.character.wobble)));
    leapY.value = withDelay(at, withSequence(withTiming(1.55, { duration: 220 }), withTiming(0.88, { duration: 220 }), withSpring(1.1, MOTION.character.wobble)));
  }, [seal, reduced, leapDelay, leapX, leapY]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { scaleX: grow.value * leapX.value },
      { scaleY: grow.value * leapY.value * (1 + 0.04 * (sway.value - 0.5)) },
      { skewX: `${(sway.value - 0.5) * 7}deg` },
    ],
  }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: ORIGIN }, style]}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Path d={d} fill={fill} />
      </Svg>
    </Animated.View>
  );
}

function Ember({ size, x, dx, dur, delay, color, r, dim }: { size: number; x: number; dx: number; dur: number; delay: number; color: string; r: number; dim: boolean }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(delay, withRepeat(withTiming(1, { duration: dur, easing: Easing.out(Easing.quad) }), -1, false));
  }, [t, dur, delay]);
  const s = size / 100;
  const style = useAnimatedStyle(() => ({
    opacity: dim ? 0 : t.value < 0.15 ? t.value / 0.15 : 1 - (t.value - 0.15) / 0.85,
    transform: [{ translateX: dx * s * t.value }, { translateY: -58 * s * t.value }],
  }));
  return <Animated.View style={[{ position: 'absolute', left: (x - r) * s, top: (80 - r) * s, width: r * 2 * s, height: r * 2 * s, borderRadius: r * s, backgroundColor: color }, style]} />;
}

function Burst({ size, color, delay, seal }: { size: number; color: string; delay: number; seal: number }) {
  const t = useSharedValue(0);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!seal) return;
    t.value = 0;
    t.value = withDelay(delay, withTiming(1, { duration: 800, easing: Easing.out(Easing.quad) }));
  }, [seal, delay, t]);
  const d = size * 0.22;
  const style = useAnimatedStyle(() => ({
    opacity: t.value === 0 || t.value === 1 ? 0 : 0.95 * (1 - t.value),
    transform: [{ scale: 0.6 + t.value * 4.4 }],
  }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: size / 2 - d / 2, top: size * 0.6 - d / 2, width: d, height: d, borderRadius: d / 2, borderWidth: 1.5, borderColor: color }, style]} />;
}

function Spark({ size, x, y, delay, seal, color }: { size: number; x: number; y: number; delay: number; seal: number; color: string }) {
  const t = useSharedValue(0);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!seal) return;
    t.value = 0;
    t.value = withDelay(delay, withTiming(1, { duration: 850, easing: Easing.bezier(0.2, 0.7, 0.3, 1) }));
  }, [seal, delay, t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value === 0 ? 0 : 1 - t.value,
    transform: [{ translateX: x * t.value }, { translateY: y * t.value }, { scale: 1.4 - t.value }],
  }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: size / 2 - 2.5, top: size * 0.55 - 2.5, width: 5, height: 5, borderRadius: 3, backgroundColor: color }, style]} />;
}

export function HabitFlame({
  size = 52,
  outer,
  heart,
  dim = false,
  seal = 0,
  growMs = 900,
}: {
  size?: number;
  /** Tier ink (StreakFlame INKS line). */
  outer: string;
  /** Tier heart colour (StreakFlame INKS heart). */
  heart: string;
  /** Evening with today still open: the fire burns low. */
  dim?: boolean;
  /** Bump to play the day-sealed leap. */
  seal?: number;
  /** Time to grow in, matched to the dial's climb. */
  growMs?: number;
}) {
  const reduced = useReducedMotion();
  const calm = useCalmMotion();
  const mid = mixHex(outer, heart, 0.45);
  const settle = useSharedValue(1);
  const opacity = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    opacity.value = withTiming(dim ? 0.3 : 1, { duration: 300 });
  }, [dim, opacity]);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (reduced || !seal) return;
    // Settles a size bigger: the streak grew.
    settle.value = withDelay(500, withSpring(1.12, MOTION.character.hop));
  }, [seal, reduced, settle]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: settle.value }] }));
  const per = Math.max(150, growMs / 3);
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: ORIGIN }, style]}>
        <Layer d={OUTER} fill={outer} size={size} delay={100} leapDelay={0} swayMs={1200} seal={seal} reduced={reduced} calm={calm} />
        <Layer d={INNER} fill={mid} size={size} delay={100 + per} leapDelay={100} swayMs={900} seal={seal} reduced={reduced} calm={calm} />
        <Layer d={CORE} fill={heart} size={size} delay={100 + per * 2} leapDelay={200} swayMs={650} seal={seal} reduced={reduced} calm={calm} />
        {!calm &&
          [
            [44, -8, 1600, 0, 1.8],
            [55, 6, 1900, 500, 1.5],
            [50, 2, 1400, 900, 2],
            [47, -4, 2100, 1300, 1.3],
          ].map(([x, dx, dur, delay, r], i) => ( // index key: static list (particles)
            <Ember key={i} size={size} x={x} dx={dx} dur={seal ? dur * 0.55 : dur} delay={delay + growMs} color={i % 2 ? mid : heart} r={r} dim={dim} />
          ))}
      </Animated.View>
      {!reduced && (
        <>
          <Burst size={size} color={outer} delay={150} seal={seal} />
          <Burst size={size} color={heart} delay={350} seal={seal} />
          {/* Calm: the rings still burst on a seal, the sparks sit it out. */}
          {!calm && [
            [-26, -30],
            [-8, -42],
            [12, -40],
            [28, -24],
            [-30, -6],
            [30, -4],
          ].map(([x, y], i) => ( // index key: static list (particles)
            <Spark key={i} size={size} x={x} y={y} delay={200 + (i % 2) * 80} seal={seal} color={i % 2 ? outer : heart} />
          ))}
        </>
      )}
    </View>
  );
}

function mixHex(a: string, b: string, t: number) {
  const p = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const x = p(a);
  const y = p(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
