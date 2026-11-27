// Habit-days gauge — the weeks 2-9 card's dial (lab: DOSR-AI habit builder
// lab v3, "I1 · Current"). 66 marks, one per habit day. When the card appears
// the needle does a car-gauge startup: it revs up, sputters short of the end,
// then dies back to your count, lighting marks as it climbs and darkening them
// as it falls. It never reaches 66, so the finish stays hidden. The rev gets
// more aggressive the further in you are (lib/habit.ts dialIntensity).
//
// At rest it looks charged: dots of charge with short tails flow through the
// lit marks into the needle, the marks just behind the needle shift green ->
// blue -> white, the last few stretch out and pulse like a coil, and the tip
// flashes as charge arrives. All flat shapes, no blur or glow (blue and white
// are the White hot streak tier's inks).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MOTION } from '../../lib/motion';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { stopLoop, useCalmMotion } from '../../lib/useCalmMotion';
import Svg, { Line } from 'react-native-svg';
import { useTheme } from '../../lib/ThemeContext';
import { ACCENTS, fonts, TEXT_SCALE_CAP } from '../../lib/theme';
import { GUIDE_LAST_DAY, dialIntensity } from '../../lib/habit';

const AnimatedLine = Animated.createAnimatedComponent(Line);
const N = GUIDE_LAST_DAY;
const STEP = 360 / N;
const VB = 104; // drawing box
const C = 52;
const R1 = 38;
const R2 = 48;
const EM = ACCENTS.emerald.base;
const BLUE = '#60a5fa';
const WHITE = '#e0f2fe';
const MINT = '#6ee7b7';
const EMBER = '#c2410c';
const START_DELAY = 250;

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
function mix(a: string, b: string, t: number) {
  const x = hex(a);
  const y = hex(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
const pol = (i: number, r: number) => {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / N;
  return { x: C + r * Math.cos(a), y: C + r * Math.sin(a) };
};

/** Colour of lit mark i: green, heating to blue then white near the needle. */
function chargeColor(i: number, days: number, p: number) {
  const len = Math.max(3, Math.round(days * (0.15 + 0.6 * p)));
  if (i >= days || i < days - len) return EM;
  const t = (i - (days - len)) / len;
  if (t < 0.75 || p < 0.5) return mix(EM, BLUE, Math.min(1, t * 1.4) * (0.4 + 0.6 * p));
  return mix(BLUE, WHITE, (t - 0.75) * 4);
}

function Tick({ i, ang, color, w }: { i: number; ang: SharedValue<number>; color: string; w: number }) {
  const r1 = R1 - ((i + 1) % 7 === 0 ? 4 : 0);
  const a = pol(i, r1);
  const b = pol(i, R2);
  const props = useAnimatedProps(() => ({ strokeOpacity: ang.value >= i * STEP - 0.01 ? 1 : 0 }));
  return <AnimatedLine x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={w} strokeLinecap="round" animatedProps={props} />;
}

/** One dot of charge (with a short tail) running from mark 0 to the needle. */
function Charge({ size, r, color, rad, tailStep, toDeg, dur, delay, reduced }: {
  size: number; r: number; color: string; rad: number; tailStep: number; toDeg: number; dur: number; delay: number; reduced: boolean;
}) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    t.value = withDelay(delay, withRepeat(withTiming(1, { duration: dur, easing: Easing.linear }), -1, false));
  }, [t, dur, delay, reduced]);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.1, 0.85, 1], [0, 1, 1, 0]),
    transform: [{ rotate: `${t.value * toDeg}deg` }],
  }));
  const s = size / VB;
  const dot = (deg: number, rr: number, op: number, key: number) => {
    const a = (deg * Math.PI) / 180;
    const cx = (C + r * Math.sin(a)) * s;
    const cy = (C - r * Math.cos(a)) * s;
    return <View key={key} style={{ position: 'absolute', left: cx - rr * s, top: cy - rr * s, width: rr * 2 * s, height: rr * 2 * s, borderRadius: rr * s, backgroundColor: color, opacity: op }} />;
  };
  if (reduced) return null;
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      {[3, 2, 1].map((q) => dot(-q * tailStep, rad * (1 - q * 0.22), 0.6 - q * 0.17, q))}
      {dot(0, rad, 1, 0)}
    </Animated.View>
  );
}

