// Kuma leans out from behind the card you should log next (his pick 12-26: "behind the card").
// He stands behind it, whole (his peek face on his proud body), with one paw over its edge and the card's
// shadow on him. He peeks first, grabs the edge, then leans out, and the card tips a hair as he pulls on it.
// He moves from card to card at random (his 12-26 ask); the headline above the Hand is him talking about
// the card he's at. A tap on him opens his card (KumaCard). Suits show there and on his hops.
import React, { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, { Easing, Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { Pressable } from '../Pressable';
import { haptic } from '../../lib/haptics';
import { MOTION } from '../../lib/motion';
import { useCalmMotion, stopLoop } from '../../lib/useCalmMotion';
import { SPACE } from '../../lib/theme';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { quadP } from './quadMotion';
import type { HandKey } from './TodayHand';

const BODY = require('../../assets/mascot/lean-body.png');
const BLINK = require('../../assets/mascot/lean-body-blink.png');
const PAW = require('../../assets/mascot/lean-paw.png');
/** His head's width; the whole of him is drawn to it (the art is 1.36 heads wide, 1.7 tall). */
const HEAD_MAX = 71;
const headOf = (room: number) => Math.min(HEAD_MAX, Math.round(room * 1.29));
/** Beside the card he needs this much screen, or he stays in his corner (a 320 phone). */
const ROOM_MIN = 38;
/** The Hand deals itself in first. */
const AFTER_DEAL_MS = 1050;

export const kumaRoom = (winW: number, w: number, gap: number) => (winW - (2 * w + gap)) / 2 >= ROOM_MIN;

/** Where he is: a random card, then another every so often. `hold` keeps him at one (the first log). */
const STAY_MS = [9000, 15000];
export function useKumaCard(keys: HandKey[], hold: HandKey | null, on: boolean): HandKey | null {
  const calm = useCalmMotion();
  const list = keys.join();
  const [at, setAt] = useState<HandKey | null>(null);
  const [visit, setVisit] = useState(0);
  // Every time Home comes back he's somewhere new.
  useEffect(() => {
    if (on) setVisit((v) => v + 1);
  }, [on]);
  useEffect(() => {
    if (!list) return;
    const all = list.split(',') as HandKey[];
    const move = () => setAt((now) => {
      const other = all.filter((k) => k !== now);
      return other.length ? other[Math.floor(Math.random() * other.length)] : all[0];
    });
    if (visit) move();
  }, [visit, list]);
  useEffect(() => {
    if (!on || hold || calm || !at) return;
    const all = list.split(',') as HandKey[];
    const t = setTimeout(() => {
      const other = all.filter((k) => k !== at);
      if (other.length) setAt(other[Math.floor(Math.random() * other.length)]);
    }, STAY_MS[0] + Math.random() * (STAY_MS[1] - STAY_MS[0]));
    return () => clearTimeout(t);
  }, [on, hold, calm, at, list]);
  if (hold && keys.includes(hold)) return hold;
  return at && keys.includes(at) ? at : keys[0] ?? null;
}

/** out: 0 hidden behind the card, 0.42 a peek, 1 leaning out. paw: 0..1 its grip. */
export type Lean = { out: SharedValue<number>; paw: SharedValue<number>; hop: SharedValue<number> };

export function useKumaLean(on: boolean, happyN: number): Lean {
  const calm = useCalmMotion();
  const out = useSharedValue(0);
  const paw = useSharedValue(0);
  const hop = useSharedValue(0);
  const first = useRef(true);
  useEffect(() => {
    if (!on) {
      out.value = withTiming(0, { duration: MOTION.duration.fast, easing: Easing.in(Easing.quad) });
      paw.value = withTiming(0, { duration: MOTION.duration.fast });
      return;
    }
    const wait = first.current ? AFTER_DEAL_MS : 260;
    first.current = false;
    if (calm) {
      out.value = withTiming(1, { duration: 200 });
      paw.value = withTiming(1, { duration: 200 });
      return;
    }
    out.value = withDelay(wait, withSequence(
      withTiming(0.42, { duration: 300, easing: Easing.out(Easing.cubic) }), // ears and one eye
      withTiming(0.38, { duration: 420 }), // looks
      withSpring(1, MOTION.character.kumaLean),
    ));
    paw.value = withDelay(wait + 520, withSpring(1, MOTION.character.kumaGrip));
  }, [on, calm, out, paw]);
  useEffect(() => {
    if (!happyN || calm) return;
    hop.value = withSequence(withTiming(1, { duration: 130, easing: Easing.out(Easing.quad) }), withSpring(0, MOTION.character.hop), withDelay(80, withTiming(1, { duration: 120 })), withSpring(0, MOTION.character.hop));
  }, [happyN, calm, hop]);
  return { out, paw, hop };
}

/** The card he's holding tips toward its other side as he pulls himself out. */
export function KumaTip({ lean, side, children }: { lean: Lean; side: 1 | -1; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => {
    const t = Math.max(0, lean.out.value - 0.4) / 0.6;
    const q = 1 - Math.min(1, quadP.value * 3);
    return { transform: [{ translateX: -4 * side * t * q }, { rotate: `${-1.3 * side * t * q}deg` }] };
  });
  return <Animated.View style={[{ transformOrigin: '50% 100%' }, style]}>{children}</Animated.View>;
}

type Spot = { lean: Lean; side: 1 | -1; w: number; h: number; room: number; /** The lit card is bigger and raised. */ lit: boolean };

export function KumaHead({ lean, side, w, h, room, lit, happy, onPress }: Spot & { happy: boolean; onPress: () => void }) {
  const calm = useCalmMotion();
  const S = headOf(room);
  const W = Math.round(S * 1.36);
  const H = Math.round(S * 1.702);
  const breathe = useSharedValue(0);
  const blink = useSharedValue(0);
  const glance = useSharedValue(0);
  useEffect(() => {
    if (calm) {
      stopLoop(breathe, 0);
      stopLoop(blink, 0);
      stopLoop(glance, 0);
      return;
    }
    breathe.value = withRepeat(withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.sin) }), -1, true);
    blink.value = withRepeat(withSequence(withDelay(3700, withTiming(1, { duration: 1 })), withDelay(120, withTiming(0, { duration: 1 })), withDelay(160, withTiming(1, { duration: 1 })), withDelay(100, withTiming(0, { duration: 1 }))), -1);
    // Now and then he looks down at the card, then back at you.
    glance.value = withRepeat(withSequence(withDelay(5200, withSpring(1, MOTION.character.kumaLean)), withDelay(900, withSpring(0, MOTION.character.kumaLean))), -1);
  }, [calm, breathe, blink, glance]);
  const edge = lit ? Math.round(w * 0.06) : 0;
  const rise = lit ? 14 : 0;
  const body = useAnimatedStyle(() => {
    const o = lean.out.value;
    const x = interpolate(o, [0, 0.42, 1], [-S * 1.05, -S * 0.42, S * 0.12], Extrapolation.EXTEND);
    return {
      opacity: interpolate(quadP.value, [0, 0.35], [1, 0], Extrapolation.CLAMP) * (o < 0.02 ? 0 : 1),
      transform: [
        { translateX: x - glance.value * 3 },
        { translateY: -1.6 * breathe.value - 9 * lean.hop.value + 4 * (1 - o) },
        { rotate: `${interpolate(o, [0, 0.42, 1], [0, 3, 10], Extrapolation.EXTEND) - 5 * glance.value + 3 * lean.hop.value}deg` },
        { scaleY: 1 + 0.012 * breathe.value },
      ],
    };
  });
  const shade = useAnimatedStyle(() => ({ opacity: interpolate(quadP.value, [0, 0.35], [1, 0], Extrapolation.CLAMP) * Math.min(1, lean.out.value * 2) }));
  const open = useAnimatedStyle(() => ({ opacity: happy || blink.value > 0.5 ? 0 : 1 }));
  const shut = useAnimatedStyle(() => ({ opacity: happy || blink.value > 0.5 ? 1 : 0 }));
  return (
    // Mirrored as a whole for the left column, so there is one drawing and one set of moves.
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, side < 0 ? { transform: [{ scaleX: -1 }] } : null]}>
      <Animated.View style={[{ position: 'absolute', left: w + edge - W / 2, top: Math.round(h * 0.09) - rise, width: W, height: H, transformOrigin: '40% 100%' }, body]}>
        <Pressable feel="none" onPress={() => { haptic('light'); onPress(); }} accessibilityRole="button" accessibilityLabel="Kuma. Ask him anything" style={{ width: W, height: H }}>
          <Animated.View style={[StyleSheet.absoluteFill, open]}><Image source={BODY} style={{ width: W, height: H }} resizeMode="contain" /></Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, shut]}><Image source={BLINK} style={{ width: W, height: H }} resizeMode="contain" /></Animated.View>
        </Pressable>
      </Animated.View>
      {/* The card's shadow on him, so he reads as behind it. On the dark page beside him it can't be seen. */}
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: w + edge - 6, top: SPACE.lg - rise, width: 22, height: h - SPACE.xl }, shade]}>
        <Svg width={22} height={h - SPACE.xl}>
          <Defs><LinearGradient id="kuma-shadow" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor="#000" stopOpacity={0.62} /><Stop offset="1" stopColor="#000" stopOpacity={0} /></LinearGradient></Defs>
          <Rect width={22} height={h - SPACE.xl} fill="url(#kuma-shadow)" />
        </Svg>
      </Animated.View>
    </View>
  );
}

