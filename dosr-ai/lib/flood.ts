// The flood (E5 "Fill", his pick C135; lab Fmg8ME37dAKRC2sX1xNWng): DOSR's liquid at the moments that
// carry the brand. A circle of the app background fills the screen out from a point, or drains back
// into one. Drawn by components/Flood: FloodCircle inside a sheet's own Modal (Kuma's "Ask Kuma"),
// FloodHost once at the root (Kuma's chat draining back into the corner panda).
import { Easing, makeMutable, runOnJS, withTiming } from 'react-native-reanimated';
import { MOTION } from './motion';

export type FloodPoint = { x: number; y: number };

/**
 * How Kuma's chat opens from his sheet. 'fill' (E5, C135): the flood out of "Ask Kuma" and the drain back.
 * 'takeoff' = the 10-29 entrance (components/PandaTakeoff: the chat rises with him riding its edge,
 * back is instant). One switch, so either can come back without touching the screens.
 */
export const KUMA_ENTRANCE: 'fill' | 'takeoff' = 'fill';

// The root host's state: progress 0 (gone) → 1 (the whole screen), and the point it fills from.
export const rootFlood = {
  p: makeMutable(0),
  x: makeMutable(0),
  y: makeMutable(0),
};

// Where the corner panda sits, kept by MascotCorner while he is on screen (he hides on the chat itself).
let corner: FloodPoint | null = null;
export function setKumaCorner(rect: { x: number; y: number; width: number; height: number } | null) {
  if (rect && rect.width > 0) corner = { x: rect.x + rect.width / 2, y: rect.y + rect.height * 0.4 };
}

// The panda lands with a peek after a drain (MascotCorner reads this once when it mounts).
let landingAt = 0;
export function takeKumaLanding(): boolean {
  const fresh = Date.now() - landingAt < 1500;
  landingAt = 0;
  return fresh;
}

/**
 * Kuma's chat drains back into the corner panda. The root flood covers the screen at once, the
 * screen goes back under it (`go`, instant under the cover), then the flood drains into the panda.
 * `reduced` (Reduce Motion): just `go`.
 */
export function drainBack(go: () => void, reduced: boolean, fallback: FloodPoint) {
  if (reduced) {
    go();
    return;
  }
  // One drain at a time: a double tap on back must not go back twice (it would pop what's under the chat).
  if (Date.now() - drainingAt < MOTION.arrive.drainMs + 120) return;
  drainingAt = Date.now();
  const to = corner ?? fallback;
  rootFlood.x.value = to.x;
  rootFlood.y.value = to.y;
  rootFlood.p.value = 1;
  landingAt = Date.now();
  // One frame for the cover to paint before the screen under it changes.
  requestAnimationFrame(() => {
    go();
    rootFlood.p.value = withTiming(0, { duration: MOTION.arrive.drainMs, easing: Easing.in(Easing.cubic) });
  });
}

let drainingAt = 0;

/** Fill a local flood (0 → 1) out from its point, then call `done` on the JS thread. */
export function fillThen(p: { value: number }, done: () => void) {
  p.value = withTiming(1, { duration: MOTION.arrive.fillMs, easing: Easing.out(Easing.cubic) }, (fin) => {
    if (fin) runOnJS(done)();
  });
}
