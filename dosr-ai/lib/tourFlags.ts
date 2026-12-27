// lib/tourFlags.ts: is the tour's note on screen? For the surfaces that wait for it (Pro offers, the
// reminder ask, first-open tips) without importing the tour itself. components/TourOverlay.tsx is the only writer.
import { useSyncExternalStore } from 'react';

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
