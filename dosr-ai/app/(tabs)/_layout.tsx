// Bottom tab navigator — five slots (Home · Social · More · Library · Profile)
// rendered by the custom root TabBar. The centre "More" button pops the radial
// tool wheel; see components/TabBar.tsx.
//
// Directional tab transitions, JS-layer (Reanimated) — native bottom-tabs
// `animation` is the SDK 54 freeze regression (expo/expo #39587), so we animate
// the viewport ourselves: a tab further right slides the new screen in from the
// right, further left from the left, with a gentle fade.
//
// Key smoothness trick: the slide is armed DURING RENDER (not in an effect) so
// the offset is applied before the new screen paints. Doing it in an effect let
// the screen paint at rest for one frame, then snap to the offset and slide back
// — that was the "glitch back and forth". MascotCorner is a sibling of the
// animated wrapper so it stays put while the content slides.
import React, { useRef } from 'react';
import { View } from 'react-native';
import { Tabs, usePathname } from 'expo-router';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { MascotCorner } from '../../components/Mascot';
import { MOTION } from '../../lib/motion';

const TRAVEL = 26;
const TAB_INDEX: Record<string, number> = {
  '/': 0,
  '/social': 1,
  '/library': 2,
  '/profile': 3,
};

export default function TabsLayout() {
  const pathname = usePathname();
  const p = useSharedValue(1);
  const sign = useSharedValue(0); // +1 → enter from right (forward), -1 → from left
  const prevIdx = useRef(0);
  const prevPath = useRef(pathname);

  // Arm the slide the moment the active tab changes — in render, before paint.
  if (pathname !== prevPath.current) {
    const wasTab = TAB_INDEX[prevPath.current] !== undefined;
    prevPath.current = pathname;
    const idx = TAB_INDEX[pathname];
    if (idx !== undefined) {
      if (wasTab && idx !== prevIdx.current) {
        sign.value = idx > prevIdx.current ? 1 : -1;
        prevIdx.current = idx;
        // Damp the restart when the previous slide is still in flight (rapid
        // tab hopping): starting from 45% progress keeps the offset small, so
        // fast back-and-forth reads as quick nudges instead of the viewport
        // seesawing a full TRAVEL left and right on every tap.
        p.value = p.value < 1 ? 0.45 : 0;
        p.value = withTiming(1, {
          duration: MOTION.duration.nav,
          easing: Easing.out(Easing.cubic),
        });
      } else if (!wasTab) {
        // Returning from /more (or any non-tab route): no horizontal direction
        // is implied, and the root stack pops with animation:'none' — settle
        // with a quick fade so the screen doesn't just teleport in.
        prevIdx.current = idx;
        sign.value = 0;
        p.value = 0.25;
        p.value = withTiming(1, {
          duration: MOTION.duration.nav,
          easing: Easing.out(Easing.cubic),
        });
      }
    }
  }

  // Slide from the offset to rest; opacity never fully drops, so even a dropped
  // frame on a heavy screen shows content rather than a blank flash.
  const slideStyle = useAnimatedStyle(() => ({
    opacity: 0.55 + 0.45 * p.value,
    transform: [{ translateX: sign.value * TRAVEL * (1 - p.value) }],
  }));

  return (
    <View style={{ flex: 1 }}>
      <Animated.View style={[{ flex: 1 }, slideStyle]}>
        <Tabs screenOptions={{ headerShown: false }} tabBar={() => null}>
          <Tabs.Screen name="index" options={{ title: 'Home' }} />
          <Tabs.Screen name="social" options={{ title: 'Social' }} />
          <Tabs.Screen name="library" options={{ title: 'Library' }} />
          <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
        </Tabs>
      </Animated.View>
      <MascotCorner />
    </View>
  );
}
