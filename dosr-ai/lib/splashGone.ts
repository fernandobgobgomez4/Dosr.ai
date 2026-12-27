// lib/splashGone.ts: has the launch splash left the screen? The first screens are already mounted under it,
// so anything that should be watched (the intro's cards turning) starts here. app/_layout.tsx is the only writer.
import { useSyncExternalStore } from 'react';

let gone = false;
const listeners = new Set<() => void>();

export function setSplashGone(): void {
  if (gone) return;
  gone = true;
  for (const l of [...listeners]) l();
}
function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
const isGone = (): boolean => gone;
export const useSplashGone = (): boolean => useSyncExternalStore(subscribe, isGone, isGone);
