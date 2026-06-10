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
  // Offset (px) and opacity progress are SEPARATE values. Earlier versions
  // derived the offset from a 0→1 progress + a direction sign — interrupting a
  // slide mid-flight then snapped the viewport from (say) +14px to -26px in one
  // frame, which is exactly the "hits the edge / swipes twice" stutter when
  // tab-hopping fast. Driving the offset in px means an interrupted slide just
  // glides to rest from wherever it currently is — no discontinuity, ever.
  const x = useSharedValue(0);
  const o = useSharedValue(1);
  const prevIdx = useRef(0);
  const prevPath = useRef(pathname);

  // Arm the slide the moment the active tab changes — in render, before paint.
  if (pathname !== prevPath.current) {
    const wasTab = TAB_INDEX[prevPath.current] !== undefined;
    prevPath.current = pathname;
    const idx = TAB_INDEX[pathname];
    if (idx !== undefined) {
      const settled = o.value >= 1 && x.value === 0;
      if (wasTab && idx !== prevIdx.current) {
        const sign = idx > prevIdx.current ? 1 : -1;
        prevIdx.current = idx;
        // Settled: full directional slide. Mid-flight (rapid hopping): keep the
        // current offset — the swapped-in screen continues the glide to rest,
        // masked by the fade, instead of teleporting to the opposite edge.
        if (settled) x.value = sign * TRAVEL;
        x.value = withTiming(0, {
          duration: MOTION.duration.nav,
          easing: Easing.out(Easing.cubic),
        });
        o.value = settled ? 0 : Math.min(o.value, 0.5);
        o.value = withTiming(1, {
          duration: MOTION.duration.nav,
          easing: Easing.out(Easing.cubic),
        });
      } else if (!wasTab) {
        // Returning from /more (or any non-tab route): no horizontal direction
        // is implied, and the root stack pops with animation:'none' — settle
        // with a quick fade so the screen doesn't just teleport in.
        prevIdx.current = idx;
        x.value = 0;
        o.value = 0.25;
        o.value = withTiming(1, {
          duration: MOTION.duration.nav,
          easing: Easing.out(Easing.cubic),
        });
      }
    }
  }

  // Slide from the offset to rest; opacity never fully drops, so even a dropped
  // frame on a heavy screen shows content rather than a blank flash.
  const slideStyle = useAnimatedStyle(() => ({
    opacity: 0.55 + 0.45 * o.value,
    transform: [{ translateX: x.value }],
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
