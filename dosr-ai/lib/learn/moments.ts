// Moment cards (D6, his pick "A" from the D5 Learn research, 12-18): a lesson shows up right after
// the thing it's about, not on a list he has to visit. Log a shot and the save screen offers the
// shot lesson; log a GLP-1 and it offers eating on one; log a steroid or SARM and it offers the
// first lesson of Health on anabolics.
//
// Clutter budget: one moment a day, and each lesson is offered as a moment once. A read lesson is
// never offered. Every lesson still sits on Learn's shelf whether or not its moment was used.
import { useCallback, useMemo } from 'react';
import { LIBRARY } from '../compounds';
import { isAAS } from '../aasMode';
import { localDateStr } from '../dates';
import { scopedKey, useLocalUserId } from '../localUserId';
import { usePersistentState } from '../storage';
import type { Lesson } from './types';

/** A lesson offered for a moment, with the short line that says why now. */
export type Moment = { lesson: Lesson; why: string };

type Lib = { name: string; cat?: string; cls?: string };
type DoseLike = { peptide: string; route?: string };

const isGlp1 = (name: string, custom: Lib[]) => {
  const n = name.toLowerCase().trim();
  return [...(LIBRARY as Lib[]), ...custom].some((c) => c.name.toLowerCase() === n && c.cat === 'glp1');
};

// Most specific first: the health lesson for what they take, then the shot itself.
const DOSE_MOMENTS: { id: string; why: string; when: (d: DoseLike, custom: Lib[]) => boolean }[] = [
  { id: 'anabolics-blood-work', why: 'You logged an anabolic', when: (d, c) => isAAS(d.peptide, c) },
  { id: 'eating-on-a-glp1', why: "You're on a GLP-1", when: (d, c) => isGlp1(d.peptide, c) },
  { id: 'how-to-pin-im', why: 'You logged a muscle shot', when: (d) => d.route === 'IM' },
  { id: 'how-to-pin', why: 'You logged a shot', when: (d) => d.route === 'SubQ' },
];

/** Every dose moment this dose earns whose lesson is unread, most specific first. Pure. */
export function doseMoments(lessons: Lesson[], dose: DoseLike, custom: Lib[], read: Record<string, string>): Moment[] {
  const out: Moment[] = [];
  for (const m of DOSE_MOMENTS) {
    if (read[m.id] || !m.when(dose, custom)) continue;
    const lesson = lessons.find((l) => l.id === m.id);
    if (lesson) out.push({ lesson, why: m.why });
  }
  return out;
}

/** Lessons the user's own dose log has earned, for Learn's "Picked for you": each kind once, newest dose first. Pure. */
export function doseFound(lessons: Lesson[], doses: DoseLike[], custom: Lib[], read: Record<string, string>): Moment[] {
  const seen = new Map<string, Moment>();
  for (const d of [...doses].reverse().slice(0, 60)) {
    for (const m of doseMoments(lessons, d, custom, read)) if (!seen.has(m.lesson.id)) seen.set(m.lesson.id, m);
  }
  return DOSE_MOMENTS.map((m) => seen.get(m.id)).filter((m): m is Moment => !!m);
}

type MomentLog = { shown: Record<string, string>; day?: string };

/** The one-a-day budget and the once-per-lesson record, per account on the phone. */
export function useMoments() {
  const { userId } = useLocalUserId();
  const [log, setLog, hydrated] = usePersistentState<MomentLog>(scopedKey('learnMoments', userId), { shown: {} });
  const today = localDateStr();
  const spent = log.day === today;
  /** The first candidate still allowed today, or null. */
  const pick = useCallback(
    (candidates: Moment[]): Moment | null => (!hydrated || spent ? null : candidates.find((m) => !log.shown?.[m.lesson.id]) ?? null),
    [hydrated, spent, log.shown],
  );
  const markShown = useCallback(
    (id: string) => setLog((p) => ({ shown: { ...(p.shown ?? {}), [id]: localDateStr() }, day: localDateStr() })),
    [setLog],
  );
  return useMemo(() => ({ pick, markShown }), [pick, markShown]);
}
