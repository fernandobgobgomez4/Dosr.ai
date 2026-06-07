// Bottom tab navigator — five slots (Home · Social · More · Library · Profile)
// rendered by the custom root TabBar. The centre "More" button pops the radial
// tool wheel; see components/TabBar.tsx.
//
// Tab transitions: the native bottom-tabs `animation` is a confirmed SDK 54 /
// RN 0.81 freeze regression (expo/expo #39587, #39514) — turning it on brings
// back the "dead buttons after switching tabs" bug. So the transition is done
// in the JS layer (Reanimated, which doesn't touch the broken native path).
//
// We use a smooth FADE + subtle rise rather than a horizontal slide: tab screens
// stay mounted, so sliding the persistent viewport snapped sideways before
// settling (the "glitch back and forth"), and a left/right slide has no sensible
// direction when you can jump between any tabs (food→home shouldn't "swipe
// right"). A crossfade is smooth, glitch-free, and direction-agnostic.
//
// MascotCorner is a sibling of the animated wrapper so it stays put while the
// screen content fades.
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

// Which routes are tabs (so we only animate on real tab changes, not on
// navigations into /more).
const TAB_INDEX: Record<string, number> = {
  '/': 0,
  '/social': 1,
  '/library': 2,
  '/profile': 3,
};

export default function TabsLayout() {
  const pathname = usePathname();
  const p = useSharedValue(1);
  const prevIdx = useRef(0);

  useEffect(() => {
    const idx = TAB_INDEX[pathname];
    if (idx === undefined) return; // off-tab route (e.g. inside /more) — ignore
    if (idx === prevIdx.current) return; // same tab — no transition
    prevIdx.current = idx;
    p.value = 0;
    p.value = withTiming(1, {
      duration: MOTION.duration.base,
      easing: Easing.out(Easing.cubic),
    });
  }, [pathname, p]);

  // Fade in with a subtle upward settle — no sideways motion, so nothing can
  // snap or point the "wrong way".
  const fadeStyle = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: [{ translateY: (1 - p.value) * 8 }],
  }));

  return (
    <View style={{ flex: 1 }}>
      <Animated.View style={[{ flex: 1 }, fadeStyle]}>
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
