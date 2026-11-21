// useToday — today's local date key that CHANGES at midnight and when the app comes back to the
// front on a new day. Home's schedule, streak and cards are cached on it, so a phone left in the
// background overnight never shows yesterday's doses as due (Home audit 11-21 #1).
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { localDateStr } from './dates';

export function useToday(): string {
  const [today, setToday] = useState(() => localDateStr());
  useEffect(() => {
    const check = () => setToday((prev) => {
      const now = localDateStr();
      return now === prev ? prev : now;
    });
    // A timer to just past the next midnight, re-armed each day.
    let timer: ReturnType<typeof setTimeout>;
    const arm = () => {
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5);
      timer = setTimeout(() => {
        check();
        arm();
      }, next.getTime() - now.getTime());
    };
    arm();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') check();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, []);
  return today;
}
