// More wheel — radial tool launcher rendered as a full-screen overlay.
//
// Shape: slim SVG annular wedges (a thin dial) that together form a complete
// circle around a centre hub, with small gaps between them.
//
// Interaction (the gesture itself lives on the More tab button — see
// TabBar.tsx — so the whole thing is ONE fluid motion):
//   1. Finger touches the More button → the wheel opens instantly (onPressIn,
//      no tap needed) and the user is already in drag mode.
//   2. Drag toward a wedge → that wedge highlights + glows under the finger.
//   3. Release on a wedge → navigate. Release on the hub / More button with no
//      real drag → close without navigating.
//
// Standing rules: solid/SVG-gradient fills, Geist fonts, Reanimated. GLOW is an
// approved exception for THIS component only (it's a core interactive element).
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../lib/ThemeContext';
import { fonts } from '../lib/theme';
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

// ── Dial geometry ──────────────────────────────────────────────────────────
const N = WHEEL_ITEMS.length; // 8
const SECTOR_DEG = 360 / N; // 45° per wedge
const GAP_DEG = 6; // gap between adjacent wedges
const INNER_R = 62; // inner radius of the wedge ring
const OUTER_R = 132; // outer radius
const MID_R = (INNER_R + OUTER_R) / 2; // where icon + label sit
const HUB_R = 46; // centre hub circle (cancel zone), sits inside INNER_R
const GLOW_PAD = 24; // extra SVG canvas room for the glow bloom
const SVG = (OUTER_R + GLOW_PAD) * 2; // square canvas
const SVG_C = SVG / 2; // canvas centre (== wheel centre in local coords)

// Hit-test band (slightly forgiving) + a movement dead zone so a touch that
// never really drags resolves to "no sector" (→ close, not navigate).
const HIT_INNER = INNER_R - 10;
const HIT_OUTER = OUTER_R + 24;
export const DRAG_THRESHOLD = 16;

const TAB_BAR_VISIBLE = 58;
const WHEEL_BOTTOM_GAP = 30; // gap between the dial's bottom and the tab bar top

export type WheelLayout = { cx: number; cy: number };

// Dial centre: horizontally on the More button (screen centre), floating above
// the tab bar so the full circle fits and the More button sits just below it.
export function computeWheelLayout(
  width: number,
  height: number,
  bottomInset: number,
): WheelLayout {
  const cx = width / 2;
  const tabTopY = height - (TAB_BAR_VISIBLE + bottomInset);
  const cy = tabTopY - WHEEL_BOTTOM_GAP - OUTER_R;
  return { cx, cy };
}

// Which wedge is under an absolute (screen-space) point, or -1 for the hub /
// outside the ring.
export function sectorAt(absX: number, absY: number, layout: WheelLayout): number {
  const dx = absX - layout.cx;
  const dy = absY - layout.cy;
  const r = Math.hypot(dx, dy);
  if (r < HIT_INNER || r > HIT_OUTER) return -1;
  const ang = (Math.atan2(dy, dx) * 180) / Math.PI; // 0° = +x, +90° = down
  let i = Math.round((ang + 90) / SECTOR_DEG); // wedge centres at -90 + i*45
  i = ((i % N) + N) % N;
  return i;
}

// ── Wedge path helpers (computed once at module load) ───────────────────────
function polar(cx: number, cy: number, r: number, deg: number) {
  const a = (deg * Math.PI) / 180;
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}
function annular(ri: number, ro: number, a0: number, a1: number): string {
  const p0o = polar(SVG_C, SVG_C, ro, a0);
  const p1o = polar(SVG_C, SVG_C, ro, a1);
  const p1i = polar(SVG_C, SVG_C, ri, a1);
  const p0i = polar(SVG_C, SVG_C, ri, a0);
  const large = a1 - a0 > 180 ? 1 : 0;
  return (
    `M ${p0o.x} ${p0o.y} ` +
    `A ${ro} ${ro} 0 ${large} 1 ${p1o.x} ${p1o.y} ` +
    `L ${p1i.x} ${p1i.y} ` +
    `A ${ri} ${ri} 0 ${large} 0 ${p0i.x} ${p0i.y} Z`
  );
}

const SECTORS = WHEEL_ITEMS.map((it, i) => {
  const center = -90 + i * SECTOR_DEG;
  const a0 = center - SECTOR_DEG / 2 + GAP_DEG / 2;
  const a1 = center + SECTOR_DEG / 2 - GAP_DEG / 2;
  const mid = polar(SVG_C, SVG_C, MID_R, center);
  return {
    item: it,
    path: annular(INNER_R, OUTER_R, a0, a1),
    // Two expanding, fading bloom layers behind the hot wedge → soft glow.
    glow1: annular(INNER_R - 8, OUTER_R + 13, a0 - 2, a1 + 2),
    glow2: annular(INNER_R - 14, OUTER_R + 22, a0 - 4, a1 + 4),
    lx: mid.x,
    ly: mid.y,
  };
});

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

