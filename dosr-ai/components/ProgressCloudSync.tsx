// Check-ins + body measurements, saved to the account (queue #52, 11-09).
// The phone stays the main store (lib/progress/checkins.ts); this mirrors it to
// one row in `progress_checkins` (migration 0031). Renders nothing.
//
//   1. Signed in and both stores loaded for THIS account → pull the row once.
//   2. Merge: every check-in from either side, the phone's copy winning on the
//      same date; measurements keep the phone's values and fill gaps from the
//      account. A new phone gets everything back; nothing on the phone is lost.
//   3. After that, every change is upserted (1.5 s after the last edit).
//
// A failed pull (no network, or the migration not run yet) means NO push:
// pushing a half-known list could wipe the account's copy. It tries again the
// next time the app starts.
import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useSession } from '../lib/SessionContext';
import { useLocalUserId } from '../lib/localUserId';
import { useBodyMeasures, useCheckIns, type BodyMeasures } from '../lib/progress/checkins';
import type { CheckIn } from '../lib/progress/score';

const TABLE = 'progress_checkins';
const PUSH_AFTER_MS = 1500;
const KEEP = 260; // the same cap saveCheckIn uses

const isCheckIn = (x: unknown): x is CheckIn =>
  !!x && typeof x === 'object' && typeof (x as CheckIn).date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test((x as CheckIn).date);

/** Every date from both lists; the phone's entry wins on a shared date. */
export function mergeCheckIns(phone: CheckIn[], cloud: CheckIn[]): CheckIn[] {
  const byDate = new Map<string, CheckIn>();
  for (const c of cloud) byDate.set(c.date, c);
  for (const c of phone) byDate.set(c.date, c);
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-KEEP);
}

/** The phone's measurements, with gaps filled from the account. */
export function mergeMeasures(phone: BodyMeasures, cloud: BodyMeasures): BodyMeasures {
  const out: BodyMeasures = { ...cloud };
  for (const [k, v] of Object.entries(phone) as [keyof BodyMeasures, never][]) if (v != null) out[k] = v;
  return out;
}

export function ProgressCloudSync() {
  const { session } = useSession();
  const uid = session?.user?.id ?? '';
  const { userId } = useLocalUserId();
  const { checkins, replaceCheckIns, hydrated: checkinsHydrated } = useCheckIns();
  const { measures, replaceMeasures, hydrated: measuresHydrated } = useBodyMeasures();
  // Both stores loaded under this signed-in account's own key.
  const ready = !!uid && uid === userId && checkinsHydrated && measuresHydrated;

  const [pulledFor, setPulledFor] = useState('');
  const lastSent = useRef('');

  // 1 + 2: pull once per account, merge into the phone.
  useEffect(() => {
    if (!ready || pulledFor === uid) return;
    let live = true;
    void (async () => {
      const { data, error } = await supabase.from(TABLE).select('checkins, body_measures').eq('user_id', uid).maybeSingle();
      if (!live || error) return;
      const cloudList = Array.isArray(data?.checkins) ? (data.checkins as unknown[]).filter(isCheckIn) : [];
      const cloudMeasures = data?.body_measures && typeof data.body_measures === 'object' ? (data.body_measures as BodyMeasures) : {};
      const list = mergeCheckIns(checkins, cloudList);
      const m = mergeMeasures(measures, cloudMeasures);
      if (JSON.stringify(list) !== JSON.stringify(checkins)) replaceCheckIns(list);
      if (JSON.stringify(m) !== JSON.stringify(measures)) replaceMeasures(m);
      // What the account holds now; the push below only sends when the phone differs.
      lastSent.current = data ? JSON.stringify({ c: cloudList, m: cloudMeasures }) : '';
      setPulledFor(uid);
    })();
    return () => {
      live = false;
    };
    // Pull reads the stores as they are at that moment; re-running on every edit is what step 3 is for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, uid, pulledFor]);

  // 3: after the pull, send each change.
  useEffect(() => {
    if (!ready || pulledFor !== uid) return;
    const body = JSON.stringify({ c: checkins, m: measures });
    if (body === lastSent.current) return;
    const t = setTimeout(() => {
      void supabase
        .from(TABLE)
        .upsert({ user_id: uid, checkins, body_measures: measures, updated_at: new Date().toISOString() })
        .then(({ error }) => {
          if (!error) lastSent.current = body;
        });
    }, PUSH_AFTER_MS);
    return () => clearTimeout(t);
  }, [ready, pulledFor, uid, checkins, measures]);

  return null;
}
