// My vials, saved to the account (migration 0043: user_settings.vial_shelf). The phone stays the main store
// (lib/useVials.ts); this mirrors it. Same shape as LearnCloudSync. Renders nothing.
//   1. Signed in and the shelf loaded for THIS account: pull once, join it with the phone's (lib/vialShelf.ts).
//   2. After that, every change goes up 1.5 s after the last one; lib/syncHealth retries a failed one.
// A failed pull (offline, or the migration not run yet) means NO push and no noise: vials stay on the phone.
import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useSession } from '../lib/SessionContext';
import { noteSettled, noteSync, syncGen, useSyncRetry } from '../lib/syncHealth';
import { updatePersistentValue, usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { mergeShelf, reviveShelf, shelfKey, trimShelf, type Mix, type Shelf } from '../lib/vialShelf';
import type { Vial } from '../lib/vials';

const TAG = 'vialShelf';
const PUSH_AFTER_MS = 1500;
const NO_VIALS: Vial[] = [];
const NONE_GONE: Record<string, number> = {};
const NO_MIXES: Mix[] = [];

export function VialCloudSync() {
  const { session } = useSession();
  const uid = session?.user?.id ?? '';
  const { userId } = useLocalUserId();
  const [vials, , a] = usePersistentState<Vial[]>(scopedKey('vials', userId), NO_VIALS);
  const [gone, , b] = usePersistentState<Record<string, number>>(scopedKey('vialsGone', userId), NONE_GONE);
  const [mixes, , c] = usePersistentState<Mix[]>(scopedKey('reconPresets', userId), NO_MIXES);
  const retry = useSyncRetry()[TAG];
  const ready = !!uid && uid === userId && a && b && c;

  const shelf = useMemo<Shelf>(() => trimShelf({ vials: vials ?? [], gone: gone ?? {}, mixes: mixes ?? [] }), [vials, gone, mixes]);
  const [pulledFor, setPulledFor] = useState('');
  const lastSent = useRef('');

  useEffect(() => {
    if (!ready || pulledFor === uid) return;
    let live = true;
    void (async () => {
      try {
        const { data, error } = await supabase.from('user_settings').select('vial_shelf').eq('user_id', uid).maybeSingle();
        if (!live || error) return;
        const raw = (data as { vial_shelf?: unknown } | null)?.vial_shelf;
        const cloud = reviveShelf(raw);
        // Joined against the live lists: a dose can have been logged while the pull was on its way.
        let mine: Shelf = { vials: [], gone: {}, mixes: [] };
        updatePersistentValue<Record<string, number>>(scopedKey('vialsGone', uid), (p) => { mine = { ...mine, gone: p ?? {} }; return p ?? {}; }, {});
        updatePersistentValue<Mix[]>(scopedKey('reconPresets', uid), (p) => { mine = { ...mine, mixes: p ?? [] }; return p ?? []; }, []);
        let joined = mine;
        updatePersistentValue<Vial[]>(scopedKey('vials', uid), (p) => { joined = mergeShelf({ ...mine, vials: p ?? [] }, cloud); return joined.vials; }, []);
        updatePersistentValue<Record<string, number>>(scopedKey('vialsGone', uid), () => joined.gone, {});
        updatePersistentValue<Mix[]>(scopedKey('reconPresets', uid), () => joined.mixes, []);
        // What the account holds now; the push below only sends when the phone differs.
        lastSent.current = raw ? shelfKey(cloud) : shelfKey({ vials: [], gone: {}, mixes: [] });
        noteSettled(TAG, lastSent.current === shelfKey(trimShelf(joined)) ? lastSent.current : '');
        setPulledFor(uid);
      } catch {
        // Offline: try again next app start.
      }
    })();
    return () => {
      live = false;
    };
  }, [ready, uid, pulledFor]);

  useEffect(() => {
    if (!ready || pulledFor !== uid) return;
    const body = shelfKey(shelf);
    if (body === lastSent.current) return;
    const t = setTimeout(() => {
      const gen = syncGen();
      void supabase
        .from('user_settings')
        .upsert({ user_id: uid, vial_shelf: shelf, updated_at: new Date().toISOString() })
        .then(
          ({ error }) => {
            noteSync(TAG, !error, error ?? undefined, gen);
            if (!error) lastSent.current = body;
          },
          (e: unknown) => noteSync(TAG, false, e, gen),
        );
    }, PUSH_AFTER_MS);
    return () => clearTimeout(t);
  }, [ready, pulledFor, uid, shelf, retry]);

  return null;
}
