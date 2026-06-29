// Custom bottom tab bar — five slots: Home · Social · More · Library · Profile.
// All five tabs are flush. The More button is visually identical to the outer
// four (no circle, no raise, same muted face icon).
//
// The radial wheel is driven entirely from the More button as ONE gesture:
// touching it opens the wheel (onPressIn, no tap), the user drags straight from
// the button to a wedge, and wherever they release is where it navigates —
// releasing on the button itself (no real drag) just closes. The visuals live
// in the overlay (MoreWheel.tsx), which is non-interactive.
import React, { useCallback, useMemo, useRef } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, usePathname } from 'expo-router';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { useTheme } from '../lib/ThemeContext';
import { haptic } from '../lib/haptics';
import { fonts } from '../lib/theme';
import { Icon, type IconName } from './Icon';
import {
  computeWheelLayout,
  DRAG_THRESHOLD,
  sectorAt,
  useMoreWheel,
  WHEEL_ITEMS,
  type WheelLayout,
} from './MoreWheel';
import { sectorDir, setTransitionDir } from '../lib/transition';
import { SOCIAL_ENABLED, SOCIAL_PLACEHOLDER } from '../lib/featureFlags';

export const TAB_BAR_VISUAL_HEIGHT = 58;

// Routes that suppress the bar — startup / auth flow (mirrors MascotCorner).
const HIDDEN_ROUTES = ['/disclaimer', '/onboarding', '/sign-in', '/sign-up'];

export function TabBar() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const router = useRouter();
  const pathname = usePathname();
  const wheel = useMoreWheel();

  // Map pathname → which bottom tab to highlight. Anything inside /more/* (or
  // any other off-tab route) leaves no tab highlighted; the More button is
  // always emphasized in green regardless.
  const activeName =
    pathname === '/'
      ? 'index'
      : pathname === '/social'
        ? 'social'
        : pathname === '/library'
          ? 'library'
          : pathname === '/profile'
            ? 'profile'
            : null;

  const layout = useMemo<WheelLayout>(
    () => computeWheelLayout(width, height, insets.bottom),
    [width, height, insets.bottom],
  );

  // Gesture bookkeeping. startRef = where the finger first landed; the wheel
  // only highlights a wedge once the finger has dragged past DRAG_THRESHOLD, so
  // a touch-and-release with no real movement resolves to "no sector" → close.
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const lastHotRef = useRef(-1);

  const sectorFor = useCallback(
    (x: number, y: number) => {
      const start = startRef.current;
      const moved = start ? Math.hypot(x - start.x, y - start.y) : 0;
      return moved < DRAG_THRESHOLD ? -1 : sectorAt(x, y, layout);
    },
    [layout],
  );

  const beginWheel = useCallback(
    (x: number, y: number) => {
      startRef.current = { x, y };
      lastHotRef.current = -1;
      haptic('light');
      wheel.open();
    },
    [wheel],
  );

  const trackWheel = useCallback(
    (x: number, y: number) => {
      const s = sectorFor(x, y);
      if (s !== lastHotRef.current) {
        lastHotRef.current = s;
        if (s >= 0) haptic('tick');
        wheel.setHot(s);
      }
    },
    [sectorFor, wheel],
  );

  const endWheel = useCallback(
    (x: number, y: number) => {
      const s = sectorFor(x, y);
      startRef.current = null;
      lastHotRef.current = -1;
      wheel.close();
      if (s >= 0) {
        haptic('medium');
        // The destination flies in from the direction of the wedge picked
        // (settings = up, history = right, labs = left, etc.).
        const d = sectorDir(s);
        setTransitionDir(d.dx, d.dy);
        router.push(`/more/${WHEEL_ITEMS[s].route}` as never);
      } else {
        haptic('soft');
      }
    },
    [sectorFor, wheel, router],
  );

  // minDistance(0) so it activates the instant the finger touches the button.
  const morePan = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(0)
        .onBegin((e) => {
          'worklet';
          runOnJS(beginWheel)(e.absoluteX, e.absoluteY);
        })
        .onUpdate((e) => {
          'worklet';
          runOnJS(trackWheel)(e.absoluteX, e.absoluteY);
        })
        .onFinalize((e) => {
          'worklet';
          runOnJS(endWheel)(e.absoluteX, e.absoluteY);
        }),
    [beginWheel, trackWheel, endWheel],
  );

  const tabButton = (
    name: string,
    label: string,
    icon: IconName,
    onPress: () => void,
    active: boolean,
  ) => (
    <Pressable
      key={name}
      onPress={onPress}
      style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-start', gap: 4, paddingTop: 8 }}
    >
      <Icon name={icon} size={23} color={active ? colors.em : colors.muted} filled={active} />
      <Text
        style={{
          fontSize: 10.5,
          fontWeight: active ? '700' : '600',
          fontFamily: fonts.bold,
          color: active ? colors.em : colors.muted,
          letterSpacing: -0.05,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );

  // Hide the bar during the startup / auth flow. Placed AFTER all hooks so
  // rules-of-hooks isn't violated when the pathname changes.
  if (HIDDEN_ROUTES.includes(pathname)) return null;

  return (
    <View style={{ height: TAB_BAR_VISUAL_HEIGHT + insets.bottom }}>
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          top: 0,
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: TAB_BAR_VISUAL_HEIGHT + insets.bottom,
          paddingBottom: insets.bottom,
          flexDirection: 'row',
          alignItems: 'flex-start',
        }}
      >
        {tabButton(
          'index',
          'Home',
          'home',
          () => {
            haptic('light');
            if (activeName !== 'index') router.replace('/');
          },
          activeName === 'index',
        )}
        {(SOCIAL_ENABLED || SOCIAL_PLACEHOLDER) && tabButton(
          'social',
          'Social',
          'users',
          () => {
            haptic('light');
            if (activeName !== 'social') router.replace('/social');
          },
          activeName === 'social',
        )}
        {/* More — the signature button: a glowing green circular mascot icon,
            slightly larger than the flush tabs. Touch opens the wheel straight
            into drag mode; release picks or closes. (Glow is the approved
            exception for this core interactive element.) */}
        <GestureDetector gesture={morePan}>
          <View
            style={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'flex-start',
              gap: 4,
              paddingTop: 2,
            }}
          >
            <View style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
              {/* green glow halo (brighter while the wheel is open) */}
              <View
                style={{
                  position: 'absolute',
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  backgroundColor: colors.em,
                  opacity: wheel.active ? 0.34 : 0.18,
                }}
              />
              {/* dark disc + green ring + mascot face */}
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 15,
                  backgroundColor: '#0c1410',
                  borderWidth: 1.5,
                  borderColor: colors.em,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="face" size={17} color={colors.em} filled />
              </View>
            </View>
            <Text
              style={{
                fontSize: 10.5,
                fontWeight: '800',
                fontFamily: fonts.bold,
                color: colors.em,
                letterSpacing: -0.05,
              }}
            >
              More
            </Text>
          </View>
        </GestureDetector>
        {tabButton(
          'library',
          'Library',
          'lib',
          () => {
            haptic('light');
            if (activeName !== 'library') router.replace('/library');
          },
          activeName === 'library',
        )}
        {tabButton(
          'profile',
          'Profile',
          'user',
          () => {
            haptic('light');
            if (activeName !== 'profile') router.replace('/profile');
          },
          activeName === 'profile',
        )}
      </View>
    </View>
  );
}
