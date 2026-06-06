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
import { MascotCorner } from '../../components/Mascot';

export default function TabsLayout() {
  return (
    <View style={{ flex: 1 }}>
      <Tabs
        // NOTE: animation:'shift' was removed. On Expo SDK 54 / RN 0.81 it's a
        // confirmed react-navigation/react-native-screens regression
        // (expo/expo #39587, #39514) that leaves tab screens frozen — controls
        // need a double-tap or stop responding after switching tabs or
        // returning from a sub-screen. Default (instant) tab switching is
        // bug-free; revisit directional transitions when upstream patches land.
        screenOptions={{
          headerShown: false,
        }}
        tabBar={() => null}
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
