// SuccessCheck — a checkmark that draws itself in (animated strokeDashoffset).
// A small, satisfying confirmation cue layered into success feedback. Stroke
// length animates, not a transform, so it stays crisp at any size.
import React, { useEffect } from 'react';
import Svg, { Polyline } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { MOTION } from '../lib/motion';
import { livePalette } from '../lib/theme';

const AnimatedPolyline = Animated.createAnimatedComponent(Polyline);

// Path length of the check polyline "20 6 9 17 4 12" ≈ 22.7; round up for a
// clean fully-hidden start.
const CHECK_LEN = 24;

export function SuccessCheck({
  size = 16,
  color = livePalette().green,
  strokeWidth = 3,
  duration = MOTION.duration.base,
}: {
  size?: number;
  color?: string;
  strokeWidth?: number;
  duration?: number;
}) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(1, { duration, easing: Easing.out(Easing.cubic) });
  }, [p, duration]);

  const animProps = useAnimatedProps(() => ({
    strokeDashoffset: CHECK_LEN * (1 - p.value),
  }));

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <AnimatedPolyline
        points="20 6 9 17 4 12"
        stroke={color}
        strokeWidth={strokeWidth}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={CHECK_LEN}
        animatedProps={animProps}
      />
    </Svg>
  );
}
