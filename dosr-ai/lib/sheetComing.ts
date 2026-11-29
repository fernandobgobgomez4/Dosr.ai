// "A Pro sheet is on its way": the automatic sheets open after a delay (the first-dose sheet
// after its toast, the email-confirm onboarding sheet after RevenueCat logs in), and nothing
// else should start in that gap. The 3-step tour reads this so it never starts under a sheet
// and a sheet never opens over it. Module-level: the hooks that arm a sheet can unmount before
// it opens (the sheet is the root paywall).
import { useSyncExternalStore } from 'react';

const holds = new Set<string>();
const listeners = new Set<() => void>();
let coming = false;

function emit() {
  const next = holds.size > 0;
  if (next === coming) return;
  coming = next;
  for (const l of [...listeners]) l();
}

/** Mark (or clear) one sheet as on its way, by a fixed name. */
export function setSheetComing(name: string, on: boolean) {
  if (on) holds.add(name);
  else holds.delete(name);
  emit();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useSheetComing(): boolean {
  return useSyncExternalStore(subscribe, () => coming, () => coming);
}
