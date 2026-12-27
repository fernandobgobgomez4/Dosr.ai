// The Hand — Home's centerpiece (lab N4F9F5oc9f4Yz2bsEJPJ7o, picked 11-09). One
// playing card per part the user tracks today: A = dose, K = lift, Q = food,
// J = water. The pips are the count (filled = logged, outlined = to do) and the
// exact number sits on the card. A finished part flips face-up; every card
// face-up is a Royal hand (the day sealed).
//
// Tap a card = log one (the caller decides what that means per part). Hold =
// open that part's page. Built from a list, so 1-4 cards with no empty slots.
//
// Motion: cards deal in on mount; a log bumps the card and pops the new pip;
// a flip lifts the card, bursts its pips and sweeps a shine across it; a Royal
// hand waves through the cards. Changes made on another screen play when Home
// is next in focus. Low Power Mode / Reduce Motion keep the flip, drop the rest.
//
// The lit card (first week, his 11-28 brief): one card is raised, ringed in its own colour and
// tagged ("LOG THIS", then "NEXT UP"); the others can step back to half strength. All four always
// show. The tour's first step spotlights it (tour target 'home:lit': the card, its tag, the raise;
// with nothing lit, the whole hand).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MOTION } from '../../lib/motion';
import { QuadAway, quadKey } from './quadMotion';
import { KUMA_IN_MS, KumaHead, kumaRoom, useKumaLean } from './KumaLean';
import { sprung } from '../../lib/motionAnims';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue, useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useIsFocused } from '@react-navigation/native';
import { Pressable } from '../Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { ArtBottle, ArtPlate } from '../parts/PartArt';
import { DropFace, DropFaceLive, PlateFace, type Behind, type Plate } from './HandFaces';
import { PourCount } from '../water/pour';
import { fonts, mixColor, partColors, partFill, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, type AccentKey, onPartInk } from '../../lib/theme';
import { registerTourTarget, type TargetRect } from '../../lib/tourTargets';
import { haptic } from '../../lib/haptics';
import { useCalmMotion } from '../../lib/useCalmMotion';
import { localDateStr } from '../../lib/dates';

export type HandKey = 'dose' | 'water' | 'food' | 'lift';

export type HandPart = {
  key: HandKey;
  label: string;
  /** Logged so far and the day's goal, in the part's own unit (shown as n/goal). */
  n: number;
  goal: number;
  /** How many pips the card has, and how many are filled (water: oz → glasses). */
  pips: number;
  filled: number;
  onTap: () => void;
  onHold: () => void;
  /** A Gym Mode workout is running (K card): a LIVE badge, a lit edge, "Gym Mode" on the card. */
  live?: boolean;
  /** Food (Q): one plate filling by macros instead of meal pips (Fernando 11-18, lab "Arcs"). */
  plate?: { plate: Plate; behind: Behind };
  /** Water (J): one drop filling instead of glass pips, 0..1 (lab "Rising"). */
  drop?: number;
  /** On a page's big cards (Nutrition): the part's own drawing fills instead, 0..1, over one short line. */
  art?: { f: number; line: string };
  /** Set when "done" can't be read from n/goal (water: the card shows rounded oz / L). */
  done?: boolean;
  /** D2 (his C158 = L): what's due right now ("Due now", "Push day", "Lunch now"). It takes the
   *  label's place and stands out (DUE_LOOK), on the card itself: no raised card, no tag. */
  due?: string;
  /** Onboarding's cards (C197): the answer, in place of the count ("Lose fat", "104 oz"). */
  face?: string;
};

/** How a due word stands out on its card (D2 lab, three options): a filled chip in the card's colour,
 *  a dot before white words, or a bar under the words. */
export type DueLook = 'chip' | 'dot' | 'bar';
export const DUE_LOOK: DueLook = 'chip';

const RANK: Record<HandKey, string> = { dose: 'A', lift: 'K', food: 'Q', water: 'J' };
/** A card before it's done (C183, his pick 12-20): one step lighter than a card, 6% of its colour mixed
 *  in, a SemiBold count and a label that says what to do ("Log food"). The done face doesn't change. */
const waitingFace = (cardHi: string, color: string) => mixColor(cardHi, color, 0.06);
const waitingNum = (size: number) => ({ fontSize: Math.round(size * 1.12), fontFamily: fonts.semibold, letterSpacing: -0.02 * Math.round(size * 1.12), fontVariant: ['tabular-nums' as const] });
// Only the four real asks get the action word: a Rest card (goal 0, never flips) keeps "REST" (E3 verifier r1).
const LOGGABLE = ['Dose', 'Lift', 'Food', 'Water'];
const logLabel = (label: string) => (LOGGABLE.includes(label) ? `Log ${label.toLowerCase()}` : null);
const ORDER: HandKey[] = ['dose', 'lift', 'food', 'water'];
export const ICON: Record<HandKey, { d: string; evenOdd?: boolean }> = {
  dose: { d: 'M9 2h6v3H9zM7.5 6.5h9v12a3.5 3.5 0 0 1-3.5 3.5h-2a3.5 3.5 0 0 1-3.5-3.5z' },
  water: { d: 'M12 2.5c3.6 4.4 6.6 8.1 6.6 11.6a6.6 6.6 0 0 1-13.2 0c0-3.5 3-7.2 6.6-11.6z' },
  food: { d: 'M12 2.8a9.2 9.2 0 1 1 0 18.4a9.2 9.2 0 0 1 0-18.4zm0 4a5.2 5.2 0 1 0 0 10.4a5.2 5.2 0 0 0 0-10.4z', evenOdd: true },
  lift: { d: 'M1.5 10h2v4h-2zM3.5 6.5h3.5v11H3.5zM17 6.5h3.5v11H17zM20.5 10h2v4h-2zM7 10.8h10v2.4H7z' },
};
/** The flip to face-up: a quick turn that overshoots a hair and lands (the Hand's own). */
const FLIP_IN = { duration: 600, easing: Easing.bezier(0.3, 1.3, 0.5, 1) };

/** A card number: whole, or one decimal when it has one (water in litres). */
const num = (v: number) => (Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1));
const TILT: Record<number, number[]> = { 1: [0], 2: [-4, 4], 3: [-6, 0, 6], 4: [-7, -2.5, 2.5, 7] };
const FLAT = [0, 0, 0, 0]; // two by two, the cards sit straight

/** Text on a part-colour fill, by contrast (E9; was by name): on Dark the same answer as before, dark
 *  ink on every part and white on Crimson (on Midnight and Light too); on Paper white on its dark part colours. */
export function onPartColor(color: string): string {
  return onPartInk(color); // lib/theme (E9): Midnight/Light keep Dark's ink, as before
}

// The lit card: raised, a touch bigger, its tilt halved, with a pill tag above it (lab To8kv2LXAML2kUFnW1gkEh).
const LIT_RAISE = 10;
/** Held down: whole points (at its own size), so its text stays sharp. */
const PRESS_DIP = 2;
const PRESS_SHADE = 0.18;
const LIT_SCALE = 1.12;
const LIVE_INK = '#fff'; // on-fill: the LIVE badge's words, on its colour
// Own geometry: the tag is a fixed-height pill so the tour hole can wrap it exactly.
const TAG_H = 20;
const TAG_GAP = SPACE.xs;
/** Headroom above the row while a card is lit: the raise, the scale and the tag. */
const LIT_HEADROOM = SPACE.xl + SPACE.lg;

