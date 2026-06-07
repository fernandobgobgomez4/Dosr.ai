// Glow — a soft, animated accent halo for emphasis / success states. NOT a
// box-shadow (those are unreliable cross-platform and dropped by the project's
// styling rules); this is a colored, rounded View painted BEHIND the content at
// low opacity, gently pulsing. The user explicitly asked for glow as a
// micro-interaction, so this is the sanctioned implementation of it.
//
// Usage: wrap content; pass `active` to turn the pulse on (e.g. a freshly
// logged row, a goal-hit ring, an active selection). When inactive it fades out
// and costs nothing visually.
import React, { useEffect } from 'react';
import { View, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../lib/ThemeContext';

export function Glow({
  active = true,
  color,
  radius = 16,
  spread = 8, // how far the halo bleeds past the content on each side
  intensity = 0.32, // peak opacity at the top of the pulse
  style,
  children,
}: {
  active?: boolean;
  color?: string;
  radius?: number;
  spread?: number;
  intensity?: number;
  style?: ViewStyle;
  children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const tint = color ?? colors.em;
  const p = useSharedValue(0);

  useEffect(() => {
    if (active) {
      p.value = withRepeat(
        withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.ease) }),
        -1,
        true,
      );
    } else {
      p.value = withTiming(0, { duration: 220 });
    }
  }, [active, p]);

  // Pulse opacity between intensity*0.4 (trough) and intensity (peak); 0 when off.
  const haloStyle = useAnimatedStyle(() => ({
    opacity: intensity * (0.4 + 0.6 * p.value),
  }));

  return (
    <View style={style}>
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            left: -spread,
            right: -spread,
            top: -spread,
            bottom: -spread,
            borderRadius: radius + spread,
            backgroundColor: tint,
          },
          haloStyle,
        ]}
      />
      {children}
    </View>
  );
}
