// What Gym Mode does with your data, in one place: start a workout from the plan, log a set
// (written into lift history the moment you tap Done), swap a lift, change the plan, end.
// The workout's position lives in lib/gymSession.ts; the sets themselves live in liftSessions,
// exactly where the Log a lift sheet puts them, so Progress and Tracked lifts read them unchanged.
import { useCallback, useRef } from 'react';
import { flushPersistentWrites } from '../../lib/storage';
import { useLiftSessions, useBodyLogs, useGymSetup, usePrefs } from '../../lib/AppDataContext';
import { LIFT_EXERCISES, priorBest1RM, sessionIsPR, type LiftExercise, type LiftSession } from '../../lib/lifts';
import { routeFor } from '../../lib/liftLoaders';
import { plateUnit, barsFor } from '../../lib/plates';
import { STACK_STEPS } from '../lifts/StackLoader';
import { ASSIST_STEPS } from '../lifts/AssistLoader';
import { dumbbellStart, stackSteps } from '../../lib/startLoad';
import { localDateStr } from '../../lib/dates';
import { startRest, endRest } from '../../lib/restTimer';
import { haptic } from '../../lib/haptics';
import { track } from '../../lib/analytics';
import { noteWorkoutForHealthAsk, writeHealthWorkout } from '../../lib/health';
import { useReviewPrompt } from '../../lib/reviewPrompt';
import { applyPending, lastTop, liftsFor, nextDay, type DayKey, type PlanLift } from '../../lib/gymPlan';
import {
  allDone,
  currentSet,
  endWorkout,
  firstOpenLift,
  nextOpenLift,
  gymState,
  openGym,
  startWorkout,
  updateWorkout,
  type GymLift,
  type GymWorkout,
} from '../../lib/gymSession';

const LB = 2.20462;

// The last Done, so a mis-tap can be taken back (11-18 quick win). Module-level: survives a remount
// of Gym Mode; cleared by the next Done, a finish, or the 5 s window running out.
type LoggedSet = { weight: number; reps: number; assist?: number };
type LastDone = {
  workoutId: string;
  exerciseId: string;
  setIndex: number;
  li: number;
  prs: string[];
  lastSetAt: number | null;
  sessionId: string;
  created: boolean; // this Done created the history row
  set: LoggedSet;
  at: number;
};
let lastDone: LastDone | null = null;
/** The planner's reps stepper tops out here (E19). */
export const REPS_MAX = 100;
export const SETS_MAX = 20;

export const UNDO_SET_MS = 5000;
export const canUndoSet = () => !!lastDone && Date.now() - lastDone.at < UNDO_SET_MS && gymState().workout?.id === lastDone.workoutId;

