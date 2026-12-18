// Launch splash — animated brand mark shown over the app on cold start,
// fading out once the root layout is ready. Pure on-device animation.
import React, { useEffect } from 'react';
import { MOTION } from '../lib/motion';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { DosrLogo, DosrWordmark } from './Brand';
import { DARK_PALETTE } from '../lib/theme';

export function Splash({ onDone }: { onDone: () => void }) {
  const scale = useSharedValue(0.6);
  const opacity = useSharedValue(0);

  useEffect(() => {
    opacity.value = withTiming(1, { duration: 420 });
    scale.value = withSequence(
      withTiming(1.08, { duration: 520, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 260, easing: Easing.inOut(Easing.ease) }),
    );
    // Leave right after the mark settles (780 ms). It used to hold to 1.8 s on
    // every cold open; Apple says launch screens are not for branding (research 08 P1).
    const timer = setTimeout(onDone, 850);
    return () => clearTimeout(timer);
  }, [onDone, opacity, scale]);

  const markStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={styles.root} exiting={FadeOut.duration(MOTION.duration.base)}>
      <Animated.View style={[styles.center, markStyle]}>
        <DosrLogo size={88} />
        <View style={{ height: 14 }} />
        <DosrWordmark size={22} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, backgroundColor: DARK_PALETTE.bg, alignItems: 'center', justifyContent: 'center', zIndex: 999 },
  center: { alignItems: 'center' },
});
