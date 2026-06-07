// Bottom tab navigator — five slots (Home · Social · More · Library · Profile)
// rendered by the custom root TabBar. The centre "More" button pops the radial
// tool wheel; see components/TabBar.tsx.
//
// Directional tab transitions: the native bottom-tabs `animation` is a confirmed
// SDK 54 / RN 0.81 freeze regression (expo/expo #39587, #39514) — turning it on
// brings back the "dead buttons after switching tabs" bug. So instead the whole
// Tabs viewport slides+fades in the JS layer (Reanimated, which doesn't touch
// the broken native react-native-screens animation path): switching to a tab
// further right slides the new screen in from the right, further left from the
// left — based on tab order. One animated wrapper, no per-screen wiring.
//
// MascotCorner is a sibling of the animated wrapper so it stays put while the
// screen content slides.
import React, { useEffect, useRef } from 'react';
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

const TRAVEL = 46;
// Tab order → index, for deciding slide direction.
const TAB_INDEX: Record<string, number> = {
  '/': 0,
  '/social': 1,
  '/library': 2,
  '/profile': 3,
};

export default function TabsLayout() {
  const pathname = usePathname();
  const p = useSharedValue(1);
  // sign: -1 → new screen enters from the right (moving to a higher-index tab),
  // +1 → from the left. Shared value so the worklet reads it reactively.
  const sign = useSharedValue(0);
  const prevIdx = useRef(0);

  useEffect(() => {
    const idx = TAB_INDEX[pathname];
    if (idx === undefined) return; // off-tab route (e.g. inside /more) — ignore
    if (idx === prevIdx.current) return;
    sign.value = idx > prevIdx.current ? -1 : 1; // forward → from the right
    prevIdx.current = idx;
    p.value = 0;
    p.value = withTiming(1, {
      duration: MOTION.duration.base,
      easing: Easing.out(Easing.cubic),
    });
  }, [pathname, p, sign]);

  const slideStyle = useAnimatedStyle(() => ({
    opacity: p.value,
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
