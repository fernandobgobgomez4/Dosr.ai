// The flood's circle (lib/flood.ts). Transforms only: one round view twice the screen's diagonal,
// moved onto its point and scaled from a bubble (BUBBLE pt across) up to the whole screen, so
// nothing re-lays out while it moves.
import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { useTheme } from '../lib/ThemeContext';
import { rootFlood } from '../lib/flood';

const BUBBLE = 22; // the chat badge on the panda is 22 pt across

export function FloodCircle({ p, x, y }: { p: SharedValue<number>; x: SharedValue<number>; y: SharedValue<number> }) {
  const { colors } = useTheme();
  const { width: W, height: H } = useWindowDimensions();
  // The screen's diagonal covers it from any point, so the circle's box never changes: only its transform moves.
  const R = Math.ceil(Math.sqrt(W * W + H * H)) + 2;
  const s0 = BUBBLE / 2 / R;
  const style = useAnimatedStyle(() => ({
    opacity: p.value > 0.001 ? 1 : 0,
    transform: [{ translateX: x.value }, { translateY: y.value }, { scale: s0 + (1 - s0) * p.value }],
  }));
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View
        style={[{ position: 'absolute', left: -R, top: -R, width: R * 2, height: R * 2, borderRadius: R, backgroundColor: colors.bg }, style]}
      />
    </View>
  );
}

/** The root flood, drawn once over the whole app (app/_layout.tsx). */
export function FloodHost() {
  return <FloodCircle p={rootFlood.p} x={rootFlood.x} y={rootFlood.y} />;
}
