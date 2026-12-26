// Custom bottom tab bar — five slots: Home · Learn · More · Library · Progress
// (Progress took Profile's slot 11-05; Profile is in the wheel's Settings wedge).
// All five tabs are flush. The More button is visually identical to the outer
// four (no circle, no raise, same muted face icon).
//
// The radial wheel is driven entirely from the More button as ONE gesture:
// touching it opens the wheel (onPressIn, no tap), the user drags straight from
// the button to a wedge, and wherever they release is where it navigates.
// A plain tap (no real drag) leaves it open (C170): a tap on a wedge then opens
// that tool, a tap anywhere else closes it (More included: while open, the
// overlay's scrim in MoreWheel.tsx sits above the bar and takes those taps).
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Text, useWindowDimensions, View, type AccessibilityActionEvent } from 'react-native';
import { Pressable } from './Pressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, usePathname } from 'expo-router';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { quadAsk } from './home/quadAsk';
import { useTheme } from '../lib/ThemeContext';
import { haptic } from '../lib/haptics';
import { SPACE, fonts } from '../lib/theme';
import { Icon, type IconName } from './Icon';
import {
  computeWheelLayout,
  DRAG_THRESHOLD,
  sectorAt,
  useMoreWheel,
  useWheelGo,
  WHEEL_ITEMS,
  type WheelLayout,
} from './MoreWheel';
import { LEARN_TAB, SOCIAL_ENABLED, SOCIAL_PLACEHOLDER } from '../lib/featureFlags';
import { goTab } from '../lib/navigation';
import { emitTourEvent, isTourEventsActive } from '../lib/tourEvents';
import { getTourFlags } from '../lib/tourFlags';
import { registerTourRemeasureHandler, registerTourTarget } from '../lib/tourTargets';

export const TAB_BAR_VISUAL_HEIGHT = 58;

// What the second slot is, given the flags. Null = the slot is dropped and the
// bar renders four tabs. Precedence matches the early-returns in
// app/(tabs)/social.tsx, so the label can never describe a different screen
// than the one the route renders.
const SLOT_2: { label: string; icon: IconName } | null =
  SOCIAL_ENABLED || SOCIAL_PLACEHOLDER
    ? { label: 'Social', icon: 'users' }
    : LEARN_TAB
      ? { label: 'Learn', icon: 'cap' }
      : null;

// The bar's slot order, derived from the same SLOT_2 expression the render
// uses — NOT hardcoded to 5 (defect 1). The tutorial positions its halo with:
//   x = (TAB_SLOTS.indexOf(key) + 0.5) * (width / TAB_SLOT_COUNT)
// indexOf === -1 means the slot doesn't exist under current flags (e.g.
// 'social' on the 4-slot bar) and the step should degrade.
// Must mirror the render order in the JSX below. The second slot keeps the
// key 'social' even when the flags label it Learn — it's the same slot/route.
export type TabSlotKey = 'home' | 'social' | 'more' | 'lib' | 'prof';
export const TAB_SLOTS: readonly TabSlotKey[] = SLOT_2
  ? ['home', 'social', 'more', 'lib', 'prof']
  : ['home', 'more', 'lib', 'prof'];
export const TAB_SLOT_COUNT = TAB_SLOTS.length;

// Routes that suppress the bar — startup / auth flow (mirrors MascotCorner).
const HIDDEN_ROUTES = ['/disclaimer', '/onboarding', '/sign-in', '/sign-up', '/verify-email', '/auth-callback', '/forgot-password', '/reset-password'];