/**
 * The lit card's whole footprint on screen (card + tag, after the raise, scale and tilt), from
 * the card's untransformed spot in the row. The tour cuts its hole around this rect, so the hole
 * never misses the tag. `radius` is the card's corner after the scale.
 */
function litFootprint(left: number, top: number, w: number, h: number, tilt: number, tagW: number, radius: number): TargetRect {
  const th = ((tilt / 2) * Math.PI) / 180;
  const cos = Math.cos(th);
  const sin = Math.sin(th);
  const half = Math.max(w, tagW) / 2;
  const topY = -h / 2 - TAG_H - TAG_GAP;
  const pts = [[-half, topY], [half, topY], [half, h / 2], [-half, h / 2]].map(([px, py]) => [
    LIT_SCALE * (px * cos - py * sin),
    LIT_SCALE * (px * sin + py * cos),
  ]);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const cx = left + w / 2;
  const cy = top + h / 2 - LIT_RAISE;
  return {
    x: cx + Math.min(...xs),
    y: cy + Math.min(...ys),
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
    radius: Math.round(radius * LIT_SCALE),
  };
}

/** Part colours (11-10, colour lab Rule 1): dose = the user's accent; lift, food and water keep
    one colour on every screen (lib/theme.ts partColors), stepping aside to Violet when the accent takes theirs. */
export function handColors(accentKey: AccentKey): Record<HandKey, string> {
  return partColors(accentKey);
}

/** The card's suit pip (Learn's home tiles wear it too). */
export function Pip({ k, size, filled, color, soft }: { k: HandKey; size: number; filled: boolean; color: string; soft?: boolean }) {
  const ic = ICON[k];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {filled ? (
        <Path d={ic.d} fill={color} fillRule={ic.evenOdd ? 'evenodd' : 'nonzero'} />
      ) : soft ? (
        // A card waiting to be logged (C183): the empty slot is a soft solid shape, not a hairline.
        <Path d={ic.d} fill={color} fillOpacity={0.2} fillRule={ic.evenOdd ? 'evenodd' : 'nonzero'} />
      ) : (
        <Path d={ic.d} fill="none" stroke={color} strokeOpacity={0.38} strokeWidth={1.6} fillRule={ic.evenOdd ? 'evenodd' : 'nonzero'} />
      )}
    </Svg>
  );
}

/** The burst when a card flips: its own pips fly out and fall away. */
function Burst({ k, color, count }: { k: HandKey; color: string; count: number }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: count }, (_, i) => ( // index key: static list (particles)
        <Spark key={i} k={k} color={color} angle={(i / count) * Math.PI * 2 + ((i * 37) % 10) / 20} dist={46 + ((i * 53) % 40)} />
      ))}
    </View>
  );
}

function Spark({ k, color, angle, dist }: { k: HandKey; color: string; angle: number; dist: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withTiming(1, { duration: 950, easing: Easing.out(Easing.cubic) });
  }, [t]);
  const size = 8 + (dist % 6);
  const style = useAnimatedStyle(() => {
    const x = Math.cos(angle) * dist * t.value;
    const y = Math.sin(angle) * dist * t.value + 34 * t.value * t.value;
    return {
      opacity: t.value < 0.6 ? 1 : 1 - (t.value - 0.6) / 0.4,
      transform: [{ translateX: x }, { translateY: y }, { scale: 0.4 + 0.6 * Math.min(1, t.value * 2) }, { rotate: `${angle * 90 * t.value}deg` }],
    };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left: '50%', top: '50%', marginLeft: -size / 2, marginTop: -size / 2 }, style]}>
      <Pip k={k} size={size} filled color={color} />
    </Animated.View>
  );
}

type CardProps = {
  part: HandPart;
  color: string;
  w: number;
  h: number;
  tilt: number;
  index: number;
  royal: boolean;
  royalWave: number;
  focused: boolean;
  calm: boolean;
  /** This card's sheet is open: it rises out of the hand. */
  playing: boolean;
  /** Another card's sheet is open: this one sinks back. */
  dimmed: boolean;
  /** Bumps when the first-week guide points at this card. */
  pulseN: number;
  /** Where the card sits on screen when it's played, so a sheet can draw it lifted above its shade. */
  onPlayRect?: (key: HandKey, rect: CardRect, /** What the tap does; return true to run it yourself. */ then: () => void) => boolean | void;
  /** In one row, an end card's tag lines up with the card's outer edge, so it never runs off a small phone (E2). */
  tagEdge?: 'left' | 'right';
  /** The lit card: raised, ringed, with this tag above it. */
  litTag: string | null;
  /** Another card is lit and this one steps back (before the first log). */
  quiet: boolean;
  /** A picture of the hand (onboarding's reveal): nothing to tap. */
  still: boolean;
  /** Onboarding's questions (C197): already dealt, plain labels, the answer on the card. */
  intro: boolean;
  onTagWidth?: (w: number) => void;
  /** The same drawing, flying (QuadCard): only its edges and tint, or only what's printed on it. No moves of its own. */
  flat?: 'edge' | 'print';
  /** The flying one is lit. */
  litLook?: boolean;
  /** The flying copy: drawn this many times larger than the resting card, then scaled down to it. */
  big?: number;
  /** Already on the table (a page's own cards): no deal, and new data shows without a celebration. */
  dealt?: boolean;
};

/** c, r = its cell; top = the top of the Hand; grid = the Hand is two by two (Home). */
export type CardRect = { x: number; y: number; w: number; h: number; c?: number; r?: number; top?: number; grid?: boolean; /** The lit card: it's drawn this much bigger than its own size. */ k?: number };

/** The cards on screen that open a logger, by key: a button elsewhere ("Log food" on Next up) opens the same card. */
const reach = new Map<HandKey, ((then: () => void) => void)[]>(); // newest last: Your plan can sit over Home
/** Take that card's place on screen (as a tap does), then run `then`. With no such card, just `then`. */
export function fromCard(key: HandKey, then: () => void) {
  const go = reach.get(key)?.at(-1);
  if (go) go(then);
  else then();
}

