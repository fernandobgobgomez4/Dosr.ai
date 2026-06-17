// useSelectPop — a tiny scale-pop fired the moment a control becomes selected,
// so picking a chip/pill/toggle feels satisfying instead of snapping color.
// Returns an animated style to spread onto an Animated.View wrapping the chip
// content. Pops only on the false→true transition (not on every render, not on
// deselect), so rows of chips don't all pop at once on mount.
import { useEffect, useRef } from 'react';
import {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { MOTION } from '../lib/motion';

export function useSelectPop(selected: boolean) {
  const scale = useSharedValue(1);
  const prev = useRef(selected);

  useEffect(() => {
    if (selected && !prev.current) {
      scale.value = withSequence(
        withTiming(1.09, { duration: 110 }),
        withSpring(1, MOTION.spring.pop),
      );
    }
    prev.current = selected;
  }, [selected, scale]);

  return useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
}
