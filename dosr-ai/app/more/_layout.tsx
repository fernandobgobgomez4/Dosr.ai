// "More" route group — a themed stack hosting every tool screen that the
// web build reached through the radial More menu.
//
// MascotCorner is mounted here (sibling to the Stack) so it composites above
// pushed Stack screens; mounting at root caused react-native-screens to paint
// the active screen over it.
import React from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';
import { MascotCorner } from '../../components/Mascot';

export default function MoreLayout() {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <Stack
        // animation left at the platform default. An explicit
        // animation:'slide_from_right' is part of the same SDK 54 / RN 0.81
        // react-native-screens regression that froze tab screens
        // (expo/expo #39587), so we let native-stack use its tested default
        // transition instead.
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
      <MascotCorner />
    </View>
  );
}
