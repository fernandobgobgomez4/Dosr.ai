// "More" route group — a themed stack hosting every tool screen that the
// web build reached through the radial More menu.
//
// Entering a tool ARRIVES (E5, his pick C135). Native push animation stays off
// (animation:'none' — the SDK 54 / RN 0.81 react-native-screens freeze,
// expo/expo #39587). The JS slide that replaced it started the screen at 50%
// opacity, so the tabs underneath (and their corner panda) showed through for
// ~230 ms — the "glitchy" look. Now each screen's opaque background is there at
// once and only its content fades + rises in (components/ScreenArrival).
//
// The tabs group stays mounted under this one, so each layout only draws its
// corner panda while it is the focused group — one panda on screen, ever.
import React from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import { useTheme } from '../../lib/ThemeContext';
import { MascotCorner } from '../../components/Mascot';
import { ScreenArrival } from '../../components/ScreenArrival';
import { RouteErrorFallback } from '../../components/ErrorBoundary';
import { fonts } from '../../lib/theme';

export default function MoreLayout() {
  const { colors } = useTheme();
  const focused = useIsFocused();

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '800', fontFamily: fonts.extrabold },
          contentStyle: { backgroundColor: colors.bg },
          headerShadowVisible: false,
          animation: 'none',
          // Screens under the top one pause instead of re-rendering on every change (perf, 11-14).
          freezeOnBlur: true,
        }}
        screenLayout={({ children, navigation, route }) => (
          <ScreenArrival kind="stack" navigation={navigation} routeKey={route.key}>
            {children}
          </ScreenArrival>
        )}
      >
        <Stack.Screen name="calc" options={{ headerShown: false }} />
        <Stack.Screen name="stacks" options={{ headerShown: false }} />
        <Stack.Screen name="compound" options={{ headerShown: false }} />
        <Stack.Screen name="cycle" options={{ headerShown: false }} />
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
        {/* Profile only forwards to Settings (build 55); Lifts draws its own header. */}
        <Stack.Screen name="profile" options={{ headerShown: false }} />
        <Stack.Screen name="training" options={{ headerShown: false }} />
        <Stack.Screen name="blade" options={{ headerShown: false }} />
        <Stack.Screen name="progress-area" options={{ headerShown: false }} />
        <Stack.Screen name="progress-timeline" options={{ headerShown: false }} />
        <Stack.Screen name="progress-photos" options={{ headerShown: false }} />
        <Stack.Screen name="progress-share" options={{ headerShown: false }} />
      </Stack>
      {focused && <MascotCorner />}
    </View>
  );
}

// A crash in one screen here replaces this section only; the tab bar at the root stays (C9 #28).
export function ErrorBoundary(props: { error: Error; retry: () => Promise<void> }) {
  return <RouteErrorFallback {...props} />;
}
