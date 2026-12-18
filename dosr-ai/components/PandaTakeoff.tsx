// PandaTakeoff — the coach screen's entrance when it's opened by tapping the
// panda (Fernando, 10-29: "he takes off and pulls the next screen up with
// him"). The screen rises from the bottom with the panda riding its top edge
// on the right, where he sat in the corner; when it lands he keeps going, up
// and out of frame. Any other way in (or Reduce Motion) renders the screen as
// it always was.
//
// 11-11 ("he flies up but they're not moving at the same time"): the panda
// used to be a sibling layer copying the sheet's position, and the rise began
// while the coach screen was still mounting, so the two slipped apart on a
// busy phone. Now the panda lives INSIDE the rising sheet (one transform, they
// can't drift), and the rise waits for the sheet's first layout so the mount
// hitch lands before anything moves, not during it.
import React, { useCallback, useEffect, useRef } from 'react';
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
const RISE_MS = 520;

export function PandaTakeoff({ active, children }: { active: boolean; children: React.ReactNode }) {
  const { height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const play = active && !reduced;
  const lift = useSharedValue(play ? height * 0.82 : 0);
  const fly = useSharedValue(0);
  const started = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  // First layout = the screen is drawn; start the rise on the next frame.
  const onLayout = useCallback(() => {
    if (!play || started.current) return;
    started.current = true;
    requestAnimationFrame(() => {
      lift.value = withTiming(0, { duration: RISE_MS, easing: Easing.bezier(0.2, 0.9, 0.25, 1) });
      fly.value = withDelay(RISE_MS - 60, withTiming(1, { duration: 420, easing: Easing.in(Easing.quad) }));
      timer.current = setTimeout(() => haptic('soft'), RISE_MS - 60);
    });
  }, [play, lift, fly]);

  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }] }));
  // Relative to the sheet: feet on its top edge, then up and away.
  const panda = useAnimatedStyle(() => ({
    opacity: 1 - fly.value,
    transform: [{ translateY: -fly.value * height * 0.35 }, { rotate: `${-8 * fly.value}deg` }],
  }));

  if (!play) return <>{children}</>;
  return (
    <View style={{ flex: 1 }}>
      <Animated.View onLayout={onLayout} style={[{ flex: 1 }, sheet]}>
        {children}
        <Animated.View pointerEvents="none" style={[styles.panda, panda]}>
          <Image source={JUMP} style={{ width: SIZE, height: SIZE }} resizeMode="contain" fadeDuration={0} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  panda: { position: 'absolute', top: -SIZE + 14, right: 18, width: SIZE, height: SIZE, zIndex: 10, elevation: 10 },
});
