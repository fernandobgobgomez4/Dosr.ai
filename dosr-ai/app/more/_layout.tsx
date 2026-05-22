// "More" route group — a themed stack hosting every tool screen that the
// web build reached through the radial More menu.
import React from 'react';
import { Stack } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';

export default function MoreLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: '800' },
        contentStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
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
  );
}
