// Kuma stands by the card you should log next (his pick 12-26: "A, stands by the card").
// One whole drawing of him, never cut parts: he hops out from behind the card and stands on the floor beside it,
// his tail tucked behind it. In a suit, it's the suit's drawing. The cards never move for him (his 12-26 call).
// He moves from card to card at random (his 12-26 ask); the headline above the Hand is him talking about
// the card he's at. A tap on him opens his card (KumaCard).
import React, { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, { Easing, Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { Pressable } from '../Pressable';
import { haptic } from '../../lib/haptics';
import { MOTION } from '../../lib/motion';
import { useCalmMotion, stopLoop } from '../../lib/useCalmMotion';
import { quadP } from './quadMotion';
import { useKumaWearing } from '../KumaCloset';
import { outfitArt } from '../../lib/kumaArt';
import type { HandKey } from './TodayHand';

type Pose = { art: number; /** Eyes shut. */ shut?: number; /** width / height */ ar: number; /** Turned round, so his tail is on the card's side. */ flip?: boolean; /** How much of his width (his tail) stays behind the card: never his face. */ hide: number };
const LOOKS = {
  a: { art: require('../../assets/mascot/lean-body.png'), shut: require('../../assets/mascot/lean-body-blink.png'), ar: 330 / 415, flip: true, hide: 0.2 },
  b: { art: require('../../assets/mascot/lean-flex.png'), ar: 274 / 287, flip: true, hide: 0.08 },
  /** In the air: only while he cheers a log, when he's really jumping. */
  c: { art: require('../../assets/mascot/lean-wave.png'), ar: 246 / 257, flip: true, hide: 0.06 },
  sip: { art: require('../../assets/mascot/lean-sip.png'), ar: 257 / 295, hide: 0.19 },
  eat: { art: require('../../assets/mascot/lean-eat.png'), ar: 252 / 265, hide: 0.12 },
  proud: { art: require('../../assets/mascot/lean-proud.png'), ar: 248 / 295, hide: 0.19 },
  belly: { art: require('../../assets/mascot/lean-belly.png'), ar: 266 / 295, hide: 0.14 },
  shrug: { art: require('../../assets/mascot/lean-shrug.png'), ar: 263 / 295, hide: 0.2 },
} satisfies Record<string, Pose>;
type Look = keyof typeof LOOKS;
/** What he does at each card, in turn: something of that card's own first. */
const AT: Record<HandKey, Look[]> = { dose: ['proud', 'a', 'shrug'], lift: ['b', 'proud', 'a'], food: ['eat', 'belly', 'a'], water: ['sip', 'a', 'belly'] };
const suitPose = (art: number): Pose => ({ art, ar: 333 / 400, flip: true, hide: 0.16 });
/** At most this much of the card's height, however wide the phone. */
export const TALL_MAX = 0.5;
/** Clear of the screen's edge. */
export const EDGE = 3;
/** The floor he stands on, up from the card's bottom edge: its corner is round there. */
const FLOOR = 8;
/** Two hops out, and back behind the card. */
const HOP_OUT_MS = 1050;
export const KUMA_IN_MS = 300;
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

/** out: 0 behind the card, 1 standing beside it; between, his two hops. `on` = he's at a card: an open card or
 *  another tab doesn't pull him back in, so he's simply there when you return. */
export type Lean = { out: SharedValue<number>; hop: SharedValue<number> };

export function useKumaLean(on: boolean, happyN: number): Lean {
  const calm = useCalmMotion();
  const out = useSharedValue(0);
  const hop = useSharedValue(0);
  const first = useRef(true);
  useEffect(() => {
    if (!on) {
      out.value = withTiming(0, { duration: calm ? 1 : KUMA_IN_MS, easing: Easing.linear });
      return;
    }
    const wait = first.current ? AFTER_DEAL_MS : NEXT_MS;
    first.current = false;
    if (calm) {
      out.value = withTiming(1, { duration: 200 });
      return;
    }
    out.value = withDelay(wait, withTiming(1, { duration: HOP_OUT_MS, easing: Easing.linear }));
  }, [on, calm, out]);
  useEffect(() => {
    if (!happyN || calm) return;
    hop.value = withSequence(withTiming(1, { duration: 130, easing: Easing.out(Easing.quad) }), withSpring(0, MOTION.character.hop), withDelay(80, withTiming(1, { duration: 120 })), withSpring(0, MOTION.character.hop));
  }, [happyN, calm, hop]);
  return { out, hop };
}

type Spot = { k: HandKey; lean: Lean; side: 1 | -1; w: number; h: number; room: number; /** The lit card is bigger and raised. */ lit: boolean };

/** Where he is `o` of the way out: two hops, a squash as he lands, then still. x: 0 behind the card, 1 in place. */
function hops(o: number) {
  'worklet';
  const at = [0, 0.13, 0.26, 0.36, 0.55, 0.72, 0.85, 1];
  const arc = (a: number, b: number, up: number) => {
    const p = Math.min(1, Math.max(0, (o - a) / (b - a)));
    return -up * 4 * p * (1 - p);
  };
  return {
    x: interpolate(o, [0, 0.26, 0.36, 0.72], [0, 0.45, 0.45, 1], Extrapolation.CLAMP),
    y: arc(0, 0.26, 7) + arc(0.36, 0.72, 10),
    rot: interpolate(o, at, [0, 6, 2, 2, 7, -1, 1, 0], Extrapolation.CLAMP),
    sx: interpolate(o, at, [1, 0.97, 1.05, 1, 0.96, 1.08, 0.98, 1], Extrapolation.CLAMP),
    sy: interpolate(o, at, [1, 1.04, 0.94, 1, 1.05, 0.9, 1.03, 1], Extrapolation.CLAMP),
  };
}

const visits: Record<HandKey, number> = { dose: 0, lift: 0, food: 0, water: 0 };
/** He steps behind the card to change pose, so it never snaps in view. */
const DUCK_MS = 150;
const SEEN_MS = 3200;
const SHADOW_H = 9;
const SHADOW = '#000'; // on-fill: a shadow, black in every theme
const TURNED = { transform: [{ scaleX: -1 }] };

export function KumaHead({ k, lean, side, w, h, room, lit, happy, gift, on, onPress }: Spot & { happy: boolean; gift: boolean; /** Standing there, on screen: his small moves run. */ on: boolean; onPress: () => void }) {
  const calm = useCalmMotion();
  const suit = outfitArt(useKumaWearing(), 'lean');
  // His pose here, picked as he's put behind the card: he never swaps it in view.
  const [turn] = useState<Look>(() => {
    const next = AT[k][visits[k] % AT[k].length];
    return next;
  });
  const [shown, setShown] = useState<Look>(turn);
  const turned = useRef(false);
  const duck = useSharedValue(0);
  const breathe = useSharedValue(0);
  const blink = useSharedValue(0);
  const glance = useSharedValue(0);
  const wag = useSharedValue(0);
  const want: Look = happy ? 'c' : turn;
  const pose: Pose = suit ? suitPose(suit) : LOOKS[shown];
  const edge = lit ? Math.round(w * 0.06) : 0;
  // As big as this pose can be with all of him on screen.
  const W = Math.floor(Math.min((room - edge - EDGE) / (1 - pose.hide), h * TALL_MAX * pose.ar));
  const H = Math.round(W / pose.ar);
  // His turn counts once he's really out, not when he's put behind a card.
  useEffect(() => {
    if (!on || turned.current) return;
    // It counts once he's been seen: the tour (or a tap) cutting him off early leaves the turn for next time.
    const t = setTimeout(() => {
      turned.current = true;
      visits[k]++;
    }, SEEN_MS);
    return () => clearTimeout(t);
  }, [on, k]);
  useEffect(() => {
    if (want === shown) return;
    if (!calm) duck.value = withSequence(withTiming(1, { duration: DUCK_MS, easing: Easing.in(Easing.quad) }), withDelay(90, withTiming(0, { duration: 300, easing: Easing.out(Easing.quad) })));
    const t = setTimeout(() => setShown(want), calm ? 0 : DUCK_MS + 10);
    return () => clearTimeout(t);
  }, [want, shown, calm, duck]);
  // Cheering a log: he jumps, rocking side to side, until it's over.
  useEffect(() => {
    if (shown !== 'c' || calm || !on) return;
    const to = (v: number) => withTiming(v, { duration: 190, easing: Easing.inOut(Easing.quad) });
    wag.value = withRepeat(withSequence(to(1), to(0), to(-1), to(0)), -1);
    return () => {
      stopLoop(wag, 0);
    };
  }, [shown, calm, on, wag]);
  useEffect(() => {
    if (calm || !on) {
      stopLoop(breathe, 0);
      stopLoop(blink, 0);
      stopLoop(glance, 0);
      return;
    }
    breathe.value = withRepeat(withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.sin) }), -1, true);
    blink.value = withRepeat(withSequence(withDelay(3700, withTiming(1, { duration: 1 })), withDelay(120, withTiming(0, { duration: 1 })), withDelay(160, withTiming(1, { duration: 1 })), withDelay(100, withTiming(0, { duration: 1 }))), -1);
    // Now and then he leans toward the card, then back.
    glance.value = withRepeat(withSequence(withDelay(5200, withSpring(1, MOTION.character.kumaLean)), withDelay(900, withSpring(0, MOTION.character.kumaLean))), -1);
  }, [calm, on, breathe, blink, glance]);
  const { hide } = pose;
  const body = useAnimatedStyle(() => {
    const o = calm ? 1 : lean.out.value;
    const at = hops(o);
    const d = duck.value;
    const x = at.x * (1 - d);
    return {
      opacity: interpolate(quadP.value, [0, 0.35], [1, 0], Extrapolation.CLAMP) * (calm ? lean.out.value : x < 0.02 ? 0 : 1),
      transform: [
        { translateX: interpolate(x, [0, 1], [-W - 6, -W * hide]) },
        { translateY: at.y - 6 * 4 * d * (1 - d) - 7 * lean.hop.value - 8 * Math.abs(wag.value) },
        { rotate: `${at.rot - 3 * glance.value + 5 * wag.value}deg` },
        { scaleX: at.sx },
        { scaleY: at.sy * (1 + 0.014 * breathe.value) },
      ],
    };
  }, [W, hide, calm]);
  // His shadow stays on the floor: smaller and lighter as he leaves it.
  const floor = useAnimatedStyle(() => {
    const o = calm ? 1 : lean.out.value;
    const at = hops(o);
    const x = at.x * (1 - duck.value);
    const up = Math.max(0, Math.min(1, (-at.y + 7 * lean.hop.value + 8 * Math.abs(wag.value)) / 12));
    return {
      opacity: interpolate(quadP.value, [0, 0.35], [1, 0], Extrapolation.CLAMP) * (calm ? lean.out.value : x < 0.02 ? 0 : 1) * (1 - 0.55 * up),
      transform: [{ translateX: interpolate(x, [0, 1], [-W - 6, -W * hide]) }, { scaleX: 1 - 0.25 * up }],
    };
  }, [W, hide, calm]);
  const open = useAnimatedStyle(() => ({ opacity: blink.value > 0.5 ? 0 : 1 }));
  const shut = useAnimatedStyle(() => ({ opacity: blink.value > 0.5 ? 1 : 0 }));
  return (
    // Mirrored as a whole for the left column, so there is one drawing and one set of moves.
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, side < 0 ? { transform: [{ scaleX: -1 }] } : null]}>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: w + edge, top: h - FLOOR - SHADOW_H / 2, width: W, height: SHADOW_H }, floor]}>
        <Svg width={W} height={SHADOW_H}>
          <Defs>
            <RadialGradient id="kumaFloor" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0" stopColor={SHADOW} stopOpacity={0.55} />
              <Stop offset="1" stopColor={SHADOW} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse cx={W * 0.57} cy={SHADOW_H / 2} rx={W * 0.36} ry={SHADOW_H / 2} fill="url(#kumaFloor)" />
        </Svg>
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', left: w + edge, top: h - FLOOR - H, width: W, height: H, transformOrigin: '57% 100%' }, body]}>
        <Pressable feel="none" onPress={() => { haptic('light'); onPress(); }} accessibilityRole="button" accessibilityLabel={gift ? 'Kuma has a gift for you. Tap to open it' : 'Kuma. Ask him anything'} style={{ width: W, height: H }}>
          <Animated.View style={[StyleSheet.absoluteFill, pose.shut ? open : null]}><Image source={pose.art} style={[{ width: W, height: H }, pose.flip && TURNED]} resizeMode="contain" /></Animated.View>
          {pose.shut ? <Animated.View style={[StyleSheet.absoluteFill, shut]}><Image source={pose.shut} style={[{ width: W, height: H }, pose.flip && TURNED]} resizeMode="contain" /></Animated.View> : null}
        </Pressable>
      </Animated.View>
    </View>
  );
}
