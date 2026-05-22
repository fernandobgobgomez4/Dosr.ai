// More wheel — radial tool launcher rendered as a full-screen overlay.
//
// Shape: a tight RING of compact circular icon buttons around a small centre
// button — a radial dial, not a pie chart.
//
// Interaction:
//   1. Single tap on the More tab → ring opens instantly (snappy, no slow
//      fan; icons appear already in position).
//   2. Drag a finger across the ring → the nearest button highlights.
//   3. Lift on a button → navigate. Lift off the ring → dismiss.
//   Tapping a button directly also works (the gesture resolves tap and drag
//   identically — nearest-button-under-final-touch wins).
//
// Standing rules: solid fills, no glow shadows, Geist fonts, Reanimated.
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../lib/ThemeContext';
import { fonts } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { Icon, type IconName } from './Icon';

export type WheelItem = { route: string; l: string; sub: string; c: string; ic: IconName };

// 8 tools, ported verbatim from the web (App.jsx:18194). AI Coach is reached
// via the corner mascot, not here.
export const WHEEL_ITEMS: WheelItem[] = [
  { route: 'calc', l: 'Calc', sub: 'Recon, blend, convert, cost', c: '#10b981', ic: 'calc' },
  { route: 'history', l: 'History', sub: 'Doses + calendar heatmap', c: '#f59e0b', ic: 'check' },
  { route: 'sites', l: 'Sites', sub: 'Body map, rotation, lipo warnings', c: '#a855f7', ic: 'body' },
  { route: 'safety', l: 'Safety', sub: 'Symptoms + stack interactions', c: '#fb7185', ic: 'warn' },
  { route: 'progress', l: 'Progress', sub: 'Body comp, weight, lifts', c: '#84cc16', ic: 'trend' },
  { route: 'labs', l: 'Labs', sub: 'Bloodwork + lab tracking', c: '#ef4444', ic: 'droplet' },
  { route: 'food', l: 'Food', sub: 'Macros, hydration, food log', c: '#f97316', ic: 'flame' },
  { route: 'settings', l: 'Settings', sub: 'Units, accent, layout', c: '#a78bfa', ic: 'face' },
];

// ── Ring geometry ─────────────────────────────────────────────────────────────
const N = WHEEL_ITEMS.length;
const RING_R = 72; // radius of the ring (centre → button centre) — tight
const BTN = 46; // circular button diameter
const CENTER_BTN = 42; // centre button diameter
const HIT_SLOP = 14; // extra px around a button counted as a hit

// Each button's unit vector around the circle, top-start, clockwise.
const BUTTONS = WHEEL_ITEMS.map((it, i) => {
  const theta = -Math.PI / 2 + i * ((Math.PI * 2) / N);
  return { item: it, cos: Math.cos(theta), sin: Math.sin(theta) };
});

const TAB_BAR_VISIBLE = 58;
const RING_GAP_TO_BAR = 18;

export type WheelLayout = { cx: number; cy: number };

// Ring centre: horizontally on the More button (screen centre), floating just
// above the tab bar so the whole ring fits on screen.
export function computeWheelLayout(
  width: number,
  height: number,
  bottomInset: number,
): WheelLayout {
  const cx = width / 2;
  const ringBottom = height - (TAB_BAR_VISIBLE + bottomInset + RING_GAP_TO_BAR);
  const cy = ringBottom - (RING_R + BTN / 2);
  return { cx, cy };
}