export function useGymActions() {
  const { weights } = useBodyLogs();
  const { customExercises, machineSetups, gymPlan, setGymPlan } = useGymSetup();
  const { unitSystem } = usePrefs();
  const { setLiftSessions, liftSessions } = useLiftSessions();
  // Latest body weight (kg), for assisted lifts: load = body weight − assist, as the log sheet stores it.
  const bwKg = weights.length ? weights.slice().sort((a, b) => a.date.localeCompare(b.date))[weights.length - 1].kg : null;
  const all: LiftExercise[] = [...LIFT_EXERCISES, ...customExercises];
  const unit = plateUnit(unitSystem);
  const askReview = useReviewPrompt();

  /** Where a lift with no history starts, in kg: the empty bar, light dumbbells or a few stack plates by
   *  lift type and level (lib/startLoad.ts, E21), or just you. */
  const level = gymPlan.level;
  const startKg = useCallback(
    (id: string): number => {
      const ex = all.find((e) => e.id === id);
      const { loader } = routeFor(ex, machineSetups[id]?.loader);
      const toKg = (d: number) => (unit === 'lb' ? d / LB : d);
      if (loader === 'barbell') return toKg(barsFor(id, unit)[0]);
      if (loader === 'dumbbell') return toKg(dumbbellStart(id, unit, level));
      if (loader === 'stack') return toKg(STACK_STEPS[unit][0].step * stackSteps(id, level));
      return 0;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [machineSetups, unit, customExercises, level],
  );

  /** A lift's starting load (kg): last time's top set, else where a new one starts. Assisted lifts carry
   *  their counterweight (half-way down the stack when new) and load = body weight − assist. */
  const loadOf = useCallback(
    (id: string): { kg: number; assist?: number } => {
      const last = lastTop(liftSessions, id);
      const ex = all.find((e) => e.id === id);
      const assisted = routeFor(ex, machineSetups[id]?.loader).loader === 'assisted';
      if (last) return { kg: last.top.weight, ...(last.top.assist != null ? { assist: last.top.assist } : assisted ? { assist: Math.max(0, (bwKg ?? 0) - last.top.weight) } : {}) };
      if (assisted) {
        const assist = (ASSIST_STEPS[unit].step * 6) / (unit === 'lb' ? LB : 1);
        return { kg: bwKg != null ? Math.max(0, bwKg - assist) : 0, assist };
      }
      return { kg: startKg(id) };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [liftSessions, startKg, bwKg, machineSetups, unit, customExercises],
  );

  const liftFrom = useCallback(
    (p: PlanLift): GymLift => {
      const { kg, assist } = loadOf(p.exerciseId);
      return { exerciseId: p.exerciseId, sets: Array.from({ length: p.sets }, () => ({ kg, reps: p.reps, ...(assist != null ? { assist } : {}), done: false })) };
    },
    [loadOf],
  );

  /** Start today's workout: the next day in your split, or the one you pick. `first` (E13, a lift tapped on
   *  the Lifts page) leads the workout; the rest keep the plan's order. */
  const start = useCallback(
    (day?: DayKey, first?: string) => {
      const d = day ?? nextDay(gymPlan);
      if (!d) return;
      const today = localDateStr();
      const planned = liftsFor(gymPlan, d).filter((p) => all.some((e) => e.id === p.exerciseId));
      // A day whose lifts were all deleted has nothing to start.
      if (!planned.length) return;
      // A lift already logged today (the K sheet's Repeat, or a hand log) isn't offered again: doing its sets
      // here doubled the day's volume (E12). If every lift is already in, the whole day starts as planned.
      const doneToday = new Set(liftSessions.filter((x) => x.date === today && x.sets.length > 0).map((x) => x.exerciseId));
      const left = planned.filter((p) => !doneToday.has(p.exerciseId));
      const pick = left.length ? left : planned;
      const lead = first ? pick.filter((p) => p.exerciseId === first) : [];
      const lifts = [...lead, ...pick.filter((p) => !lead.includes(p))].map(liftFrom);
      startWorkout({ date: today, day: d, lifts });
      haptic('medium');
      track('gym_mode', { action: 'start' });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gymPlan, liftFrom, customExercises, liftSessions],
  );

  /** Done: write the set into today's session for this lift, rest, move on. */
  // bwKgNow: a body weight committed in this same tap (typed into the assisted box, Done pressed
  // before it blurred), which this render's `weights` can't have yet.
  const logSet = useCallback((bwKgNow?: number): { pr: boolean; liftDone: boolean; finished: boolean } => {
    const w = gymState().workout;
    if (!w) return { pr: false, liftDone: false, finished: false };
    const L = w.lifts[w.li];
    const i = currentSet(w);
    if (!L || i < 0) return { pr: false, liftDone: false, finished: false };
    const s = L.sets[i];
    // Assisted: the load is body weight minus the counterweight (the log sheet's rule), when a body weight is known.
    const bwK = bwKgNow ?? bwKg;
    const kg = s.assist != null && bwK != null ? Math.max(0, bwK - s.assist) : s.kg;
    const set = { weight: Math.round(kg * 100) / 100, reps: s.reps, ...(s.assist != null ? { assist: Math.round(s.assist * 100) / 100 } : {}) };
    const sessionId = L.sessionId ?? `ls_${Date.now()}`;
    // The one PR rule (lib/lifts sessionIsPR), once per lift per workout: a lift's first session ever counts.
    // The account's very first WORKOUT is no PR (his 12-06 pick): MilestoneMoments' "First workout" is its
    // one celebration, so this workout's own sessions don't count as history.
    const thisWorkout = new Set([sessionId, ...w.lifts.map((l) => l.sessionId).filter(Boolean)]);
    const firstEver = !liftSessions.some((x) => !thisWorkout.has(x.id) && x.sets.length > 0);
    const pr = !firstEver && sessionIsPR(liftSessions, L.exerciseId, [set], [sessionId]) && !w.prs.includes(L.exerciseId);
    // The buzz first: it confirms the tap, so it can't wait behind the history write below, which
    // grows with every set ever logged (C2 #7). The save itself stays immediate.
    haptic(pr ? 'success' : 'light');
    lastDone = { workoutId: w.id, exerciseId: L.exerciseId, setIndex: i, li: w.li, prs: w.prs, lastSetAt: w.lastSetAt, sessionId, created: !L.sessionId, set, at: Date.now() };
    setLiftSessions((prev) => {
      const at = prev.findIndex((x) => x.id === sessionId);
      if (at >= 0) return prev.map((x, k) => (k === at ? { ...x, sets: [...x.sets, set] } : x));
      const fresh: LiftSession = { id: sessionId, date: w.date, exerciseId: L.exerciseId, sets: [set] };
      return [...prev, fresh].sort((a, b) => a.date.localeCompare(b.date));
    });
    // Write it now, not after the 400 ms batch: a crash in between left the set ticked in the
    // ladder but missing from history (audit 11-18 #10).
    flushPersistentWrites();
    let liftDone = false;
    let finished = false;
    updateWorkout((cur) => {
      const lifts = cur.lifts.map((l, k) => (k === cur.li ? { ...l, sessionId, sets: l.sets.map((x, j) => (j === i ? { ...x, done: true } : x)) } : l));
      const next: GymWorkout = { ...cur, lifts, lastSetAt: Date.now(), prs: pr ? [...cur.prs, L.exerciseId] : cur.prs };
      liftDone = next.lifts[next.li].sets.every((x) => x.done);
      finished = allDone(next);
      if (liftDone && !finished) next.li = Math.max(0, nextOpenLift(next));
      return next;
    });
    track('log_added', { kind: 'lift' });
    const after = gymState().workout!;
    if (finished) {
      lastDone = null; // the workout is over: its summary is the place to fix things
      endRest();
      finish(after);
    } else {
      const nl = after.lifts[after.li];
      startRest(nl.exerciseId, nl.sets.findIndex((x) => !x.done) + 1, customExercises);
    }
    return { pr, liftDone, finished };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liftSessions, setLiftSessions, customExercises, bwKg]);

  /** Undo the last Done: the set comes off history, un-ticks on the ladder, rest stops. */
  const undoSet = useCallback((): boolean => {
    const u = lastDone;
    lastDone = null;
    if (!u || gymState().workout?.id !== u.workoutId) return false;
    // History: drop the newest set that matches what this Done wrote; a row this Done created and
    // that's now empty goes away whole.
    const same = (a: LoggedSet, b: LoggedSet) => a.weight === b.weight && a.reps === b.reps && (a.assist ?? null) === (b.assist ?? null);
    setLiftSessions((prev) =>
      prev.flatMap((x) => {
        if (x.id !== u.sessionId) return [x];
        let k = -1;
        for (let j = x.sets.length - 1; j >= 0; j--) if (same(x.sets[j], u.set)) { k = j; break; }
        if (k < 0) return [x];
        const sets = x.sets.filter((_, j) => j !== k);
        return !sets.length && u.created ? [] : [{ ...x, sets }];
      }),
    );
    flushPersistentWrites();
    // The ladder: un-tick that set and put position/PRs back; edits, swaps or adds since are kept.
    updateWorkout((cur) => {
      if (cur.id !== u.workoutId) return cur;
      const lifts = cur.lifts.map((l) =>
        l.exerciseId !== u.exerciseId || (l.sessionId && l.sessionId !== u.sessionId)
          ? l
          : { ...l, ...(u.created ? { sessionId: undefined } : {}), sets: l.sets.map((x, j) => (j === u.setIndex ? { ...x, done: false } : x)) },
      );
      // The copy that was un-ticked (same session), else the first copy of that lift with an open set.
      let back = cur.lifts.findIndex((l) => l.exerciseId === u.exerciseId && l.sessionId === u.sessionId);
      if (back < 0) back = lifts.findIndex((l) => l.exerciseId === u.exerciseId && l.sets.some((x) => !x.done));
      return { ...cur, lifts, li: back >= 0 ? back : cur.li, prs: u.prs, lastSetAt: u.lastSetAt };
    });
    endRest();
    haptic('soft');
    track('gym_mode', { action: 'undo_set' });
    return true;
  }, [setLiftSessions]);

  // Read through a ref so finish stays stable: logSet (which auto-finishes) keeps an old finish
  // in its closure, and the ask must still see the current gates.
  const askReviewRef = useRef(askReview);
  askReviewRef.current = askReview;
  const sessionsRef = useRef(liftSessions);
  sessionsRef.current = liftSessions;

  /** End (Finish or End workout): the plan moves on only if something was logged. */
  const finish = useCallback(
    (w: GymWorkout | null = gymState().workout, quiet = false) => {
      if (!w) return;
      const logged = w.lifts.some((l) => l.sets.some((s) => s.done));
      // Home keeps crediting today's workout after it ends (lastWorkout), and the plan moves on.
      const record = { date: w.date, day: w.day, lifts: w.lifts.map((l) => l.exerciseId), done: w.lifts.filter((l) => l.sets.length && l.sets.every((s) => s.done)).map((l) => l.exerciseId) };
      if (logged) setGymPlan((p) => applyPending({ ...p, lastDone: w.day, lastWorkout: record, updatedAt: new Date().toISOString() }));
      else setGymPlan((p) => applyPending(p));
      endRest();
      endWorkout(quiet);
      track('gym_mode', { action: allDone(w) ? 'finish' : logged ? 'end_early' : 'end_empty' });
      // E24: a workout with logged sets goes to Apple Health / Health Connect (when connected), and a
      // first one queues the one "connect" ask, shown on Home once the summary closes.
      if (logged) {
        void writeHealthWorkout({ id: w.id, kind: 'strength', start: new Date(w.startedAt), end: new Date(w.lastSetAt ?? Date.now()) });
        if (!quiet) noteWorkoutForHealthAsk();
      }
      // A PR this workout: the store rating ask, the same one the Log a lift sheet makes. It waits for
      // the end (nothing pops up mid-workout) and lands after the summary; its own gates decide if it shows.
      // Only a PR that beat a real earlier best asks (a lift's first session is a PR too, but not this moment).
      const realPr = w.prs.some((id) => priorBest1RM(sessionsRef.current, id, [w.lifts.find((l) => l.exerciseId === id)?.sessionId]) > 0);
      if (logged && realPr && !quiet) void askReviewRef.current('pr');
    },
    [setGymPlan],
  );

  /** Edit the set on screen (and every set after it on this lift). Weight in display units. */
  const editSet = useCallback(
    (patch: { display?: number; reps?: number; assist?: number }) => {
      const toKg = (d: number) => (unit === 'lb' ? d / LB : d);
      updateWorkout((w) => {
        const i = currentSet(w);
        if (i < 0) return w;
        const lifts = w.lifts.map((l, k) =>
          k !== w.li
            ? l
            : {
                ...l,
                sets: l.sets.map((x, j) =>
                  j < i || x.done
                    ? x
                    : {
                        ...x,
                        ...(patch.display != null ? { kg: toKg(patch.display) } : {}),
                        ...(patch.reps != null ? { reps: Math.max(1, patch.reps) } : {}),
                        ...(patch.assist != null ? { assist: toKg(patch.assist) } : {}),
                      },
                ),
              },
        );
        return { ...w, lifts };
        // A weight/rep edit: memory now, storage within 500 ms (C2 #2). Done saves at once.
      }, { soon: true });
    },
    [unit],
  );

  /**
   * Fix a set already Done on the lift on screen (the log sheet's edit-a-set, 11-11): "I planned 8, I
   * only did 4". Today's ladder and lift history both take what was really done; the plan is untouched.
   * Weight and counterweight in display units. Returns false, changing nothing, when history's row no
   * longer holds that set as it was logged (synced from another phone, edited elsewhere).
   */
  const fixSet = useCallback(
    (k: number, patch: { display: number; reps: number; assist?: number }): boolean => {
      const w = gymState().workout;
      const L = w?.lifts[w.li];
      const x = L?.sets[k];
      if (!w || !L || !x || !x.done || !L.sessionId) return false;
      const toKg = (d: number) => (unit === 'lb' ? d / LB : d);
      const r2 = (n: number) => Math.round(n * 100) / 100;
      const assistKg = patch.assist != null ? toKg(patch.assist) : x.assist;
      const kg = toKg(patch.display);
      const reps = Math.max(1, Math.round(patch.reps));
      // What history stores, by logSet's rule: assisted = body weight − counterweight, when known.
      const set: LoggedSet = { weight: r2(assistKg != null && bwKg != null ? Math.max(0, bwKg - assistKg) : kg), reps, ...(assistKg != null ? { assist: r2(assistKg) } : {}) };
      // Sets are done in ladder order, so set k is history's n-th set of this session.
      const n = L.sets.slice(0, k).filter((y) => y.done).length;
      // Only overwrite a row that still holds this set as logged: same reps and counterweight, and the
      // same weight unless assisted (that weight followed the body weight of the day).
      const sid = L.sessionId;
      const same = (y: LoggedSet | undefined) =>
        !!y && y.reps === x.reps && (y.assist ?? null) === (x.assist != null ? r2(x.assist) : null) && (x.assist != null || Math.abs(y.weight - r2(x.kg)) < 0.01);
      if (!same(liftSessions.find((row) => row.id === sid)?.sets[n])) return false;
      setLiftSessions((prev) => prev.map((row) => (row.id !== sid || !same(row.sets[n]) ? row : { ...row, sets: row.sets.map((y, j) => (j === n ? set : y)) })));
      flushPersistentWrites();
      // Undo still takes back the right set if the fix lands inside its 5 s.
      if (lastDone && lastDone.sessionId === L.sessionId && lastDone.setIndex === k) lastDone = { ...lastDone, set };
      updateWorkout((cur) => ({
        ...cur,
        lifts: cur.lifts.map((l, j) => (j !== cur.li ? l : { ...l, sets: l.sets.map((y, i) => (i === k ? { ...y, kg, reps, ...(assistKg != null ? { assist: assistKg } : {}) } : y)) })),
      }));
      haptic('light');
      track('gym_mode', { action: 'fix_set' });
      return true;
    },
    [unit, bwKg, liftSessions, setLiftSessions],
  );

  /** Swap the lift on screen for another: its sets left move over at that lift's last weight. */
  const swap = useCallback(
    (id: string) => {
      const { kg, assist } = loadOf(id);
      updateWorkout((w) => {
        const L = w.lifts[w.li];
        const done = L.sets.filter((s) => s.done);
        const left = L.sets.filter((s) => !s.done).map((s) => ({ kg, reps: s.reps, ...(assist != null ? { assist } : {}), done: false }));
        const lifts = [...w.lifts];
        if (done.length) {
          lifts[w.li] = { ...L, sets: done };
          lifts.splice(w.li + 1, 0, { exerciseId: id, sets: left });
          return { ...w, lifts, li: w.li + 1 };
        }
        lifts[w.li] = { exerciseId: id, sets: left };
        return { ...w, lifts };
      });
      track('gym_mode', { action: 'swap' });
    },
    [loadOf],
  );

  /** Add a lift to today's workout (and to this day in your plan). */
  const addLift = useCallback(
    (id: string) => {
      const last = lastTop(liftSessions, id);
      const p: PlanLift = { exerciseId: id, sets: 3, reps: last?.top.reps ?? 10 };
      const w = gymState().workout;
      if (w) updateWorkout((cur) => ({ ...cur, lifts: [...cur.lifts, liftFrom(p)] }));
      const day = w?.day ?? nextDay(gymPlan);
      if (day) setGymPlan((plan) => ({ ...plan, lifts: { ...plan.lifts, [day]: [...liftsFor(plan, day), p] }, updatedAt: new Date().toISOString() }));
    },
    [liftSessions, liftFrom, gymPlan, setGymPlan],
  );

  /** Remove a lift (only one with nothing logged yet). */
  const removeLift = useCallback(
    (index: number, day: DayKey) => {
      const w = gymState().workout;
      let id: string | undefined;
      if (w && w.day === day) {
        id = w.lifts[index]?.exerciseId;
        if (!id || w.lifts[index].sets.some((s) => s.done) || w.lifts.length < 2) return;
        updateWorkout((cur) => {
          const lifts = cur.lifts.filter((_, k) => k !== index);
          const li = Math.min(cur.li > index ? cur.li - 1 : cur.li, lifts.length - 1);
          const next = { ...cur, lifts, li };
          // Never leave the screen on a finished lift (Done would do nothing): jump to one with a set left.
          if (next.lifts[li]?.sets.every((x) => x.done)) next.li = firstOpenLift(next);
          return next;
        });
        // Removing the last open lift finishes the workout, the same as a last Done.
        const after = gymState().workout;
        if (after && allDone(after)) {
          endRest();
          finish(after);
        }
      } else {
        id = liftsFor(gymPlan, day)[index]?.exerciseId;
      }
      setGymPlan((plan) => {
        const list = liftsFor(plan, day);
        const at = id ? list.findIndex((p) => p.exerciseId === id) : index;
        if (at < 0 || list.length < 2) return plan;
        return { ...plan, lifts: { ...plan.lifts, [day]: list.filter((_, k) => k !== at) }, updatedAt: new Date().toISOString() };
      });
    },
    [gymPlan, setGymPlan, finish],
  );

  /** One set more or fewer on a lift: today's workout, and the plan unless `plan` is false (the set
   *  screen's own Sets stepper changes today only, like its reps). */
  const setCount = useCallback(
    (index: number, day: DayKey, delta: 1 | -1, plan = true) => {
      const w = gymState().workout;
      let id: string | undefined;
      if (w && w.day === day) {
        const L = w.lifts[index];
        id = L?.exerciseId;
        if (!L) return;
        if (delta > 0 && L.sets.length >= 8) return;
        if (delta < 0 && L.sets.filter((s) => !s.done).length <= 1) return;
        updateWorkout((cur) => ({
          ...cur,
          lifts: cur.lifts.map((l, k) =>
            k !== index ? l : { ...l, sets: delta > 0 ? [...l.sets, { ...l.sets[l.sets.length - 1], done: false }] : l.sets.slice(0, -1) },
          ),
        }));
      } else {
        id = liftsFor(gymPlan, day)[index]?.exerciseId;
      }
      if (!plan) return;
      setGymPlan((cur) => {
        const list = liftsFor(cur, day);
        const at = id ? list.findIndex((p) => p.exerciseId === id) : index;
        if (at < 0) return cur;
        const sets = Math.max(1, Math.min(SETS_MAX, list[at].sets + delta));
        return { ...cur, lifts: { ...cur.lifts, [day]: list.map((p, k) => (k === at ? { ...p, sets } : p)) }, updatedAt: new Date().toISOString() };
      });
    },
    [gymPlan, setGymPlan],
  );

  /** One rep more or fewer on a lift (E19): today's workout (sets not done yet) and the plan. */
  const setReps = useCallback(
    (index: number, day: DayKey, delta: 1 | -1) => {
      const w = gymState().workout;
      let id: string | undefined;
      if (w && w.day === day) {
        const L = w.lifts[index];
        if (!L) return;
        id = L.exerciseId;
        updateWorkout((cur) => ({
          ...cur,
          lifts: cur.lifts.map((l, k) =>
            k !== index ? l : { ...l, sets: l.sets.map((st) => (st.done ? st : { ...st, reps: Math.max(1, Math.min(REPS_MAX, st.reps + delta)) })) },
          ),
        }));
      } else {
        id = liftsFor(gymPlan, day)[index]?.exerciseId;
      }
      setGymPlan((cur) => {
        const list = liftsFor(cur, day);
        const at = id ? list.findIndex((p) => p.exerciseId === id) : index;
        if (at < 0) return cur;
        const reps = Math.max(1, Math.min(REPS_MAX, list[at].reps + delta));
        if (reps === list[at].reps) return cur;
        return { ...cur, lifts: { ...cur.lifts, [day]: list.map((p, k) => (k === at ? { ...p, reps } : p)) }, updatedAt: new Date().toISOString() };
      });
    },
    [gymPlan, setGymPlan],
  );

  /**
   * Set a lift's sets or reps straight to a value in ONE write (E26, the Lifts page's quick picks), with
   * the same limits as the − / + steps: 1-8 sets and never below the sets already done + one open in
   * today's workout; reps 1-REPS_MAX, done sets keep theirs. Today's workout and the plan, like the steps.
   */
  const setTo = useCallback(
    (index: number, day: DayKey, what: 'sets' | 'reps', value: number) => {
      const w = gymState().workout;
      let id: string | undefined;
      // The value the plan gets: in a live workout, whatever today could actually take (setCount parity).
      let planValue = value;
      if (w && w.day === day) {
        const L = w.lifts[index];
        if (!L) return;
        id = L.exerciseId;
        if (what === 'sets') {
          const done = L.sets.filter((x) => x.done).length;
          const n = Math.max(done + 1, 1, Math.min(SETS_MAX, value));
          planValue = n;
          if (n !== L.sets.length) {
            updateWorkout((cur) => ({
              ...cur,
              lifts: cur.lifts.map((l, k) => {
                if (k !== index) return l;
                if (n < l.sets.length) return { ...l, sets: l.sets.slice(0, n) };
                const last = l.sets[l.sets.length - 1];
                return { ...l, sets: [...l.sets, ...Array.from({ length: n - l.sets.length }, () => ({ ...last, done: false }))] };
              }),
            }));
          }
        } else {
          const reps = Math.max(1, Math.min(REPS_MAX, value));
          updateWorkout((cur) => ({
            ...cur,
            lifts: cur.lifts.map((l, k) => (k !== index ? l : { ...l, sets: l.sets.map((st) => (st.done ? st : { ...st, reps })) })),
          }));
        }
      } else {
        id = liftsFor(gymPlan, day)[index]?.exerciseId;
      }
      setGymPlan((cur) => {
        const list = liftsFor(cur, day);
        const at = id ? list.findIndex((p) => p.exerciseId === id) : index;
        if (at < 0) return cur;
        const v = what === 'sets' ? Math.max(1, Math.min(SETS_MAX, planValue)) : Math.max(1, Math.min(REPS_MAX, planValue));
        if (v === list[at][what]) return cur;
        return { ...cur, lifts: { ...cur.lifts, [day]: list.map((p, k) => (k === at ? { ...p, [what]: v } : p)) }, updatedAt: new Date().toISOString() };
      });
    },
    [gymPlan, setGymPlan],
  );

  /**
   * Move a lift (Alex 11-21, Fernando's call): in today's workout it changes TODAY only and the
   * screen stays on the lift you were on; in the planner (no live workout shown) it changes the
   * saved plan, the default every future workout of that day starts from. Neither touches the other.
   */
  const moveLift = useCallback(
    (from: number, to: number, day: DayKey, target: 'today' | 'plan') => {
      if (from === to) return;
      if (target === 'today') {
        const w = gymState().workout;
        if (!w || w.day !== day || !w.lifts[from] || to < 0 || to >= w.lifts.length) return;
        updateWorkout((cur) => {
          const onScreen = cur.lifts[cur.li];
          const lifts = [...cur.lifts];
          const [moved] = lifts.splice(from, 1);
          lifts.splice(to, 0, moved);
          return { ...cur, lifts, li: Math.max(0, lifts.indexOf(onScreen)) };
        });
        track('gym_mode', { action: 'reorder_today' });
        return;
      }
      setGymPlan((plan) => {
        const list = [...liftsFor(plan, day)];
        if (!list[from] || to < 0 || to >= list.length) return plan;
        const [moved] = list.splice(from, 1);
        list.splice(to, 0, moved);
        return { ...plan, lifts: { ...plan.lifts, [day]: list }, updatedAt: new Date().toISOString() };
      });
      track('gym_mode', { action: 'reorder_plan' });
    },
    [setGymPlan],
  );

  /** A live workout jumps to a lift (E13, tapped on the Lifts page) and Gym Mode opens on it. */
  const jumpTo = useCallback((exerciseId: string) => {
    const w = gymState().workout;
    if (!w) return false;
    const i = w.lifts.findIndex((l) => l.exerciseId === exerciseId);
    if (i >= 0 && i !== w.li) updateWorkout((cur) => ({ ...cur, li: i }));
    openGym();
    return true;
  }, []);

  return { start, jumpTo, logSet, undoSet, finish, editSet, fixSet, swap, addLift, removeLift, setCount, setReps, setTo, moveLift, all };
}
