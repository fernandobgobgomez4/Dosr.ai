// Learn progress — what this user has read, done and learned. Per account
// (scopedKey, same as AppDataContext) and on the phone only for now.
//
// Mastery (decision 06): a lesson is DONE once it's read AND done. Done means
// the user pressed its action, or already did the thing on their own
// (`doneWhen`, checked against their logs). Reading alone is HALF. A lesson
// with nothing to do is done once read.
//
// `known` is the glossary: a term the user has learned (tapped "Got it", or
// finished the lesson that teaches it) loses its underline everywhere.
import { createContext, useCallback, useMemo } from 'react';
import { useAppData } from '../AppDataContext';
import { useLocalUserId, scopedKey } from '../localUserId';
import { usePersistentState } from '../storage';
import { TERMS } from './content';
import { checkCondition } from './triggers';
import type { Condition, Lesson } from './types';

export type LearnProgress = {
  read: Record<string, string>; // lesson id → date read
  did: Record<string, string>; // lesson id → date its action was pressed
  known: Record<string, true>; // glossary terms learned
  termsOff: boolean; // the "no underlines" switch
};

const EMPTY: LearnProgress = { read: {}, did: {}, known: {}, termsOff: false };

export type LessonState = 'done' | 'half' | 'new';

export function useLearnProgress() {
  const { userId } = useLocalUserId();
  const [progress, setProgress, hydrated] = usePersistentState<LearnProgress>(
    scopedKey('learnProgress', userId),
    EMPTY,
  );
  const { liftSessions } = useAppData();

  const p = useMemo(() => ({ ...EMPTY, ...progress }), [progress]);

  const markRead = useCallback(
    (lesson: Lesson) =>
      setProgress((prev) => {
        const cur = { ...EMPTY, ...prev };
        const known = { ...cur.known };
        // Finishing a lesson teaches its terms.
        for (const [term, t] of Object.entries(TERMS)) if (t.lesson === lesson.id) known[term] = true;
        return { ...cur, read: { ...cur.read, [lesson.id]: cur.read[lesson.id] ?? new Date().toISOString() }, known };
      }),
    [setProgress],
  );

  const setDid = useCallback(
    (id: string, on: boolean) =>
      setProgress((prev) => {
        const cur = { ...EMPTY, ...prev };
        const did = { ...cur.did };
        if (on) did[id] = new Date().toISOString();
        else delete did[id];
        return { ...cur, did };
      }),
    [setProgress],
  );

  const learnTerm = useCallback(
    (term: string) =>
      setProgress((prev) => {
        const cur = { ...EMPTY, ...prev };
        return { ...cur, known: { ...cur.known, [term]: true } };
      }),
    [setProgress],
  );

  const setTermsOff = useCallback(
    (off: boolean) => setProgress((prev) => ({ ...EMPTY, ...prev, termsOff: off })),
    [setProgress],
  );

  const resetTerms = useCallback(
    () => setProgress((prev) => ({ ...EMPTY, ...prev, known: {} })),
    [setProgress],
  );

  // Memoised (C5 #15): Learn asks for each lesson's state about 3 times a render, and a
  // `doneWhen: pr` check runs summarise() over the whole lift history. Each lesson's state,
  // and each distinct condition, is worked out once per change to progress or lifts.
  const stateOf = useMemo(() => {
    const states = new Map<Lesson, LessonState>();
    const met = new Map<string, boolean>();
    const check = (c: Condition) => {
      const k = JSON.stringify(c);
      let v = met.get(k);
      if (v === undefined) {
        v = checkCondition(c, liftSessions);
        met.set(k, v);
      }
      return v;
    };
    return (l: Lesson): LessonState => {
      const hit = states.get(l);
      if (hit) return hit;
      let st: LessonState;
      if (!p.read[l.id]) st = 'new';
      else {
        const nothingToDo = !l.action && !l.doneWhen;
        const didIt = !!p.did[l.id] || (l.doneWhen != null && check(l.doneWhen));
        st = nothingToDo || didIt ? 'done' : 'half';
      }
      states.set(l, st);
      return st;
    };
  }, [p, liftSessions]);

  return useMemo(
    () => ({ progress: p, hydrated, markRead, setDid, learnTerm, setTermsOff, resetTerms, stateOf }),
    [p, hydrated, markRead, setDid, learnTerm, setTermsOff, resetTerms, stateOf],
  );
}

export type LearnProgressApi = ReturnType<typeof useLearnProgress>;

/**
 * One progress reader for a whole lesson (C5 #16). Every LearnText used to call
 * useLearnProgress() itself: its own auth listener, storage subscriber and a
 * `learnProgress:_none` key until getSession resolved, so underlines could flash
 * on each new card. The player provides its one copy here; LearnText reads it.
 */
export const LearnProgressContext = createContext<LearnProgressApi | null>(null);

/** Ring fill for a path: done lessons count 1, half-done count 0.5. */
export function pathScore(lessons: Lesson[], stateOf: (l: Lesson) => LessonState): number {
  return lessons.reduce((n, l) => n + (stateOf(l) === 'done' ? 1 : stateOf(l) === 'half' ? 0.5 : 0), 0);
}
