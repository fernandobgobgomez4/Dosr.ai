// Kuma tucks down out of the way while a tab's list scrolls, and settles back once it stops (C175 A,
// his pick 12-20). Every tab's list also ends with a KUMA_LANE of room, so at rest the last control
// can always scroll clear of him; together he never covers a control, with no empty strip on Home.
//
// One shared value, read by MascotCorner's animated style. A screen's onScroll calls kumaScrolled().
import { useSyncExternalStore } from 'react';
import { Easing, makeMutable, useAnimatedStyle, useReducedMotion, withSpring, withTiming } from 'react-native-reanimated';
import { MOTION } from './motion';
import { isTourEventsActive } from './tourEvents';

/** 0 = in his corner, 1 = tucked away. */
export const kumaTuck = makeMutable(0);

/** How far the corner drops when it tucks: most of his 80-tall peek, behind the tab bar's edge as it fades. */
const TUCK_DROP = 56;

/** The tuck as a style, for Kuma's corner and the Gym Mode / rest pills beside him (they float over the
 *  list the same way). Reduce Motion: a fade in place, no slide. */
export function useKumaTuckStyle() {
  const reduced = useReducedMotion();
  return useAnimatedStyle(() => ({
    opacity: 1 - kumaTuck.value,
    transform: [{ translateY: reduced ? 0 : kumaTuck.value * TUCK_DROP }],
  }));
}

/** How long the list has to sit still before he comes back. */
const BACK_AFTER_MS = 420;

let tucked = false;
let back: ReturnType<typeof setTimeout> | null = null;
// Tucked = invisible, so it must not take taps either (a tap on the row he just uncovered would open his
// closet or Gym Mode). Readers switch pointerEvents off with this.
const subs = new Set<() => void>();
const setTucked = (on: boolean) => {
  tucked = on;
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
/** True from the first scroll event until he has started back: pointerEvents "none" while it is. */
export function useKumaTucked(): boolean {
  return useSyncExternalStore(subscribe, () => tucked);
}

/** Call from a tab list's onScroll (any throttle). Cheap: it only starts an animation on the first event. */
/** Tucked for as long as a Hand card is open. */
let held = false;
export function kumaHold(on: boolean) {
  if (held === on) return;
  held = on;
  if (back) clearTimeout(back);
  back = null;
  setTucked(on);
  kumaTuck.value = on ? withTiming(1, { duration: MOTION.duration.fast }) : withSpring(0, MOTION.spring.soft);
}

export function kumaScrolled() {
  if (held) return;
  // The tour points at him (step 11) and re-measures while Home scrolls: he stays put while it runs.
  if (isTourEventsActive()) return;
  if (!tucked) {
    setTucked(true);
    kumaTuck.value = withTiming(1, { duration: MOTION.duration.fast, easing: Easing.out(Easing.cubic) });
  }
  if (back) clearTimeout(back);
  back = setTimeout(() => {
    back = null;
    setTucked(false);
    kumaTuck.value = withSpring(0, MOTION.spring.soft);
  }, BACK_AFTER_MS);
}
