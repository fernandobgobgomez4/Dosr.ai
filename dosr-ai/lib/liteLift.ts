// A new lift log (components/lifts/LogLiftSheet.tsx, compact on Home or full) saves each set as it's added, so its session row
// changes while the sheet is open. Celebrations (first workout, PR) and the panda wait
// until it closes, then judge the finished row: the same hold Gym Mode gets. The open lift card holds them too
// (components/gym/GymStartSheet.tsx): One lift is a view inside it, so holds are counted.
import { useSyncExternalStore } from 'react';

let holds = 0;
const listeners = new Set<() => void>();

/** Hold until the returned function runs. */
export function holdLiteLift() {
  const tell = () => listeners.forEach((l) => l());
  holds += 1;
  tell();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    holds -= 1;
    tell();
  };
}

export const useLiteLiftOpen = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => holds > 0,
  );