// ── Overlay (purely visual — the gesture lives on the More button) ───────────
export function MoreWheelOverlay() {
  const { colors } = useTheme();
  const { active, hot } = useMoreWheel();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const [mounted, setMounted] = useState(false);
  const openness = useSharedValue(0);

  useEffect(() => {
    if (active) {
      setMounted(true);
      openness.value = withTiming(1, { duration: 140, easing: Easing.out(Easing.quad) });
    } else if (mounted) {
      openness.value = withTiming(
        0,
        { duration: 100, easing: Easing.in(Easing.quad) },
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

  // Scale radiates from the dial centre (the group is centred on cx,cy).
  const groupStyle = useAnimatedStyle(() => ({
    opacity: openness.value,
    transform: [{ scale: 0.86 + 0.14 * openness.value }],
  }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: openness.value }));

  if (!mounted) return null;

  const hotItem = hot >= 0 ? WHEEL_ITEMS[hot] : null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {/* Backdrop scrim */}
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(6,7,9,0.88)' }, backdropStyle]}
      />

      {/* Hot-tool label, screen-top */}
      {hotItem && (
        <View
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

      {/* Dial group — origin at the top-left of the SVG canvas; SVG + label
          overlays share these local coords so they line up exactly. */}
      <Animated.View
        style={[
          { position: 'absolute', left: layout.cx - SVG_C, top: layout.cy - SVG_C, width: SVG, height: SVG },
          groupStyle,
        ]}
      >
        <Svg width={SVG} height={SVG}>
          <Defs>
            <LinearGradient id="wedgeDark" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#23232e" />
              <Stop offset="1" stopColor="#0d0d12" />
            </LinearGradient>
            {/* Glossy white sheen, brightest near the inner edge → premium dial. */}
            <RadialGradient
              id="hotSheen"
              cx={SVG_C}
              cy={SVG_C}
              r={OUTER_R}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0.45" stopColor="#ffffff" stopOpacity="0.24" />
              <Stop offset="1" stopColor="#ffffff" stopOpacity="0" />
            </RadialGradient>
          </Defs>

          {/* Glow bloom behind the hot wedge (approved exception). */}
          {hotItem && (
            <>
              <Path d={SECTORS[hot].glow2} fill={hotItem.c} opacity={0.13} />
              <Path d={SECTORS[hot].glow1} fill={hotItem.c} opacity={0.24} />
            </>
          )}

          {/* Inactive wedges — dark but slightly visible. */}
          {SECTORS.map((s, i) =>
            i === hot ? null : (
              <Path
                key={s.item.route}
                d={s.path}
                fill="url(#wedgeDark)"
                stroke={colors.border}
                strokeWidth={1}
              />
            ),
          )}

          {/* Hot wedge — vibrant fill + glossy sheen, drawn on top. */}
          {hotItem && (
            <>
              <Path d={SECTORS[hot].path} fill={hotItem.c} />
              <Path d={SECTORS[hot].path} fill="url(#hotSheen)" />
            </>
          )}

          {/* Centre hub (cancel zone). */}
          <Circle
            cx={SVG_C}
            cy={SVG_C}
            r={HUB_R}
            fill={colors.surface}
            stroke={hotItem ? hotItem.c : colors.em}
            strokeWidth={1.5}
          />
        </Svg>

        {/* Icon + label overlays, one per wedge. */}
        {SECTORS.map((s, i) => {
          const isHot = i === hot;
          return (
            <View
              key={s.item.route}
              style={{
                position: 'absolute',
                left: s.lx - 31,
                top: s.ly - 24,
                width: 62,
                height: 48,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon
                name={s.item.ic}
                size={isHot ? 23 : 20}
                color={isHot ? '#0a0a0e' : s.item.c}
                strokeWidth={isHot ? 2.4 : 1.9}
                filled={isHot}
              />
              <Text
                numberOfLines={1}
                style={{
                  marginTop: 3,
                  fontSize: 9.5,
                  fontWeight: '800',
                  fontFamily: fonts.bold,
                  letterSpacing: -0.1,
                  color: isHot ? '#0a0a0e' : colors.mutedHi,
                }}
              >
                {s.item.l}
              </Text>
            </View>
          );
        })}

        {/* Hub icon. */}
        <View
          style={{
            position: 'absolute',
            left: SVG_C - HUB_R,
            top: SVG_C - HUB_R,
            width: HUB_R * 2,
            height: HUB_R * 2,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="x" size={18} color={hotItem ? hotItem.c : colors.em} strokeWidth={2.4} />
        </View>
      </Animated.View>

      {/* Bottom prompt when nothing is highlighted. */}
      {!hotItem && (
        <View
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
    </View>
  );
}
