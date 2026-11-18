// Reanimated helpers for lib/motion.ts (kept out of motion.ts so that stays a plain data module).
//
//   layout={listLayout()}                       a list reflowing when a row comes or goes
//   entering={sprung(ZoomIn.springify(), MOTION.spring.pop)}   a builder on one of the shared springs
import { LinearTransition } from 'react-native-reanimated';
import { MOTION } from './motion';

type Spring = { damping: number; stiffness?: number; mass?: number };
type Springable<B> = { damping(v: number): B; stiffness(v: number): B; mass(v: number): B };

/** Put a layout/entering builder that has had .springify() on one of the app's springs. */
export function sprung<B extends Springable<B>>(builder: B, s: Spring): B {
  let b = builder.damping(s.damping);
  if (s.stiffness != null) b = b.stiffness(s.stiffness);
  if (s.mass != null) b = b.mass(s.mass);
  return b;
}

/** Rows sliding into place when one is added or removed: the soft spring, no bounce. */
export const listLayout = () => sprung(LinearTransition.springify(), MOTION.spring.soft);
