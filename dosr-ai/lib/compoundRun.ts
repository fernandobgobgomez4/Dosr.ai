// "Since you started" on a compound's Library page (tunneling lab P1QA1Rh4tMyHhc3vUCNgwd, part A):
// one bar per day since the stack holding it began, then on schedule, feel and weight. Facts
// only: nothing here judges whether it works. Pure functions over data the app already stores
// (stacks, logged doses, symptom check-ins, weigh-ins); nothing writes. Same day/compound
// matching as the Stacks page (lib/stackStats.ts).
import type { Protocol } from './AppDataContext';
import type { Dose } from './streak';
import { getScheduledOn } from './streak';
import type { SymptomEntry } from './symptoms';
import type { WeightEntry } from './lifts';
import { localDateStr, parseLocalDate } from './dates';
import { sameCompound } from './vials';

/** Bars drawn at most; a longer run shows its latest days (about six weeks fits a small phone). */
export const RUN_MAX_BARS = 42;

export type RunDay = 'logged' | 'missed' | 'due' | 'off';

export type CompoundRun = {
  stack: Protocol;
  /** Day key the run counts from. */
  start: string;
  /** 1 on the first day. 0 when the stack starts later. */
  day: number;
  /** Oldest first, today last; capped at RUN_MAX_BARS. Empty before the stack starts. */
  bars: RunDay[];
  /** Due days kept / due days so far (today only once it's logged). null = nothing due yet. */
  schedule: { kept: number; due: number } | null;
  /** Symptom check-ins tied to this compound since the start. null = none logged. */
  feel: { count: number; top: { symptomId: string; n: number } } | null;
  /** First weigh-in at or before the start (else the first after it) to the latest. null = not two weigh-ins. */
  weight: { fromKg: number; toKg: number; from: string } | null;
};

const dayOf = (s: string) => localDateStr(parseLocalDate(s));
const addDays = (key: string, n: number) => {
  const d = parseLocalDate(key);
  d.setDate(d.getDate() + n);
  return localDateStr(d);
};

/**
 * The user's run on one compound, or null when it isn't in any stack. With several stacks
 * holding it, the one that started first counts. A stack with no start date counts from the
 * first dose of it logged, else from today.
 */
export function compoundRun(
  compound: string,
  stacks: Protocol[],
  doses: Dose[],
  symptoms: SymptomEntry[],
  weights: WeightEntry[],
  today = localDateStr(),
): CompoundRun | null {
  const holding = stacks.filter((p) => Array.isArray(p.items) && p.items.some((it) => sameCompound(it.compound, compound)));
  if (!holding.length) return null;

  const mine = doses.filter((d) => sameCompound(d.peptide || '', compound));
  const firstDose = mine.reduce<string | null>((min, d) => {
    const k = dayOf(d.date);
    return !min || k < min ? k : min;
  }, null);
  const startOf = (p: Protocol) => (p.startDate ? dayOf(p.startDate) : firstDose && firstDose <= today ? firstDose : today);
  const stack = holding.reduce((a, b) => (startOf(b) < startOf(a) ? b : a));
  const start = startOf(stack);

  const span = Math.round((parseLocalDate(today).getTime() - parseLocalDate(start).getTime()) / 86_400_000);
  if (span < 0) return { stack, start, day: 0, bars: [], schedule: null, feel: null, weight: null };

  // Days, oldest first. One stack array for every getScheduledOn call so its memo hits.
  const one = [stack];
  const loggedDays = new Set(mine.map((d) => dayOf(d.date)));
  const all: RunDay[] = [];
  let kept = 0;
  let due = 0;
  for (let i = 0; i <= span; i++) {
    const key = addDays(start, i);
    const logged = loggedDays.has(key);
    const sched = getScheduledOn(one, parseLocalDate(key), doses).some((s) => sameCompound(s.compound, compound));
    if (logged) {
      all.push('logged');
      if (sched) {
        kept++;
        due++;
      }
    } else if (!sched) all.push('off');
    else if (key === today) all.push('due');
    else {
      all.push('missed');
      due++;
    }
  }

  // Feel: check-ins linked to a dose of it, or the "How's today?" note naming it.
  const doseIds = new Set(mine.map((d) => d.id));
  const note = `After ${compound}`.toLowerCase();
  const felt = symptoms.filter(
    (e) =>
      e.date >= start &&
      ((e.linkedDoseId != null && doseIds.has(e.linkedDoseId)) || (e.notes || '').trim().toLowerCase() === note),
  );
  let feel: CompoundRun['feel'] = null;
  if (felt.length) {
    const by = new Map<string, number>();
    felt.forEach((e) => by.set(e.symptomId, (by.get(e.symptomId) || 0) + 1));
    const [symptomId, n] = [...by.entries()].sort((a, b) => b[1] - a[1])[0];
    feel = { count: felt.length, top: { symptomId, n } };
  }

  // Weight: needs a weigh-in to start from and a later one to compare.
  const ws = [...weights].filter((w) => Number.isFinite(w.kg) && w.kg > 0).sort((a, b) => (a.date < b.date ? -1 : 1));
  const before = ws.filter((w) => dayOf(w.date) <= start);
  const base = before.length ? before[before.length - 1] : ws.find((w) => dayOf(w.date) > start);
  const last = ws[ws.length - 1];
  const weight =
    base && last && dayOf(last.date) > dayOf(base.date) && dayOf(last.date) > start
      ? { fromKg: base.kg, toKg: last.kg, from: dayOf(base.date) }
      : null;

  return {
    stack,
    start,
    day: span + 1,
    bars: all.slice(-RUN_MAX_BARS),
    schedule: due ? { kept, due } : null,
    feel,
    weight,
  };
}
