// Paper confetti fired from both bottom corners, arcing up and falling across
// the whole screen (milestone moments, 11-05; lab 4vvrLVb13gCaeCtQLazwrY).
// Flat colours, transforms + opacity only, all on the UI thread.
import React, { useEffect, useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

type Piece = { left: boolean; w: number; h: number; color: string; vx: number; peak: number; fall: number; spin: number; dur: number; delay: number };

const EASE = Easing.bezier(0.2, 0.7, 0.4, 1);

function Paper({ p, x0, y0 }: { p: Piece; x0: number; y0: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(p.delay, withTiming(1, { duration: p.dur, easing: EASE }));
  }, [p, t]);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.02, 0.75, 1], [0, 1, 1, 0]),
    transform: [
      { translateX: interpolate(t.value, [0, 0.35, 1], [0, p.vx * 0.7, p.vx]) },
      { translateY: interpolate(t.value, [0, 0.35, 1], [0, p.peak, p.peak + p.fall]) },
      { rotate: `${interpolate(t.value, [0, 0.35, 1], [0, p.spin * 0.4, p.spin])}deg` },
    ],
  }));
  return (
    <Animated.View
      style={[{ position: 'absolute', left: x0, top: y0, width: p.w, height: p.h, borderRadius: 2, backgroundColor: p.color }, style]}
    />
  );
}

export function ConfettiCannons({ colors, count = 70 }: { colors: string[]; count?: number }) {
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const pieces = useMemo<Piece[]>(
    () =>
      Array.from({ length: count }, (_, i) => {
        const left = i % 2 === 0;
        return {
          left,
          w: 6 + Math.random() * 5,
          h: 9 + Math.random() * 7,
          color: colors[i % colors.length],
          vx: (left ? 1 : -1) * (width * 0.15 + Math.random() * width * 0.6),
          peak: -(height * (0.55 + Math.random() * 0.35)),
          fall: 120 + Math.random() * 260,
          spin: (Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 720),
          dur: 2400 + Math.random() * 600,
          delay: Math.random() * 180,
        };
      }),
    // One volley per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  if (reduced) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p, i) => ( // index key: static list (particles)
        <Paper key={i} p={p} x0={p.left ? 10 : width - 20} y0={height - 30} />
      ))}
    </View>
  );
}
