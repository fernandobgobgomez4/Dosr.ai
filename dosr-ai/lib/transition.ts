// Directional screen-transition intent. Native stack/tab animations are
// off-limits on this SDK (Expo 54 / RN 0.81 react-native-screens freeze
// regression — see the dead-buttons fix), so transitions are done in the JS
// layer with Reanimated instead. This tiny module carries the *direction* a
// navigation should animate from, set right before router.push/navigate and
// consumed once by the destination screen's <ScreenEnter> wrapper.
//
// Direction is a unit-ish vector {dx, dy} pointing the way the incoming screen
// should TRAVEL as it settles (matches the MoreWheel wedge angle the user
// picked): up = {0,-1}, right = {1,0}, down = {0,1}, left = {-1,0}, and the
// diagonals in between.

export type TransitionDir = { dx: number; dy: number };

// Default when no direction was set (non-wheel pushes — e.g. the mascot
// quick-actions, the tutorial). A gentle rise from below: travel is UP, so the
// incoming screen starts below rest and settles upward ({0,1} had it dropping
// in from above — backwards from the intent).
export const DEFAULT_DIR: TransitionDir = { dx: 0, dy: -1 };

let pending: TransitionDir | null = null;

// Set the direction for the NEXT navigation. Call immediately before navigating.
export function setTransitionDir(dx: number, dy: number) {
  pending = { dx, dy };
}

// Read + clear the pending direction. Returns DEFAULT_DIR if none was set, so a
// screen reached without an explicit direction still animates pleasantly.
export function consumeTransitionDir(): TransitionDir {
  const d = pending ?? DEFAULT_DIR;
  pending = null;
  return d;
}

// ── Tab-switch direction ─────────────────────────────────────────────────────
// Set by the tabs layout when the active tab index changes; consumed by the
// NEWLY-FOCUSED screen's enter wrapper. Per-screen animation means the
// outgoing screen never moves — only the incoming one slides in.
let pendingTab: -1 | 0 | 1 | null = null;

export function setTabDir(sign: -1 | 0 | 1) {
  pendingTab = sign;
}

// Read + clear. 0 = no direction known (fade only).
export function consumeTabDir(): -1 | 0 | 1 {
  const d = pendingTab ?? 0;
  pendingTab = null;
  return d;
}

// MoreWheel sector index → travel direction. The wheel is 8 wedges clockwise
// from the top (Settings, Calc, History, Sites, Safety, Progress, Labs, Food),
// so wedge i sits at angle (-90 + i*45)°; its outward unit vector is the
// direction the screen flies in toward.
export function sectorDir(i: number): TransitionDir {
  const a = ((-90 + i * 45) * Math.PI) / 180;
  return { dx: Math.cos(a), dy: Math.sin(a) };
}
