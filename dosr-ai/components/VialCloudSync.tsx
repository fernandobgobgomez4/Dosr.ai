// My vials, saved to the account (migration 0043: user_settings.vial_shelf). The phone stays the main store
// (lib/useVials.ts); this mirrors it. Renders nothing.
// Every sync is the same three steps: read the account's copy, join it with the phone's (lib/vialShelf.ts),
// send the joined shelf back if the account's differs. Never a blind overwrite, so a phone that has been
// open since morning can't erase a vial another phone added at noon.
// Runs on sign-in, 1.5 s after a change, and when the app comes back to the front.
// Until the first read works for this account (offline, or the migration not run yet) it is silent and
// sends nothing: vials stay on the phone.
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from '../lib/supabase';
import { useSession } from '../lib/SessionContext';
import { useDoses, useStack } from '../lib/AppDataContext';
import { useReminderSetting } from '../lib/reminderSettings';
import { noteSettled, noteSync, syncGen, useSyncRetry } from '../lib/syncHealth';
import { updatePersistentValue, usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { planRestockReminders } from '../lib/useVials';
import { EMPTY_SHELF, mergeShelf, reviveShelf, shelfKey, trimShelf, type Mix, type Shelf } from '../lib/vialShelf';
import type { Vial } from '../lib/vials';

const TAG = 'vialShelf';
const PUSH_AFTER_MS = 1500;
const FRONT_EVERY_MS = 30_000;
const GIVE_UP_MS = 20_000;
const NO_VIALS: Vial[] = [];
const NONE_GONE: Record<string, number> = {};
const NO_MIXES: Mix[] = [];

/** The live lists, read through the shared store: a dose can be logged while a request is on its way. */
function liveShelf(uid: string): Shelf {
  let s: Shelf = EMPTY_SHELF;
  updatePersistentValue<Vial[]>(scopedKey('vials', uid), (p) => { s = { ...s, vials: p ?? [] }; return p; }, NO_VIALS);
  updatePersistentValue<Record<string, number>>(scopedKey('vialsGone', uid), (p) => { s = { ...s, gone: p ?? {} }; return p; }, NONE_GONE);
  updatePersistentValue<Mix[]>(scopedKey('reconPresets', uid), (p) => { s = { ...s, mixes: p ?? [] }; return p; }, NO_MIXES);
  return s;
}

export function VialCloudSync() {
  const { session } = useSession();
  const uid = session?.user?.id ?? '';
  const { userId } = useLocalUserId();
  const { doses } = useDoses();
  const { protocols } = useStack();
  const [discreet] = useReminderSetting('reminderDiscreet', userId);
  const [vials, , a] = usePersistentState<Vial[]>(scopedKey('vials', userId), NO_VIALS);
  const [gone, , b] = usePersistentState<Record<string, number>>(scopedKey('vialsGone', userId), NONE_GONE);
  const [mixes, , c] = usePersistentState<Mix[]>(scopedKey('reconPresets', userId), NO_MIXES);
  const retry = useSyncRetry()[TAG] ?? 0;
  const ready = !!uid && uid === userId && a && b && c;

  const [front, setFront] = useState(0);
  useEffect(() => {
    let last = Date.now();
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active' || Date.now() - last < FRONT_EVERY_MS) return;
      last = Date.now();
      setFront((n) => n + 1);
    });
    return () => sub.remove();
  }, []);

  const body = useMemo(() => shelfKey(trimShelf({ vials: vials ?? [], gone: gone ?? {}, mixes: mixes ?? [] })), [vials, gone, mixes]);
  const readFor = useRef(''); // the account whose copy has been read at least once
  const settled = useRef(''); // the shelf both sides hold
  const lastAsk = useRef('');
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [brought, setBrought] = useState(0);

  useEffect(() => {
    if (!ready) return;
    const ask = `${uid}|${front}|${retry}`;
    if (body === settled.current && ask === lastAsk.current) return;
    const run = async (gen: number) => {
      if (gen !== syncGen()) return; // the account changed while this one waited its turn
      // A request that never answers must not block the ones behind it.
      const stop = new AbortController();
      const late = setTimeout(() => stop.abort(), GIVE_UP_MS);
      const fail = (e: unknown) => { if (readFor.current === uid) noteSync(TAG, false, e, gen); };
      try {
        const { data, error } = await supabase.from('user_settings').select('vial_shelf').eq('user_id', uid).abortSignal(stop.signal).maybeSingle();
        if (gen !== syncGen()) return;
        if (error) return fail(error);
        const cloud = reviveShelf((data as { vial_shelf?: unknown } | null)?.vial_shelf);
        const mine = liveShelf(uid);
        const joined = mergeShelf(mine, cloud);
        if (shelfKey(joined) !== shelfKey(mine)) {
          updatePersistentValue<Record<string, number>>(scopedKey('vialsGone', uid), () => joined.gone, NONE_GONE);
          updatePersistentValue<Mix[]>(scopedKey('reconPresets', uid), () => joined.mixes, NO_MIXES);
          updatePersistentValue<Vial[]>(scopedKey('vials', uid), () => joined.vials, NO_VIALS);
          setBrought((n) => n + 1);
        }
        const send = trimShelf(joined);
        const key = shelfKey(send);
        const first = readFor.current !== uid;
        readFor.current = uid;
        if (key === shelfKey(cloud)) {
          if (first) noteSettled(TAG, key);
          else noteSync(TAG, true, undefined, gen);
        } else {
          const up = await supabase.from('user_settings').upsert({ user_id: uid, vial_shelf: send, updated_at: new Date().toISOString() }).abortSignal(stop.signal);
          if (gen !== syncGen()) return;
          if (up.error) return fail(up.error);
          noteSync(TAG, true, undefined, gen);
        }
        settled.current = key;
      } catch (e) {
        fail(e);
      } finally {
        clearTimeout(late);
      }
    };
    const t = setTimeout(() => {
      lastAsk.current = ask;
      const gen = syncGen();
      queue.current = queue.current.then(() => run(gen)); // one at a time, so an older shelf never lands last
    }, readFor.current === uid ? PUSH_AFTER_MS : 0);
    return () => clearTimeout(t);
  }, [ready, uid, body, front, retry]);

  // Vials that came from the account get their restock reminders here, as a change on this phone would.
  const live = useRef({ vials, doses });
  useEffect(() => { live.current = { vials, doses }; });
  useEffect(() => {
    if (brought) void planRestockReminders(live.current.vials ?? [], protocols || [], live.current.doses || [], discreet);
  }, [brought, protocols, discreet]);

  return null;
}