export function TabBar() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const router = useRouter();
  const pathname = usePathname();
  const wheel = useMoreWheel();
  const go = useWheelGo();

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
          : pathname === '/progress'
            ? 'progress'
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
  // True from the moment the finger lands until the wheel has been reset. It is
  // what makes endWheel idempotent: the reset is fired from several termination
  // paths, and only the first one that arrives does any work.
  const gestureLiveRef = useRef(false);

  const sectorFor = useCallback(
    (x: number, y: number) => {
      const start = startRef.current;
      const moved = start ? Math.hypot(x - start.x, y - start.y) : 0;
      return moved < DRAG_THRESHOLD ? -1 : sectorAt(x, y, layout);
    },
    [layout],
  );

  // Tour targets (steps 2/3/5 + 12): measured slot rects, never computed
  // offsets — v1's computed tab positions are one of its confirmed bugs.
  const moreSlotRef = useRef<View>(null);
  const learnSlotRef = useRef<View>(null);
  const measureTabTargets = useCallback(() => {
    moreSlotRef.current?.measureInWindow((x, y, w, h) =>
      registerTourTarget('tab:more', { x, y, width: w, height: h }),
    );
    learnSlotRef.current?.measureInWindow((x, y, w, h) =>
      registerTourTarget('tab:learn', { x, y, width: w, height: h }),
    );
  }, []);
  useEffect(() => {
    registerTourRemeasureHandler('tab', measureTabTargets);
    return () => {
      registerTourRemeasureHandler('tab', null);
      registerTourTarget('tab:more', null);
      registerTourTarget('tab:learn', null);
    };
  }, [measureTabTargets]);

  const beginWheel = useCallback(
    (x: number, y: number) => {
      startRef.current = { x, y };
      lastHotRef.current = -1;
      gestureLiveRef.current = true;
      haptic('light');
      wheel.open();
      // Tour steps 3 + 5 fade the scrim out while the wheel is the focus.
      emitTourEvent('wheel:opened');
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

  // The one and only reset. Every termination path funnels here — a clean
  // release, a failed or cancelled gesture, and a plain tap that never dragged.
  // A drag or cancel closes; a plain tap leaves the wheel open (C170), and the
  // overlay's full-screen scrim then takes every tap (a wedge opens it, anything
  // else, More included, closes), so it can't be left stuck open. Safe to call
  // more than once per gesture: after the first call it does nothing.
  const endWheel = useCallback(
    (x: number, y: number) => {
      const wasLive = gestureLiveRef.current;
      // Only the first termination path does anything: a second one must not close a wheel a tap just left
      // open (C170). Every gesture starts live (beginWheel), so a non-live call has nothing to reset.
      if (!wasLive) return;
      const s = sectorFor(x, y);
      const start = startRef.current;
      const tapped = wasLive && !!start && Math.hypot(x - start.x, y - start.y) < DRAG_THRESHOLD;
      startRef.current = null;
      lastHotRef.current = -1;
      gestureLiveRef.current = false;
      // C170 (12-20): a plain tap on More opens the wheel and leaves it open, so the tools are seen and
      // tapped (it used to open and close at once). A second tap closes it; a drag still picks on release.
      // The tour keeps tap = close (its steps teach hold-drag-release).
      if (tapped && !isTourEventsActive()) {
        wheel.setHot(-1);
        return;
      }
      wheel.close();
      if (wasLive) emitTourEvent('wheel:closed');
      if (s >= 0) {
        haptic('medium');
        // Step 2 teaches the wheel without using it: a wedge release counts
        // as the tap gate and must NOT navigate (the navigation lesson is
        // steps 3 + 5). Synchronous flag read — no re-render dependency.
        if (getTourFlags().suppressWheelNav) {
          emitTourEvent('target:tapped', { id: 'tab:more' });
          return;
        }
        const route = WHEEL_ITEMS[s].route;
        go(s); // push from a tab, replace from a tool (useWheelGo)
        // Gated tour steps advance on this. The bus hard-no-ops while the
        // tour is inactive, so this is zero-cost for normal users.
        emitTourEvent('wheel:released', { route });
      } else if (wasLive) {
        haptic('soft');
        // A plain tap — or open-and-release on no wedge — on the More
        // button: step 2's tap gate. No-op while the tour is inactive.
        emitTourEvent('target:tapped', { id: 'tab:more' });
      }
    },
    [sectorFor, wheel, go],
  );

  // The three handlers above are rebuilt whenever the wheel's state changes
  // (they close over `wheel`). Feeding those straight to Gesture.Pan() handed
  // GestureDetector a brand-new config on the very first frame of the touch and
  // again on every wedge change, forcing RNGH to swap its UI-thread callbacks
  // mid-gesture. Route them through a ref instead so the Gesture object below
  // is built exactly once and is never churned while a finger is down.
  // Screen readers (C9 #6). VoiceOver / TalkBack can't hold-drag-release, so the More button
  // carries the wheel as accessibility actions: double-tap opens Settings (profile, sign out,
  // delete account) and swipe up / down lists every other wedge. Sighted taps are unchanged.
  const moreA11yActions = useMemo(
    () => [{ name: 'activate', label: 'Open Settings' }, ...WHEEL_ITEMS.map((it) => ({ name: it.route, label: it.l }))],
    [],
  );
  const onMoreA11yAction = useCallback(
    (e: AccessibilityActionEvent) => {
      const route = e.nativeEvent.actionName === 'activate' ? 'settings' : e.nativeEvent.actionName;
      if (!WHEEL_ITEMS.some((it) => it.route === route)) return;
      const target = `/more/${route}`;
      if (pathname === target) return;
      if (pathname.startsWith('/more/')) router.replace(target as never);
      else router.push(target as never);
    },
    [router, pathname],
  );

  const handlersRef = useRef({ beginWheel, trackWheel, endWheel });
  handlersRef.current = { beginWheel, trackWheel, endWheel };

  const onWheelBegin = useCallback((x: number, y: number) => {
    handlersRef.current.beginWheel(x, y);
  }, []);
  const onWheelTrack = useCallback((x: number, y: number) => {
    handlersRef.current.trackWheel(x, y);
  }, []);
  const onWheelEnd = useCallback((x: number, y: number) => {
    handlersRef.current.endWheel(x, y);
  }, []);

  // minDistance(0) so it activates the instant the finger touches the button.
  //
  // The reset is wired to onFinalize rather than onEnd, because RNGH skips
  // onEnd when a gesture fails or is cancelled — which is exactly what a tap
  // that never drags does. onTouchesUp/onTouchesCancelled are wired to the same
  // handler as a second, independent delivery path: those arrive as touch
  // events while onFinalize arrives as a state-change event, so losing one
  // still resets the wheel. endWheel is idempotent (it no-ops once its live
  // flag is cleared), so whichever lands first wins and the other does nothing.
  const morePan = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(0)
        .onBegin((e) => {
          'worklet';
          runOnJS(onWheelBegin)(e.absoluteX, e.absoluteY);
        })
        .onUpdate((e) => {
          'worklet';
          runOnJS(onWheelTrack)(e.absoluteX, e.absoluteY);
        })
        .onTouchesUp((e) => {
          'worklet';
          const t = e.changedTouches[0];
          if (t) runOnJS(onWheelEnd)(t.absoluteX, t.absoluteY);
        })
        .onTouchesCancelled((e) => {
          'worklet';
          const t = e.changedTouches[0];
          if (t) runOnJS(onWheelEnd)(t.absoluteX, t.absoluteY);
        })
        .onFinalize((e) => {
          'worklet';
          runOnJS(onWheelEnd)(e.absoluteX, e.absoluteY);
        }),
    [onWheelBegin, onWheelTrack, onWheelEnd],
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
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-start', gap: SPACE.xs, paddingTop: SPACE.sm }}
    >
      <Icon name={icon} size={23} color={active ? colors.em : colors.muted} filled={active} />
      <Text
        style={{
          fontSize: 10.5, // own geometry: tab label, fixed bar
          fontWeight: active ? '700' : '600',
          fontFamily: active ? fonts.bold : fonts.semibold,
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
        accessibilityRole="tablist"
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
            if (activeName === 'index' && quadAsk()) return; // Home closes the open card
            if (activeName !== 'index') goTab('/');
          },
          activeName === 'index',
        )}
        {SLOT_2 && (
          <View
            ref={learnSlotRef}
            collapsable={false}
            onLayout={measureTabTargets}
            style={{ flex: 1 }}
          >
            {tabButton(
              'social',
              SLOT_2.label,
              SLOT_2.icon,
              () => {
                haptic('light');
                // Step 12's tap gate — during the tour the tap advances the
                // step and must not navigate away from the step's route.
                if (isTourEventsActive()) {
                  emitTourEvent('target:tapped', { id: 'tab:learn' });
                  return;
                }
                if (activeName !== 'social') goTab('/social');
              },
              activeName === 'social',
            )}
          </View>
        )}
        {/* More — the signature button: a glowing green circular mascot icon,
            slightly larger than the flush tabs. Touch opens the wheel straight
            into drag mode; release picks or closes. */}
        {/* Measuring wrapper sits OUTSIDE the GestureDetector: RNGH manages
            its child's ref, so a ref on that child never attaches (silent
            measure failure — caught by the stage-4 walkthrough). */}
        <View
          ref={moreSlotRef}
          collapsable={false}
          onLayout={measureTabTargets}
          style={{ flex: 1 }}
        >
        <GestureDetector gesture={morePan}>
          <View
            accessible
            accessibilityRole="button"
            accessibilityLabel="Dial"
            accessibilityHint="Opens You. Swipe up or down for the other tools."
            accessibilityActions={moreA11yActions}
            onAccessibilityAction={onMoreA11yAction}
            style={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'flex-start',
              gap: SPACE.xs,
              paddingTop: 0,
            }}
          >
            {/* Sits a little proud of the bar, so "Dial" lines up with the other four labels. */}
            <View style={{ width: 38, height: 38, marginTop: -7 /* own geometry: the dial's lift over the bar */, alignItems: 'center', justifyContent: 'center' }}>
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
                fontSize: 10.5, // own geometry: tab label, fixed bar
                fontWeight: '800',
                fontFamily: fonts.extrabold,
                color: colors.em,
                letterSpacing: -0.05,
              }}
            >
              Dial
            </Text>
          </View>
        </GestureDetector>
        </View>
        {tabButton(
          'library',
          'Library',
          'lib',
          () => {
            haptic('light');
            if (activeName !== 'library') goTab('/library');
          },
          activeName === 'library',
        )}
        {/* Progress took Profile's slot (11-05); Profile is in the wheel's Settings wedge. */}
        {tabButton(
          'progress',
          'Progress',
          'trend',
          () => {
            haptic('light');
            if (activeName !== 'progress') goTab('/progress');
          },
          activeName === 'progress',
        )}
      </View>
    </View>
  );
}
