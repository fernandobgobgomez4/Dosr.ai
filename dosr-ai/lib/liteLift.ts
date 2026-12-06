// A new lift log (components/lifts/LogLiftSheet.tsx, compact on Home or full) saves each set as it's added, so its session row
// changes while the sheet is open. Celebrations (first workout, PR) and the panda wait
// until it closes, then judge the finished row: the same hold Gym Mode gets.
import { useSyncExternalStore } from 'react';

let open = false;
const listeners = new Set<() => void>();

export function setLiteLiftOpen(next: boolean) {
  if (open === next) return;
  open = next;
  listeners.forEach((l) => l());
}

export const useLiteLiftOpen = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => open,
  );