export function KumaPaw({ lean, side, w, h, room, lit }: Spot) {
  const S = headOf(room);
  const pw = Math.round(S * 0.24);
  const ph = Math.round(S * 0.365);
  const edge = lit ? Math.round(w * 0.06) : 0;
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(quadP.value, [0, 0.2], [1, 0], Extrapolation.CLAMP) * Math.min(1, lean.paw.value * 4),
    transform: [
      { translateX: (1 - lean.paw.value) * 14 - 4 * Math.max(0, lean.out.value - 0.4) / 0.6 },
      { translateY: -2 * lean.hop.value },
      { rotate: `${-6 + (1 - lean.paw.value) * 24}deg` },
      { scale: 0.7 + 0.3 * lean.paw.value },
    ],
  }));
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 4 }, side < 0 ? { transform: [{ scaleX: -1 }] } : null]}>
      <Animated.View style={[{ position: 'absolute', left: w + edge - pw * 0.7, top: Math.round(h * 0.09) + S * 1.02 - (lit ? 14 : 0), width: pw, height: ph }, style]}>
        {/* Its own small shadow on the card. */}
        <Image testID="paw-shadow" source={PAW} style={{ position: 'absolute', left: -1, top: 2, width: pw, height: ph, tintColor: '#000', opacity: 0.4 }} resizeMode="contain" />
        <Image source={PAW} style={{ width: pw, height: ph }} resizeMode="contain" />
      </Animated.View>
    </View>
  );
}
