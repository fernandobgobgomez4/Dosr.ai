// ShutterToast — the log confirmation, ported from the 2026-09-24 Toast Lab
// (claude.ai/artifact/GavncqUmJGteXVHgBexmKd) with its easings and timings.
//
//   shutter  → every routine log. The logo builds itself: the dot, then the
//              disc, then five blades sweep in counterclockwise while the rig
//              winds, and the accent blade snaps in last.
//   ring     → milestones (a PR, first dose of the day, day complete). A ring
//              fills counterclockwise around the dot, then bursts open into
//              the full logo.
//
// The haptic lands on the frame the logo completes (the accent blade's snap,
// or the ring closing): that's the "logged" beat, even with the phone silent.
// Per engineering-conventions there's no glow and no shadow; the lab's glow is
// dropped, the sparks and pulses stay.
//
// Built from Views and small SVGs so every transform runs on the UI thread:
// each blade is a full-size layer rotated about the logo's centre.
import React, { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../lib/ThemeContext';
import { RADIUS, SIZE, SPACE, fonts } from '../lib/theme';
import { haptic } from '../lib/haptics';

export type ShutterVariant = 'shutter' | 'ring';

// One blade of the DOSR-AI shutter, traced from assets/images/icon.png (1024
// canvas, centre 512,512) in the lab. The other five are this one turned 60°.
const BLADE = 'M-293,-169 L-11,-245 L40,-107 Z';
const VIEWBOX = '-340 -340 680 680';
const MARK = 44; // px
const S = MARK / 680; // viewBox unit → px
const DISC_R = 85;
const DOT_R = 26;
const RING_R = 250;
const RING_W = 62;
const RING_C = 2 * Math.PI * RING_R;
const TRAVEL = 90; // px the pill drops in from

// The lab's easing set.
const EASE = {
  out: Easing.bezier(0.22, 1, 0.36, 1),
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
  spring: Easing.bezier(0.2, 1.35, 0.4, 1),
  snap: Easing.bezier(0.3, 1.6, 0.5, 1),
  in: Easing.bezier(0.55, 0, 0.8, 0.2),
};

// When each toast is fully gone, so Celebration can size its lifetime.
export const SHUTTER_LIFETIME: Record<ShutterVariant, number> = { shutter: 3350, ring: 3000 };

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function ShutterToast({
  variant,
  title,
  body,
}: {
  variant: ShutterVariant;
  title: string;
  body?: string;
}) {
  const { colors, themeKey } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const bladeColor = themeKey === 'light' ? '#cfd8d2' : '#e6efe8';
  const discColor = '#0c0f0c';

  const pill = useSharedValue(0); // 0 hidden above → 1 in place
  const leave = useSharedValue(0); // 0 in place → 1 gone
  const kick = useSharedValue(0);
  const text = useSharedValue(0);
  const rig = useSharedValue(0); // shutter's wind: 50° → 0
  const dot = useSharedValue(variant === 'ring' ? 1 : 0);
  const pulse = useSharedValue(0);
  const disc = useSharedValue(0);
  const ringFill = useSharedValue(0);
  const ringOut = useSharedValue(0);
  const sparks = useSharedValue(0);
  const b0 = useSharedValue(0);
  const b1 = useSharedValue(0);
  const b2 = useSharedValue(0);
  const b3 = useSharedValue(0);
  const b4 = useSharedValue(0);
  const b5 = useSharedValue(0);
  const blades = [b0, b1, b2, b3, b4, b5];

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility?.(body ? `${title}. ${body}` : title);
    // The haptic marks the tap, not the end of the animation (C9 #24: it used to land on the blade
    // snap, 1.2-1.7 s after the log, and felt like a notification). This toast mounts in the same
    // tick as the log, so this is the tap.
    haptic('success');
    const t = (to: number, ms: number, easing = EASE.out, cb?: () => void) =>
      withTiming(to, { duration: ms, easing }, (done?: boolean) => {
        'worklet';
        if (done && cb) runOnJS(cb)();
      });

    if (reduced) {
      // Final frame, faded in and out.
      [dot, disc, text, rig, ...blades].forEach((v) => (v.value = 1));
      ringFill.value = 1;
      ringOut.value = 1;
      pill.value = withTiming(1, { duration: 200 });
      leave.value = withDelay(1800, withTiming(1, { duration: 200 }));
      return;
    }

    pill.value = t(1, 460, EASE.spring);

    if (variant === 'shutter') {
      text.value = withDelay(200, t(1, 300));
      dot.value = withDelay(460, withSequence(t(1.35, 130), t(1, 130)));
      disc.value = withDelay(540, t(1, 240, EASE.spring));
      rig.value = withDelay(780, t(1, 900));
      // Counterclockwise round the dial, 85 ms apart…
      [5, 4, 3, 2, 1].forEach((k, i) => {
        blades[k].value = withDelay(780 + i * 85, t(1, 380, EASE.spring));
      });
      // …and the accent blade snaps in last, harder than the rest.
      b0.value = withDelay(1325, t(1, 340, EASE.snap));
      const at = 1665;
      sparks.value = withDelay(at, t(1, 520));
      pulse.value = withDelay(at, withSequence(t(1, 180), t(0, 180)));
      kick.value = withDelay(at, withSequence(t(1, 130), t(0, 130)));
      leave.value = withDelay(at + 1300, t(1, 320, EASE.in));
    } else {
      text.value = withDelay(60, t(1, 300));
      ringFill.value = withDelay(460, t(1, 720, EASE.inOut));
      const at = 1180; // the ring closes: it breaks open into the blades
      ringOut.value = withDelay(at, t(1, 360));
      disc.value = withDelay(at, t(1, 300, EASE.spring));
      blades.forEach((b, k) => {
        b.value = withDelay(at + (k === 0 ? 70 : 0), t(1, 460, EASE.snap));
      });
      sparks.value = withDelay(at + 120, t(1, 520));
      pulse.value = withDelay(at + 120, withSequence(t(1, 180), t(0, 180)));
      kick.value = withDelay(at + 120, withSequence(t(1, 130), t(0, 130)));
      leave.value = withDelay(at + 120 + 1300, t(1, 320, EASE.in));
    }
    // Shared values are stable; this runs once per mounted toast.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pillStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pill.value, [0, 1], [0, 1], 'clamp') * (1 - leave.value),
    transform: [
      { translateY: (1 - pill.value) * -TRAVEL + leave.value * -TRAVEL },
      { scale: interpolate(pill.value, [0, 1], [0.86, 1]) - leave.value * 0.08 + kick.value * 0.035 },
    ],
  }));
  const textStyle = useAnimatedStyle(() => ({
    opacity: text.value,
    transform: [{ translateX: (1 - text.value) * -6 }],
  }));
  const rigStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${(1 - rig.value) * (variant === 'shutter' ? 50 : 0)}deg` }],
  }));
  const discStyle = useAnimatedStyle(() => ({
    opacity: variant === 'ring' ? Math.min(1, disc.value) : 1,
    transform: [{ scale: variant === 'ring' ? 0.4 + disc.value * 0.6 : disc.value }],
  }));
  const dotStyle = useAnimatedStyle(() => ({
    transform: [{ scale: dot.value * (1 + pulse.value * 0.14) }],
  }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: 1 - ringOut.value,
    transform: [{ scale: 1 + ringOut.value * 0.35 }],
  }));
  const arcProps = useAnimatedProps(() => ({ strokeDashoffset: RING_C * (1 - ringFill.value) }));

  const circle = (r: number, color: string) => ({
    position: 'absolute' as const,
    left: MARK / 2 - r * S,
    top: MARK / 2 - r * S,
    width: r * 2 * S,
    height: r * 2 * S,
    borderRadius: r * S,
    backgroundColor: color,
  });

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityRole="alert"
      style={[
        styles.pill,
        { top: insets.top + 8, backgroundColor: colors.card, borderColor: colors.emLine },
        pillStyle,
      ]}
    >
      <View style={styles.mark}>
        <Animated.View style={[StyleSheet.absoluteFill, rigStyle]}>
          {blades.map((p, k) => ( // index key: static list (blades)
            <Blade
              key={k}
              index={k}
              p={p}
              variant={variant}
              color={k === 0 ? colors.em : bladeColor}
            />
          ))}
          <Animated.View style={[circle(DISC_R, discColor), discStyle]} />
          <Animated.View style={[circle(DOT_R, colors.emHi), dotStyle]} />
        </Animated.View>
        {variant === 'ring' && (
          <Animated.View style={[StyleSheet.absoluteFill, ringStyle]}>
            {/* rotate(-90) starts at 12 o'clock; scaleX(-1) fills counterclockwise */}
            <View style={[StyleSheet.absoluteFill, { transform: [{ scaleX: -1 }, { rotate: '-90deg' }] }]}>
              <Svg width={MARK} height={MARK} viewBox={VIEWBOX}>
                <Circle r={RING_R} fill="none" stroke={colors.border} strokeWidth={RING_W} />
                <AnimatedCircle
                  r={RING_R}
                  fill="none"
                  stroke={colors.em}
                  strokeWidth={RING_W}
                  strokeLinecap="round"
                  strokeDasharray={`${RING_C} ${RING_C}`}
                  animatedProps={arcProps}
                />
              </Svg>
            </View>
          </Animated.View>
        )}
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Spark key={i} index={i} p={sparks} color={colors.emHi} />
        ))}
      </View>
      <Animated.View style={[styles.text, textStyle]}>
        <Text style={[styles.title, { color: colors.white }]} numberOfLines={1}>
          {title}
        </Text>
        {body ? (
          <Text style={[styles.body, { color: colors.mutedHi }]} numberOfLines={1}>
            {body}
          </Text>
        ) : null}
      </Animated.View>
    </Animated.View>
  );
}

// One blade: a full-size layer holding the blade at its resting angle, turned
// and scaled about the logo's centre as it lands.
function Blade({
  index,
  p,
  variant,
  color,
}: {
  index: number;
  p: SharedValue<number>;
  variant: ShutterVariant;
  color: string;
}) {
  const style = useAnimatedStyle(() => {
    const v = p.value;
    // Shutter: sweep in from +70° (the accent blade from +90°), growing from a
    // sliver. Ring: burst in from -40°, settling down from 1.45×.
    const from = variant === 'ring' ? -40 : index === 0 ? 90 : 70;
    const s0 = variant === 'ring' ? 1.45 : index === 0 ? 0.1 : 0.15;
    return {
      opacity: Math.max(0, Math.min(1, v)),
      transform: [{ rotate: `${(1 - v) * from}deg` }, { scale: s0 + (1 - s0) * v }],
    };
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Svg width={MARK} height={MARK} viewBox={VIEWBOX}>
        <Path d={BLADE} fill={color} rotation={index * 60} />
      </Svg>
    </Animated.View>
  );
}

// A spark flies out along one blade's direction and fades.
function Spark({ index, p, color }: { index: number; p: SharedValue<number>; color: string }) {
  const a = ((-150 + index * 60) * Math.PI) / 180;
  const style = useAnimatedStyle(() => {
    const r = (300 + p.value * 120) * S;
    return {
      opacity: p.value > 0 && p.value < 1 ? 1 - p.value : 0,
      transform: [
        { translateX: Math.cos(a) * r },
        { translateY: Math.sin(a) * r },
        { scale: 1 - p.value * 0.8 },
      ],
    };
  });
  return <Animated.View style={[styles.spark, { backgroundColor: color }, style]} />;
}

const styles = StyleSheet.create({
  pill: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    paddingVertical: 9, // own geometry: toast pill insets around the 9 px-inset mark
    paddingLeft: SPACE.sm,
    paddingRight: SPACE.lg,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    maxWidth: 340,
  },
  mark: { width: MARK, height: MARK },
  text: { flexShrink: 1 },
  title: { fontSize: 14.5, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.2 }, // own geometry: one-line title in the toast pill
  body: { fontSize: SIZE.xs, fontFamily: fonts.mono, marginTop: 1 },
  spark: {
    position: 'absolute',
    left: MARK / 2 - 1.4,
    top: MARK / 2 - 1.4,
    width: 2.8,
    height: 2.8,
    borderRadius: 1.4,
  },
});
