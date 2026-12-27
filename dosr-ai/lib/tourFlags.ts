// lib/tourFlags.ts: is the tour's note on screen? For the surfaces that wait for it (Pro offers, the
// reminder ask, first-open tips) without importing the tour itself. components/TourOverlay.tsx is the only writer.
import { useEffect, useSyncExternalStore } from 'react';

let active = false;
const listeners = new Set<() => void>();

export function setTouring(next: boolean): void {
  if (next === active) return;
  active = next;
  for (const l of [...listeners]) l();
}

export const isTouring = (): boolean => active;

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export const useTouring = (): boolean => useSyncExternalStore(subscribe, isTouring, isTouring);

// The other way round: a sheet is up, so the tour waits. Every sheet built on SheetRoot counts itself in
// (the few on a bare Modal call it themselves), so one that Home doesn't know about (it keeps its own open state) still puts the tour away.
let sheets = 0;
/** `up` false = mounted but not showing. */
export function useHoldsTour(up = true): void {
  useEffect(() => {
    if (!up) return;
    sheets += 1;
    for (const l of [...listeners]) l();
    return () => {
      sheets -= 1;
      for (const l of [...listeners]) l();
    };
  }, [up]);
}
const isHeld = (): boolean => sheets > 0;
export const useTourHeld = (): boolean => useSyncExternalStore(subscribe, isHeld, isHeld);
