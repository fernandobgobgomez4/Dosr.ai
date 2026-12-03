// Water "pour and settle" (Home lab G6E2evRHENbqe6hJxn4nLL, M2, his pick 12-03). The level starts
// moving on the press, not after the save: it pours in for a time set by the drink
// (MOTION.character.pour: 260 ms + 18 ms per oz, so a bottle visibly takes longer than a cup),
// leading with the J card's own wave, then the surface sloshes once on character.handSettle.
// Undo drains over duration.base. The big number counts up with the level. Reduce Motion / Low
// Power (useCalmMotion) jumps straight to the value.
//
// Water only: the shared kit Bar (components/nutrition/kit.tsx) serves the food screens and stays still.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View, type StyleProp, type TextStyle } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { MOTION } from '../../lib/motion';
import { useCalmMotion } from '../../lib/useCalmMotion';
import { RADIUS } from '../../lib/theme';
import { BOLD, useKit } from '../nutrition/kit';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const ML_PER_OZ = 29.5735;

export type Pour = {
  /** The level on screen, in oz. */
  level: SharedValue<number>;
  /** The front's bulge: 1 while pouring, -0.6 while draining, springing to 0 (the slosh). */
  amp: SharedValue<number>;
  /** Where the level is headed (the saved total plus any drink still under a finger). */
  target: React.MutableRefObject<number>;
  to: (oz: number) => void;
};

/** One water level that follows the day's total, and can be moved ahead of the save. */
export function usePour(totalOz: number): Pour {
  const calm = useCalmMotion();
  const level = useSharedValue(totalOz);
  const amp = useSharedValue(0);
  const target = useRef(totalOz);
  const to = useCallback(
    (oz: number) => {
      const from = target.current;
      target.current = oz;
      if (calm) {
        level.value = oz;
        amp.value = 0;
        return;
      }
      const up = oz > from;
      const settle = MOTION.character.handSettle;
      amp.value = up ? 1 : -0.6;
      level.value = withTiming(
        oz,
        up
          ? { duration: MOTION.character.pour.ms + MOTION.character.pour.msPerOz * (oz - from), easing: Easing.out(Easing.quad) }
          : { duration: MOTION.duration.base, easing: Easing.inOut(Easing.quad) },
        (finished) => {
          if (finished) amp.value = withSpring(0, settle);
        },
      );
    },
    [calm, level, amp],
  );
  // The total moved without a press here (an undo, a custom amount, another device): follow it.
  useEffect(() => {
    if (Math.abs(totalOz - target.current) > 0.01) to(totalOz);
  }, [totalOz, to]);
  return { level, amp, target, to };
}

/**
 * Press handlers for a drink button: the level leaves on the finger going down, the drink is
 * logged on the tap, and a press that turns into a scroll drains back.
 */
export function useDrinkPress(pour: Pour, log: (oz: number) => void) {
  const armed = useRef<number | null>(null);
  return useCallback(
    (oz: number) => ({
      onPressIn: () => {
        armed.current = oz;
        pour.to(pour.target.current + oz);
      },
      onPressOut: () => {
        // onPress (if the tap counted) runs right after this; a cancelled press never does.
        setTimeout(() => {
          if (armed.current == null) return;
          armed.current = null;
          pour.to(pour.target.current - oz);
        }, 0);
      },
      onPress: () => {
        armed.current = null;
        log(oz);
      },
    }),
    [pour, log],
  );
}

/** A water amount as shown: oz whole, ml to 10 (the Water screens), or litres to 0.1 (the J card). */
export function shownWater(oz: number, units: 'oz' | 'ml', card = false): number {
  'worklet';
  const v = Math.max(0, oz);
  if (units !== 'ml') return Math.round(v);
  return card ? Math.round((v * ML_PER_OZ) / 100) / 10 : Math.round((v * ML_PER_OZ) / 10) * 10;
}

