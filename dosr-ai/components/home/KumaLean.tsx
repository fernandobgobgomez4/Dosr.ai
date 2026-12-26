// Kuma leans out from behind the card you should log next (his pick 12-26: "behind the card").
// One whole drawing of him, never cut parts: the card itself hides the rest. He peeks first, then leans out with
// a wave, and the card tips a hair as he pushes past it.
// He moves from card to card at random (his 12-26 ask); the headline above the Hand is him talking about
// the card he's at. A tap on him opens his card (KumaCard). Suits show there and on his hops.
import React, { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, { Easing, Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { Pressable } from '../Pressable';
import { haptic } from '../../lib/haptics';
import { MOTION } from '../../lib/motion';
import { useCalmMotion, stopLoop } from '../../lib/useCalmMotion';
import { inkOn } from '../nutrition/kit';
import { KUMA_COLOR, RADIUS, SPACE } from '../../lib/theme';
import { Icon } from '../Icon';
import { quadP } from './quadMotion';
import type { HandKey } from './TodayHand';

type Pose = { art: number; /** Eyes shut. */ shut?: number; /** width / height */ ar: number; /** Height, in heads. */ tall: number; /** How far his middle sits past the card's edge, in heads. */ x: number; /** His middle, down the card. */ y: number; tilt: number };
const WAVE: Pose = { art: require('../../assets/mascot/lean-wave.png'), ar: 246 / 257, tall: 1.55, x: 0.06, y: 0.3, tilt: 8 };
const LOOKS = {
  a: { art: require('../../assets/mascot/lean-body.png'), shut: require('../../assets/mascot/lean-body-blink.png'), ar: 330 / 415, tall: 1.69, x: 0.13, y: 0.305, tilt: 27 },
  b: { art: require('../../assets/mascot/lean-flex.png'), ar: 274 / 287, tall: 1.56, x: 0.08, y: 0.31, tilt: 35 },
  c: WAVE,
} satisfies Record<string, Pose>;
const LOOK: keyof typeof LOOKS = 'a';
/** How wide his head is drawn. */
const HEAD_MAX = 71;
const headOf = (room: number) => Math.min(HEAD_MAX, Math.round(room * 1.29));
/** Beside the card he needs this much screen, or he stays in his corner (a 320 phone). */
const ROOM_MIN = 38;
/** The Hand deals itself in first. */
const AFTER_DEAL_MS = 1050;
const NEXT_MS = 260;
const PEEK_MS = 300;
const LOOK_MS = 420;

export const kumaRoom = (winW: number, w: number, gap: number) => (winW - (2 * w + gap)) / 2 >= ROOM_MIN;

/** Where he is: a random card, then another every so often. `hold` keeps him at one (the first log). */
const STAY_MS = [25000, 45000];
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

/** out: 0 hidden behind the card, 0.42 a peek, 1 leaning out. */
export type Lean = { out: SharedValue<number>; hop: SharedValue<number> };

export function useKumaLean(on: boolean, happyN: number): Lean {
  const calm = useCalmMotion();
  const out = useSharedValue(0);
  const hop = useSharedValue(0);
  const first = useRef(true);
  useEffect(() => {
    if (!on) {
      out.value = withTiming(0, { duration: MOTION.duration.fast, easing: Easing.in(Easing.quad) });
      return;
    }
    const wait = first.current ? AFTER_DEAL_MS : NEXT_MS;
    first.current = false;
    if (calm) {
      out.value = withTiming(1, { duration: 200 });
      return;
    }
    out.value = withDelay(wait, withSequence(
      withTiming(0.42, { duration: PEEK_MS, easing: Easing.out(Easing.cubic) }), // ears and one eye
      withTiming(0.38, { duration: LOOK_MS }), // looks
      withSpring(1, MOTION.character.kumaLean),
    ));
  }, [on, calm, out]);
  useEffect(() => {
    if (!happyN || calm) return;
    hop.value = withSequence(withTiming(1, { duration: 130, easing: Easing.out(Easing.quad) }), withSpring(0, MOTION.character.hop), withDelay(80, withTiming(1, { duration: 120 })), withSpring(0, MOTION.character.hop));
  }, [happyN, calm, hop]);
  return { out, hop };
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

/** He says hello with a wave: the first time he comes out, then now and then. */
let visits = 0;
const WAVE_MS = 1900;
/** He ducks behind the card to change pose, so it never snaps in view. */
const DUCK_MS = 150;

export function KumaHead({ lean, side, w, h, room, lit, happy, gift, on, onPress }: Spot & { happy: boolean; gift: boolean; /** Leaning out, on screen: his small moves run. */ on: boolean; onPress: () => void }) {
  const calm = useCalmMotion();
  const edge = lit ? Math.round(w * 0.06) : 0;
  const S = headOf(room - edge);
  const [waving, setWaving] = useState(false);
  const [posed, setPosed] = useState(false); // the wave drawing is up
  const greeted = useRef(false);
  const duck = useSharedValue(0);
  const breathe = useSharedValue(0);
  const blink = useSharedValue(0);
  const glance = useSharedValue(0);
  const wag = useSharedValue(0);
  const wave = waving || happy;
  const look: Pose = LOOKS[LOOK];
  const pose = posed ? WAVE : look;
  const H = Math.round(S * pose.tall);
  const W = Math.round(H * pose.ar);
  // Counted when he really leans out, not when he's put behind a card, and timed from when he's fully out.
  useEffect(() => {
    if (!on || calm || greeted.current) return;
    greeted.current = true;
    const n = visits++;
    if (n % 3) return;
    setWaving(true);
    const t = setTimeout(() => setWaving(false), (n ? NEXT_MS : AFTER_DEAL_MS) + PEEK_MS + LOOK_MS + WAVE_MS);
    return () => {
      clearTimeout(t);
      setWaving(false);
    };
  }, [on, calm]);
  useEffect(() => {
    if (wave === posed) return;
    if (!calm) duck.value = withSequence(withTiming(1, { duration: DUCK_MS, easing: Easing.in(Easing.quad) }), withDelay(40, withSpring(0, MOTION.character.kumaLean)));
    const t = setTimeout(() => setPosed(wave), calm ? 0 : DUCK_MS + 10);
    return () => clearTimeout(t);
  }, [wave, posed, calm, duck]);
  useEffect(() => {
    if (!wave || calm || !on) return;
    wag.value = withRepeat(withSequence(withTiming(1, { duration: 170, easing: Easing.inOut(Easing.quad) }), withTiming(-1, { duration: 170, easing: Easing.inOut(Easing.quad) })), -1, true);
    return () => {
      stopLoop(wag, 0);
    };
  }, [wave, calm, on, wag]);
  useEffect(() => {
    if (calm || !on) {
      stopLoop(breathe, 0);
      stopLoop(blink, 0);
      stopLoop(glance, 0);
      return;
    }
    breathe.value = withRepeat(withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.sin) }), -1, true);
    blink.value = withRepeat(withSequence(withDelay(3700, withTiming(1, { duration: 1 })), withDelay(120, withTiming(0, { duration: 1 })), withDelay(160, withTiming(1, { duration: 1 })), withDelay(100, withTiming(0, { duration: 1 }))), -1);
    // Now and then he looks down at the card, then back at you.
    glance.value = withRepeat(withSequence(withDelay(5200, withSpring(1, MOTION.character.kumaLean)), withDelay(900, withSpring(0, MOTION.character.kumaLean))), -1);
  }, [calm, on, breathe, blink, glance]);
  const rise = lit ? 14 : 0;
  const { x: px, tilt } = pose;
  const body = useAnimatedStyle(() => {
    const o = lean.out.value * (1 - 0.8 * duck.value);
    return {
      opacity: interpolate(quadP.value, [0, 0.35], [1, 0], Extrapolation.CLAMP) * (o < 0.02 ? 0 : 1),
      transform: [
        { translateX: interpolate(o, [0, 0.42, 1], [-S * 1.05, -S * 0.42, S * px], Extrapolation.EXTEND) - glance.value * 2 },
        { translateY: -1.6 * breathe.value - 7 * lean.hop.value + 4 * (1 - o) },
        { rotate: `${interpolate(o, [0, 0.42, 1], [tilt * 0.3, tilt * 0.55, tilt], Extrapolation.EXTEND) - 4 * glance.value + 3 * lean.hop.value + 3 * wag.value}deg` },
        { scaleY: 1 + 0.012 * breathe.value },
      ],
    };
  }, [S, px, tilt]);
  const seen = useAnimatedStyle(() => ({ opacity: interpolate(quadP.value, [0, 0.35], [1, 0], Extrapolation.CLAMP) * Math.min(1, lean.out.value * 2) }));
  const open = useAnimatedStyle(() => ({ opacity: blink.value > 0.5 ? 0 : 1 }));
  const shut = useAnimatedStyle(() => ({ opacity: blink.value > 0.5 ? 1 : 0 }));
  return (
    // Mirrored as a whole for the left column, so there is one drawing and one set of moves.
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, side < 0 ? { transform: [{ scaleX: -1 }] } : null]}>
      <Animated.View style={[{ position: 'absolute', left: w + edge - W / 2, top: Math.round(h * pose.y - H / 2) - rise, width: W, height: H }, body]}>
        <Pressable feel="none" onPress={() => { haptic('light'); onPress(); }} accessibilityRole="button" accessibilityLabel={gift ? 'Kuma has a gift for you. Tap to open it' : 'Kuma. Ask him anything'} style={{ width: W, height: H }}>
          <Animated.View style={[StyleSheet.absoluteFill, pose.shut ? open : null]}><Image source={pose.art} style={{ width: W, height: H }} resizeMode="contain" /></Animated.View>
          {pose.shut ? <Animated.View style={[StyleSheet.absoluteFill, shut]}><Image source={pose.shut} style={{ width: W, height: H }} resizeMode="contain" /></Animated.View> : null}
        </Pressable>
      </Animated.View>
      {gift && (
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: w + edge + SPACE.sm, top: h * pose.y + S * 0.72 - rise, width: 20, height: 20, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: KUMA_COLOR }, seen]}>
          <Icon name="spark" size={12} color={inkOn(KUMA_COLOR)} strokeWidth={2.4} />
        </Animated.View>
      )}
    </View>
  );
}
