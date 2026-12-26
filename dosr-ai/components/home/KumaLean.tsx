// Kuma leans out from behind the card you should log next (his pick 12-26: "behind the card").
// One whole drawing of him, never cut parts: the card itself hides the rest. In a suit, it's the suit's drawing.
// He peeks first, then leans out, and the card tips a hair as he pushes past it.
// He moves from card to card at random (his 12-26 ask); the headline above the Hand is him talking about
// the card he's at. A tap on him opens his card (KumaCard). Suits show there and on his hops.
import React, { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, { Easing, Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { Pressable } from '../Pressable';
import { haptic } from '../../lib/haptics';
import { MOTION } from '../../lib/motion';
import { useCalmMotion, stopLoop } from '../../lib/useCalmMotion';
import { quadP } from './quadMotion';
import { useKumaWearing } from '../KumaCloset';
import { outfitArt } from '../../lib/kumaArt';
import type { HandKey } from './TodayHand';

type Pose = { art: number; /** Eyes shut. */ shut?: number; /** width / height */ ar: number; /** Height, in heads. */ tall: number; /** How far his middle sits past the card's edge, in heads. */ x: number; /** His middle, down the card. */ y: number; tilt: number };
const WAVE: Pose = { art: require('../../assets/mascot/lean-wave.png'), ar: 246 / 257, tall: 1.55, x: 0.06, y: 0.3, tilt: 8 };
const LOOKS = {
  a: { art: require('../../assets/mascot/lean-body.png'), shut: require('../../assets/mascot/lean-body-blink.png'), ar: 330 / 415, tall: 1.69, x: 0.13, y: 0.305, tilt: 27 },
  b: { art: require('../../assets/mascot/lean-flex.png'), ar: 274 / 287, tall: 1.56, x: 0.08, y: 0.31, tilt: 35 },
  c: WAVE,
  // Whole body, doing what the card is for (build 55). They stand straighter, so less of him is behind the card.
  sip: { art: require('../../assets/mascot/lean-sip.png'), ar: 257 / 295, tall: 1.86, x: 0.4, y: 0.4, tilt: 7 },
  eat: { art: require('../../assets/mascot/lean-eat.png'), ar: 252 / 265, tall: 1.62, x: 0.42, y: 0.44, tilt: 7 },
  proud: { art: require('../../assets/mascot/lean-proud.png'), ar: 248 / 295, tall: 1.86, x: 0.38, y: 0.4, tilt: 9 },
  belly: { art: require('../../assets/mascot/lean-belly.png'), ar: 266 / 295, tall: 1.86, x: 0.38, y: 0.4, tilt: 9 },
  shrug: { art: require('../../assets/mascot/lean-shrug.png'), ar: 263 / 295, tall: 1.86, x: 0.38, y: 0.4, tilt: 7 },
} satisfies Record<string, Pose>;
type Look = keyof typeof LOOKS;
/** What he does at each card, in turn: something of that card's own first. */
const AT: Record<HandKey, Look[]> = { dose: ['proud', 'c', 'shrug'], lift: ['b', 'proud', 'c'], food: ['eat', 'belly', 'c'], water: ['sip', 'c', 'belly'] };
/** He pushes the Hand this far over as he comes out, so there's room for all of him. */
export const KUMA_SHOVE = 22;
/** In a suit he's one drawing per suit, so the turn shows in how he leans: rocking, sneaking, or standing taller. */
const SUIT_TILT: Partial<Record<Look, number>> = { a: 12, b: 7, c: 9 };
const suitPose = (art: number, look: Look): Pose => ({ art, ar: 333 / 400, tall: 1.8, x: 0.38, y: 0.38, tilt: SUIT_TILT[look] ?? 9 });
/** How wide his head is drawn. */
const HEAD_MAX = 71;
const headOf = (room: number) => Math.min(HEAD_MAX, Math.round(room * 1.29));
/** Beside the card he needs this much screen, or he stays in his corner (a 320 phone). */
const ROOM_MIN = 38;
/** The Hand deals itself in first. */
const AFTER_DEAL_MS = 1050;
const NEXT_MS = 260;

export const kumaRoom = (winW: number, w: number, gap: number) => (winW - (2 * w + gap)) / 2 >= ROOM_MIN;

/** Where he is: a random card, then another every so often. He stays put when you open a card, leave Home or
 *  come back (his 12-26 ask): only his own clock moves him, and it only runs while Home is on screen.
 *  `hold` keeps him at one (the first log). */
const STAY_MS = [25000, 45000];
const stay = () => STAY_MS[0] + Math.random() * (STAY_MS[1] - STAY_MS[0]);
/** Back on Home he never leaves within this long, however little was left. */
const SETTLE_MS = 5000;
export function useKumaCard(keys: HandKey[], hold: HandKey | null, on: boolean): HandKey | null {
  const calm = useCalmMotion();
  const list = keys.join();
  const [at, setAt] = useState<HandKey | null>(null);
  const left = useRef(0);
  const held = hold && keys.includes(hold) ? hold : null;
  // The first card, once: the one he's held at, else a random one.
  useEffect(() => {
    if (!on || !list) return;
    const all = list.split(',') as HandKey[];
    setAt((now) => held ?? (now && all.includes(now) ? now : all[Math.floor(Math.random() * all.length)]));
  }, [on, held, list]);
  useEffect(() => {
    if (!on || held || calm || !at) return;
    const others = (list.split(',') as HandKey[]).filter((k) => k !== at);
    if (!others.length) return;
    if (left.current <= 0) left.current = stay();
    const wait = Math.max(SETTLE_MS, left.current);
    const from = Date.now();
    const t = setTimeout(() => {
      left.current = 0;
      setAt(others[Math.floor(Math.random() * others.length)]);
    }, wait);
    return () => {
      clearTimeout(t);
      if (left.current) left.current = Math.max(1, wait - (Date.now() - from));
    };
  }, [on, held, calm, at, list]);
  if (held) return held;
  return at && (keys.includes(at) ? at : keys[0] ?? null); // nowhere until he's picked a card
}

/** out: 0 hidden behind the card, 0.42 a peek, 1 leaning out. `on` = he's at a card: an open card or another
 *  tab doesn't pull him back in, so he's simply there when you return. */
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
      withTiming(0.42, { duration: 300, easing: Easing.out(Easing.cubic) }), // ears and one eye
      withTiming(0.38, { duration: 420 }), // looks
      withSpring(1, MOTION.character.kumaLean),
    ));
  }, [on, calm, out]);
  useEffect(() => {
    if (!happyN || calm) return;
    hop.value = withSequence(withTiming(1, { duration: 130, easing: Easing.out(Easing.quad) }), withSpring(0, MOTION.character.hop), withDelay(80, withTiming(1, { duration: 120 })), withSpring(0, MOTION.character.hop));
  }, [happyN, calm, hop]);
  return { out, hop };
}