/** The number that counts up with the level. */
export function PourCount({
  level,
  initialOz,
  units,
  card = false,
  format = (n) => n.toLocaleString(),
  style,
}: {
  level: SharedValue<number>;
  initialOz: number;
  units: 'oz' | 'ml';
  card?: boolean;
  format?: (n: number) => string;
  style?: StyleProp<TextStyle>;
}) {
  const [n, setN] = useState(() => shownWater(initialOz, units, card));
  useAnimatedReaction(
    () => shownWater(level.value, units, card),
    (v, prev) => {
      if (v !== prev) runOnJS(setN)(v);
    },
    [units, card],
  );
  return <Text style={style}>{format(n)}</Text>;
}

/**
 * The Water bar, poured: the kit Bar's track, stripe and pace tag, with a fill whose front is the
 * J card's wave. At the goal the track's edge lights in the fill's colour.
 */
export function PourBar({
  pour,
  goalOz,
  color,
  height = 26,
  pace,
  done,
}: {
  pour: Pour;
  goalOz: number;
  color: string;
  height?: number;
  pace?: number | null;
  done: boolean;
}) {
  const k = useKit();
  const [w, setW] = useState(0);
  const { level, amp } = pour;
  const half = height / 2;
  const stripeTop = height >= 24 ? 6 : 4;
  const stripeH = height >= 24 ? 4 : 3;
  const showPace = pace !== undefined && pace !== null && pace > 0.02 && pace < 0.98;
  const fillProps = useAnimatedProps(() => {
    const f = goalOz > 0 ? Math.min(1, Math.max(0, level.value / goalOz)) : 0;
    const x = f * w;
    if (x < 0.5) return { d: 'M0 0' };
    // An S-shaped front: out at the top quarter, in at the bottom quarter, scaled by the bulge.
    const b = amp.value * Math.min(10, x);
    return { d: `M0 0 H${x.toFixed(2)} q${b.toFixed(2)} ${half / 2} 0 ${half} t0 ${half} H0 Z` };
  }, [w, goalOz, half]);
  const stripe = useAnimatedStyle(() => {
    const f = goalOz > 0 ? Math.min(1, Math.max(0, level.value / goalOz)) : 0;
    return { opacity: f > 0.12 ? 1 : 0, width: Math.max(0, f * w - 16 - Math.abs(amp.value) * 10) };
  }, [w, goalOz]);
  const edge = useSharedValue(done ? 1 : 0);
  useEffect(() => {
    edge.value = withTiming(done ? 1 : 0, { duration: MOTION.duration.base });
  }, [done, edge]);
  const edgeStyle = useAnimatedStyle(() => ({ opacity: edge.value }));
  return (
    <View
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={{ height, borderRadius: half, backgroundColor: k.tile, marginTop: showPace ? 22 : 0 }}
    >
      <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: half, overflow: 'hidden' }}>
        {w > 0 && (
          <Svg width={w} height={height}>
            <AnimatedPath animatedProps={fillProps} fill={color} />
          </Svg>
        )}
        {/* the kit Bar's highlight stripe, same white */}
        <Animated.View style={[{ position: 'absolute', left: 8, top: stripeTop, height: stripeH, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.22)' }, stripe]} />
      </View>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: half, borderWidth: 2, borderColor: color }, edgeStyle]} />
      {showPace && (
        <>
          <View style={{ position: 'absolute', left: `${pace * 100}%`, top: -5, bottom: -5, width: 5, marginLeft: -2.5, borderRadius: 3, borderWidth: 1, borderColor: k.tile, backgroundColor: k.accent }} />
          <View style={{ position: 'absolute', left: `${pace * 100}%`, top: -24, transform: [{ translateX: -16 }], width: 32, height: 16, borderRadius: RADIUS.pill, backgroundColor: k.accent, alignItems: 'center', justifyContent: 'center' }}>
            {/* own geometry: fits the fixed 32 × 16 tag (the kit Bar's) */}
            <Text style={{ fontSize: 9.5, ...BOLD, color: k.onAccent }}>now</Text>
          </View>
        </>
      )}
    </View>
  );
}
