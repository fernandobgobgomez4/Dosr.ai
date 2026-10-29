// PandaTakeoff — the coach screen's entrance when it's opened by tapping the
// panda (Fernando, 10-29: "he takes off and pulls the next screen up with
// him"). The screen rises from the bottom with the panda riding its top edge
// on the right, where he sat in the corner; when it lands he keeps going, up
// and out of frame. Any other way in (or Reduce Motion) renders the screen as
// it always was.
import React, { useEffect } from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { haptic } from '../lib/haptics';

const JUMP = require('../assets/mascot/jump.png');
const SIZE = 96;
const RISE_MS = 560;

export function PandaTakeoff({ active, children }: { active: boolean; children: React.ReactNode }) {
  const { height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const play = active && !reduced;
  const lift = useSharedValue(play ? height * 0.82 : 0);
  const fly = useSharedValue(0);

  useEffect(() => {
    if (!play) return;
    lift.value = withTiming(0, { duration: RISE_MS, easing: Easing.bezier(0.2, 0.9, 0.25, 1) });
    fly.value = withDelay(RISE_MS - 80, withTiming(1, { duration: 440, easing: Easing.in(Easing.quad) }));
    const id = setTimeout(() => haptic('soft'), RISE_MS - 60);
    return () => clearTimeout(id);
  }, [play, lift, fly, height]);

  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }] }));
  const panda = useAnimatedStyle(() => ({
    opacity: 1 - fly.value,
    transform: [
      // feet on the sheet's top edge while it rises, then up and away
      { translateY: lift.value - SIZE + 14 - fly.value * height * 0.35 },
      { rotate: `${-8 * fly.value}deg` },
    ],
  }));

  if (!play) return <>{children}</>;
  return (
    <View style={{ flex: 1 }}>
      <Animated.View style={[{ flex: 1 }, sheet]}>{children}</Animated.View>
      <Animated.View pointerEvents="none" style={[styles.panda, panda]}>
        <Image source={JUMP} style={{ width: SIZE, height: SIZE }} resizeMode="contain" />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  panda: { position: 'absolute', top: 0, right: 18, width: SIZE, height: SIZE },
});
