// AnimatedRing — a circular progress ring that "draws in" from empty to its
// value (animated strokeDashoffset). For calorie/macro/goal rings. The stroke
// length animates, not a transform, so there's no SVG-scale pixelation.
//
// Renders just the ring; drop children (a number, an icon) inside via the
// `children` slot which is absolutely centered.
import React, { useEffect } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../lib/ThemeContext';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function AnimatedRing({
  pct,
  size = 96,
  stroke = 8,
  color,
  trackColor,
  duration = 900,
  children,
}: {
  pct: number; // 0–100
  size?: number;
  stroke?: number;
  color?: string;
  trackColor?: string;
  duration?: number;
  children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const progress = useSharedValue(0);

  useEffect(() => {
    const clamped = Math.max(0, Math.min(100, pct)) / 100;
    progress.value = withTiming(clamped, { duration, easing: Easing.out(Easing.cubic) });
  }, [pct, duration, progress]);

  const animProps = useAnimatedProps(() => ({
    strokeDashoffset: circ * (1 - progress.value),
  }));

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        {/* track */}
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={trackColor ?? colors.sub}
          strokeWidth={stroke}
          fill="none"
        />
        {/* progress arc — starts at 12 o'clock, sweeps clockwise */}
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color ?? colors.em}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circ}
          animatedProps={animProps}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      {children}
    </View>
  );
}
