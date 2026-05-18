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
      <Stack.Screen name="calc" options={{ title: 'Calculators' }} />
      <Stack.Screen name="stacks" options={{ title: 'Stacks' }} />
      <Stack.Screen name="cycle" options={{ title: 'Cycle Tracker' }} />
      <Stack.Screen name="history" options={{ title: 'Dose History' }} />
      <Stack.Screen name="sites" options={{ title: 'Injection Sites' }} />
      <Stack.Screen name="safety" options={{ title: 'Safety & Symptoms' }} />
      <Stack.Screen name="progress" options={{ title: 'Progress' }} />
      <Stack.Screen name="labs" options={{ title: 'Bloodwork' }} />
      <Stack.Screen name="food" options={{ title: 'Nutrition' }} />
      <Stack.Screen name="assistant" options={{ title: 'AI Coach' }} />
      <Stack.Screen name="settings" options={{ headerShown: false }} />
    </Stack>
  );
}
