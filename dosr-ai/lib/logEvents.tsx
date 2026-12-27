// lib/logEvents.tsx: watches the account's own logs and sends log_added for each new one (lib/analytics).
// Its own file because lib/water imports analytics, and this reads water.
import { useEffect, useRef } from 'react';
import { useDoses, useFoodLogs, useLiftSessions, usePrefs } from './AppDataContext';
import { setLoggedBefore, trackLogAdded } from './analytics';
import { scopedKey, useLocalUserId } from './localUserId';
import { useSession } from './SessionContext';
import { updatePersistentValue, usePersistentState } from './storage';
import { EMPTY_WATER_DAY, WATER_KEYS, type WaterDay, type WaterHistory } from './water';

// Same rule as MilestoneMoments: every log id carries the moment it was made, so a log only
// counts when it was made on this phone after launch settled. Logs pulled down from the
// account (sign-in, coming back to the app) are history, not the user logging.
const SETTLE_MS = 4000;
/** An account made this recently is new. (Signed in on a second phone that same day, before its logs land,
 *  it could send a second first: rare enough to live with.) */
const NEW_MS = 24 * 3600 * 1000;
const madeAt = (id: string | number) => Number(/\d{13}/.exec(String(id))?.[0] ?? 0);

/** Mounted once in the root layout, inside AppDataProvider. Renders nothing. */
export function LogEvents() {
  const { doses } = useDoses();
  const { hydrated } = usePrefs();
  const { nutritionLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
  const { userId, hydrated: userHydrated } = useLocalUserId();
  const [water, , waterHydrated] = usePersistentState<WaterDay>(scopedKey(WATER_KEYS.day, userId), EMPTY_WATER_DAY);
  const [waterDays, , daysHydrated] = usePersistentState<WaterHistory>(scopedKey(WATER_KEYS.history, userId), {});
  // true = has logged; false = was seen here brand new with nothing logged; null = can't tell.
  const [flag, setFlag, flagHydrated] = usePersistentState<boolean | null>(scopedKey('everLogged', userId), null);
  const { session } = useSession();
  const created = session?.user?.id === userId ? Date.parse(session?.user?.created_at ?? '') : NaN;
  const readyAt = useRef(0);
  const sent = useRef(new Set<string>());
  useEffect(() => {
    const t = setTimeout(() => (readyAt.current = Date.now()), SETTLE_MS);
    return () => clearTimeout(t);
  }, []);

  const scan = (kind: 'dose' | 'lift' | 'meal', ids: (string | number)[]) => {
    if (!hydrated || !readyAt.current) return;
    for (const id of ids) {
      const key = `${kind}:${id}`;
      if (sent.current.has(key) || madeAt(id) < readyAt.current) continue;
      sent.current.add(key);
      trackLogAdded(kind);
    }
  };
  // Keyed on length: an edit never adds a log, and a delete needs no event.
  /* eslint-disable react-hooks/exhaustive-deps */
  useEffect(() => scan('dose', doses.map((d) => d.id)), [doses.length, hydrated]);
  useEffect(() => scan('lift', liftSessions.map((s) => s.id)), [liftSessions.length, hydrated]);
  useEffect(() => scan('meal', nutritionLogs.map((l) => l.id)), [nutritionLogs.length, hydrated]);
  /* eslint-enable react-hooks/exhaustive-deps */

  // After the scans, so the first log is still the first when they send it.
  const known = userHydrated && hydrated && waterHydrated && daysHydrated && flagHydrated;
  const any = doses.length + liftSessions.length + nutritionLogs.length + water.entries.length > 0 || Object.values(waterDays).some((oz) => oz > 0);
  useEffect(() => {
    if (!known) return setLoggedBefore(null);
    // Nothing on this phone isn't nothing ever: on a new phone the account's logs are still on their way
    // down. So only an account that's new (or no account yet) counts as never logged, and that's kept.
    const logged = any ? true : flag ?? (!userId || Math.abs(Date.now() - created) < NEW_MS ? false : null);
    setLoggedBefore(logged);
    if (logged !== flag) setFlag(logged);
  }, [known, any, flag, userId, created, setFlag]);
  // Whoever was signed out here has an account now: the next person to start on this phone starts clean.
  useEffect(() => {
    if (userId) updatePersistentValue<boolean | null>(scopedKey('everLogged', ''), () => null, null);
  }, [userId]);
  return null;
}