// Nearest button to an absolute (screen-space) point, or -1 if none within
// hit distance.
export function buttonAt(absX: number, absY: number, layout: WheelLayout): number {
  let best = -1;
  let bestDist = Infinity;
  for (let i = 0; i < N; i++) {
    const bx = layout.cx + RING_R * BUTTONS[i].cos;
    const by = layout.cy + RING_R * BUTTONS[i].sin;
    const d = Math.hypot(absX - bx, absY - by);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return bestDist <= BTN / 2 + HIT_SLOP ? best : -1;
}

// ── Context ──────────────────────────────────────────────────────────────────
type MoreWheelValue = {
  active: boolean;
  hot: number;
  open: () => void;
  setHot: (n: number) => void;
  close: () => void;
};
const MoreWheelContext = createContext<MoreWheelValue | null>(null);

export function useMoreWheel(): MoreWheelValue {
  const ctx = useContext(MoreWheelContext);
  if (!ctx) throw new Error('useMoreWheel must be used within <MoreWheelProvider>');
  return ctx;
}

export function MoreWheelProvider({ children }: { children: React.ReactNode }) {
  const [active, setActive] = useState(false);
  const [hot, setHotState] = useState(-1);

  const open = useCallback(() => {
    setHotState(-1);
    setActive(true);
  }, []);
  const close = useCallback(() => {
    setActive(false);
    setHotState(-1);
  }, []);
  const setHot = useCallback((n: number) => setHotState(n), []);

  const value = useMemo<MoreWheelValue>(
    () => ({ active, hot, open, setHot, close }),
    [active, hot, open, setHot, close],
  );
  return <MoreWheelContext.Provider value={value}>{children}</MoreWheelContext.Provider>;
}

// ── Overlay ──────────────────────────────────────────────────────────────────
export function MoreWheelOverlay() {
  const { colors } = useTheme();
  const { active, hot, setHot, close } = useMoreWheel();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [mounted, setMounted] = useState(false);
  const openness = useSharedValue(0);
  const lastHotRef = useRef(-1);

  useEffect(() => {
    if (active) {
      setMounted(true);
      lastHotRef.current = -1;
      // Snappy — fast ease-out, no spring overshoot. Icons are already in
      // position; only the group opacity + a subtle scale animate.
      openness.value = withTiming(1, { duration: 130, easing: Easing.out(Easing.quad) });
    } else if (mounted) {
      openness.value = withTiming(
        0,
        { duration: 95, easing: Easing.in(Easing.quad) },
        (finished) => {
          if (finished) runOnJS(setMounted)(false);
        },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const layout = useMemo(
    () => computeWheelLayout(width, height, insets.bottom),
    [width, height, insets.bottom],
  );

  // Group scales subtly from the ring centre (the container origin sits at
  // cx,cy and buttons are positioned by offset, so scale radiates outward).
  const groupStyle = useAnimatedStyle(() => ({
    opacity: openness.value,
    transform: [{ scale: 0.9 + 0.1 * openness.value }],
  }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: openness.value }));

  // ── Pick gesture ──────────────────────────────────────────────────────────
  const onTrack = useCallback(
    (x: number, y: number) => {
      const b = buttonAt(x, y, layout);
      if (b !== lastHotRef.current) {
        lastHotRef.current = b;
        if (b >= 0) haptic('tick');
        setHot(b);
      }
    },
    [layout, setHot],
  );
  const onPick = useCallback(
    (x: number, y: number) => {
      const b = buttonAt(x, y, layout);
      close();
      if (b >= 0) {
        haptic('medium');
        router.push(`/more/${WHEEL_ITEMS[b].route}` as never);
      } else {
        haptic('soft');
      }
    },
    [layout, close, router],
  );
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(0)
        .onStart((e) => {
          'worklet';
          runOnJS(onTrack)(e.absoluteX, e.absoluteY);
        })
        .onUpdate((e) => {
          'worklet';
          runOnJS(onTrack)(e.absoluteX, e.absoluteY);
        })
        .onEnd((e) => {
          'worklet';
          runOnJS(onPick)(e.absoluteX, e.absoluteY);
        }),
    [onTrack, onPick],
  );

  if (!mounted) return null;

  const hotItem = hot >= 0 ? WHEEL_ITEMS[hot] : null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={active ? 'auto' : 'none'}>
      {/* Backdrop */}
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.84)' }, backdropStyle]}
        pointerEvents="none"
      />

      {/* Hot-tool label, screen-top */}
      {hotItem && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: insets.top + 56,
            left: 0,
            right: 0,
            alignItems: 'center',
            paddingHorizontal: 30,
          }}
        >
          <Text
            style={{
              fontSize: 22,
              fontWeight: '800',
              color: hotItem.c,
              fontFamily: fonts.bold,
              letterSpacing: -0.55,
            }}
          >
            {hotItem.l}
          </Text>
          <Text
            style={{
              fontSize: 11.5,
              color: colors.mutedHi,
              fontFamily: fonts.regular,
              marginTop: 4,
              fontWeight: '500',
              textAlign: 'center',
            }}
          >
            {hotItem.sub}
          </Text>
        </View>
      )}

      {/* Ring group — origin at (cx, cy); buttons positioned by offset so the
          group scale radiates from the centre. */}
      <Animated.View
        pointerEvents="none"
        style={[{ position: 'absolute', left: layout.cx, top: layout.cy }, groupStyle]}
      >
        {/* Centre button (visual anchor / cancel zone) */}
        <View
          style={{
            position: 'absolute',
            left: -CENTER_BTN / 2,
            top: -CENTER_BTN / 2,
            width: CENTER_BTN,
            height: CENTER_BTN,
            borderRadius: CENTER_BTN / 2,
            backgroundColor: colors.surface,
            borderWidth: 1.5,
            borderColor: colors.em,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: 0.92,
          }}
        >
          <Icon name="x" size={16} color={colors.em} strokeWidth={2.4} />
        </View>

        {/* Tool buttons */}
        {BUTTONS.map((b, i) => {
          const isHot = hot === i;
          const bx = RING_R * b.cos;
          const by = RING_R * b.sin;
          const scale = isHot ? 1.16 : 1;
          const size = BTN * scale;
          return (
            <View
              key={b.item.route}
              style={{
                position: 'absolute',
                left: bx - size / 2,
                top: by - size / 2,
                width: size,
                height: size,
                borderRadius: size / 2,
                backgroundColor: isHot ? b.item.c : '#13131a',
                borderWidth: isHot ? 0 : 1.5,
                borderColor: `${b.item.c}99`,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon
                name={b.item.ic}
                size={isHot ? 24 : 21}
                color={isHot ? '#0a0a0e' : b.item.c}
                strokeWidth={isHot ? 2.4 : 1.9}
                filled={isHot}
              />
            </View>
          );
        })}
      </Animated.View>

      {/* Bottom prompt when nothing is highlighted */}
      {!hotItem && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            bottom: insets.bottom + TAB_BAR_VISIBLE + 14,
            left: 0,
            right: 0,
            alignItems: 'center',
          }}
        >
          <Text
            style={{
              fontSize: 10,
              color: colors.mutedHi,
              fontWeight: '700',
              fontFamily: fonts.mono,
              letterSpacing: 1.2,
              textTransform: 'uppercase',
            }}
          >
            Drag to a tool · release to open
          </Text>
        </View>
      )}

      {/* Fullscreen gesture catcher — drives highlight + pick + dismiss. */}
      <GestureDetector gesture={pan}>
        <View style={StyleSheet.absoluteFill} />
      </GestureDetector>
    </View>
  );
}