/** How far, in degrees. */
export const KUMA_TIP = 1.3;
/** The card he's holding tips toward its other side as he pulls himself out. */
export function KumaTip({ lean, side, children }: { lean: Lean; side: 1 | -1; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => {
    const t = Math.max(0, lean.out.value - 0.4) / 0.6;
    const q = 1 - Math.min(1, quadP.value * 3);
    return { transform: [{ translateX: -4 * side * t * q }, { rotate: `${-KUMA_TIP * side * t * q}deg` }] };
  });
  return <Animated.View style={[{ transformOrigin: '50% 100%' }, style]}>{children}</Animated.View>;
}

/** The Hand steps aside for him. It stays there while a card is open, so that card lands where it left. */
export function KumaShove({ lean, side, on, children }: { lean: Lean; side: 1 | -1; on: boolean; children: React.ReactNode }) {
  const at = useSharedValue<number>(side);
  useEffect(() => { if (on) at.value = side; }, [on, side, at]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: -KUMA_SHOVE * at.value * Math.max(0, lean.out.value - 0.2) / 0.8 }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

type Spot = { k: HandKey; lean: Lean; side: 1 | -1; w: number; h: number; room: number; /** The lit card is bigger and raised. */ lit: boolean };

const visits: Record<HandKey, number> = { dose: 0, lift: 0, food: 0, water: 0 };
const PICK = null as Look | null;
/** He ducks behind the card to change pose, so it never snaps in view. */
const DUCK_MS = 150;
const SEEN_MS = 3200;

export function KumaHead({ k, lean, side, w, h, room, lit, happy, gift, on, onPress }: Spot & { happy: boolean; gift: boolean; /** Leaning out, on screen: his small moves run. */ on: boolean; onPress: () => void }) {
  const calm = useCalmMotion();
  const edge = lit ? Math.round(w * 0.06) : 0;
  const S = headOf(room - edge);
  const suit = outfitArt(useKumaWearing(), 'lean');
  const [turn, setTurn] = useState<Look>('c');
  const [shown, setShown] = useState<Look>('c');
  const turned = useRef(false);
  const duck = useSharedValue(0);
  const breathe = useSharedValue(0);
  const blink = useSharedValue(0);
  const glance = useSharedValue(0);
  const wag = useSharedValue(0);
  const want: Look = happy ? 'c' : turn;
  const pose: Pose = suit ? suitPose(suit, shown) : LOOKS[shown];
  const H = Math.round(S * pose.tall);
  const W = Math.round(H * pose.ar);
  // His turn is taken when he really leans out (he's still hidden then), not when he's put behind a card.
  useEffect(() => {
    if (!on || turned.current) return;
    const next = PICK ?? AT[k][visits[k] % AT[k].length];
    setTurn(next);
    setShown(next);
    // It counts once he's been seen: the tour (or a tap) cutting him off early leaves the turn for next time.
    const t = setTimeout(() => {
      turned.current = true;
      visits[k]++;
    }, SEEN_MS);
    return () => clearTimeout(t);
  }, [on, k]);
  useEffect(() => {
    if (want === shown) return;
    if (!calm) duck.value = withSequence(withTiming(1, { duration: DUCK_MS, easing: Easing.in(Easing.quad) }), withDelay(40, withSpring(0, MOTION.character.kumaLean)));
    const t = setTimeout(() => setShown(want), calm ? 0 : DUCK_MS + 10);
    return () => clearTimeout(t);
  }, [want, shown, calm, duck]);
  // The wave: a few wags, a rest, again. Nonstop only while he's cheering a log.
  useEffect(() => {
    if (shown !== 'c' || calm || !on) return;
    const to = (v: number) => withTiming(v, { duration: 170, easing: Easing.inOut(Easing.quad) });
    wag.value = withRepeat(withSequence(withDelay(happy ? 0 : 900, to(1)), to(-1), to(1), to(-1), to(1), to(-1), to(0), withDelay(happy ? 0 : 5200, withTiming(0, { duration: 1 }))), -1);
    return () => {
      stopLoop(wag, 0);
    };
  }, [shown, happy, calm, on, wag]);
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
    </View>
  );
}
