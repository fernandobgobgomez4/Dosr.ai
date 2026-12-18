// Bottom tab navigator — five slots (Home · Learn · More · Library · Profile)
// rendered by the custom root TabBar. The centre "More" button pops the radial
// tool wheel; see components/TabBar.tsx.
//
// Tab switches ARRIVE (E5, his pick C135): native bottom-tabs `animation` is still
// off (the SDK 54 freeze regression, expo/expo #39587). The old JS slide started
// each screen at 70% opacity, so the last one showed through ("glitchy"). Now the
// screen's opaque background is there at once and only its content fades + rises
// in on top (components/ScreenArrival), so nothing shows through. The background
// wrapper also stops the nav theme's white scene showing through.
import React from 'react';
import { View } from 'react-native';
import { Tabs } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import { MascotCorner } from '../../components/Mascot';
import { ScreenArrival } from '../../components/ScreenArrival';
import { RouteErrorFallback } from '../../components/ErrorBoundary';
import { LEARN_TAB, SOCIAL_ENABLED, SOCIAL_PLACEHOLDER } from '../../lib/featureFlags';
import { useTheme } from '../../lib/ThemeContext';
import { HealthSync } from '../../lib/health';

// The root routes that cover the tabs at once (app/_layout.tsx, animation 'none'): back from one, the tab arrives.
const INSTANT_COVERS = ['more'] as const;

// Wraps every tab screen (via the navigator's screenLayout) in the app
// background — the navigator's scene container defaults to the nav-theme WHITE.
function TabScreenBg({
  children,
  navigation,
  routeKey,
}: {
  children: React.ReactNode;
  navigation: React.ComponentProps<typeof ScreenArrival>['navigation'];
  routeKey: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenArrival kind="tab" navigation={navigation} routeKey={routeKey} instantCovers={INSTANT_COVERS}>
        {children}
      </ScreenArrival>
    </View>
  );
}

export default function TabsLayout() {
  const { colors } = useTheme();
  // The tabs stay mounted under a /more tool (root stack, animation 'none'),
  // so without this their corner panda rendered alongside the tool's own —
  // two pandas. Only the focused group draws one.
  const focused = useIsFocused();

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <HealthSync />
      <Tabs
        // Keep all four tab screens ATTACHED natively. The default detaches
        // inactive screens, so every revisit paid a full native re-attach +
        // layout of the whole tree — the blank beat + eaten animation frames
        // in the stutter recording. Four screens attached is cheap.
        detachInactiveScreens={false}
        // sceneStyle kills the nav-theme's WHITE scene container — the
        // source of the white flash between screens.
        // freezeOnBlur (perf, 11-14): attached is cheap, but re-rendering four hidden tabs on
        // every data change was not. Hidden tabs pause and catch up when shown.
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg }, freezeOnBlur: true }}
        screenLayout={({ children, navigation, route }) => (
          <TabScreenBg navigation={navigation} routeKey={route.key}>
            {children}
          </TabScreenBg>
        )}
        tabBar={() => null}
      >
        <Tabs.Screen name="index" options={{ title: 'Home' }} />
        {/* The `social` route file owns the second slot; with the social
            flags off it renders Learn (see app/(tabs)/social.tsx). Title +
            precedence mirror SLOT_2 in components/TabBar.tsx. */}
        <Tabs.Screen
          name="social"
          options={{
            title: SOCIAL_ENABLED || SOCIAL_PLACEHOLDER ? 'Social' : 'Learn',
            href: SOCIAL_ENABLED || SOCIAL_PLACEHOLDER || LEARN_TAB ? undefined : null,
          }}
        />
        <Tabs.Screen name="library" options={{ title: 'Library' }} />
        <Tabs.Screen name="progress" options={{ title: 'Progress' }} />
      </Tabs>
      {/* Visible during the tour too (defect 7) — step 11's gate is a tap on
          this corner. The tour overlay composites above it (root layout), and
          Mascot's per-instance gradient id keeps two mascots safe (defect 8). */}
      {focused && <MascotCorner />}
    </View>
  );
}

// A crash in one screen here replaces this section only; the tab bar at the root stays (C9 #28).
export function ErrorBoundary(props: { error: Error; retry: () => Promise<void> }) {
  return <RouteErrorFallback {...props} />;
}
