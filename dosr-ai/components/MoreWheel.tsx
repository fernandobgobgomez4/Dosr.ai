// More wheel — radial tool launcher rendered as a full-screen overlay.
//
// Shape: a full circle of 7 dark SVG wedges (#13131a bodies) around a dark
// centre hub. Each tool's colour shows only as a thin neon outline + glow on its
// wedge, matching the web build (src/App.jsx RadialMoreMenu). Clockwise from top:
// Settings · Calc · Pins · Lifts · Compounds · Labs · Nutrition (12-09).
// (AI Coach is NOT on the wheel — the corner mascot opens it, like the web.)
//
// Interaction (the gesture itself lives on the More tab button — see
// TabBar.tsx — so the whole thing is ONE fluid motion):
//   1. Finger touches the More button → the wheel opens instantly (onPressIn).
//   2. Drag toward a wedge → that wedge tints, brightens its outline, glows, and
//      pops outward with a bouncy spring under the finger.
//   3. Release on a wedge → navigate. Release on the hub / More button with no
//      real drag → close without navigating.
//
// Standing rules: solid/SVG fills, Geist fonts, Reanimated. GLOW is an approved
// exception for THIS component only (a core interactive element).
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { MOTION } from '../lib/motion';
import { BackHandler, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { Pressable } from './Pressable';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../lib/ThemeContext';
import { ACCENTS, DARK_PALETTE, DEFAULT_ACCENT, SIZE, SPACE, fonts } from '../lib/theme';
import { Icon, type IconName } from './Icon';
import { warmReferralStatus } from './InviteCard';
import { INVITES_ENABLED } from '../lib/featureFlags';
import { haptic } from '../lib/haptics';
import { isTourEventsActive } from '../lib/tourEvents';

export type WheelItem = { route: string; l: string; c: string; ic: IconName; accent?: true };

// 7 tools, clockwise from top. Vibrant palette lifted from the web build so the
// neon outline + glow read brightly against the dark wedge bodies.
// 11-05 rework: Settings -> You (Profile, with Settings inside), Safety -> Lifts
// (symptoms moved into History as its second tab), Progress -> Cycle (Progress
// became a tab). Each new wedge keeps the old one's slot so muscle memory holds.
// Cycle holds slot 6 for Social when it launches (Cycle then moves into Stacks).
// 11-08: Cycle folded into Stacks; the wedge now opens Stacks in the same slot.
// 12-09 (D13): Stacks is now Compounds; History and Sites are one Pins wedge (Sites' full map
// sits one tap inside Pins), so the dial has 7 wedges.
export const WHEEL_ITEMS: WheelItem[] = [
  // C190 (12-20): the look stays; only the colours move. Each domain owns its colour (C47): Lifts wears
  // Lift red, Labs Violet (blue/cyan is Water's), Settings the user's own accent, History a neutral. The wheel is
  // dark in every look (dark scrim, #13131a wedges), so its colours come from the Dark palette, never the live look.
  { route: 'settings', l: 'Settings', c: DARK_PALETTE.em, accent: true, ic: 'gear' }, // was You (build 55: one page)
  { route: 'calc',     l: 'Vials',    c: DARK_PALETTE.green, ic: 'calc' },
  { route: 'history',  l: 'History',  c: DARK_PALETTE.ink, ic: 'body' },
  { route: 'training', l: 'Lifts',    c: DARK_PALETTE.red, ic: 'activity' },
  { route: 'stacks',   l: 'Compounds', c: DARK_PALETTE.greenHi, ic: 'rotate' },
  { route: 'labs',     l: 'Labs',     c: DARK_PALETTE.violet, ic: 'droplet' },
  { route: 'food',     l: 'Nutrition', c: ACCENTS.amber.hi, ic: 'flame' },
];

// ── Dial geometry ──────────────────────────────────────────────────────────
const N = WHEEL_ITEMS.length; // 7
const SECTOR_DEG = 360 / N; // ~51° per wedge
// Full-size dial with big, easy-to-press tiles; pulled low (small bottom gap,
// below) so it sits near the thumb for one-handed use.
const INNER_R = 74; // inner radius of the wedge ring
const OUTER_R = 168; // outer radius
const HUB_R = 58; // dark centre hub (cancel zone) — hosts the mascot face
const CONTENT_R = 121; // radius where each tile's icon+label stack is centred
const GLOW_PAD = 26; // extra SVG canvas room for the glow bloom
const SVG = (OUTER_R + GLOW_PAD) * 2; // square canvas
export const SVG_C = SVG / 2; // canvas centre (== wheel centre in local coords)

// Bouncy "pop" applied to the hot wedge — it lifts outward along its own
// mid-angle and scales up, springing into place. Tight + snappy for response.
const POP = 14; // outward travel in px
const POP_SCALE = 0.08; // extra scale at full pop
const POP_SPRING = MOTION.character.wheelPop;

// Open spring, close fall. The dial "peeks" up into place on touch; let go, it falls away under its own
// weight and fades, so even an instant tap gets visible feedback.
const OPEN_SPRING = MOTION.character.wheelOpen;
const FALL = MOTION.character.wheelFall;
const PEEK_LIFT = 14; // px the dial rises through as it opens
// Hard backstop for the unmount: if the fall is interrupted and never
// reports completion, this still tears the overlay down.
const CLOSE_SETTLE_MS = 450;
// A tap is over in a handful of ms. Hold the wheel open at least this long so
// the peek + spring-back is always seen, and so open/close can never collapse
// into a single React batch (which would render nothing at all).
const MIN_OPEN_MS = 150;

// Hit-test band + a movement dead zone so a touch that never really drags
// resolves to "no sector" (→ close, not navigate).
const HIT_INNER = INNER_R - 10;
const HIT_OUTER = OUTER_R + 24;
export const DRAG_THRESHOLD = 16;

const TAB_BAR_VISIBLE = 58;
const WHEEL_BOTTOM_GAP = 8; // dial sits low, just above the tab bar, near the thumb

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
  let i = Math.round((ang + 90) / SECTOR_DEG); // wedge centres at -90 + i*SECTOR_DEG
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

// No gap between wedges — adjacent wedges share an edge (their neon outlines
// form the hairline between them, like the web build).
//
// Exported (with SVG_C above) so the tutorial can compute wedge screen
// positions without duplicating the geometry:
//   const { cx, cy } = computeWheelLayout(width, height, insets.bottom);
//   const x = cx - SVG_C + SECTORS[i].cpx;
//   const y = cy - SVG_C + SECTORS[i].cpy;
export const SECTORS = WHEEL_ITEMS.map((it, i) => {
  const center = -90 + i * SECTOR_DEG;
  const a0 = center - SECTOR_DEG / 2;
  const a1 = center + SECTOR_DEG / 2;
  const cp = polar(SVG_C, SVG_C, CONTENT_R, center); // single icon+label anchor
  const rad = (center * Math.PI) / 180;
  return {
    item: it,
    path: annular(INNER_R, OUTER_R, a0, a1),
    // Two expanding bloom layers behind the hot wedge → soft neon glow.
    glow1: annular(INNER_R - 8, OUTER_R + 13, a0, a1),
    glow2: annular(INNER_R - 14, OUTER_R + 22, a0, a1),
    cpx: cp.x,
    cpy: cp.y,
    dirX: Math.cos(rad), // outward unit direction (pop + eye tracking)
    dirY: Math.sin(rad),
  };
});

/** Open wedge i's tool. From a tab, push: back returns to it. From a tool screen, replace: pushing stacked
 *  every hop (Sites → Calc → Labs → …) with no limit, and every stacked screen stayed mounted and re-rendered
 *  on each log. Re-picking the open tool doesn't navigate. Shared by the drag (TabBar) and a tap (overlay). */
export function useWheelGo() {
  const router = useRouter();
  const pathname = usePathname();
  return useCallback(
    (i: number) => {
      const target = `/more/${WHEEL_ITEMS[i].route}`;
      if (pathname === target) return;
      if (pathname.startsWith('/more/')) router.replace(target as never);
      else router.push(target as never);
    },
    [router, pathname],
  );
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

  // A quick tap can deliver begin+end within a few ms. Left alone, React
  // coalesces setActive(true)+setActive(false) into "no change", bails out of
  // rendering entirely, and the tap produces NO feedback — which is what the
  // App Store reviewer saw. Holding the wheel open for MIN_OPEN_MS forces the
  // open commit to land, so a tap always peeks and springs back.
  const openedAtRef = useRef(0);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelPendingClose = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const open = useCallback(() => {
    // The Settings wedge's Invite card reads a saved status: load it while the wheel is up (D24).
    if (INVITES_ENABLED) warmReferralStatus();
    cancelPendingClose();
    openedAtRef.current = Date.now();
    setHotState(-1);
    setActive(true);
  }, [cancelPendingClose]);

  const close = useCallback(() => {
    cancelPendingClose();
    setHotState(-1);
    const elapsed = Date.now() - openedAtRef.current;
    if (elapsed >= MIN_OPEN_MS) {
      setActive(false);
      return;
    }
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      setActive(false);
    }, MIN_OPEN_MS - elapsed);
  }, [cancelPendingClose]);

  useEffect(() => cancelPendingClose, [cancelPendingClose]);

  const setHot = useCallback((n: number) => setHotState(n), []);

  const value = useMemo<MoreWheelValue>(
    () => ({ active, hot, open, setHot, close }),
    [active, hot, open, setHot, close],
  );
  return <MoreWheelContext.Provider value={value}>{children}</MoreWheelContext.Provider>;
}

