// Kuma's corner geometry in one place (D4, 1.1.2), shared by the corner (Mascot), his peek (Panda) and the
// Undo toast (AppDialogs). A leaf module on purpose: Panda and Mascot import each other, so a constant
// read at module load must not live in either.
import { SPACE } from './theme';

/** His corner peek's width (Panda styles.peek; its height is PEEK_W x 0.95). */
export const PEEK_W = 84;
/** The corner's inset from the screen's right edge (Mascot cornerInner). */
export const KUMA_CORNER_RIGHT = 10;
/** How far from the right edge a bottom toast must end to clear his whole footprint (peek + inset + a gap).
 *  A width; KUMA_LANE (Panda) is the strip's height above the tab bar. */
export const KUMA_CLEAR = PEEK_W + KUMA_CORNER_RIGHT + SPACE.sm;