function HandCard({ part, color, w, h, tilt, index, royal, royalWave, focused, calm, playing, dimmed, pulseN, onPlayRect, litTag, quiet, still, intro, onTagWidth, tagEdge, flat, litLook, dealt, big = 1 }: CardProps) {
  /** Every size below is the resting card's own, times `big`: the flying copy is drawn larger, so growing hardly stretches it. */
  const u = (n: number) => n * big;
  const w0 = w / big;
  const h0 = h / big;
  const lit = litTag != null || !!litLook;
  // The flying one is a picture: nothing in it takes a touch from the logger behind it.
  const Tap = (flat ? View : Pressable) as typeof Pressable;
  const edge = flat === 'edge';
  const bare = flat === 'print' ? styles.bare : null;
  const selfRef = useRef<View | null>(null);
  const place = useRef<(then: () => void) => void>((then) => then());
  place.current = (then) => {
    const node = selfRef.current;
    if (!node || !onPlayRect) return then();
    node.measureInWindow((x, y, mw, mh) => {
      // Tipped in a fan, what's measured is the box around the card: keep its middle, use its own size.
      const k = lit ? LIT_SCALE : 1;
      const bw = mw || w * k;
      const bh = mh || h * k;
      const cw = tilt ? bw : w * k;
      const ch = tilt ? bh : h * k;
      if (onPlayRect(part.key, { x: x + (bw - cw) / 2, y: y + (bh - ch) / 2, w: cw, h: ch }, then) !== true) then();
    });
  };
  const reachable = !!onPlayRect;
  useEffect(() => {
    if (!reachable) return;
    const go = (then: () => void) => place.current(then);
    reach.set(part.key, [...(reach.get(part.key) ?? []), go]);
    return () => {
      reach.set(part.key, (reach.get(part.key) ?? []).filter((x) => x !== go));
    };
  }, [reachable, part.key]);
  const { colors } = useTheme();
  const done = part.goal > 0 && (part.done ?? part.n >= part.goal);
  const near = !done && part.pips > 1 && part.filled === part.pips - 1;

  // What the card is showing, which only catches up with the data while Home is in focus,
  // so a part finished on another screen flips when you come back.
  const shown = useRef({ done, filled: part.filled });
  const [shownFilled, setShownFilled] = useState(part.filled);
  const [popFrom, setPopFrom] = useState<number | null>(null);
  const [burst, setBurst] = useState(0);

  const flip = useSharedValue(done ? 1 : 0);
  const lift = useSharedValue(0);
  const scale = useSharedValue(1);
  const shine = useSharedValue(-1);
  // Onboarding's cards are on screen on every question (each one remounts them): no deal each time.
  const deal = useSharedValue(calm || intro || dealt ? 1 : 0);
  const play = useSharedValue(0);
  const dim = useSharedValue(0);
  const litV = useSharedValue(lit && calm ? 1 : 0);
  const quietV = useSharedValue(quiet && calm ? 1 : 0);
  // The tag keeps its last words while it fades out.
  const tagText = useRef(litTag);
  if (litTag) tagText.current = litTag;

  // Lit: on arrival it waits for the deal to land; later it moves straight away.
  const arrived = useRef(false);
  useEffect(() => {
    const to = lit ? 1 : 0;
    if (calm) litV.value = to;
    else {
      const delay = arrived.current ? 0 : 120 + index * 110 + 520;
      litV.value = withDelay(delay, withTiming(to, { duration: MOTION.duration.base, easing: Easing.out(Easing.cubic) }));
    }
    arrived.current = true;
  }, [lit, calm, index, litV]);
  useEffect(() => {
    quietV.value = calm ? (quiet ? 1 : 0) : withTiming(quiet ? 1 : 0, { duration: MOTION.duration.base });
  }, [quiet, calm, quietV]);

  // The card you're playing rises out of the hand; the rest sink back until its sheet closes.
  useEffect(() => {
    play.value = withTiming(playing ? 1 : 0, { duration: 260, easing: Easing.out(Easing.cubic) });
    dim.value = withTiming(dimmed ? 1 : 0, { duration: 220 });
  }, [playing, dimmed, play, dim]);

  // The first-week guide's "Show": the card hops twice.
  useEffect(() => {
    if (!pulseN) return;
    haptic('tick');
    if (calm) return;
    scale.value = withSequence(withTiming(1.12, { duration: 140 }), withTiming(1, { duration: 160 }), withTiming(1.12, { duration: 140 }), withTiming(1, { duration: 200 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pulseN]);

  // Deal in, one card after another, with a tick as each lands.
  useEffect(() => {
    if (calm || intro || dealt) return;
    const delay = 120 + index * 110;
    deal.value = withDelay(delay, withTiming(1, { duration: 520, easing: Easing.bezier(0.2, 0.9, 0.25, 1.12) }));
    const t = setTimeout(() => haptic('tick'), delay + 420);
    return () => clearTimeout(t);
    // Mount only: the deal is the arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!focused) return;
    const was = shown.current;
    // Another day's cards: they show it, and nothing is celebrated.
    if (dealt) {
      setPopFrom(null);
      setShownFilled(part.filled);
      flip.value = done ? 1 : 0;
      shown.current = { done, filled: part.filled };
      return;
    }
    if (part.filled > was.filled) setPopFrom(was.filled);
    setShownFilled(part.filled);
    if (done && !was.done) {
      // The flip moment: lift out of the hand, flip, burst, shine.
      haptic('success');
      flip.value = withTiming(1, FLIP_IN);
      if (!calm) {
        lift.value = withSequence(withTiming(-22, { duration: 260 }), withTiming(-16, { duration: 360 }), withSpring(0, MOTION.character.handSettle));
        scale.value = withSequence(withTiming(1.16, { duration: 260 }), withTiming(1.12, { duration: 360 }), withSpring(1, MOTION.character.handSettle));
        shine.value = -1;
        shine.value = withDelay(350, withTiming(1, { duration: 800 }));
        setTimeout(() => setBurst((b) => b + 1), 260);
      }
    } else if (!done && was.done) {
      flip.value = withTiming(0, { duration: 400 });
    } else if (part.filled > was.filled && !calm) {
      scale.value = withSequence(withTiming(1.06, { duration: 110 }), withTiming(1, { duration: 170 }));
    }
    shown.current = { done, filled: part.filled };
  }, [focused, done, part.filled, calm, dealt, flip, lift, scale, shine]);

  // The Royal wave: each card hops in turn and bursts again.
  useEffect(() => {
    if (!royalWave || calm) return;
    const delay = 500 + index * 120;
    lift.value = withDelay(delay, withSequence(withTiming(-16, { duration: 240 }), withSpring(0, MOTION.character.handDeal)));
    shine.value = -1;
    shine.value = withDelay(delay, withTiming(1, { duration: 800 }));
    const t = setTimeout(() => setBurst((b) => b + 1), delay);
    return () => clearTimeout(t);
  }, [royalWave, calm, index, lift, shine]);

  const fan = royal ? 1.6 : 1;
  const outer = useAnimatedStyle(() => ({
    opacity: deal.value * (1 - 0.55 * dim.value) * (1 - 0.5 * quietV.value),
    transform: [
      { translateX: (1 - deal.value) * (1.5 - index) * 30 },
      {
        translateY:
          (1 - deal.value) * -170 + lift.value + Math.abs(tilt) * (royal ? 1.4 : 0.9) - (royal ? 8 : 0) - 18 * play.value
          // Lit: from its resting drop up to LIT_RAISE above the row.
          - litV.value * (LIT_RAISE + Math.abs(tilt) * (royal ? 1.4 : 0.9)),
      },
      { rotate: `${(tilt * fan * (1 - 0.5 * litV.value) + (1 - deal.value) * -24) * (1 - play.value)}deg` },
      { scale: scale.value * (0.7 + 0.3 * deal.value) * (1 + 0.08 * play.value) * (1 + (LIT_SCALE - 1) * litV.value) },
    ],
  }));
  // The tag can't fly with the card, so it fades back once the card is home.
  const tagIn = useDerivedValue(() => (quadKey.value === part.key ? 0 : withTiming(1, { duration: MOTION.duration.fast })));
  const tagStyle = useAnimatedStyle(() => ({ opacity: litV.value * tagIn.value }));
  const front = useAnimatedStyle(() => ({
    opacity: flip.value < 0.5 ? 1 : 0,
    // 3D only while it turns: a card at rest is drawn plainly, so nothing can soften it.
    transform: flip.value === 0 ? [] : [{ perspective: 800 }, { rotateY: `${flip.value * 180}deg` }],
  }));
  const back = useAnimatedStyle(() => ({
    opacity: flip.value >= 0.5 ? 1 : 0,
    transform: flip.value === 1 ? [] : [{ perspective: 800 }, { rotateY: `${180 + flip.value * 180}deg` }],
  }));
  const shineStyle = useAnimatedStyle(() => ({
    opacity: shine.value > -1 && shine.value < 1 ? 1 : 0,
    transform: [{ translateX: shine.value * w * 1.3 }, { rotate: '20deg' }],
  }));

  // Held: it dips and darkens; the press itself scales nothing and makes nothing see-through. The app's usual shrink + dim makes
  // iOS redraw the whole card as a picture, and it looked pixelated under his finger (12-26).
  const press = useSharedValue(0);
  const pressTo = (v: number) => { press.value = withTiming(v, { duration: v ? 80 : 120, easing: Easing.out(Easing.quad) }); };
  const dip = useAnimatedStyle(() => ({ transform: [{ translateY: calm ? 0 : PRESS_DIP * press.value }] }), [calm]);
  const pressShade = useAnimatedStyle(() => ({ opacity: PRESS_SHADE * press.value }));

  // Own geometry (ladder B exception): the card's corners, rank, label and count scale with the card's width.
  const radius = u(Math.max(8, Math.round(w0 * 0.12)));
  const rankSize = u(Math.round(w0 * 0.19));
  const cornerIcon = u(Math.round(w0 * 0.11));
  const labelSize = Math.max(9, Math.round(w0 * (part.art ? 0.085 : 0.105)));
  const numStyle = waitingNum(Math.max(12, Math.round(w0 * (part.art ? 0.125 : 0.17))));
  const numLook = big === 1 ? numStyle : { ...numStyle, fontSize: u(numStyle.fontSize), letterSpacing: u(numStyle.letterSpacing) };
  const labelLook = big === 1 ? null : { letterSpacing: u(1.3), marginTop: u(2) };
  const line = big === 1 ? null : { borderWidth: u(1) };
  const drawn = part.art ? (part.key === 'water' ? <ArtBottle w={u(Math.round(h0 * 0.225))} f={part.art.f} /> : <ArtPlate w={u(Math.round(w0 * 0.74))} f={part.art.f} />) : null;
  const cols = part.pips === 1 ? 1 : part.pips <= 3 ? 1 : part.pips <= 8 ? 2 : 3;
  const rows = Math.ceil(part.pips / cols);
  const pipSize = part.pips === 1 ? Math.round(w0 * 0.42) : Math.round(Math.min(w0 * 0.19, (h0 * 0.5) / rows - 3));
  const pipGap = u(Math.round(pipSize * 0.45));
  const corner = (
    <View style={[styles.corner, { top: u(6), left: u(7) }]}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: rankSize, lineHeight: rankSize * 1.05, fontFamily: fonts.extrabold, color }}>{RANK[part.key]}</Text>
      <Pip k={part.key} size={cornerIcon} filled color={color} />
    </View>
  );
  const frame = (c: string) => <View pointerEvents="none" style={[styles.frame, { borderRadius: radius - 4, borderColor: c }]} />;

  return (
    <Animated.View ref={selfRef} collapsable={false} style={[{ width: w, height: h, zIndex: burst || playing ? 3 : lit ? 2 : 1 }, flat ? null : outer]}>
      <Tap
        disabled={still}
        {...(flat ? null : { feel: 'none' as const, onPressIn: () => pressTo(1), onPressOut: () => pressTo(0) })}
        onPress={() => {
          haptic('light');
          place.current(part.onTap);
        }}
        onLongPress={() => {
          haptic('medium');
          part.onHold();
        }}
        delayLongPress={450}
        accessibilityRole="button"
        accessibilityLabel={
          still
            ? `${part.label} card${intro && part.face ? `, ${part.face}` : ''}${litTag ? `, ${litTag.toLowerCase()}` : ''}`
            : `${part.label}${part.due ? `, ${part.due.toLowerCase()}` : ''}: ${part.n} of ${part.goal}${done ? ', done' : ''}${part.plate?.behind ? `, ${{ P: 'protein', C: 'carbs', F: 'fat' }[part.plate.behind.k]} ${part.plate.behind.g} grams left` : part.plate ? ', macros hit' : ''}${litTag ? `, ${litTag.toLowerCase()}` : ''}. Tap to log, hold to open.`
        }
        style={{ width: w, height: h }}
      >
        <Animated.View style={[StyleSheet.absoluteFill, dip]}>
        {/* Face down: plain, its colour creeping into the edge once in play. */}
        <Animated.View
          style={[
            styles.face,
            front,
            {
              borderRadius: radius,
              backgroundColor: waitingFace(colors.cardHi, color),
              borderColor: part.live || near || lit ? color : shownFilled > 0 ? `${color}73` : colors.borderHi,
            },
            // The lit card wears the live card's ring (Gym Mode), in its own colour.
            part.live || lit ? { boxShadow: `0px 0px 28px ${color}2e, inset 0px 1px 0px ${color}1f` } : null,
            line,
            lit ? { borderWidth: u(1.5) } : null,
            bare,
          ]}
        >
          {bare ? null : frame(shownFilled > 0 && !near ? `${color}2e` : colors.border)}
          {edge ? null : corner}
          {edge ? null : <><View style={[styles.pips, { top: u(Math.round(h0 * (part.art ? 0.13 : 0.17))), height: u(Math.round(h0 * 0.54)) }]}>
            {drawn ?? (part.plate ? (
              <PlateFace size={u(Math.min(Math.round(w0 * 0.76), Math.round(h0 * 0.54)))} plate={part.plate.plate} behind={part.plate.behind} />
            ) : part.drop != null ? (
              <DropFace width={u(Math.round(w0 * 0.69))} height={u(Math.round(h0 * 0.5))} frac={part.drop} color={color} />
            ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', width: cols * u(pipSize) + (cols - 1) * pipGap, columnGap: pipGap, rowGap: u(Math.max(2, Math.round(pipSize * 0.22))), justifyContent: 'center' }}>
              {Array.from({ length: part.pips }, (_, i) => { // index key: static list (pips); the f/e suffix replays the pop on fill, on purpose
                const on = i < shownFilled;
                const pop = on && popFrom != null && i >= popFrom;
                return (
                  <Animated.View key={`${i}${on ? 'f' : 'e'}`} entering={pop && !calm ? sprung(ZoomIn.springify(), MOTION.character.handDeal) : undefined}>
                    <Pip k={part.key} size={u(pipSize)} filled={on} color={color} soft />
                  </Animated.View>
                );
              })}
            </View>
            ))}
          </View>
          <View style={[styles.readout, { bottom: u(Math.round(h0 * 0.08)) }]}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ ...numLook, color: colors.ink }}>
              {part.art ? part.art.line : intro ? '—' : part.goal > 0 ? num(part.n) : '—'}
              {part.goal > 0 && !intro && !part.art && <Text style={{ color: colors.mutedHi, fontWeight: '500' }}>/{num(part.goal)}</Text>}
            </Text>
            {part.due && !part.live && !near ? (
              <DueWord word={part.due} color={color} size={labelSize} big={big} />
            ) : (
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={part.live || near || intro || !logLabel(part.label) ? [styles.label, { fontSize: u(labelSize), color }, labelLook] : [styles.waitLabel, { fontSize: u(Math.round(labelSize * 1.15)), marginTop: u(2), color }]}>
                {part.live ? 'Gym Mode' : near ? '1 to flip' : intro ? part.label : (logLabel(part.label) ?? part.label)}
              </Text>
            )}
          </View></>}
        </Animated.View>

        {/* Face up: its royal face, tinted in its colour, with a foil band. */}
        <Animated.View style={[styles.face, back, { borderRadius: radius, backgroundColor: colors.card, borderColor: color }, line, bare]}>
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: `${color}2b` }, bare]} />
          <View pointerEvents="none" style={[styles.foil, bare && styles.off, { left: w * 0.25, width: w * 0.22, height: h * 1.6, top: -h * 0.3, backgroundColor: 'rgba(255,255,255,0.05)' }]} />
          <Animated.View pointerEvents="none" style={[styles.foil, { left: w * 0.3, width: w * 0.3, height: h * 1.6, top: -h * 0.3, backgroundColor: 'rgba(255,255,255,0.22)' }, shineStyle]} />
          {bare ? null : frame(`${color}73`)}
          {edge ? null : corner}
          {edge ? null : <>{drawn ? <View style={[styles.pips, { top: u(Math.round(h0 * 0.13)), height: u(Math.round(h0 * 0.54)) }]}>{drawn}</View> : <><Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.bigRank, { top: u(Math.round(h0 * 0.11)), fontSize: u(Math.round(w0 * 0.6)), lineHeight: u(Math.round(w0 * 0.66)), letterSpacing: u(-2), color }]}>
            {RANK[part.key]}
          </Text>
          <View style={[styles.backIcon, { top: u(Math.round(h0 * 0.54)) }]}>
            <Pip k={part.key} size={u(Math.round(w0 * 0.19))} filled color={color} />
          </View></>}
          <View style={[styles.readout, { bottom: u(Math.round(h0 * 0.09)) }]}>
            {/* C188 (his yes 12-20): the done face counts in the waiting face's type, so the number doesn't change font on the flip. */}
            {/* Onboarding's answers ("Build muscle", "Retatrutide") are words, not counts: they may shrink further to fit. */}
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={intro && part.face ? 0.5 : 0.8} style={{ ...numLook, color: colors.ink, ...(intro && part.face ? { paddingHorizontal: 4 } : null) }}>
              {part.art ? part.art.line : intro && part.face ? part.face : num(part.goal)}
              {!(intro && part.face) && !part.art && <Text style={{ color: colors.mutedHi, fontWeight: '500' }}>/{num(part.goal)}</Text>}
            </Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.label, { fontSize: u(labelSize), color: colors.ink }, labelLook]}>{part.label} ✓</Text>
          </View></>}
        </Animated.View>
        {flat ? null : (
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              { borderRadius: radius, backgroundColor: '#000' }, // on-fill: a shade, darker in every theme
              pressShade,
            ]}
          />
        )}
        </Animated.View>
      </Tap>
      {part.live && !done && (
        <View pointerEvents="none" style={{ position: 'absolute', top: u(-8), right: u(-6), zIndex: 5, flexDirection: 'row', alignItems: 'center', gap: u(SPACE.xs), paddingVertical: u(SPACE.xs), paddingHorizontal: u(SPACE.sm), borderRadius: u(RADIUS.sm), backgroundColor: partFill(color) }}>
          <View style={{ width: u(5), height: u(5), borderRadius: u(3), backgroundColor: LIVE_INK }} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: u(SIZE.xs), fontFamily: fonts.black, color: LIVE_INK, letterSpacing: u(0.8) }}>LIVE</Text>
        </View>
      )}
      {tagText.current ? (
        <Animated.View pointerEvents="none" style={[styles.tagWrap, tagEdge === 'left' ? { left: 0, alignItems: 'flex-start' } : tagEdge === 'right' ? { right: 0, alignItems: 'flex-end' } : null, { top: -(TAG_H + TAG_GAP) }, tagStyle]}>
          <View onLayout={(e) => onTagWidth?.(e.nativeEvent.layout.width)} style={[styles.tag, { backgroundColor: partFill(color) }]}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={[styles.tagText, { color: onPartColor(partFill(color)) }]}>
              {tagText.current}
            </Text>
          </View>
        </Animated.View>
      ) : null}
      {burst > 0 && <Burst key={burst} k={part.key} color={color} count={royalWave ? 10 : 14} />}
    </Animated.View>
  );
}

