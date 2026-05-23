// More wheel — radial tool launcher rendered as a full-screen overlay.
//
// Shape: a full circle of 9 colour-coded SVG wedges around a dark centre hub
// that wears the mascot face inside a glowing green ring. Clockwise from top:
// Settings · Calc · History · Sites · Safety · Progress · Labs · Food · AI Coach.
//
// Interaction (the gesture itself lives on the More tab button — see
// TabBar.tsx — so the whole thing is ONE fluid motion):
//   1. Finger touches the More button → the wheel opens instantly (onPressIn).
//   2. Drag toward a wedge → that wedge brightens + glows under the finger.
//   3. Release on a wedge → navigate. Release on the hub / More button with no
//      real drag → close without navigating.
//
// Standing rules: solid/SVG-gradient fills, Geist fonts, Reanimated. GLOW is an
// approved exception for THIS component only (a core interactive element).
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
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../lib/ThemeContext';
import { fonts } from '../lib/theme';
import { Icon, type IconName } from './Icon';

export type WheelItem = { route: string; l: string; sub: string; c: string; ic: IconName };

// 9 tools, clockwise from top. Colours are a muted/earthy palette (kept a touch
// dark on purpose) so the icon + label read brightly against their own wedge.
// AI Coach lives here now (also still reachable via the corner mascot).
export const WHEEL_ITEMS: WheelItem[] = [
  { route: 'settings',  l: 'Settings', sub: 'Units, accent, layout',             c: '#54c2b2', ic: 'face' },
  { route: 'calc',      l: 'Calc',     sub: 'Recon, blend, convert, cost',       c: '#3fbf6a', ic: 'calc' },
  { route: 'history',   l: 'History',  sub: 'Doses + calendar heatmap',          c: '#c2a23f', ic: 'check' },
  { route: 'sites',     l: 'Sites',    sub: 'Body map, rotation, lipo warnings', c: '#8b8fd6', ic: 'body' },
  { route: 'safety',    l: 'Safety',   sub: 'Symptoms + stack interactions',     c: '#dc8a6a', ic: 'warn' },
  { route: 'progress',  l: 'Progress', sub: 'Body comp, weight, lifts',          c: '#8ccc4a', ic: 'trend' },
  { route: 'labs',      l: 'Labs',     sub: 'Bloodwork + lab tracking',          c: '#d07a44', ic: 'droplet' },
  { route: 'food',      l: 'Food',     sub: 'Macros, hydration, food log',       c: '#dd9138', ic: 'flame' },
  { route: 'assistant', l: 'AI Coach', sub: 'Chat with your peptide coach',      c: '#3fc2c2', ic: 'spark' },
];

// ── Dial geometry ──────────────────────────────────────────────────────────
const N = WHEEL_ITEMS.length; // 9
const SECTOR_DEG = 360 / N; // 40° per wedge
const GAP_DEG = 3; // thin dark separator between wedges
const INNER_R = 58; // inner radius of the wedge ring
const OUTER_R = 132; // outer radius
const HUB_R = 48; // dark centre hub (cancel zone)
const LABEL_R = 110; // label sits near the outer rim
const ICON_R = 84; // icon sits between hub and label
const GLOW_PAD = 24; // extra SVG canvas room for the glow bloom
const SVG = (OUTER_R + GLOW_PAD) * 2; // square canvas
const SVG_C = SVG / 2; // canvas centre (== wheel centre in local coords)

