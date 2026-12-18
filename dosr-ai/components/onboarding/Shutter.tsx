// Onboarding's shutter pieces (lab EyViHUJiWgYTe1H4xQ95uR, v5). The logo is the
// swept six-blade shutter from assets/images/icon.png (traced in the Toast Lab):
// blade `M-293,-169 L-11,-245 L40,-107 Z` on a -340..340 box, rotated k·60°,
// disc r85, dot r26.
//   - ShutterMark: the static mark, `lit` blades in the accent.
//   - ShutterWatermark: a 600pt mark behind every question, centred on the top-
//     right corner. A blade lights per answer and it turns 60° per step.
//   - ShutterFinale: the end of onboarding instead of confetti. The blades
//     close over the screen, the dot pulses, then they fly out and a ring
//     ripples, revealing the user's file underneath.
import React, { useEffect } from 'react';
import { MOTION } from '../../lib/motion';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import {  } from '../../lib/theme';
import { useTheme } from '../../lib/ThemeContext';
import { haptic } from '../../lib/haptics';

export const BLADE = 'M-293,-169 L-11,-245 L40,-107 Z';
export const DIM = '#2a2a31';
export const DISC = '#0c0f0c';

export function ShutterMark({ size, lit, core = true }: { size: number; lit: number; core?: boolean }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="-340 -340 680 680">
      {[0, 1, 2, 3, 4, 5].map((k) => (
        <Path key={k} d={BLADE} transform={`rotate(${k * 60})`} fill={k < lit ? colors.em : DIM} />
      ))}
      {core && (
        <>
          <Circle r={85} fill={DISC} />
          <Circle r={26} fill={lit >= 6 ? colors.emHi : DIM} />
        </>
      )}
    </Svg>
  );
}

/** The welcome screen's mark: opens once from a small twisted state. */
export function ShutterOpen({ size, reduced }: { size: number; reduced: boolean }) {
  const t = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (!reduced) t.value = withTiming(1, { duration: 1100, easing: Easing.bezier(0.5, 0, 0.2, 1) });
  }, [reduced, t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value,
    transform: [{ rotate: `${(1 - t.value) * -120}deg` }, { scale: 0.2 + 0.8 * t.value }],
  }));
  return (
    <Animated.View style={[{ width: size, height: size }, style]}>
      <ShutterMark size={size} lit={6} />
    </Animated.View>
  );
}

const WM = 600;
export function ShutterWatermark({ lit, step, visible }: { lit: number; step: number; visible: boolean }) {
  const { colors } = useTheme();
  const rot = useSharedValue(step * 60);
  const op = useSharedValue(visible ? 1 : 0);
  useEffect(() => {
    rot.value = withSpring(step * 60, MOTION.character.watermark);
  }, [step, rot]);
  useEffect(() => {
    op.value = withTiming(visible ? 1 : 0, { duration: 500 });
  }, [visible, op]);
  const style = useAnimatedStyle(() => ({ opacity: op.value, transform: [{ rotate: `${rot.value}deg` }] }));
  return (
    <Animated.View pointerEvents="none" style={[styles.wm, style]}>
      <Svg width={WM} height={WM} viewBox="-340 -340 680 680">
        {[0, 1, 2, 3, 4, 5].map((k) => (
          <Path
            key={k}
            d={BLADE}
            transform={`rotate(${k * 60})`}
            fill={k < lit ? colors.em : colors.ink}
            fillOpacity={k < lit ? 0.18 : 0.045}
          />
        ))}
      </Svg>
    </Animated.View>
  );
}

// ── Finale ──────────────────────────────────────────────────────────────────
const F = 300; // the closed shutter's size on screen
const IN_MS = 620;
const OUT_AT = 1000;