/** Royal hands in the last seven days, counting today. */
function weekCount(sealed: string[]) {
  const now = new Date();
  let n = 0;
  for (let i = 0; i < 7; i++) {
    if (sealed.includes(localDateStr(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)))) n++;
  }
  return n;
}

type TodayHandProps = {
  parts: HandPart[];
  day: number;
  /** The card whose sheet is open. */
  active?: HandKey | 'kuma' | null;
  /** The first-week guide pointing at a card. */
  pulse?: { key: HandKey; n: number } | null;
  /** Days sealed with a Royal hand (YYYY-MM-DD), for the banner's weekly count. */
  sealed?: string[];
  onPlayRect?: (key: HandKey, rect: CardRect, /** What the tap does; return true to run it yourself. */ then: () => void) => boolean | void;
  /** First week: the one card to log now, raised and tagged. The rest stay in the hand. */
  lit?: HandLit | null;
  /** A picture of the hand (onboarding's reveal): no taps, no tour target. */
  still?: boolean;
  /** Onboarding's questions (C197): each card turns face up the moment its answer is in, with Home's
   *  flip and shine, and all four shine when the last one lands. No deal and no "Royal hand" banner. */
  intro?: boolean;
  /** Already on the table: no deal, no flip or burst when `parts` change (a page that steps through days). */
  dealt?: boolean;
  /** Two by two, the cards you log from (Home, Your plan). Without it: one row (onboarding's questions, the paywall). */
  grid?: boolean;
  /** A page's own card: as wide as the room it's given. */
  big?: boolean;
  /** Home hands this in to re-measure the tour's 'home:lit' hole on scroll and per step. */
  litMeasure?: React.MutableRefObject<(() => void) | null>;
  /** Kuma, standing by this card (12-26). `happy`: he just saw you log. */
  kuma?: { key: HandKey; happy: boolean; happyN: number; /** A welcome gift waits: his label says so. */ gift: boolean; onPress: (rect: CardRect) => void } | null;
};

