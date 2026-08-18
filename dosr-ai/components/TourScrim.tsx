// components/TourScrim.tsx — the spotlight scrim (TOUR_SPEC_V2 §1.1, §6 stage 2).
//
// Full-screen dark mask with ONE hole cut over the current target, drawn as a
// single SVG evenodd path — outer rect plus inner cut-out. Never four
// positioned Views for the VISUAL; that is what produced v1's seams (§1.1).
//
// RELIABILITY OVER CHOREOGRAPHY (device finding, stage 7): geometry here is
// rendered from plain props/state — no useAnimatedProps, no animated SVG
// attributes. Animated SVG props are the flakiest path on native (New
// Architecture + string props), and a scrim that fails there fails as a
// solid mask over an untouchable screen. Animation is confined to what
// Reanimated does natively-safely — opacity/transforms on regular Views:
//   - the hole edge wears the app's Glow pulse (components/Glow.tsx timing)
//   - the edge softens on placement and hardens with a haptic "seat"
//     (onSeated) once the rect lands
//   - wheel-gate steps never swallow touches at any point (blockTouches
//     false for the whole step — the More hold·drag·release must reach the
//     real screen from the first frame); the layer additionally fades out
//     while the wheel is up (suppressed)
//
// Touch model (spec §1.1): four INVISIBLE blocker Views around the padded
// hole (full-screen when there is no hole) swallow everything outside it;
// the hole area has no overlay DOM/native view at all, so the target gets
// real touches on every platform. The blockers are transparent — the §1.1
// four-view ban is about the visible mask. Whenever the scrim owes the
// screen its touches (wheel-gate steps, wheel up) the ROOT goes
// pointerEvents="none": RN's own hit-test traversal prunes the entire
// subtree, so no child — the SVG mask included — can eat a touch no matter
// how it handles its own pointerEvents on the New Architecture.
//
// The scrim is fixed dark regardless of theme — same convention as the app's
// modal overlays; only the accent follows the user's setting.

import React, { useEffect, useRef } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Line, Path } from 'react-native-svg';
import { fonts } from '../lib/theme';
import { useTheme } from '../lib/ThemeContext';
import { MOTION } from '../lib/motion';
import type { TargetRect } from '../lib/tourTargets';

/** Spec §1.1 — hole padding so the target isn't clipped. The overlay may
 *  shrink this via the `pad` prop when a hole crowds both screen edges. */
export const HOLE_PAD = 8;

const SCRIM_FILL = 'rgba(7,7,9,0.86)';
const EDGE_WIDTH = 1.5;
// Glow band: solid accent ring pulsing outside the edge — same trick as
// components/Glow.tsx (solid color + animated opacity), same loop duration.
const GLOW_SPREAD = 5;
const GLOW_PEAK = 0.26;
const GLOW_LOOP_MS = 1100;
// Burette ticks: one dashed stroke = the whole scale. Hidden on short holes.
const TICKS_MIN_HEIGHT = 56;
const TICKS_OPACITY = 0.38;

function roundedRectPath(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  return (
    `M${x + rr},${y} H${x + w - rr}` +
    ` A${rr},${rr} 0 0 1 ${x + w},${y + rr} V${y + h - rr}` +
    ` A${rr},${rr} 0 0 1 ${x + w - rr},${y + h} H${x + rr}` +
    ` A${rr},${rr} 0 0 1 ${x},${y + h - rr} V${y + rr}` +
    ` A${rr},${rr} 0 0 1 ${x + rr},${y} Z`
  );
}

export type TourScrimProps = {
  /** Raw target rect (overlay-local coords). null = solid scrim. */
  hole: TargetRect | null;
  /** Corner radius of the cut. Overlay may match the target's own radius. */
  holeRadius?: number;
  /** Padding around the target. Defaults to HOLE_PAD. */
  pad?: number;
  /** Engraving above the hole, e.g. "LOG DOSE". null = none. */
  label?: string | null;
  /** Gated step — renders the solid armed square at the hole's top-right. */
  gated?: boolean;
  /** Wheel steps: fade the whole layer out (stays mounted), release touches. */
  suppressed?: boolean;
  /** False = the touch blockers never mount, for the WHOLE step. Wheel-gate
   *  steps need this: the gate's hold·drag·release starts on the real More
   *  button, and any pre-open blocker (worst case: the full-screen one while
   *  tab:more hasn't registered yet) deadlocks the step. Visuals unchanged. */
  blockTouches?: boolean;
  /** Fires when a placed hole's edge hardens — the haptic "seat". */
  onSeated?: () => void;
  /** Canvas size — the overlay passes its own measured box so the mask and
   *  the hole share one coordinate space on every platform. */
  width?: number;
  height?: number;
};

