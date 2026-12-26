// The next day in the user's split, read from lift history (used by Home to
// plan the next lift). Pure, no React.
import { topSetOf, type LiftExercise, type LiftSession } from './lifts';

const RECENT_DAYS = 16;

export type Plan = {
  cat: string;
  /** The last day of the cat before the current one (the card's lifts come from it). */
  from: string | null;
  /** The day the split comes after (for the header), or null for a day already started today. */
  after: { cat: string; date: string } | null;
  lifts: { ex: LiftExercise; last?: { weight: number; reps: number }; sets: number; doneToday: boolean }[];
};

export function planNext(logged: LiftSession[], all: LiftExercise[], today: string): Plan | null {
  const sessions = logged.filter((s) => !s.cardio); // a walk isn't a lift day
  if (!sessions.length) return null;
  const exOf = (id: string) => all.find((e) => e.id === id);
  const byDay = new Map<string, LiftSession[]>();
  for (const s of sessions) byDay.set(s.date, [...(byDay.get(s.date) ?? []), s]);
  const catOf = (day: string) => {
    const n: Record<string, number> = {};
    for (const s of byDay.get(day) ?? []) {
      const c = exOf(s.exerciseId)?.cat ?? 'push';
      n[c] = (n[c] ?? 0) + 1;
    }
    return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'push';
  };
  const days = [...byDay.keys()].sort().slice(-RECENT_DAYS);
  const cats = days.map(catOf);

  let cat: string;
  let after: Plan['after'] = null;
  const startedToday = days[days.length - 1] === today;
  if (startedToday) {
    cat = cats[cats.length - 1];
  } else {
    const last = cats[cats.length - 1];
    // what has followed `last` most often
    const follow: Record<string, number> = {};
    for (let i = 0; i < cats.length - 1; i++) if (cats[i] === last) follow[cats[i + 1]] = (follow[cats[i + 1]] ?? 0) + 1;
    const best = Object.entries(follow).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (best) cat = best;
    else {
      // never seen what comes after it: the next cat in the order they first appeared
      const order = [...new Set(cats)];
      cat = order.length > 1 ? order[(order.indexOf(last) + 1) % order.length] : last;
    }
    after = { cat: last, date: days[days.length - 1] };
  }

  const prior = days.filter((d) => d !== today && catOf(d) === cat);
  const from = prior[prior.length - 1] ?? null;
  const ids: string[] = [];
  for (const s of byDay.get(from ?? '') ?? []) if (!ids.includes(s.exerciseId)) ids.push(s.exerciseId);
  for (const s of byDay.get(today) ?? []) if (!ids.includes(s.exerciseId)) ids.push(s.exerciseId);
  const lifts = ids
    .map((id) => {
      const ex = exOf(id);
      if (!ex) return null;
      const lastS = (byDay.get(from ?? '') ?? []).find((s) => s.exerciseId === id);
      const top = lastS ? topSetOf(lastS.sets) : undefined;
      return { ex, last: top, sets: lastS?.sets.length ?? 0, doneToday: (byDay.get(today) ?? []).some((s) => s.exerciseId === id) };
    })
    .filter(Boolean) as Plan['lifts'];
  return { cat, from, after, lifts: lifts.slice(0, 5) };
}

