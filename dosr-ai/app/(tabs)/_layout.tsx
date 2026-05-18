// Bottom tab navigator — the five-slot tab bar from the web build's TABS array
// (App.jsx.txt:18459). Tab icons reuse the ported custom icon set and switch to
// their filled variant when the tab is active.
import React from 'react';
import { Tabs } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';
import { haptic } from '../../lib/haptics';
import { Icon, type IconName } from '../../components/Icon';

// Route file name -> icon name.
const TAB_ICONS: Record<string, IconName> = {
  index: 'home',
  social: 'users',
  more: 'face',
  library: 'lib',
  profile: 'user',
};

export default function TabsLayout() {
  const { colors } = useTheme();
  return (
    <Tabs
      screenListeners={{ tabPress: () => haptic('light') }}
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.em,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 84,
          paddingTop: 8,
          paddingBottom: 24,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarIcon: ({ color, focused }) => (
          <Icon name={TAB_ICONS[route.name] ?? 'home'} size={23} color={color} filled={focused} />
        ),
      })}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="social" options={{ title: 'Social' }} />
      <Tabs.Screen name="more" options={{ title: 'More' }} />
      <Tabs.Screen name="library" options={{ title: 'Library' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
