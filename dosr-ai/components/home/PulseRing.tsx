// PulseRing — an accent ring that pulses twice around a Home card, so "Show"
// in the first-week guide points at the real thing (queue #41). Drop it inside
// the card's wrapper; it fills the wrapper and never takes touches. Each new
// `pulse` number replays it; 0 = idle.
import React, { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useTheme } from '../../lib/ThemeContext';
import { RADIUS } from '../../lib/theme';

export function PulseRing({ pulse }: { pulse: number }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const o = useSharedValue(0);
  useEffect(() => {
    if (!pulse) return;
    o.value = reduced
      ? withSequence(withTiming(1, { duration: 150 }), withTiming(1, { duration: 1200 }), withTiming(0, { duration: 300 }))
      : withRepeat(withSequence(withTiming(1, { duration: 220 }), withTiming(0, { duration: 520 })), 2, false);
  }, [pulse, reduced, o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.ring, { borderColor: colors.em }, style]} />;
}

const styles = StyleSheet.create({
  ring: { borderWidth: 2, borderRadius: RADIUS.lg, margin: -3 },
});
