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
import { consumeTransitionDir } from '../../lib/transition';
import { MOTION } from '../../lib/motion';
import { fonts } from '../../lib/theme';

// How far the incoming screen travels (px) — a hint of direction, not a
// fling. Was 46 px over 320 ms from fully transparent, which read as a
// sideways swoop; 20 px over the nav duration from half-visible keeps the
// wheel's direction but settles like a normal screen change (10-11).
const TRAVEL = 20;
const START_OPACITY = 0.5;

export default function MoreLayout() {
  const { colors } = useTheme();
  const pathname = usePathname();

  // Offset (px) and opacity are driven directly — not derived from a progress
  // + direction pair — so interrupting a slide mid-flight (rapid tool→tool
  // hops) just glides to rest from the current position instead of snapping to
  // a fresh full-TRAVEL offset (the "lurch" / double-swipe artifact).
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const o = useSharedValue(1);
  const prevPath = useRef('');

  // Arm the slide the moment the active /more route changes — during render,
  // before paint, so the screen never flashes at rest then snaps to the offset.
  // Consumes the direction set by the MoreWheel (falls back to DEFAULT_DIR for
  // non-wheel entries — mascot tap, tutorial, back-navigation).
  if (pathname !== prevPath.current) {
    prevPath.current = pathname;
    const d = consumeTransitionDir();
    const settled = o.value >= 1 && x.value === 0 && y.value === 0;
    if (settled) {
      // Start offset opposite the travel direction, settle to rest, so the
      // motion vector points the way the wedge pointed.
      x.value = -d.dx * TRAVEL;
      y.value = -d.dy * TRAVEL;
    }
    const cfg = { duration: MOTION.duration.nav, easing: Easing.out(Easing.cubic) };
    x.value = withTiming(0, cfg);
    y.value = withTiming(0, cfg);
    o.value = settled ? START_OPACITY : Math.min(o.value, START_OPACITY);
    o.value = withTiming(1, cfg);
  }

  const slideStyle = useAnimatedStyle(() => ({
    opacity: o.value,
    transform: [{ translateX: x.value }, { translateY: y.value }],
  }));

  return (
    <View style={{ flex: 1 }}>
      <Animated.View style={[{ flex: 1 }, slideStyle]}>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.text,
            headerTitleStyle: { fontWeight: '800', fontFamily: fonts.extrabold },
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
          <Stack.Screen name="lifts" options={{ headerShown: false }} />
          <Stack.Screen name="lift" options={{ headerShown: false }} />
          <Stack.Screen name="lift-guide" options={{ headerShown: false }} />
          <Stack.Screen name="labs" options={{ headerShown: false }} />
          <Stack.Screen name="food" options={{ headerShown: false }} />
          <Stack.Screen name="water" options={{ headerShown: false }} />
          <Stack.Screen name="water-settings" options={{ headerShown: false }} />
          <Stack.Screen name="plate" options={{ headerShown: false }} />
          <Stack.Screen name="meals" options={{ headerShown: false }} />
          <Stack.Screen name="quick-log" options={{ headerShown: false }} />
          <Stack.Screen name="nutrition-goals" options={{ headerShown: false }} />
          <Stack.Screen name="nutrition-plan" options={{ headerShown: false }} />
          <Stack.Screen name="pantry" options={{ headerShown: false }} />
          <Stack.Screen name="recipes" options={{ headerShown: false }} />
          <Stack.Screen name="recipe" options={{ headerShown: false }} />
          <Stack.Screen name="grocery" options={{ headerShown: false }} />
          <Stack.Screen name="fill" options={{ headerShown: false }} />
          <Stack.Screen name="plan-week" options={{ headerShown: false }} />
          <Stack.Screen name="week" options={{ headerShown: false }} />
          <Stack.Screen name="nutrition-onboarding" options={{ headerShown: false }} />
          <Stack.Screen name="assistant" options={{ headerShown: false }} />
          <Stack.Screen name="settings" options={{ headerShown: false }} />
          {/* 11-05 wheel rework: You (Profile) and Lifts draw their own headers. */}
          <Stack.Screen name="profile" options={{ headerShown: false }} />
          <Stack.Screen name="training" options={{ headerShown: false }} />
          <Stack.Screen name="blade" options={{ headerShown: false }} />
          <Stack.Screen name="progress-timeline" options={{ headerShown: false }} />
          <Stack.Screen name="progress-photos" options={{ headerShown: false }} />
          <Stack.Screen name="progress-share" options={{ headerShown: false }} />
        </Stack>
      </Animated.View>
      <MascotCorner />
    </View>
  );
}