function FinaleBlade({ k, t, color }: { k: number; t: SharedValue<number>; color: string }) {
  // t: 0 = far out and twisted, 1 = closed, 2 = flown out past the screen.
  const style = useAnimatedStyle(() => {
    const v = t.value;
    const rot = v <= 1 ? -140 * (1 - v) : 80 * (v - 1);
    const scale = v <= 1 ? 2.8 - 1.8 * v : 1 + 3.5 * (v - 1);
    const opacity = v <= 1 ? v : 2 - v;
    return { opacity, transform: [{ rotate: `${rot}deg` }, { scale }] };
  });
  return (
    <Animated.View style={[styles.layer, style]}>
      <Svg width={F} height={F} viewBox="-340 -340 680 680">
        <Path d={BLADE} transform={`rotate(${k * 60})`} fill={color} />
      </Svg>
    </Animated.View>
  );
}

export function ShutterFinale({ onDone }: { onDone: () => void }) {
  const { colors } = useTheme();
  const veil = useSharedValue(0);
  const t = useSharedValue(0);
  const disc = useSharedValue(0);
  const dot = useSharedValue(0);
  const ring = useSharedValue(0);

  useEffect(() => {
    veil.value = withSequence(
      withTiming(1, { duration: 340 }),
      withDelay(720, withTiming(0, { duration: 640 }, (f) => f && runOnJS(onDone)())),
    );
    t.value = withSequence(
      withTiming(1, { duration: IN_MS, easing: Easing.bezier(0.2, 0.9, 0.3, 1) }),
      withDelay(OUT_AT - IN_MS, withTiming(2, { duration: 650, easing: Easing.bezier(0.5, 0, 0.8, 0.4) })),
    );
    disc.value = withSequence(
      withDelay(250, withTiming(1, { duration: 420 })),
      withDelay(380, withTiming(0, { duration: 380, easing: Easing.in(Easing.quad) })),
    );
    dot.value = withDelay(
      300,
      withSequence(
        withTiming(1, { duration: 375 }),
        withTiming(1.7, { duration: 310 }),
        withTiming(1, { duration: 310 }),
        withTiming(0, { duration: 255 }),
      ),
    );
    ring.value = withDelay(1050, withTiming(1, { duration: 800, easing: Easing.bezier(0.1, 0.6, 0.3, 1) }));
    const timers = [
      setTimeout(() => haptic('heavy'), 560),
      setTimeout(() => haptic('success'), 1080),
    ];
    return () => timers.forEach(clearTimeout);
  }, [veil, t, disc, dot, ring, onDone]);

  const veilStyle = useAnimatedStyle(() => ({ opacity: veil.value }));
  const discStyle = useAnimatedStyle(() => ({ transform: [{ scale: disc.value }] }));
  const dotStyle = useAnimatedStyle(() => ({ transform: [{ scale: dot.value }] }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: ring.value === 0 ? 0 : 0.9 * (1 - ring.value),
    transform: [{ scale: 1 + 6 * ring.value }],
  }));

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: colors.bg }, veilStyle]}>
      <View style={{ width: F, height: F }}>
        {[0, 1, 2, 3, 4, 5].map((k) => (
          <FinaleBlade key={k} k={k} t={t} color={k === 0 ? colors.em : '#d4d4d8'} />
        ))}
        <View style={[styles.layer, styles.center]}>
          <Animated.View style={[{ width: F * (170 / 680), height: F * (170 / 680), borderRadius: F, backgroundColor: DISC }, discStyle]} />
        </View>
        <View style={[styles.layer, styles.center]}>
          <Animated.View style={[{ width: F * (52 / 680), height: F * (52 / 680), borderRadius: F, backgroundColor: colors.emHi }, dotStyle]} />
        </View>
        <View style={[styles.layer, styles.center]}>
          <Animated.View
            style={[{ width: F * (180 / 680), height: F * (180 / 680), borderRadius: F, borderWidth: 3, borderColor: colors.em }, ringStyle]}
          />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wm: { position: 'absolute', top: -WM / 2 + 50, right: -WM / 2, width: WM, height: WM },
  layer: { position: 'absolute', top: 0, left: 0, width: F, height: F },
  center: { alignItems: 'center', justifyContent: 'center' },
});
