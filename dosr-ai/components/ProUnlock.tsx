// ProUnlock — "the shutter opens". The moment a purchase lands, the logo
// arrives over the screen, free's one accent blade is joined by the other
// five (a light tick each), the whole aperture holds, then the blades fly
// out along their own lines and the disc becomes an iris that opens onto the
// You're Pro screen underneath. Ported from the Pro Lab (docs/labs/pro-lab,
// phone B) with its timings; the blade is the one traced for ShutterToast.
//
// Tap anywhere to skip. Reduced motion: no sequence, straight to the screen.
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../lib/ThemeContext';
import { haptic } from '../lib/haptics';

// One blade of the DOSR-AI shutter (assets/images/icon.png, 1024 canvas,
// centre 512,512); the other five are this one turned 60°. Same numbers as
// components/ShutterToast.tsx.
export const BLADE = 'M-293,-169 L-11,-245 L40,-107 Z';
export const VIEWBOX = '-340 -340 680 680';
const DISC_R = 85;
const DOT_R = 26;
const GLOW_R = 260;

const RIG = 220; // px, the lab's rig size
const S = RIG / 680;
const RIG_Y = 0.385; // the rig's centre, as a fraction of the screen height
// The iris: a ring whose border IS the shade. Its hole starts at the disc
// and the whole thing scales up until the hole is bigger than the screen.
const HOLE = 60;
const RING_BORDER = 1500;
const HOLE_SCALE_END = 48;

const EASE = {
  out: Easing.bezier(0.22, 1, 0.36, 1),
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
  spring: Easing.bezier(0.2, 1.35, 0.4, 1),
  in: Easing.bezier(0.55, 0, 0.8, 0.2),
};

// The beats, in ms from mount (the lab's unlock()).
const T_CHARGE = 320;
const T_HOLD = T_CHARGE + 5 * 110;
const T_OPEN = T_HOLD + 380;
const T_DONE = T_OPEN + 720;

// The static mark: the full logo at rest, for brand rows. `px` is its size.
export const LogoMark = React.memo(function LogoMark({ px, accent, blade, disc, dot }: { px: number; accent: string; blade: string; disc: string; dot: string }) {
  const s = px / 680;
  const circle = (r: number, color: string) => ({
    position: 'absolute' as const,
    left: px / 2 - r * s,
    top: px / 2 - r * s,
    width: r * 2 * s,
    height: r * 2 * s,
    borderRadius: r * s,
    backgroundColor: color,
  });
  return (
    <View style={{ width: px, height: px }}>
      <Svg width={px} height={px} viewBox={VIEWBOX}>
        {[0, 1, 2, 3, 4, 5].map((k) => (
          <Path key={k} d={BLADE} fill={k === 0 ? accent : blade} rotation={k * 60} />
        ))}
      </Svg>
      <View style={circle(DISC_R, disc)} />
      <View style={circle(DOT_R, dot)} />
    </View>
  );
});