export function HabitDial({
  days,
  evening = false,
  size = 112,
}: {
  /** Habit days so far (0-66). */
  days: number;
  /** After 8 PM with today still open: today's mark blinks, needle runs ember. */
  evening?: boolean;
  size?: number;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  // Idle loops (charge, coil, tip, evening blink) hold still in Low Power Mode / Reduce Motion.
  const calm = useCalmMotion();
  const k = useMemo(() => dialIntensity(days), [days]);
  const s = size / VB;
  const target = (days - 1) * STEP; // days 0 rests just left of the top: nothing lit
  const ang = useSharedValue(reduced ? target : 0);
  const wrap = useSharedValue(1);
  const shake = useSharedValue(0);
  const blink = useSharedValue(1);
  const coil = useSharedValue(1);
  const absorb = useSharedValue(0);
  const [n, setN] = useState(reduced ? days : 0);
  const mounted = useRef(false);

  // The startup sweep, once per mount.
  useEffect(() => {
    if (reduced) return;
    const peak = k.peak * STEP;
    const per = k.hold / k.sputters;
    const sputter = Array.from({ length: k.sputters }, (_, j) =>
      withTiming(peak - (j % 2 ? 0.25 : 1) * k.amp * (1 - (0.3 * j) / k.sputters), { duration: per, easing: Easing.inOut(Easing.quad) }),
    );
    ang.value = withDelay(
      START_DELAY,
      withSequence(
        withTiming(peak, { duration: k.up, easing: Easing.inOut(Easing.cubic) }),
        ...sputter,
        withTiming(target, { duration: k.fall, easing: Easing.out(Easing.back(k.bounce)) }),
      ),
    );
    wrap.value = withDelay(
      START_DELAY + k.up - 120,
      withSequence(
        withTiming(k.swell, { duration: 120 }),
        withTiming(k.swell, { duration: k.hold }),
        withTiming(0.98, { duration: 260 }),
        withTiming(1, { duration: 300 }),
      ),
    );
    if (k.shake > 0.5) {
      const steps = 8;
      shake.value = withDelay(
        START_DELAY + k.up,
        withSequence(
          ...Array.from({ length: steps }, (_, j) => withTiming((j % 2 ? 1 : -1) * k.shake * (1 - j / (steps + 2)), { duration: k.hold / steps })),
          withTiming(0, { duration: 80 }),
        ),
      );
    }
    mounted.current = true;
    // Once per mount on purpose: a new log steps the needle (below), it doesn't replay the rev.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A new habit day while the card is up: the needle kicks forward one mark.
  const prevDays = useRef(days);
  useEffect(() => {
    if (prevDays.current === days) return;
    prevDays.current = days;
    if (!mounted.current || reduced) {
      ang.value = target;
      return;
    }
    ang.value = withSpring(target, MOTION.character.dialSwing);
    wrap.value = withSequence(withTiming(1.1, { duration: 160 }), withSpring(1, MOTION.character.wobble));
  }, [days, target, reduced, ang, wrap]);

  // Ambient: coil pulse, tip absorb, evening blink.
  const settle = START_DELAY + k.up + k.hold + k.fall;
  const flowDur = 1800 - 900 * k.p;
  const flows = 3 + Math.round(12 * k.p);
  useEffect(() => {
    if (calm) {
      stopLoop(coil, 1);
      stopLoop(absorb, 0);
      return;
    }
    coil.value = withDelay(settle, withRepeat(withTiming(0.35, { duration: (1600 - 700 * k.p) / 2, easing: Easing.inOut(Easing.quad) }), -1, true));
    absorb.value = withDelay(settle + flowDur * 0.9, withRepeat(withTiming(1, { duration: flowDur / Math.min(flows, 4), easing: Easing.out(Easing.quad) }), -1, false));
  }, [calm, settle, flowDur, flows, k.p, coil, absorb]);
  useEffect(() => {
    blink.value = evening && !calm ? withRepeat(withTiming(0.25, { duration: 700 }), -1, true) : withTiming(1, { duration: 150 });
  }, [evening, calm, blink]);

  useAnimatedReaction(
    () => (ang.value < 0.5 ? 0 : Math.min(N, Math.round(ang.value / STEP) + 1)),
    (v, prev) => {
      if (v !== prev) runOnJS(setN)(v);
    },
  );

  const wrapStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }, { scale: wrap.value }] }));
  const needleStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${ang.value}deg` }] }));
  const coilStyle = useAnimatedStyle(() => ({ opacity: coil.value }));
  const absorbStyle = useAnimatedStyle(() => ({ opacity: interpolate(absorb.value, [0, 0.7, 1], [1, 0, 0]), transform: [{ scale: 0.6 + absorb.value * 1.3 }] }));
  const todayProps = useAnimatedProps(() => ({ strokeOpacity: blink.value }));

  const leadColor = k.p > 0.5 ? WHITE : k.p > 0.25 ? BLUE : MINT;
  const lead = 2 + Math.round(2 * k.p);
  const charges = useMemo(() => {
    const out: { r: number; color: string; rad: number }[] = [];
    for (let j = 0; j < flows; j++) {
      const r = j % 2 ? 43 + ((j * 37) % 30) / 10 : 50.5 + ((j * 53) % 20) / 10;
      const color = k.p > 0.4 ? [EM, BLUE, WHITE][j % 3] : [EM, MINT][j % 2];
      out.push({ r, color, rad: j % 3 === 0 ? 1.6 : 1.1 });
    }
    return out;
  }, [flows, k.p]);

  const needleTop = (C - R2 - 3) * s;
  const needleLen = (R2 + 3 - 23) * s;
  const needleColor = evening ? EMBER : '#fafafa';
  const todayMark = days < N ? { a: pol(days, R1 - ((days + 1) % 7 === 0 ? 4 : 0)), b: pol(days, R2) } : null;

  return (
    <Animated.View style={[{ width: size, height: size }, wrapStyle]} accessible accessibilityLabel={`${days} of ${N} habit days`}>
      <Svg width={size} height={size} viewBox={`0 0 ${VB} ${VB}`}>
        {Array.from({ length: N }, (_, i) => { // index key: static list (dial ticks)
          const a = pol(i, R1 - ((i + 1) % 7 === 0 ? 4 : 0));
          const b = pol(i, R2);
          return <Line key={`b${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={colors.border} strokeWidth={2.2} strokeLinecap="round" />;
        })}
        {todayMark && evening && (
          <AnimatedLine x1={todayMark.a.x} y1={todayMark.a.y} x2={todayMark.b.x} y2={todayMark.b.y} stroke={EMBER} strokeWidth={2.4} strokeLinecap="round" animatedProps={todayProps} />
        )}
        {Array.from({ length: Math.min(N, k.peak + 1) }, (_, i) => ( // index key: static list (dial ticks)
          <Tick key={`t${i}`} i={i} ang={ang} color={chargeColor(i, days, k.p)} w={2.4} />
        ))}
      </Svg>
      {/* The coil: the last lit marks stretch out and pulse. */}
      {days > 0 && (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, coilStyle]}>
          <Svg width={size} height={size} viewBox={`0 0 ${VB} ${VB}`}>
            {Array.from({ length: Math.min(lead, days) }, (_, j) => {
              const i = days - 1 - j;
              const ext = (2.2 + 2.6 * k.p) * (1 - j / (lead + 1));
              const a = pol(i, R2 + 1.6);
              const b = pol(i, R2 + 1.6 + ext);
              return <Line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={leadColor} strokeWidth={2.2} strokeLinecap="round" />;
            })}
          </Svg>
        </Animated.View>
      )}
      {days > 1 &&
        charges.map((c, j) => ( // index key: static list (dial charges)
          <Charge
            key={j}
            size={size}
            r={c.r}
            color={c.color}
            rad={c.rad}
            tailStep={2.2 + 1.6 * k.p}
            toDeg={target}
            dur={flowDur}
            delay={settle + (j * flowDur) / flows}
            reduced={calm}
          />
        ))}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, needleStyle]}>
        <View style={{ position: 'absolute', left: size / 2 - 1.1 * s, top: needleTop, width: 2.2 * s, height: needleLen, borderRadius: 1.1 * s, backgroundColor: needleColor }} />
        <View style={{ position: 'absolute', left: size / 2 - 2.4 * s, top: needleTop - 2.4 * s, width: 4.8 * s, height: 4.8 * s, borderRadius: 2.4 * s, backgroundColor: needleColor }} />
        {!calm && days > 1 && (
          <Animated.View
            style={[
              { position: 'absolute', left: size / 2 - 3 * s, top: needleTop - 3 * s, width: 6 * s, height: 6 * s, borderRadius: 3 * s, borderWidth: 1.2 * s, borderColor: leadColor },
              absorbStyle,
            ]}
          />
        )}
      </Animated.View>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.n, { color: colors.white, fontSize: 28 * (size / 112) }]}>{n}</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.of, { color: colors.mutedHi }]}>of {N}</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  n: { fontFamily: fonts.mono, letterSpacing: -1, lineHeight: 30, marginTop: 4 },
  of: { fontFamily: fonts.mono, fontSize: 9, marginTop: 0 },
});
