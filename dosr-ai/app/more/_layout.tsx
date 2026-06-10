// "More" route group — a themed stack hosting every tool screen that the
// web build reached through the radial More menu.
//
// Directional transitions: native push animation is disabled (animation:'none')
// — both to do custom motion and to dodge the SDK 54 / RN 0.81
// react-native-screens animation freeze (expo/expo #39587). Instead the whole
// Stack viewport slides+fades in the direction the MoreWheel wedge pointed
// (settings = up, history = right, labs = left, …), driven by usePathname +
// the direction stashed in lib/transition. One animated wrapper covers every
// tool screen, so there's no per-screen wiring.
//
// MascotCorner is a sibling of the animated wrapper (not inside it) so the
// mascot stays put while the screen content slides.
import React, { useRef } from 'react';
import { View } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../../lib/ThemeContext';
import { MascotCorner } from '../../components/Mascot';
import { consumeTransitionDir, DEFAULT_DIR } from '../../lib/transition';
import { MOTION } from '../../lib/motion';

// How far the incoming screen travels (px) — a slide, not a fling.
const TRAVEL = 46;

export default function MoreLayout() {
  const { colors } = useTheme();
  const pathname = usePathname();

  // p: 0 → 1 progress of the current transition. dx/dy: travel direction
  // (shared values so the worklet reads them reactively).
  const p = useSharedValue(1);
  const dx = useSharedValue(DEFAULT_DIR.dx);
  const dy = useSharedValue(DEFAULT_DIR.dy);
  const prevPath = useRef('');

  // Arm the slide the moment the active /more route changes — during render,
  // before paint, so the screen never flashes at rest then snaps to the offset.
  // Consumes the direction set by the MoreWheel (falls back to DEFAULT_DIR for
  // non-wheel entries — mascot tap, tutorial, back-navigation).
  if (pathname !== prevPath.current) {
    prevPath.current = pathname;
    const d = consumeTransitionDir();
    dx.value = d.dx;
    dy.value = d.dy;
    // Same interrupt damping as the tab viewport: if the user hops tool→tool
    // before the last slide settles, restart from 45% so screens don't lurch a
    // full TRAVEL on every rapid hop.
    p.value = p.value < 1 ? 0.45 : 0;
    p.value = withTiming(1, {
      duration: MOTION.duration.base,
      easing: Easing.out(Easing.cubic),
    });
  }

  // Starts offset opposite the travel direction, moves +dir to rest, so the
  // motion vector points the way the wedge pointed.
  const slideStyle = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: [
      { translateX: -dx.value * TRAVEL * (1 - p.value) },
      { translateY: -dy.value * TRAVEL * (1 - p.value) },
    ],
  }));

  return (
    <View style={{ flex: 1 }}>
      <Animated.View style={[{ flex: 1 }, slideStyle]}>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.text,
            headerTitleStyle: { fontWeight: '800' },
            contentStyle: { backgroundColor: colors.bg },
            headerShadowVisible: false,
            animation: 'none',
          }}
        >
          <Stack.Screen name="calc" options={{ headerShown: false }} />
          <Stack.Screen name="stacks" options={{ headerShown: false }} />
          <Stack.Screen name="cycle" options={{ title: 'Cycle Tracker' }} />
          <Stack.Screen name="history" options={{ headerShown: false }} />
          <Stack.Screen name="sites" options={{ headerShown: false }} />
          <Stack.Screen name="safety" options={{ headerShown: false }} />
          <Stack.Screen name="progress" options={{ headerShown: false }} />
          <Stack.Screen name="labs" options={{ headerShown: false }} />
          <Stack.Screen name="food" options={{ headerShown: false }} />
          <Stack.Screen name="assistant" options={{ headerShown: false }} />
          <Stack.Screen name="settings" options={{ headerShown: false }} />
        </Stack>
      </Animated.View>
      <MascotCorner />
    </View>
  );
}
