// Is a Home lite sheet (components/home/LiteSheet.tsx) on screen? The water sheet saves on tap and
// stays open until Done, and iOS won't show a second Modal over it (AppDialogs.tsx notes), so an
// automatic sheet like ReminderAsk waits while this is true. A count, since sheets can hand off.
import { useSyncExternalStore } from 'react';

let open = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function liteSheetMounted(): () => void {
  open++;
  emit();
  return () => {
    open = Math.max(0, open - 1);
    emit();
  };
}

export const isLiteSheetOpen = () => open > 0;

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export const useLiteSheetOpen = () => useSyncExternalStore(subscribe, isLiteSheetOpen, isLiteSheetOpen);
