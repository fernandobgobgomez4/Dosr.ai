// Bottom tab navigator — five slots (Home · Learn · More · Library · Profile)
// rendered by the custom root TabBar. The centre "More" button pops the radial
// tool wheel; see components/TabBar.tsx.
//
// Directional tab transitions, JS-layer (Reanimated) — native bottom-tabs
// `animation` is the SDK 54 freeze regression (expo/expo #39587), so we animate
// ourselves. CRUCIALLY this is PER-SCREEN, not a wrapper around the navigator:
// earlier versions slid the whole viewport, which dragged the OUTGOING screen
// sideways for the frames before the navigator swapped scenes — the "violent
// jerk to the side". Here the outgoing screen never moves (the navigator hides
// it instantly); only the INCOMING screen slides in from the tap direction,
// armed during its own render the moment it gains focus. No shared position
// state between screens → nothing to interrupt → spam-proof by construction.
import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { Tabs, usePathname } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { MascotCorner } from '../../components/Mascot';
import { LEARN_TAB, SOCIAL_ENABLED, SOCIAL_PLACEHOLDER } from '../../lib/featureFlags';
import { useTheme } from '../../lib/ThemeContext';
import { MOTION } from '../../lib/motion';
import { consumeTabDir, setTabDir } from '../../lib/transition';

// How far the incoming screen slides (px). Small + fast: the switch should
// feel INSTANT, with motion as flavor — not a fade-in that reads as loading.
const TRAVEL = 24;
const TAB_INDEX: Record<string, number> = {
  '/': 0,
  '/social': 1,
  '/library': 2,
  '/progress': 3,
};

// Wraps every tab screen (via the navigator's screenLayout). Runs the enter
// slide when THIS screen flips unfocused → focused, armed during render so
// the offset is applied before first paint of the newly-shown screen.
// The wrapper carries the app background — the navigator's scene container
// defaults to the nav-theme WHITE, which showed through during the fade as a
// white flash.
function TabScreenEnter({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const focused = useIsFocused();
  const prev = useRef(focused); // init to current so cold-start doesn't animate
  const pendingStart = useRef(false); // armed-this-focus, survives extra renders
  const rafId = useRef<number | null>(null);
  const x = useSharedValue(0);
  const o = useSharedValue(1);

  if (focused && !prev.current) {
    // Arm the START pose during render so the first painted frame is already
    // offset — but DON'T start the clock yet (heavy screens take a few frames
    // to commit and the timing would mostly elapse before paint). The effect
    // below kicks the motion off after the frame commits.
    const dir = consumeTabDir();
    x.value = dir * TRAVEL;
    o.value = 0.7;
    pendingStart.current = true;
  }
  prev.current = focused;

  // No dependency array ON PURPOSE: the arming render is often followed by
  // more renders before paint (navigation state settling, dev double-render).
  // An earlier version derived "just focused" per render and CANCELLED the
  // scheduled start in its cleanup — a second render killed the animation and
  // screens froze skewed at the armed offset. The ref flag fires exactly once
  // per focus, and the rAF is only cancelled on unmount.
  useEffect(() => {
    if (!pendingStart.current) return;
    pendingStart.current = false;
    rafId.current = requestAnimationFrame(() => {
      const cfg = { duration: MOTION.duration.fast, easing: Easing.out(Easing.cubic) };
      x.value = withTiming(0, cfg);
      o.value = withTiming(1, cfg);
    });
  });
  useEffect(
    () => () => {
      if (rafId.current != null) cancelAnimationFrame(rafId.current);
    },
    [],
  );

  const style = useAnimatedStyle(() => ({
    opacity: o.value,
    transform: [{ translateX: x.value }],
  }));
  return (
    <Animated.View style={[{ flex: 1, backgroundColor: colors.bg }, style]}>
      {children}
    </Animated.View>
  );
}

export default function TabsLayout() {
  const { colors } = useTheme();
  const pathname = usePathname();
  const prevIdx = useRef(0);
  const prevPath = useRef(pathname);
  // Opacity-only settle for returns from outside the tabs (e.g. backing out of
  // a /more tool — the root stack pops with animation:'none'). Opacity can't
  // "jerk"; tab-to-tab motion is handled per-screen above.
  const returnFade = useSharedValue(1);

  if (pathname !== prevPath.current) {
    const wasTab = TAB_INDEX[prevPath.current] !== undefined;
    prevPath.current = pathname;
    const idx = TAB_INDEX[pathname];
    if (idx !== undefined) {
      if (wasTab && idx !== prevIdx.current) {
        // Stash the direction for the screen about to gain focus (children
        // render after this layout, so it's always set in time).
        setTabDir(idx > prevIdx.current ? 1 : -1);
        prevIdx.current = idx;
      } else if (!wasTab) {
        prevIdx.current = idx;
        returnFade.value = 0.4;
        returnFade.value = withTiming(1, {
          duration: MOTION.duration.nav,
          easing: Easing.out(Easing.cubic),
        });
      }
    }
  }

  const fadeStyle = useAnimatedStyle(() => ({ opacity: returnFade.value }));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Animated.View style={[{ flex: 1 }, fadeStyle]}>
        <Tabs
          // Keep all four tab screens ATTACHED natively. The default detaches
          // inactive screens, so every revisit paid a full native re-attach +
          // layout of the whole tree — the blank beat + eaten animation frames
          // in the stutter recording. Four screens attached is cheap.
          detachInactiveScreens={false}
          // sceneStyle kills the nav-theme's WHITE scene container — the
          // source of the white flash between screens.
          screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}
          screenLayout={({ children }) => <TabScreenEnter>{children}</TabScreenEnter>}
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
      </Animated.View>
      {/* Visible during the tour too (defect 7) — step 11's gate is a tap on
          this corner. The tour overlay composites above it (root layout), and
          Mascot's per-instance gradient id keeps two mascots safe (defect 8). */}
      <MascotCorner />
    </View>
  );
}