export default function TourScrim({
  hole,
  holeRadius = 12,
  pad = HOLE_PAD,
  label = null,
  gated = false,
  suppressed = false,
  blockTouches = true,
  onSeated,
  width,
  height,
}: TourScrimProps) {
  const { colors } = useTheme();
  const win = useWindowDimensions();
  const screenW = width ?? win.width;
  const screenH = height ?? win.height;
  const insets = useSafeAreaInsets();

  const padded = hole
    ? {
        x: hole.x - pad,
        y: hole.y - pad,
        width: hole.width + pad * 2,
        height: hole.height + pad * 2,
      }
    : null;
  const rr = padded
    ? Math.max(0, Math.min(holeRadius, padded.width / 2, padded.height / 2))
    : 0;

  // Edge hardness: 0.28 while a fresh rect settles → 1 seated (+ haptic).
  const edge = useSharedValue(0);
  const glow = useSharedValue(0);
  const layer = useSharedValue(1);

  const seatedRef = useRef(onSeated);
  seatedRef.current = onSeated;
  const fireSeated = () => seatedRef.current?.();

  useEffect(() => {
    glow.value = withRepeat(
      withTiming(1, { duration: GLOW_LOOP_MS, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [glow]);

  useEffect(() => {
    layer.value = withTiming(suppressed ? 0 : 1, {
      duration: MOTION.duration.base,
      easing: Easing.out(Easing.cubic),
    });
  }, [suppressed, layer]);

  // Soften → harden on every hole (re)placement; the settle is the "seat".
  const holeKey = padded
    ? `${Math.round(padded.x)},${Math.round(padded.y)},${Math.round(padded.width)},${Math.round(padded.height)}`
    : 'none';
  useEffect(() => {
    if (!padded) {
      edge.value = withTiming(0, { duration: MOTION.duration.fast });
      return;
    }
    edge.value = 0.28;
    edge.value = withTiming(
      1,
      { duration: MOTION.duration.base, easing: Easing.out(Easing.cubic) },
      (finished) => {
        'worklet';
        if (finished) runOnJS(fireSeated)();
      },
    );
    // Re-run exactly when the hole geometry meaningfully changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holeKey]);

  const layerStyle = useAnimatedStyle(() => ({ opacity: layer.value }));
  const edgeStyle = useAnimatedStyle(() => ({ opacity: edge.value }));
  const glowStyle = useAnimatedStyle(() => ({
    // Glow.tsx pulse: trough at 40% of peak, top at peak; follows the edge in.
    opacity: GLOW_PEAK * (0.4 + 0.6 * glow.value) * edge.value,
  }));
  const decorStyle = useAnimatedStyle(() => ({ opacity: edge.value * 0.55 }));

  // Engraving sits just above the hole; flips below when it crowds the
  // status bar (approved design's safeTop rule).
  const engravingAbove = padded ? padded.y - 20 >= insets.top + 4 : true;

  // ── Touch blockers (spec §1.1) ─────────────────────────────────────────────
  const blockerRects: Array<{ left: number; top: number; width: number; height: number }> =
    suppressed || !blockTouches
      ? []
      : !padded
        ? [{ left: 0, top: 0, width: screenW, height: screenH }]
        : [
            { left: 0, top: 0, width: screenW, height: Math.max(0, padded.y) },
            {
              left: 0,
              top: padded.y + padded.height,
              width: screenW,
              height: Math.max(0, screenH - padded.y - padded.height),
            },
            { left: 0, top: padded.y, width: Math.max(0, padded.x), height: padded.height },
            {
              left: padded.x + padded.width,
              top: padded.y,
              width: Math.max(0, screenW - padded.x - padded.width),
              height: padded.height,
            },
          ];
  const swallow = () => true;

  const tickCount = padded ? Math.max(0, Math.floor((padded.height - 12) / 14)) : 0;

  return (
    <Animated.View
      style={[{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }, layerStyle]}
      // 'none' prunes the WHOLE subtree from hit testing when no blockers
      // are mounted — nothing here is interactive then, and it closes the
      // rn-svg/new-arch hole where the mask's own pointerEvents="none" is
      // not honored and a full-screen path (no hole cut yet) eats the More
      // button on wheel-gate steps.
      pointerEvents={suppressed || !blockTouches ? 'none' : 'box-none'}
    >
      {blockerRects.map((r, i) => (
        <View
          key={i}
          pointerEvents="auto"
          onStartShouldSetResponder={swallow}
          style={{ position: 'absolute', ...r }}
        />
      ))}

      {/* The mask — one evenodd path, geometry straight from props. Wrapped
          in a plain View with pointerEvents="none": ancestor pruning is
          enforced by RN's traversal itself, so taps INSIDE the hole (gates
          9/11/13) reach the target even if rn-svg mishandles its own
          pointerEvents on the New Architecture. */}
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}
      >
      <Svg
        width={screenW}
        height={screenH}
        pointerEvents="none"
        style={{ position: 'absolute', left: 0, top: 0 }}
      >
        <Path
          d={
            padded
              ? `M0,0 H${screenW} V${screenH} H0 Z ` +
                roundedRectPath(padded.x, padded.y, padded.width, padded.height, rr)
              : `M0,0 H${screenW} V${screenH} H0 Z`
          }
          fill={SCRIM_FILL}
          fillRule="evenodd"
        />
        {padded && tickCount >= 2 && padded.height >= TICKS_MIN_HEIGHT ? (
          <Line
            x1={padded.x - 7}
            x2={padded.x - 7}
            y1={padded.y + 6}
            y2={padded.y + padded.height - 6}
            stroke={colors.em}
            strokeWidth={5}
            strokeDasharray="1.5,12.5"
            opacity={TICKS_OPACITY}
          />
        ) : null}
      </Svg>
      </View>

      {padded ? (
        <>
          {/* Glow band — a plain bordered View pulsing its opacity. */}
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: 'absolute',
                left: padded.x - GLOW_SPREAD,
                top: padded.y - GLOW_SPREAD,
                width: padded.width + GLOW_SPREAD * 2,
                height: padded.height + GLOW_SPREAD * 2,
                borderWidth: GLOW_SPREAD,
                borderColor: colors.em,
                borderRadius: rr + GLOW_SPREAD,
              },
              glowStyle,
            ]}
          />
          {/* Crisp edge. */}
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: 'absolute',
                left: padded.x,
                top: padded.y,
                width: padded.width,
                height: padded.height,
                borderWidth: EDGE_WIDTH,
                borderColor: colors.em,
                borderRadius: rr,
              },
              edgeStyle,
            ]}
          />
          {label ? (
            <Animated.View
              pointerEvents="none"
              style={[
                {
                  position: 'absolute',
                  left: padded.x,
                  top: engravingAbove ? padded.y - 20 : padded.y + padded.height + 6,
                },
                decorStyle,
              ]}
            >
              <Text
                numberOfLines={1}
                style={{
                  fontFamily: fonts.mono,
                  fontSize: 9,
                  letterSpacing: 1.5,
                  color: colors.em,
                  textTransform: 'uppercase',
                }}
              >
                {label}
              </Text>
            </Animated.View>
          ) : null}
          {gated ? (
            <Animated.View
              pointerEvents="none"
              style={[
                {
                  position: 'absolute',
                  left: padded.x + padded.width - 4,
                  top: engravingAbove ? padded.y - 12 : padded.y + padded.height + 10,
                  width: 4,
                  height: 4,
                  backgroundColor: colors.em,
                },
                edgeStyle,
              ]}
            />
          ) : null}
        </>
      ) : null}
    </Animated.View>
  );
}