// ── Overlay (the drag lives on the More button; once a tap has left it open, its scrim takes taps) ──
export function MoreWheelOverlay() {
  const { colors, accentKey } = useTheme();
  // Settings wears the user's accent in its Dark shade (the wheel is dark in every look), which only the theme
  // context knows (C190). A Violet or Purple accent would match Labs, so Settings goes neutral then.
  const tintOf = (it: WheelItem) => (it.accent ? (accentKey === 'violet' || accentKey === 'purple' ? DARK_PALETTE.mutedHi : (ACCENTS[accentKey] ?? ACCENTS[DEFAULT_ACCENT]).hi) : it.c);
  const { active, hot, close, setHot } = useMoreWheel();
  const go = useWheelGo();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const [mounted, setMounted] = useState(false);
  const openness = useSharedValue(0);
  // The rest of the fall, on top of the short rise it came in with.
  const drop = useSharedValue(0);

  // Pop animation for the hot wedge: pop = 0..1 amount, (dx,dy) = outward dir.
  const pop = useSharedValue(0);
  const dx = useSharedValue(0);
  const dy = useSharedValue(0);

  // Read inside the settle callback so an interrupted close (re-open mid
  // spring-back) can't unmount a wheel that is open again.
  const activeRef = useRef(active);
  activeRef.current = active;

  // `force` is the timeout path: it tears the overlay down on the sole
  // condition that the wheel is closed. The spring path additionally checks
  // that nothing has re-opened underneath it (openness climbing again), so a
  // re-press mid spring-back doesn't unmount a wheel that's on its way up.
  const settleClosed = useCallback((force: boolean) => {
    if (activeRef.current) return;
    if (!force && openness.value > 0.01) return;
    setMounted(false);
    // Wheel is fully down — clear every animated value so the next open
    // always starts from a known-good state.
    drop.value = 0;
    pop.value = 0;
    dx.value = 0;
    dy.value = 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (active) {
      setMounted(true);
      drop.value = withSpring(0, OPEN_SPRING); // caught mid-fall, it rises from where it is
      // Peek: spring up + expand into place, and keep following the hold.
      openness.value = withSpring(1, OPEN_SPRING);
      return;
    }
    // Fall away. The unmount is driven by the fall's completion AND
    // by a timeout: an interrupted animation reports finished === false, and if
    // that were the only teardown path the full-screen scrim would be stranded
    // on screen with pointerEvents disabled — i.e. a soft-locked app.
    const fall = { duration: FALL.ms, easing: Easing.in(Easing.quad) };
    drop.value = withTiming(FALL.drop - PEEK_LIFT, fall);
    openness.value = withTiming(0, fall, () => {
      runOnJS(settleClosed)(false);
    });
    pop.value = withTiming(0, { duration: 70, easing: Easing.in(Easing.quad) });
    const t = setTimeout(() => settleClosed(true), CLOSE_SETTLE_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  useEffect(() => {
    if (hot >= 0) {
      const s = SECTORS[hot];
      dx.value = withSpring(s.dirX, POP_SPRING);
      dy.value = withSpring(s.dirY, POP_SPRING);
      pop.value = withSpring(1, POP_SPRING);
    } else {
      pop.value = withTiming(0, { duration: 70 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hot]);

  const layout = useMemo(
    () => computeWheelLayout(width, height, insets.bottom),
    [width, height, insets.bottom],
  );
  // Now that a tap leaves it open (C170), Android's back closes it rather than leaving the screen.
  useEffect(() => {
    if (!active) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [active, close]);

  // Scale radiates from the dial centre (the group is centred on cx,cy); the
  // dial also lifts through PEEK_LIFT as it opens, so a press that never drags
  // still reads as "peek up, fall back".
  const groupStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, Math.min(1, openness.value * 1.6)),
    transform: [
      { translateY: (1 - openness.value) * PEEK_LIFT + drop.value },
      { scale: 0.86 + 0.14 * openness.value },
    ],
  }));
  // The shade lifts evenly while the dial picks up speed.
  const backdropStyle = useAnimatedStyle(() => ({ opacity: 1 - Math.sqrt(Math.max(0, 1 - openness.value)) }));
  // The hot wedge layer (wedge + icon + label) lifts outward and scales up.
  const popStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: dx.value * POP * pop.value },
      { translateY: dy.value * POP * pop.value },
      { scale: 1 + POP_SCALE * pop.value },
    ],
  }));

  if (!mounted) return null;

  const hotItem = hot >= 0 ? WHEEL_ITEMS[hot] : null;
  const hubAccent = hotItem ? tintOf(hotItem) : colors.em;
  // Pupil offset — the mascot's eyes look toward the wedge under the finger.
  const eyePx = hot >= 0 ? SECTORS[hot].dirX * 2.6 : 0;
  const eyePy = hot >= 0 ? SECTORS[hot].dirY * 2.6 : 0;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={active ? 'auto' : 'none'}>
      {/* Backdrop scrim — kept dark so the wheel reads vibrant against it.
          It is also the guaranteed escape: while the wheel is open, a tap on
          a wedge opens that tool and a tap anywhere else (backdrop, hub, the
          More button below) closes it, so the overlay can never strand the
          app. Everything drawn above it is pointerEvents="none" so taps fall
          through to here. It never opens the wheel: More does that. */}
      {/* C170 (12-20): a plain tap on More leaves the wheel open, so a tap on a wedge opens its tool (it
          lights as the finger lands); a tap anywhere else closes. The tour keeps tap = close. */}
      <Pressable
        style={StyleSheet.absoluteFill}
        feel="none"
        onPressIn={(e) => {
          if (isTourEventsActive()) return;
          const s = sectorAt(e.nativeEvent.pageX, e.nativeEvent.pageY, layout);
          if (s >= 0) haptic('tick');
          setHot(s);
        }}
        onPress={(e) => {
          const s = isTourEventsActive() ? -1 : sectorAt(e.nativeEvent.pageX, e.nativeEvent.pageY, layout);
          close();
          if (s >= 0) {
            haptic('medium');
            go(s);
          }
        }}
        accessibilityRole="button"
        accessibilityLabel="Close menu"
      >
        <Animated.View
          style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(5,6,8,0.9)' }, backdropStyle]}
        />
      </Pressable>

      {/* Hot-tool label, screen-top (name only — no description). */}
      {hotItem && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: insets.top + 56,
            left: 0,
            right: 0,
            alignItems: 'center',
            paddingHorizontal: 30, // own geometry: above the scale
          }}
        >
          <Text
            style={{
              fontSize: SIZE.xl,
              fontWeight: '800',
              color: tintOf(hotItem),
              fontFamily: fonts.extrabold,
              letterSpacing: -0.55,
              textShadowColor: tintOf(hotItem) + '88',
              textShadowOffset: { width: 0, height: 0 },
              textShadowRadius: 14,
            }}
          >
            {hotItem.l}
          </Text>
        </View>
      )}

      {/* Dial group — origin at the top-left of the SVG canvas; SVG + label
          overlays share these local coords so they line up exactly. */}
      <Animated.View
        pointerEvents="none"
        style={[
          { position: 'absolute', left: layout.cx - SVG_C, top: layout.cy - SVG_C, width: SVG, height: SVG },
          groupStyle,
        ]}
      >
        <Svg width={SVG} height={SVG}>
          {/* Dark wedge bodies — the accent shows only as a thin neon outline.
              All 7 are drawn (incl. the hot one) so its socket stays filled
              when the bright copy pops out above it. */}
          {SECTORS.map((s) => (
            <Path
              key={s.item.route}
              d={s.path}
              fill="#13131a"
              stroke={tintOf(s.item)}
              strokeWidth={0.8}
              strokeOpacity={0.42}
            />
          ))}

          {/* Centre hub — accent glow ring (tints to the hot tool), dark disc,
              and the mascot's face. The pupils shift toward whichever wedge is
              held, so the mascot "looks at" the option under your finger. */}
          <Circle cx={SVG_C} cy={SVG_C} r={HUB_R + 13} fill={hubAccent} opacity={0.07} />
          <Circle cx={SVG_C} cy={SVG_C} r={HUB_R + 6} fill={hubAccent} opacity={0.13} />
          <Circle cx={SVG_C} cy={SVG_C} r={HUB_R} fill="#0b0d0c" stroke={hubAccent} strokeWidth={2} />
          {/* eyes (sclera) — smaller, tighter face (dial + tiles stay full size) */}
          <Circle cx={SVG_C - 11} cy={SVG_C - 6} r={4.8} fill="#e8ece8" />
          <Circle cx={SVG_C + 11} cy={SVG_C - 6} r={4.8} fill="#e8ece8" />
          {/* pupils — offset toward the held wedge */}
          <Circle cx={SVG_C - 11 + eyePx} cy={SVG_C - 6 + eyePy} r={2.3} fill="#0b0d0c" />
          <Circle cx={SVG_C + 11 + eyePx} cy={SVG_C - 6 + eyePy} r={2.3} fill="#0b0d0c" />
          {/* smile — a touch happier when a tool is held */}
          <Path
            d={
              hot >= 0
                ? `M ${SVG_C - 8} ${SVG_C + 9} Q ${SVG_C} ${SVG_C + 16} ${SVG_C + 8} ${SVG_C + 9}`
                : `M ${SVG_C - 7} ${SVG_C + 10} Q ${SVG_C} ${SVG_C + 14} ${SVG_C + 7} ${SVG_C + 10}`
            }
            stroke="#e8ece8"
            strokeWidth={2}
            strokeLinecap="round"
            fill="none"
          />
        </Svg>

        {/* Each tile is one icon-above-label stack, centred on the wedge's
            mid-angle at CONTENT_R — so every tile has identical icon↔text
            spacing. The hot one renders in the popped layer so it lifts. */}
        {SECTORS.map((s, i) =>
          i === hot ? null : (
            <View
              key={s.item.route}
              style={{
                position: 'absolute',
                left: s.cpx - 38,
                top: s.cpy - 25,
                width: 76,
                height: 50,
                alignItems: 'center',
                justifyContent: 'center',
                gap: SPACE.xs,
              }}
            >
              <Icon name={s.item.ic} size={26} color={tintOf(s.item)} strokeWidth={1.9} />
              <Text
                numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={1.15}
                style={{
                  fontSize: 11.5, // own geometry: label in a fixed 76x50 wheel tile
                  fontWeight: '800',
                  fontFamily: fonts.extrabold,
                  letterSpacing: -0.1,
                  color: tintOf(s.item),
                  opacity: 0.85,
                }}
              >
                {s.item.l}
              </Text>
            </View>
          ),
        )}

        {/* Hot wedge — glow bloom + tinted body + bright outline + icon + label,
            all lifting outward together with the bouncy pop. */}
        {hotItem && (
          <Animated.View style={[StyleSheet.absoluteFill, popStyle]}>
            <Svg width={SVG} height={SVG}>
              <Path d={SECTORS[hot].glow2} fill={tintOf(hotItem)} opacity={0.18} />
              <Path d={SECTORS[hot].glow1} fill={tintOf(hotItem)} opacity={0.3} />
              <Path d={SECTORS[hot].path} fill={tintOf(hotItem)} fillOpacity={0.16} />
              <Path
                d={SECTORS[hot].path}
                fill="none"
                stroke={tintOf(hotItem)}
                strokeWidth={1.8}
                strokeOpacity={1}
              />
            </Svg>
            <View
              style={{
                position: 'absolute',
                left: SECTORS[hot].cpx - 38,
                top: SECTORS[hot].cpy - 25,
                width: 76,
                height: 50,
                alignItems: 'center',
                justifyContent: 'center',
                gap: SPACE.xs,
              }}
            >
              <Icon name={hotItem.ic} size={28} color={tintOf(hotItem)} strokeWidth={2.4} filled />
              <Text
                numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={1.15}
                style={{
                  fontSize: 12, // own geometry: label in a fixed 76x50 wheel tile
                  fontWeight: '800',
                  fontFamily: fonts.extrabold,
                  letterSpacing: -0.1,
                  color: tintOf(hotItem),
                }}
              >
                {hotItem.l}
              </Text>
            </View>
          </Animated.View>
        )}
      </Animated.View>

      {/* No instruction line (D5, 12-20): a plain tap opens the wheel now (C170), so "HOLD · DRAG · RELEASE"
          was wrong, and it sat across the Compounds and Lifts wedges. */}
    </View>
  );
}