export type HandLit = { key: HandKey; tag: string; quietOthers: boolean };

/** A card of the 2x2 as it sits there, for the card that grows out of it and lands back on it: the very same
 *  drawing, so nothing changes when one takes over from the other. */
export function FlyingFace({ part, w, h, lit, only, big = 1 }: { part: HandPart; w: number; h: number; lit: boolean; only: 'edge' | 'print'; /** Drawn this many times larger (w and h are the resting card's). */ big?: number }) {
  const { accentKey } = useTheme();
  return <HandCard part={part} color={handColors(accentKey)[part.key]} w={w * big} h={h * big} big={big} tilt={0} index={0} royal={false} royalWave={0} focused calm playing={false} dimmed={false} pulseN={0} litTag={null} quiet={false} still intro={false} flat={only} litLook={lit} />;
}

export function TodayHand({ parts: partsNow, day, active = null, pulse = null, sealed = [], onPlayRect, lit: litNow = null, still = false, intro = false, litMeasure, grid = false, dealt = false, big = false, kuma = null }: TodayHandProps) {
  const { colors, accentKey } = useTheme();
  // While a card is open the 2x2 holds still underneath, so the card lands on exactly what it left. What you
  // logged (the flip, the Royal hand, the next lit card) plays the moment it's home.
  const away = grid && active != null;
  const was = useRef({ parts: partsNow, lit: litNow });
  if (!away) was.current = { parts: partsNow, lit: litNow };
  const { parts, lit } = was.current;
  const focused = useIsFocused();
  const calm = useCalmMotion();
  // Onboarding remounts the Hand on every question: start at the screen's width less its gutters so the
  // cards are there on the first frame instead of popping in after layout (C197).
  const win = useWindowDimensions();
  const [width, setWidth] = useState(intro ? win.width - 2 * SPACE.xl : 0);
  const palette = handColors(accentKey);
  const cards = ORDER.map((k) => parts.find((p) => p.key === k)).filter(Boolean) as HandPart[];
  // A goal-0 card (the Ace on a rest day) has nothing to finish, so it neither counts nor blocks.
  const live = cards.filter((p) => p.goal > 0);
  const royal = live.length > 1 && live.every((p) => p.done ?? p.n >= p.goal);

  // The Royal hand plays once, when the last card turns over in front of you.
  const shownRoyal = useRef(royal);
  const [wave, setWave] = useState(0);
  const banner = useSharedValue(royal ? 1 : 0);
  useEffect(() => {
    if (!focused) return;
    if (royal && !shownRoyal.current && !dealt) {
      setWave((w) => w + 1);
      if (!calm) {
        setTimeout(() => haptic('success'), 450);
        setTimeout(() => haptic('heavy'), 700);
        setTimeout(() => haptic('heavy'), 820);
      }
      banner.value = 0;
      banner.value = withDelay(calm ? 0 : 650, withSpring(1, MOTION.character.handBanner));
    } else if (!royal) {
      banner.value = withTiming(0, { duration: 200 });
    }
    shownRoyal.current = royal;
  }, [royal, focused, calm, dealt, banner]);
  const bannerStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, banner.value),
    transform: [{ scale: 1.8 - 0.8 * banner.value }],
  }));

  const n = cards.length;
  const gap = grid ? SPACE.lg : SPACE.sm;
  const w = !width ? 0 : grid ? Math.min(132, Math.floor((width - gap) / 2)) : Math.min(big ? 190 : 112, Math.floor((Math.min(width, 360) - (n - 1) * gap) / n));
  const h = Math.round(w * 1.5);
  const tilts = grid ? FLAT : TILT[n] ?? TILT[4];
  const kumaAt = grid && kuma && kumaRoom(win.width, w, gap) && n > 1 ? cards.findIndex((p) => p.key === kuma.key) : -1;
  // He ducks back when his card changes, then comes out from the new one.
  const [kumaCell, setKumaCell] = useState(kumaAt);
  const kumaIn = w > 0 && kumaAt >= 0 && kumaCell === kumaAt;
  // He comes out the first time Home is on screen, and stays out: a card you open or a tab you visit doesn't reset him.
  const [kumaMet, setKumaMet] = useState(false);
  if (!kumaMet && kumaIn && focused && active == null) setKumaMet(true);
  const kumaOut = kumaIn && focused && active == null; // his small moves run only while you can see him
  const lean = useKumaLean(kumaIn && kumaMet, kuma?.happyN ?? 0);
  useEffect(() => {
    if (kumaCell === kumaAt) return;
    const t = setTimeout(() => setKumaCell(kumaAt), KUMA_IN_MS + 20);
    return () => clearTimeout(t);
  }, [kumaAt, kumaCell]);
  const litIndex = lit ? cards.findIndex((p) => p.key === lit.key) : -1;
  // Two by two, a lit card in the bottom row needs room for its tag, clear of the label on the card above.
  const rowGap = grid && litIndex >= 2 ? gap + SPACE.xl : gap;
  const litTilt = litIndex >= 0 ? tilts[litIndex] : 0;
  const padTop = litIndex >= 0 ? LIT_HEADROOM : SPACE.lg;

  // Tour target 'home:lit'. The row is measured (it never moves with the cards' own animation);
  // the lit card's spot in it and its raise / scale / tilt are this file's own layout, so the
  // hole is the card's settled footprint even while it is still dealing in.
  const rowRef = useRef<View>(null);
  const tagW = useRef(0);
  const measureLit = useCallback(() => {
    const row = rowRef.current;
    if (!w || !row || !n) {
      registerTourTarget('home:lit', null);
      return;
    }
    row.measureInWindow((x, y, rw) => {
      if (grid) {
        // Two by two: the hole is that card's own cell, or the whole block when nothing is lit.
        const cols = Math.min(2, n);
        const rows = Math.ceil(n / 2);
        const gridW = cols * w + (cols - 1) * gap;
        if (litIndex < 0) {
          registerTourTarget('home:lit', { x: x + (rw - gridW) / 2 - SPACE.sm, y: y + padTop - SPACE.sm, width: gridW + 2 * SPACE.sm, height: rows * h + (rows - 1) * rowGap + 2 * SPACE.sm, radius: RADIUS.lg });
          return;
        }
        const row0 = Math.floor(litIndex / 2);
        const alone = n % 2 === 1 && litIndex === n - 1;
        const cx = alone ? x + (rw - w) / 2 : x + (rw - gridW) / 2 + (litIndex % 2) * (w + gap);
        registerTourTarget('home:lit', litFootprint(cx, y + padTop + row0 * (h + rowGap), w, h, 0, tagW.current, Math.max(8, Math.round(w * 0.12))));
        return;
      }
      const total = n * w + (n - 1) * gap;
      if (litIndex < 0) {
        // Nothing lit (after week 1, "Retake tutorial"): the hole wraps the whole hand. The fan
        // tilts and drops the outer cards a little, so the rect takes the tallest tilt's drop.
        const drop = Math.max(...tilts.map((t) => Math.abs(t))) * 1.4;
        registerTourTarget('home:lit', { x: x + (rw - total) / 2 - SPACE.xs, y: y + padTop - SPACE.xs, width: total + SPACE.sm, height: h + drop + SPACE.sm, radius: RADIUS.md });
        return;
      }
      const left = x + (rw - total) / 2 + litIndex * (w + gap);
      registerTourTarget('home:lit', litFootprint(left, y + padTop, w, h, litTilt, tagW.current, Math.max(8, Math.round(w * 0.12))));
    });
  }, [litIndex, litTilt, w, h, n, padTop, tilts, grid, gap, rowGap]);
  useEffect(() => {
    if (!litMeasure) return;
    litMeasure.current = measureLit;
    measureLit();
  }, [litMeasure, measureLit]);
  useEffect(() => {
    if (!litMeasure) return;
    return () => {
      litMeasure.current = null;
      registerTourTarget('home:lit', null);
    };
  }, [litMeasure]);
  const onTagWidth = useCallback(
    (tw: number) => {
      if (Math.abs(tw - tagW.current) < 0.5) return;
      tagW.current = tw;
      if (litMeasure) measureLit();
    },
    [litMeasure, measureLit],
  );

  // A card's own cell, and the top of the block: the open card starts there, whichever one was tapped.
  const cellRect = (rect: CardRect, i: number): CardRect => (grid ? { ...rect, grid, c: i % 2, r: Math.floor(i / 2), top: rect.y - Math.floor(i / 2) * (h + rowGap) } : rect);
  if (!cards.length) return null;

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View
        ref={rowRef}
        collapsable={false}
        onLayout={litMeasure ? measureLit : undefined}
        style={{ flexDirection: 'row', justifyContent: 'center', gap, paddingTop: padTop, paddingBottom: SPACE.sm, minHeight: h + 20, ...(grid ? { flexWrap: 'wrap', rowGap } : null) }}
      >
        {w > 0 &&
          cards.map((p, i) => {
            const el = (
              <HandCard
                key={p.key}
                part={p}
                color={palette[p.key]}
                w={w}
                h={h}
                tilt={tilts[i]}
                index={i}
                royal={royal}
                royalWave={wave}
                focused={focused}
                calm={calm}
                playing={!grid && active === p.key}
                dimmed={!grid && active != null && active !== p.key /* two by two, the open card itself moves them (QuadAway) */}
                pulseN={pulse?.key === p.key ? pulse.n : 0}
                onPlayRect={onPlayRect && ((key, rect, then) => onPlayRect(key, { ...cellRect(rect, i), k: i === litIndex ? LIT_SCALE : 1 }, then))}
                litTag={i === litIndex && lit ? lit.tag : null}
                quiet={!!lit?.quietOthers && litIndex >= 0 && i !== litIndex}
                still={still || intro}
                intro={intro}
                dealt={dealt}
                onTagWidth={i === litIndex ? onTagWidth : undefined}
                tagEdge={grid ? undefined : i === 0 ? 'left' : i === cards.length - 1 ? 'right' : undefined}
              />
            );
            if (!grid) return el;
            const cell = <QuadAway k={p.key} c={i % 2} r={Math.floor(i / 2)}>{el}</QuadAway>;
            const his = i === kumaCell && !!kuma;
            const side = i % 2 ? 1 : -1;
            const spot = { k: p.key, lean, side, w, h, room: (win.width - (2 * w + gap)) / 2, lit: i === litIndex } as const;
            return (
              // Same tree with and without him, so a card never remounts (and never deals in again) when he moves.
              <View key={p.key} style={{ width: w, height: h, zIndex: i === litIndex ? 3 : his ? 1 : 2 /* the lit card's tag reaches over its neighbour */ }}>
                {his && <KumaHead {...spot} on={kumaOut} gift={kuma.gift} happy={kuma.happy} onPress={() => rowRef.current?.measureInWindow((x, y, rw) => {
                  const cx = x + (rw - (2 * w + gap)) / 2 + (i % 2) * (w + gap);
                  const cy = y + padTop + Math.floor(i / 2) * (h + rowGap);
                  kuma.onPress({ x: side > 0 ? cx + w - 8 : cx - 48, y: cy + h * 0.55, w: 56, h: h * 0.4, grid, c: i % 2, r: Math.floor(i / 2), top: y + padTop });
                })} />}
                {cell}
              </View>
            );
          })}
      </View>
      <Animated.View pointerEvents="none" style={[{ alignItems: 'center', height: royal && !intro ? 44 : 0, justifyContent: 'center' }, bannerStyle]}>
        {royal && !intro && (
          <>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xl, fontFamily: fonts.black, color: colors.white, letterSpacing: -0.2 }}>Royal hand</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>{[day > 0 ? `Day ${day} sealed` : 'Day sealed', `${Math.max(1, weekCount(sealed))} of 7 this week`].join(' · ')}</Text>
          </>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  face: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderWidth: 1, overflow: 'hidden', backfaceVisibility: 'hidden' },
  off: { opacity: 0 },
  bare: { backgroundColor: 'transparent', borderColor: 'transparent', boxShadow: 'none' },
  frame: { position: 'absolute', left: 5, top: 5, right: 5, bottom: 5, borderWidth: 1 },
  corner: { position: 'absolute', alignItems: 'center', zIndex: 2 },
  pips: { position: 'absolute', left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  readout: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  label: { fontFamily: fonts.bold, letterSpacing: 1.3, textTransform: 'uppercase', marginTop: 2 },
  waitLabel: { fontFamily: fonts.semibold, marginTop: 2 },
  bigRank: { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontFamily: fonts.black, letterSpacing: -2 },
  backIcon: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  foil: { position: 'absolute', transform: [{ rotate: '20deg' }] },
  // The lit card's tag: centred over the card, wider than it when the words need it.
  tagWrap: { position: 'absolute', left: -SPACE.xl, right: -SPACE.xl, alignItems: 'center' },
  tag: { height: TAG_H, justifyContent: 'center', paddingHorizontal: SPACE.sm, borderRadius: RADIUS.pill },
  tagText: { fontSize: SIZE.xs, lineHeight: 14, fontFamily: fonts.black, letterSpacing: 0.8 },
  dueChip: { marginTop: 2, paddingHorizontal: SPACE.xs, paddingVertical: 1, borderRadius: RADIUS.sm },
  dueRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
});

