// Launch splash — animated brand mark shown over the app on cold start,
// fading out once the root layout is ready. Pure on-device animation.
import React, { useEffect } from 'react';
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

export function Splash({ onDone }: { onDone: () => void }) {
  const scale = useSharedValue(0.6);
  const opacity = useSharedValue(0);

  useEffect(() => {
    opacity.value = withTiming(1, { duration: 420 });
    scale.value = withSequence(
      withTiming(1.08, { duration: 520, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 260, easing: Easing.inOut(Easing.ease) }),
    );
    const timer = setTimeout(onDone, 1800);
    return () => clearTimeout(timer);
  }, [onDone, opacity, scale]);

  const markStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={styles.root} exiting={FadeOut.duration(350)}>
      <Animated.View style={[styles.center, markStyle]}>
        <DosrLogo size={88} />
        <View style={{ height: 14 }} />
        <DosrWordmark size={22} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, backgroundColor: '#070709', alignItems: 'center', justifyContent: 'center', zIndex: 999 },
  center: { alignItems: 'center' },
});
