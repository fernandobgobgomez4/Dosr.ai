// What Gym Mode does with your data, in one place: start a workout from the plan, log a set
// (written into lift history the moment you tap Done), swap a lift, change the plan, end.
// The workout's position lives in lib/gymSession.ts; the sets themselves live in liftSessions,
// exactly where the Log a lift sheet puts them, so Progress and Tracked lifts read them unchanged.
import { useCallback } from 'react';
import { useAppData } from '../../lib/AppDataContext';
import { LIFT_EXERCISES, estimate1RM, sessionBest1RM, type LiftExercise, type LiftSession } from '../../lib/lifts';
import { routeFor } from '../../lib/liftLoaders';
import { plateUnit, barsFor } from '../../lib/plates';
import { STACK_STEPS } from '../lifts/StackLoader';
import { localDateStr } from '../../lib/dates';
import { startRest, endRest } from '../../lib/restTimer';
import { haptic } from '../../lib/haptics';
import { track } from '../../lib/analytics';
import { applyPending, lastTop, liftsFor, nextDay, type DayKey, type PlanLift } from '../../lib/gymPlan';
import {
  allDone,
  currentSet,
  endWorkout,
  firstOpenLift,
  gymState,
  startWorkout,
  updateWorkout,
  type GymLift,
  type GymWorkout,
} from '../../lib/gymSession';

const LB = 2.20462;