/** The due word on a card's label line (D2): it reads as different from a plain label at a glance. */
function DueWord({ word, color, size, big }: { word: string; color: string; size: number; big: number }) {
  const { colors } = useTheme();
  const text = { fontSize: size * big, fontFamily: fonts.black, letterSpacing: 0.9 * big };
  if (DUE_LOOK === 'chip') {
    const fill = partFill(color);
    return (
      <View style={[styles.dueChip, { backgroundColor: fill }, big === 1 ? null : { marginTop: 2 * big, paddingHorizontal: SPACE.xs * big, paddingVertical: big, borderRadius: RADIUS.sm * big }]}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.label, text, { marginTop: 0, color: onPartColor(fill) }]}>{word}</Text>
      </View>
    );
  }
  if (DUE_LOOK === 'dot') {
    return (
      <View style={styles.dueRow}>
        <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: color }} />
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.label, text, { marginTop: 0, color: colors.ink }]}>{word}</Text>
      </View>
    );
  }
  return (
    <View style={{ alignItems: 'center', marginTop: 2 }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.label, text, { marginTop: 0, color }]}>{word}</Text>
      <View style={{ alignSelf: 'stretch', height: 2, borderRadius: 1, marginTop: 2, backgroundColor: color }} />
    </View>
  );
}

