// Weekly check-ins and body measurements (Progress tab v2, 11-05). Stored on the
// phone per account, and mirrored to the account (table progress_checkins,
// migration 0031) by components/ProgressCloudSync.tsx since 11-09. A check-in's weight is ALSO saved as a normal weigh-in by
// the screen (AppData weights), so the rest of the app sees it.
//
// One hook per key and one default per key: every reader of 'checkins' and
// 'bodyMeasures' must come through here (the calculator crash of 11-04 was two
// readers of one key with different defaults).
import { useCallback } from 'react';
import { usePersistentState } from '../storage';
import { scopedKey, useLocalUserId } from '../localUserId';
import { localDateStr } from '../dates';
import type { CheckIn } from './score';

/** A save: a field left undefined keeps what was stored, null clears it. */
export type CheckInPatch = { date?: string } & { [K in Exclude<keyof CheckIn, 'date'>]?: CheckIn[K] | null };

export type BodyMeasures = { neckIn?: number; hipsIn?: number; neckDate?: string };

export function useCheckIns() {
  const { userId } = useLocalUserId();
  const [checkins, setCheckins, hydrated] = usePersistentState<CheckIn[]>(scopedKey('checkins', userId), []);
  /** Save today's (or a given day's) check-in. A second save on the same day merges into it:
   *  undefined keeps what was there (updating the weight never wipes the waist, feel or photo,
   *  C6 #2), null clears that field. */
  const saveCheckIn = useCallback(
    (c: CheckInPatch) => {
      const date = c.date || localDateStr();
      setCheckins((prev) => {
        const list = prev || [];
        const next: Record<string, unknown> = { ...list.find((x) => x.date === date) };
        Object.entries(c).forEach(([k, v]) => { if (v === null) delete next[k]; else if (v !== undefined) next[k] = v; });
        return [...list.filter((x) => x.date !== date), { ...next, date } as CheckIn].sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-260);
      });
    },
    [setCheckins],
  );
  const removeCheckIn = useCallback((date: string) => setCheckins((prev) => (prev || []).filter((x) => x.date !== date)), [setCheckins]);
  /** Account sync only (components/ProgressCloudSync.tsx): replace the list with the merged one. */
  const replaceCheckIns = useCallback((list: CheckIn[]) => setCheckins(list), [setCheckins]);
  return { checkins: checkins || [], saveCheckIn, removeCheckIn, replaceCheckIns, hydrated };
}

export function useBodyMeasures() {
  const { userId } = useLocalUserId();
  const [m, setM, hydrated] = usePersistentState<BodyMeasures>(scopedKey('bodyMeasures', userId), {});
  const setNeck = useCallback((neckIn: number) => setM((p) => ({ ...p, neckIn, neckDate: localDateStr() })), [setM]);
  const setHips = useCallback((hipsIn: number) => setM((p) => ({ ...p, hipsIn })), [setM]);
  /** Account sync only (components/ProgressCloudSync.tsx). */
  const replaceMeasures = useCallback((next: BodyMeasures) => setM(next), [setM]);
  return { measures: m || {}, setNeck, setHips, replaceMeasures, hydrated };
}

/** US Navy body-fat estimate (inches). Men: waist + neck; women also need hips. Null when it can't be done honestly. */
export function navyBodyFat(sex: 'male' | 'female' | undefined, heightIn: number, waistIn?: number, neckIn?: number, hipsIn?: number): number | null {
  if (!waistIn || !neckIn || !heightIn) return null;
  if (sex === 'female') {
    if (!hipsIn || waistIn + hipsIn - neckIn <= 0) return null;
    return 163.205 * Math.log10(waistIn + hipsIn - neckIn) - 97.684 * Math.log10(heightIn) - 78.387;
  }
  if (waistIn - neckIn <= 0) return null;
  return 86.01 * Math.log10(waistIn - neckIn) - 70.041 * Math.log10(heightIn) + 36.76;
}