export function useGymActions() {
  const { liftSessions, setLiftSessions, customExercises, unitSystem, machineSetups, gymPlan, setGymPlan } = useAppData();
  const all: LiftExercise[] = [...LIFT_EXERCISES, ...customExercises];
  const unit = plateUnit(unitSystem);

  /** Where a lift with no history starts, in kg: the empty bar, 20 lb dumbbells, 5 plates, or just you. */
  const startKg = useCallback(
    (id: string): number => {
      const ex = all.find((e) => e.id === id);
      const { loader } = routeFor(ex, machineSetups[id]?.loader);
      const toKg = (d: number) => (unit === 'lb' ? d / LB : d);
      if (loader === 'barbell') return toKg(barsFor(id, unit)[0]);
      if (loader === 'dumbbell') return toKg(unit === 'lb' ? 20 : 10);
      if (loader === 'stack') return toKg(STACK_STEPS[unit][0].step * 5);
      return 0;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [machineSetups, unit, customExercises],
  );

  const liftFrom = useCallback(
    (p: PlanLift): GymLift => {
      const last = lastTop(liftSessions, p.exerciseId);
      const kg = last ? last.top.weight : startKg(p.exerciseId);
      const assist = last?.top.assist;
      return { exerciseId: p.exerciseId, sets: Array.from({ length: p.sets }, () => ({ kg, reps: p.reps, ...(assist != null ? { assist } : {}), done: false })) };
    },
    [liftSessions, startKg],
  );

  /** Start today's workout: the next day in your split, or the one you pick. */
  const start = useCallback(
    (day?: DayKey) => {
      const d = day ?? nextDay(gymPlan);
      if (!d) return;
      const lifts = liftsFor(gymPlan, d).filter((p) => all.some((e) => e.id === p.exerciseId)).map(liftFrom);
      startWorkout({ date: localDateStr(), day: d, lifts });
      haptic('medium');
      track('gym_mode', { action: 'start' });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gymPlan, liftFrom, customExercises],
  );

  /** Done: write the set into today's session for this lift, rest, move on. */
  const logSet = useCallback((): { pr: boolean; liftDone: boolean; finished: boolean } => {
    const w = gymState().workout;
    if (!w) return { pr: false, liftDone: false, finished: false };
    const L = w.lifts[w.li];
    const i = currentSet(w);
    if (!L || i < 0) return { pr: false, liftDone: false, finished: false };
    const s = L.sets[i];
    const set = { weight: Math.round(s.kg * 100) / 100, reps: s.reps, ...(s.assist != null ? { assist: s.assist } : {}) };
    const sessionId = L.sessionId ?? `ls_${Date.now()}`;
    const priorBest = sessionBest1RM(liftSessions.filter((x) => x.exerciseId === L.exerciseId && x.id !== sessionId).flatMap((x) => x.sets));
    const pr = priorBest > 0 && estimate1RM(set.weight, set.reps) > priorBest && !w.prs.includes(L.exerciseId);
    setLiftSessions((prev) => {
      const at = prev.findIndex((x) => x.id === sessionId);
      if (at >= 0) return prev.map((x, k) => (k === at ? { ...x, sets: [...x.sets, set] } : x));
      const fresh: LiftSession = { id: sessionId, date: w.date, exerciseId: L.exerciseId, sets: [set] };
      return [...prev, fresh].sort((a, b) => a.date.localeCompare(b.date));
    });
    let liftDone = false;
    let finished = false;
    updateWorkout((cur) => {
      const lifts = cur.lifts.map((l, k) => (k === cur.li ? { ...l, sessionId, sets: l.sets.map((x, j) => (j === i ? { ...x, done: true } : x)) } : l));
      const next: GymWorkout = { ...cur, lifts, lastSetAt: Date.now(), prs: pr ? [...cur.prs, L.exerciseId] : cur.prs };
      liftDone = next.lifts[next.li].sets.every((x) => x.done);
      finished = allDone(next);
      if (liftDone && !finished) next.li = firstOpenLift(next);
      return next;
    });
    track('log_added', { kind: 'lift' });
    const after = gymState().workout!;
    if (finished) {
      endRest();
      finish(after);
    } else {
      const nl = after.lifts[after.li];
      startRest(nl.exerciseId, nl.sets.findIndex((x) => !x.done) + 1, customExercises);
    }
    haptic(pr ? 'success' : 'light');
    return { pr, liftDone, finished };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liftSessions, setLiftSessions, customExercises]);

  /** End (Finish or End workout): the plan moves on only if something was logged. */
  const finish = useCallback(
    (w: GymWorkout | null = gymState().workout) => {
      if (!w) return;
      const logged = w.lifts.some((l) => l.sets.some((s) => s.done));
      if (logged) setGymPlan((p) => applyPending({ ...p, lastDone: w.day, updatedAt: new Date().toISOString() }));
      else setGymPlan((p) => applyPending(p));
      endRest();
      endWorkout();
      track('gym_mode', { action: allDone(w) ? 'finish' : logged ? 'end_early' : 'end_empty' });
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
      });
    },
    [unit],
  );

  /** Swap the lift on screen for another: its sets left move over at that lift's last weight. */
  const swap = useCallback(
    (id: string) => {
      const last = lastTop(liftSessions, id);
      const kg = last ? last.top.weight : startKg(id);
      updateWorkout((w) => {
        const L = w.lifts[w.li];
        const done = L.sets.filter((s) => s.done);
        const left = L.sets.filter((s) => !s.done).map((s) => ({ kg, reps: s.reps, done: false }));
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
    [liftSessions, startKg],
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
          return { ...cur, lifts, li };
        });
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
    [gymPlan, setGymPlan],
  );

  /** One set more or fewer on a lift (today's workout, and the plan). */
  const setCount = useCallback(
    (index: number, day: DayKey, delta: 1 | -1) => {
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
      setGymPlan((plan) => {
        const list = liftsFor(plan, day);
        const at = id ? list.findIndex((p) => p.exerciseId === id) : index;
        if (at < 0) return plan;
        const sets = Math.max(1, Math.min(8, list[at].sets + delta));
        return { ...plan, lifts: { ...plan.lifts, [day]: list.map((p, k) => (k === at ? { ...p, sets } : p)) }, updatedAt: new Date().toISOString() };
      });
    },
    [gymPlan, setGymPlan],
  );

  return { start, logSet, finish, editSet, swap, addLift, removeLift, setCount, all };
}
