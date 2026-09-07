// AnimatedBar — a progress bar that fills from 0 to its value on mount and
// tweens whenever the value changes, so progress reads as "happening" rather
// than static. Pairs with AnimatedNumber for count-ups. Width-only animation
// (no scale) so it stays crisp.
import React, { useEffect } from 'react';
import { View, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../lib/ThemeContext';

export function AnimatedBar({
  pct,
  color,
  trackColor,
  height = 8,
  radius,
  duration = 750,
  style,
}: {
  pct: number; // 0–100
  color?: string;
  trackColor?: string;
  height?: number;
  radius?: number;
  duration?: number;
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  const r = radius ?? height / 2;
  const w = useSharedValue(0);

  useEffect(() => {
    const clamped = Math.max(0, Math.min(100, pct));
    w.value = withTiming(clamped, { duration, easing: Easing.out(Easing.cubic) });
  }, [pct, duration, w]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${w.value}%` }));

  return (
    <View
      style={[
        {
          height,
          borderRadius: r,
          backgroundColor: trackColor ?? colors.sub,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      <Animated.View
        style={[
          { height: '100%', borderRadius: r, backgroundColor: color ?? colors.em },
          fillStyle,
        ]}
      />
    </View>
  );
}
