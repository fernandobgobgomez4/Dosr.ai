// Bottom tab navigator — five slots (Home · Social · More · Library · Profile)
// rendered by a custom TabBar. The centre "More" button is a non-navigating
// raised action that pops the radial tool wheel; see components/TabBar.tsx.
//
// MascotCorner is mounted here (and again in more/_layout) rather than at the
// root because react-native-screens' native Stack screens otherwise paint over
// a root-level overlay. Mounting inside each route group keeps it composited
// above the active screen.
import React from 'react';
import { View } from 'react-native';
import { Tabs } from 'expo-router';
import { TabBar } from '../../components/TabBar';
import { MascotCorner } from '../../components/Mascot';

export default function TabsLayout() {
  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          // Horizontal shift based on tab order — Home (0) → Social (1)
          // enters from the right, Social → Home enters from the left, etc.
          animation: 'shift',
        }}
        tabBar={(props) => <TabBar {...props} />}
      >
        <Tabs.Screen name="index" options={{ title: 'Home' }} />
        <Tabs.Screen name="social" options={{ title: 'Social' }} />
        <Tabs.Screen name="library" options={{ title: 'Library' }} />
        <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
      </Tabs>
      <MascotCorner />
    </View>
  );
}
