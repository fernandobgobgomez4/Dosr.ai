// ShutterLoader — the app's loader is its logo (Fernando 11-18, lab 5sCBcEiDetDAX9v27fmFYW,
// "blades"). The six blades of the DOSR-AI shutter light one after another, counter-clockwise,
// the same way the log toast (ShutterToast) builds them, so "working" and "done" read as one
// family. Replaces every stock ActivityIndicator.
//
//   <ShutterLoader size={16} />          inside a button or icon square
//   <BusyRow lines={[…]} />              a footer's "working on it" row: loader + one honest line
//
// Each blade is its own full-size layer rotated about the centre, so only opacity animates and
// it all runs on the UI thread. Reduce Motion: one lit blade, still. No glow, no shadow.
import React, { useEffect, useState } from 'react';
import { MOTION } from '../lib/motion';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '../lib/ThemeContext';
import { fonts, SPACE } from '../lib/theme';
import { BLADE, DIM, DISC } from './onboarding/Shutter';

const CYCLE_MS = 900; // one full turn of the lit blade
const TAIL = 3.6; // how many blade-steps a lit blade takes to fade out

function LitBlade({ k, t, size, color }: { k: number; t: SharedValue<number>; size: number; color: string }) {
  const style = useAnimatedStyle(() => {
    const phase = (t.value - k + 6) % 6; // 0 = this blade's moment
    return { opacity: Math.max(0, 1 - phase / TAIL) };
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Svg width={size} height={size} viewBox="-340 -340 680 680">
        <Path d={BLADE} transform={`rotate(${-k * 60})`} fill={color} />
      </Svg>
    </Animated.View>
  );
}

export function ShutterLoader({ size = 20, label = 'Loading' }: { size?: number; label?: string }) {
  const { colors, themeKey } = useTheme();
  const light = themeKey === 'light';
  const dim = light ? '#cfd8d2' : DIM; // ProUnlock's Light blade
  const disc = light ? colors.card : DISC;
  const reduced = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    t.value = withRepeat(withTiming(6, { duration: CYCLE_MS, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(t);
  }, [reduced, t]);
  return (
    <View style={{ width: size, height: size }} accessibilityRole="progressbar" accessibilityLabel={label}>
      <Svg width={size} height={size} viewBox="-340 -340 680 680" style={StyleSheet.absoluteFill}>
        {[0, 1, 2, 3, 4, 5].map((k) => (
          <Path key={k} d={BLADE} transform={`rotate(${-k * 60})`} fill={reduced && k === 0 ? colors.em : dim} />
        ))}
      </Svg>
      {!reduced && [0, 1, 2, 3, 4, 5].map((k) => <LitBlade key={k} k={k} t={t} size={size} color={colors.em} />)}
      <Svg width={size} height={size} viewBox="-340 -340 680 680" style={StyleSheet.absoluteFill}>
        <Circle r={85} fill={disc} />
        <Circle r={26} fill={colors.emHi} />
      </Svg>
    </View>
  );
}

/**
 * A footer's busy state: the loader and one line. With several `lines`, it moves through them
 * every 2.4 s and stays on the last. They describe the job; they never claim a step is done.
 */
export function BusyRow({ lines, color, height = 54 }: { lines: string[]; color: string; height?: number }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (lines.length < 2) return;
    const id = setInterval(() => setI((n) => Math.min(lines.length - 1, n + 1)), 2400);
    return () => clearInterval(id);
  }, [lines.length]);
  const line = lines[Math.min(i, lines.length - 1)] ?? '';
  return (
    <View style={{ height, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: SPACE.md }}>
      <ShutterLoader size={20} label={line} />
      <Animated.Text key={line} entering={FadeIn.duration(MOTION.duration.nav)} exiting={FadeOut.duration(MOTION.duration.fast)} style={{ fontSize: 13.5, fontFamily: fonts.bold, fontWeight: '700', color }}>
        {line}
      </Animated.Text>
    </View>
  );
}