/** The Water sheet's pour, so the played J card fills and turns in step with it (M2, 12-03). */
export type PlayedPour = { level: SharedValue<number>; amp: SharedValue<number>; goalOz: number; units: 'oz' | 'ml' };

/** The card you played, drawn inside a sheet's layer at its spot in the hand, risen and lit above the shade. */
export function PlayedCard({ part, rect, pour, still }: { part: HandPart; rect: CardRect; pour?: PlayedPour; /** As it sits in the Hand, no lift. */ still?: boolean }) {
  const { colors, accentKey } = useTheme();
  const calm = useCalmMotion();
  const color = handColors(accentKey)[part.key];
  const rise = useSharedValue(0);
  useEffect(() => {
    if (!still) rise.value = withSpring(1, MOTION.character.handRise);
  }, [rise, still]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: -18 * rise.value }, { scale: 1 + 0.08 * rise.value }],
  }));
  const done = part.goal > 0 && (part.done ?? part.n >= part.goal);
  // With a pour, the face turns when the level on screen reaches the goal, not when the save lands.
  const [poured, setPoured] = useState(done);
  const pourGoal = pour?.goalOz ?? 0;
  const pourLevel = pour?.level;
  useAnimatedReaction(
    () => (pourLevel && pourGoal > 0 ? pourLevel.value >= pourGoal - 0.01 : null),
    (d, prev) => {
      if (d !== null && d !== prev) runOnJS(setPoured)(d);
    },
    [pourGoal, pourLevel],
  );
  const faceUp = pour ? poured : done;
  const flip = useSharedValue(faceUp ? 1 : 0);
  const shownUp = useRef(faceUp);
  const hasPour = !!pour;
  useEffect(() => {
    if (faceUp === shownUp.current) return;
    shownUp.current = faceUp;
    // Without a pour the card keeps its old behaviour: it shows the face, no turn.
    if (!hasPour || calm) flip.value = faceUp ? 1 : 0;
    else flip.value = faceUp ? withTiming(1, FLIP_IN) : withTiming(0, { duration: 400 });
  }, [faceUp, hasPour, calm, flip]);
  const front = useAnimatedStyle(() => ({
    opacity: flip.value < 0.5 ? 1 : 0,
    transform: [{ perspective: 800 }, { rotateY: `${flip.value * 180}deg` }],
  }));
  const back = useAnimatedStyle(() => ({
    opacity: flip.value >= 0.5 ? 1 : 0,
    transform: [{ perspective: 800 }, { rotateY: `${180 + flip.value * 180}deg` }],
  }));
  const { w, h } = rect;
  // Own geometry (ladder B exception): corners and ranks scale with the card, same as HandCard.
  const radius = Math.max(8, Math.round(w * 0.12));
  const cols = part.pips === 1 ? 1 : part.pips <= 3 ? 1 : part.pips <= 8 ? 2 : 3;
  const rows = Math.ceil(part.pips / cols);
  const pipSize = part.pips === 1 ? Math.round(w * 0.42) : Math.round(Math.min(w * 0.19, (h * 0.5) / rows - 3));
  const numSize = Math.max(12, Math.round(w * 0.17));
  const labelSize = Math.max(9, Math.round(w * 0.105));
  const corner = (
    <View style={[styles.corner, { top: 6, left: 7 }]}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: Math.round(w * 0.19), fontFamily: fonts.extrabold, color }}>{RANK[part.key]}</Text>
      <Pip k={part.key} size={Math.round(w * 0.11)} filled color={color} />
    </View>
  );
  // One count type on both faces (C183 face down, C188 face up), so the flip doesn't change the font.
  const numStyle = { ...waitingNum(numSize), color: colors.ink };
  const readout = (n: React.ReactNode, waiting?: boolean) => (
    <View style={[styles.readout, { bottom: Math.round(h * 0.08) }]}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={numStyle}>
        {part.goal > 0 ? n : '—'}
        {part.goal > 0 && <Text style={{ color: colors.mutedHi, fontWeight: '500' }}>/{num(part.goal)}</Text>}
      </Text>
      {waiting && logLabel(part.label) ? (
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.waitLabel, { fontSize: Math.round(labelSize * 1.15), color }]}>{logLabel(part.label)}</Text>
      ) : (
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.label, { fontSize: labelSize, color }]}>{part.label}</Text>
      )}
    </View>
  );
  const faceStyle = [styles.face, { borderRadius: radius, backgroundColor: colors.card, borderColor: color }];
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: rect.x, top: rect.y, width: w, height: h }, style]}>
      {/* Face down: the drop (live with a pour) or the pips, and the count. */}
      <Animated.View style={[faceStyle, { backgroundColor: waitingFace(colors.cardHi, color) }, front]}>
        <View style={[styles.frame, { borderRadius: radius - 4, borderColor: `${color}73` }]} />
        {corner}
        <View style={[styles.pips, { top: Math.round(h * 0.17), height: Math.round(h * 0.54) }]}>
          {part.plate ? (
            <PlateFace size={Math.min(Math.round(w * 0.76), Math.round(h * 0.54))} plate={part.plate.plate} behind={part.plate.behind} />
          ) : pour ? (
            <DropFaceLive width={Math.round(w * 0.69)} height={Math.round(h * 0.5)} level={pour.level} amp={pour.amp} goalOz={pour.goalOz} color={color} />
          ) : part.drop != null ? (
            <DropFace width={Math.round(w * 0.69)} height={Math.round(h * 0.5)} frac={part.drop} color={color} />
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', width: cols * pipSize + (cols - 1) * Math.round(pipSize * 0.45), columnGap: Math.round(pipSize * 0.45), rowGap: Math.max(2, Math.round(pipSize * 0.22)), justifyContent: 'center' }}>
              {/* index key: static list (pips) */ Array.from({ length: part.pips }, (_, i) => <Pip key={i} k={part.key} size={pipSize} filled={i < part.filled} color={color} soft />)}
            </View>
          )}
        </View>
        {/* With a pour the count climbs with the level, like the sheet's big number. */}
        {readout(pour ? <PourCount level={pour.level} initialOz={pour.goalOz > 0 ? (part.drop ?? 0) * pour.goalOz : 0} units={pour.units} card format={num} style={numStyle} /> : num(part.n), true)}
      </Animated.View>
      {/* Face up: its royal face, tinted in its colour. */}
      <Animated.View style={[faceStyle, back]}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: `${color}2b` }]} />
        <View style={[styles.frame, { borderRadius: radius - 4, borderColor: `${color}73` }]} />
        {corner}
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.bigRank, { top: Math.round(h * 0.11), fontSize: Math.round(w * 0.6), lineHeight: Math.round(w * 0.66), color }]}>{RANK[part.key]}</Text>
        {readout(num(part.n))}
      </Animated.View>
    </Animated.View>
  );
}
