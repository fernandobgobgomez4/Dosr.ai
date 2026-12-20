// Learn progress — what this user has read, done and learned. Per account
// (scopedKey, same as AppDataContext), on the phone first and mirrored to the
// account by components/LearnCloudSync.tsx (migration 0035, 12-05).
//
// Mastery (decision 06): a lesson is DONE once it's read AND done. Done means
// the user pressed its action, or already did the thing on their own
// (`doneWhen`, checked against their logs). Reading alone is HALF. A lesson
// with nothing to do is done once read.
//
// `known` is the glossary: a term the user has learned (tapped "Got it", or
// finished the lesson that teaches it) loses its underline everywhere.
import { createContext, useCallback, useMemo, useRef } from 'react';
import { useLiftSessions } from '../AppDataContext';
import { useLocalUserId, scopedKey } from '../localUserId';
import { usePersistentState } from '../storage';
import { localDateStr } from '../dates';
import { isOffShelf, TERMS } from './content';
import { checkCondition } from './triggers';
import { track } from '../analytics';
import { familyOf } from './families';
import type { Condition, Lesson } from './types';

export type LearnProgress = {
  read: Record<string, string>; // lesson id → date read
  did: Record<string, string>; // lesson id → date its action was pressed
  known: Record<string, true>; // glossary terms learned
  termsOff: boolean; // the "no underlines" switch
};

const EMPTY: LearnProgress = { read: {}, did: {}, known: {}, termsOff: false };
const LEARN_KEY = 'learnProgress';

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const dates = (v: unknown): Record<string, string> =>
  isObj(v) ? Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === 'string')) : {};

/** A cloud row's jsonb back as progress, dropping anything malformed. */
export function reviveLearnProgress(v: unknown): LearnProgress {
  if (!isObj(v)) return EMPTY;
  const known = isObj(v.known) ? Object.fromEntries(Object.keys(v.known).map((k) => [k, true as const])) : {};
  return { read: dates(v.read), did: dates(v.did), known, termsOff: v.termsOff === true };
}

/**
 * The phone's progress with the account's folded in. A union: a lesson read on either phone
 * stays read (the earlier date wins, so the flame's past days don't move), a done one stays
 * done, a learned word stays learned. The underline switch is the phone's own.
 */
export function mergeLearnProgress(phone: LearnProgress, cloud: LearnProgress): LearnProgress {
  const read = { ...cloud.read };
  for (const [id, at] of Object.entries(phone.read)) read[id] = read[id] && read[id] < at ? read[id] : at;
  return {
    read,
    did: { ...cloud.did, ...phone.did },
    known: { ...cloud.known, ...phone.known },
    termsOff: phone.termsOff,
  };
}

export type LessonState = 'done' | 'half' | 'new';

export function useLearnProgress() {
  const { userId } = useLocalUserId();
  const [progress, setProgress, hydrated] = usePersistentState<LearnProgress>(
    scopedKey(LEARN_KEY, userId),
    EMPTY,
  );
  const { liftSessions } = useLiftSessions();

  const p = useMemo(() => ({ ...EMPTY, ...progress }), [progress]);

  // lesson_completed (D7): the first read of a lesson on this account, sent outside the state updater
  // (React may run an updater twice). Read through a ref so markRead keeps its identity.
  const readRef = useRef(p.read);
  readRef.current = p.read;
  const markRead = useCallback(
    (lesson: Lesson) => {
      if (hydrated && !readRef.current[lesson.id] && !isOffShelf(lesson.id)) {
        readRef.current = { ...readRef.current, [lesson.id]: 'now' };
        // Its home (dose / lift / food / water), never its id: an id like 'how-to-pin-im' would say what they take.
        track('lesson_completed', { family: familyOf(lesson), has_action: !!(lesson.action || lesson.doneWhen) });
      }
      setProgress((prev) => {
        const cur = { ...EMPTY, ...prev };
        const known = { ...cur.known };
        // Finishing a lesson teaches its terms.
        for (const [term, t] of Object.entries(TERMS)) if (t.lesson === lesson.id) known[term] = true;
        return { ...cur, read: { ...cur.read, [lesson.id]: cur.read[lesson.id] ?? new Date().toISOString() }, known };
      });
    },
    [setProgress, hydrated],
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

  /** Account sync only (components/LearnCloudSync.tsx): fold the account's copy in. */
  const mergeCloud = useCallback(
    (cloud: LearnProgress) => setProgress((prev) => mergeLearnProgress({ ...EMPTY, ...prev }, cloud)),
    [setProgress],
  );

  return useMemo(
    () => ({ progress: p, hydrated, userId, markRead, setDid, learnTerm, setTermsOff, resetTerms, stateOf, mergeCloud }),
    [p, hydrated, userId, markRead, setDid, learnTerm, setTermsOff, resetTerms, stateOf, mergeCloud],
  );
}

/**
 * The local days lessons were finished on (YYYY-MM-DD), for the habit flame (F1, his 12-05 pick):
 * a finished lesson counts as a log that day. Read by useStreak, StreakGuard's evening nudge and
 * the habit dial, so they agree. Light on purpose (no lift history).
 */
export function useLessonReadDates(): string[] {
  const { userId } = useLocalUserId();
  const [progress] = usePersistentState<LearnProgress>(scopedKey(LEARN_KEY, userId), EMPTY);
  return useMemo(() => {
    const days = new Set<string>();
    // The app's run-through (D38) and the page guides (C191) are tours, not lessons: they never keep a day on their own.
    for (const [id, at] of Object.entries(progress?.read ?? {})) {
      if (isOffShelf(id)) continue;
      const d = new Date(at);
      if (!Number.isNaN(d.getTime())) days.add(localDateStr(d));
    }
    return [...days];
  }, [progress]);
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