// Hit-test band + a movement dead zone so a touch that never really drags
// resolves to "no sector" (→ close, not navigate).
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
  let i = Math.round((ang + 90) / SECTOR_DEG); // wedge centres at -90 + i*40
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
  const lab = polar(SVG_C, SVG_C, LABEL_R, center);
  const ico = polar(SVG_C, SVG_C, ICON_R, center);
  return {
    item: it,
    path: annular(INNER_R, OUTER_R, a0, a1),
    // Two expanding, fading bloom layers behind the hot wedge → soft glow.
    glow1: annular(INNER_R - 8, OUTER_R + 13, a0 - 2, a1 + 2),
    glow2: annular(INNER_R - 14, OUTER_R + 22, a0 - 4, a1 + 4),
    labX: lab.x,
    labY: lab.y,
    icoX: ico.x,
    icoY: ico.y,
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
      {/* Backdrop scrim — kept dark so the wheel reads vibrant against it. */}
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(5,6,8,0.9)' }, backdropStyle]}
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
            {/* Glossy white sheen on the hot wedge, brightest near the inner edge. */}
            <RadialGradient
              id="hotSheen"
              cx={SVG_C}
              cy={SVG_C}
              r={OUTER_R}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0.45" stopColor="#ffffff" stopOpacity="0.22" />
              <Stop offset="1" stopColor="#ffffff" stopOpacity="0" />
            </RadialGradient>
          </Defs>

          {/* Inactive wedges — each filled with its own colour (muted, slightly
              dark), thin dark separators between them. */}
          {SECTORS.map((s, i) =>
            i === hot ? null : (
              <Path
                key={s.item.route}
                d={s.path}
                fill={s.item.c}
                fillOpacity={0.42}
                stroke="#0b0d0c"
                strokeWidth={1.4}
              />
            ),
          )}

          {/* Hot wedge — glow bloom behind, then a bright fill + sheen on top. */}
          {hotItem && (
            <>
              <Path d={SECTORS[hot].glow2} fill={hotItem.c} opacity={0.16} />
              <Path d={SECTORS[hot].glow1} fill={hotItem.c} opacity={0.28} />
              <Path d={SECTORS[hot].path} fill={hotItem.c} fillOpacity={0.97} />
              <Path d={SECTORS[hot].path} fill="url(#hotSheen)" />
            </>
          )}

          {/* Centre hub — green glow ring, dark disc, mascot face. */}
          <Circle cx={SVG_C} cy={SVG_C} r={HUB_R + 11} fill={colors.em} opacity={0.07} />
          <Circle cx={SVG_C} cy={SVG_C} r={HUB_R + 5} fill={colors.em} opacity={0.13} />
          <Circle cx={SVG_C} cy={SVG_C} r={HUB_R} fill="#0b0d0c" stroke={colors.em} strokeWidth={2} />
          <Circle cx={SVG_C - 6} cy={SVG_C - 3} r={2.1} fill="#e2e8e0" />
          <Circle cx={SVG_C + 6} cy={SVG_C - 3} r={2.1} fill="#e2e8e0" />
          <Path
            d={`M ${SVG_C - 7} ${SVG_C + 3} Q ${SVG_C} ${SVG_C + 9} ${SVG_C + 7} ${SVG_C + 3}`}
            stroke="#e2e8e0"
            strokeWidth={2}
            strokeLinecap="round"
            fill="none"
          />
        </Svg>

        {/* Icon (inner) + label (outer) overlays, one per wedge. */}
        {SECTORS.map((s, i) => {
          const isHot = i === hot;
          const tint = isHot ? '#0a0a0e' : s.item.c;
          return (
            <React.Fragment key={s.item.route}>
              <View
                style={{
                  position: 'absolute',
                  left: s.icoX - 15,
                  top: s.icoY - 15,
                  width: 30,
                  height: 30,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon
                  name={s.item.ic}
                  size={21}
                  color={tint}
                  strokeWidth={isHot ? 2.4 : 1.9}
                  filled={isHot}
                />
              </View>
              <View
                style={{
                  position: 'absolute',
                  left: s.labX - 34,
                  top: s.labY - 9,
                  width: 68,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: 10.5,
                    fontWeight: '800',
                    fontFamily: fonts.bold,
                    letterSpacing: -0.1,
                    color: tint,
                  }}
                >
                  {s.item.l}
                </Text>
              </View>
            </React.Fragment>
          );
        })}
      </Animated.View>

      {/* Instruction text below the wheel. */}
      {!hotItem && (
        <View
          style={{
            position: 'absolute',
            bottom: insets.bottom + TAB_BAR_VISIBLE + 16,
            left: 0,
            right: 0,
            alignItems: 'center',
          }}
        >
          <Text
            style={{
              fontSize: 11,
              color: 'rgba(255,255,255,0.92)',
              fontWeight: '800',
              fontFamily: fonts.bold,
              letterSpacing: 2.2,
            }}
          >
            HOLD · DRAG · RELEASE
          </Text>
        </View>
      )}
    </View>
  );
}
