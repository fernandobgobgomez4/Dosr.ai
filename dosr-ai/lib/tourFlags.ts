// lib/tourFlags.ts — passive tour state for components that must react to the
// tour without importing the overlay (which would cycle: TourOverlay →
// TourCard → Mascot → TourOverlay).
//
// TourOverlay is the only writer. Consumers:
//   - Mascot.tsx: hides MascotCorner while the tour runs — EXCEPT on the
//     corner-mascot step, where the corner is the hole's subject and the
//     card hides its own jar instead (spec §2.1: one mascot on screen, ever)
//   - app/(tabs)/index.tsx: hides the Home empty-state mascot during the
//     tour (same rule) and gates scroll re-measures
//   - app/(tabs)/library.tsx: gates scroll re-measures + the row-tap emit

import { useSyncExternalStore } from 'react';

export type TourFlags = {
  /** A tour is running (any step). */
  active: boolean;
  /** The current step teaches the corner mascot — corner shows, card jar hides. */
  cornerStep: boolean;
  /** The current step teaches the wheel without using it (suppressWheelNav): a wedge
   *  release counts as the tap gate and must NOT navigate. TabBar reads
   *  this synchronously in endWheel. */
  suppressWheelNav: boolean;
};

let flags: TourFlags = { active: false, cornerStep: false, suppressWheelNav: false };
const listeners = new Set<() => void>();

export function setTourFlags(next: Partial<TourFlags>): void {
  const merged = { ...flags, ...next };
  if (
    merged.active === flags.active &&
    merged.cornerStep === flags.cornerStep &&
    merged.suppressWheelNav === flags.suppressWheelNav
  )
    return;
  flags = merged;
  for (const l of [...listeners]) l();
}

export function getTourFlags(): TourFlags {
  return flags;
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useTourFlags(): TourFlags {
  return useSyncExternalStore(subscribe, getTourFlags, getTourFlags);
}
