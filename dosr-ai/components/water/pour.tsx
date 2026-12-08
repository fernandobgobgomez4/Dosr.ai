// Water "pour and settle" (Home lab G6E2evRHENbqe6hJxn4nLL, M2, his pick 12-03). The level starts
// moving on the press, not after the save: it pours in for a time set by the drink
// (MOTION.character.pour: 260 ms + 18 ms per oz, so a bottle visibly takes longer than a cup),
// leading with the J card's own wave, then the surface sloshes once on character.handSettle.
// Undo drains over duration.base. The big number counts up with the level. Reduce Motion / Low
// Power (useCalmMotion) jumps straight to the value.
//
// Water only: the shared kit Bar (components/nutrition/kit.tsx) serves the food screens and stays still.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import {
  Easing,
  runOnJS,
  useAnimatedReaction,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { MOTION } from '../../lib/motion';
import { useCalmMotion } from '../../lib/useCalmMotion';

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
