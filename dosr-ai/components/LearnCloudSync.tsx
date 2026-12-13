// Learn progress, saved to the account (Learn families, 12-05). The phone stays the main
// store (lib/learn/progress.ts); this mirrors it to one row in `learn_progress`
// (migration 0035). Same shape as ProgressCloudSync. Renders nothing.
//
//   1. Signed in and the store loaded for THIS account → pull the row once.
//   2. Merge as a union (mergeLearnProgress): a lesson read on either phone stays read.
//   3. After that, every change is upserted (1.5 s after the last one). Each push reports to
//      lib/syncHealth, which retries a failed one with backoff.
//
// A failed pull (no network, or the migration not run yet) means NO push and no noise: the
// phone keeps its progress and it tries again on the next app start.
import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useSession } from '../lib/SessionContext';
import { noteSettled, noteSync, syncGen, useSyncRetry } from '../lib/syncHealth';
import { reviveLearnProgress, useLearnProgress } from '../lib/learn/progress';

const TABLE = 'learn_progress';
const TAG = 'learnProgress';
const PUSH_AFTER_MS = 1500;

export function LearnCloudSync() {
  const { session } = useSession();
  const uid = session?.user?.id ?? '';
  const { progress, hydrated, userId, mergeCloud } = useLearnProgress();
  const retry = useSyncRetry()[TAG];
  // The store is loaded under this signed-in account's own key.
  const ready = !!uid && uid === userId && hydrated;

  const [pulledFor, setPulledFor] = useState('');
  const lastSent = useRef('');
  // The phone's progress for the pull below to compare with, without re-running the pull on every change.
  const latest = useRef(progress);
  useEffect(() => {
    latest.current = progress;
  }, [progress]);

  // 1 + 2: pull once per account, merge into the phone.
  useEffect(() => {
    if (!ready || pulledFor === uid) return;
    let live = true;
    void (async () => {
      try {
        const { data, error } = await supabase.from(TABLE).select('progress').eq('user_id', uid).maybeSingle();
        if (!live || error) return;
        const cloud = reviveLearnProgress(data?.progress);
        mergeCloud(cloud);
        // What the account holds now; the push below only sends when the phone differs.
        lastSent.current = data ? JSON.stringify(cloud) : '';
        // The phone held nothing the account lacks: a stored "Not synced" clock is stale (E1 12-13).
        noteSettled(TAG, lastSent.current !== '' && lastSent.current === JSON.stringify(latest.current) ? lastSent.current : '');
        setPulledFor(uid);
      } catch {
        // Offline: try again next app start.
      }
    })();
    return () => {
      live = false;
    };
  }, [ready, uid, pulledFor, mergeCloud]);

  // 3: after the pull, send each change.
  useEffect(() => {
    if (!ready || pulledFor !== uid) return;
    const body = JSON.stringify(progress);
    if (body === lastSent.current) return;
    const t = setTimeout(() => {
      const gen = syncGen();
      void supabase
        .from(TABLE)
        .upsert({ user_id: uid, progress, updated_at: new Date().toISOString() })
        .then(
          ({ error }) => {
            noteSync(TAG, !error, error ?? undefined, gen);
            if (!error) lastSent.current = body;
          },
          (e: unknown) => noteSync(TAG, false, e, gen),
        );
    }, PUSH_AFTER_MS);
    return () => clearTimeout(t);
  }, [ready, pulledFor, uid, progress, retry]);

  return null;
}