export function ProUnlock({
  onReveal,
  onDone,
}: {
  // The iris starts opening: mount the screen underneath now.
  onReveal: () => void;
  // The overlay is fully gone.
  onDone: () => void;
}) {
  const { colors, themeKey } = useTheme();
  const reduced = useReducedMotion();
  const bladeColor = themeKey === 'light' ? '#cfd8d2' : '#e6efe8';
  const discColor = '#0c0f0c';
  const [box, setBox] = useState({ w: 0, h: 0 });

  const rigIn = useSharedValue(0);
  const rigRot = useSharedValue(-30);
  const b1 = useSharedValue(0);
  const b2 = useSharedValue(0);
  const b3 = useSharedValue(0);
  const b4 = useSharedValue(0);
  const b5 = useSharedValue(0);
  const charged = [b1, b2, b3, b4, b5];
  const p1 = useSharedValue(1);
  const p2 = useSharedValue(1);
  const p3 = useSharedValue(1);
  const p4 = useSharedValue(1);
  const p5 = useSharedValue(1);
  const pulses = [p1, p2, p3, p4, p5];
  const glow = useSharedValue(0);
  const glowScale = useSharedValue(0.6);
  const dot = useSharedValue(1);
  const dotOut = useSharedValue(0);
  const disc = useSharedValue(1);
  const out = useSharedValue(0);
  const hole = useSharedValue(1);
  const shade = useSharedValue(1);

  const revealed = useRef(false);
  const finished = useRef(false);
  const reveal = () => {
    if (revealed.current) return;
    revealed.current = true;
    onReveal();
  };
  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    reveal();
    onDone();
  };

  useEffect(() => {
    if (reduced) {
      finish();
      return;
    }
    const t = (to: number, ms: number, easing = EASE.out) => withTiming(to, { duration: ms, easing });
    // Arrive
    rigIn.value = t(1, 320, EASE.spring);
    // Charge: wind back and settle while the blades turn accent, one at a time
    rigRot.value = withDelay(T_CHARGE, t(0, 900));
    charged.forEach((v, i) => {
      v.value = withDelay(T_CHARGE + i * 110, t(1, 180));
    });
    pulses.forEach((v, i) => {
      v.value = withDelay(T_CHARGE + i * 110, withSequence(t(1.07, 130), t(1, 130)));
    });
    // Hold
    glow.value = withDelay(T_HOLD, t(0.9, 420));
    glowScale.value = withDelay(T_HOLD, t(1.1, 420));
    dot.value = withDelay(T_HOLD, withSequence(t(1.6, 210), t(1.3, 210)));
    // Open
    out.value = withDelay(T_OPEN, t(1, 620, EASE.inOut));
    glow.value = withDelay(T_OPEN, t(0, 600));
    glowScale.value = withDelay(T_OPEN, t(2.2, 600));
    dotOut.value = withDelay(T_OPEN, t(1, 260, EASE.in));
    disc.value = withDelay(T_OPEN + 40, t(0, 200, EASE.in));
    shade.value = withDelay(T_OPEN, t(0, 1));
    hole.value = withDelay(T_OPEN, t(HOLE_SCALE_END, 720));

    const timers = [
      ...[0, 1, 2, 3, 4].map((i) => setTimeout(() => haptic('tick'), T_CHARGE + i * 110)),
      setTimeout(() => {
        haptic('success');
        reveal();
      }, T_OPEN),
      setTimeout(finish, T_DONE),
    ];
    return () => timers.forEach(clearTimeout);
    // Runs once per mount; the shared values are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rigStyle = useAnimatedStyle(() => ({
    opacity: rigIn.value,
    transform: [{ scale: 0.86 + 0.14 * rigIn.value }, { rotate: `${rigRot.value}deg` }],
  }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: glow.value,
    transform: [{ scale: glowScale.value }],
  }));
  const discStyle = useAnimatedStyle(() => ({ opacity: disc.value }));
  const dotStyle = useAnimatedStyle(() => ({
    opacity: 1 - dotOut.value,
    transform: [{ scale: dot.value * (1 - dotOut.value) }],
  }));
  const holeStyle = useAnimatedStyle(() => ({ transform: [{ scale: hole.value }] }));
  const shadeStyle = useAnimatedStyle(() => ({ opacity: shade.value }));

  const cx = box.w / 2;
  const cy = box.h * RIG_Y;
  const circle = (r: number, color: string) => ({
    position: 'absolute' as const,
    left: RIG / 2 - r * S,
    top: RIG / 2 - r * S,
    width: r * 2 * S,
    height: r * 2 * S,
    borderRadius: r * S,
    backgroundColor: color,
  });

  return (
    <Pressable
      onPress={finish}
      onLayout={(e: LayoutChangeEvent) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={StyleSheet.absoluteFill}
      accessibilityLabel="Pro unlocked. Tap to continue."
    >
      {/* The shade: solid until the iris takes over, then the ring's border */}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }, shadeStyle]} pointerEvents="none" />
      {box.w > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              left: cx - HOLE / 2 - RING_BORDER,
              top: cy - HOLE / 2 - RING_BORDER,
              width: HOLE + 2 * RING_BORDER,
              height: HOLE + 2 * RING_BORDER,
              borderRadius: HOLE / 2 + RING_BORDER,
              borderWidth: RING_BORDER,
              borderColor: colors.bg,
            },
            holeStyle,
          ]}
        />
      )}
      {box.w > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[{ position: 'absolute', left: cx - RIG / 2, top: cy - RIG / 2, width: RIG, height: RIG }, rigStyle]}
        >
          <Animated.View style={[circle(GLOW_R, colors.emGlow), glowStyle]} />
          {[0, 1, 2, 3, 4, 5].map((k) => (
            <Blade
              key={k}
              index={k}
              charged={k === 0 ? null : charged[k - 1]}
              pulse={k === 0 ? null : pulses[k - 1]}
              out={out}
              accent={colors.em}
              neutral={bladeColor}
            />
          ))}
          <Animated.View style={[circle(DISC_R, discColor), discStyle]} />
          <Animated.View style={[circle(DOT_R, colors.emHi), dotStyle]} />
        </Animated.View>
      )}
    </Pressable>
  );
}

// One blade: a full-size layer turned to its place on the dial. It charges
// (neutral → accent, a small pulse), then flies out along its own line.
function Blade({
  index,
  charged,
  pulse,
  out,
  accent,
  neutral,
}: {
  index: number;
  charged: SharedValue<number> | null;
  pulse: SharedValue<number> | null;
  out: SharedValue<number>;
  accent: string;
  neutral: string;
}) {
  const layer = useAnimatedStyle(() => ({
    opacity: 1 - out.value,
    transform: [
      { rotate: `${index * 60}deg` },
      { scale: pulse ? pulse.value : 1 },
      { translateX: -260 * S * out.value },
      { translateY: -300 * S * out.value },
      { rotate: `${28 * out.value}deg` },
    ],
  }));
  const accentStyle = useAnimatedStyle(() => ({ opacity: charged ? charged.value : 1 }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, layer]}>
      {charged && (
        <Svg width={RIG} height={RIG} viewBox={VIEWBOX} style={StyleSheet.absoluteFill}>
          <Path d={BLADE} fill={neutral} />
        </Svg>
      )}
      <Animated.View style={[StyleSheet.absoluteFill, accentStyle]}>
        <Svg width={RIG} height={RIG} viewBox={VIEWBOX}>
          <Path d={BLADE} fill={accent} />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}
