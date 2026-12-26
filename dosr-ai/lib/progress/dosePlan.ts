// Planned doses and how many were taken: the one count behind Progress's Doses shelf (gainsMath.ts) and
// "Doses on schedule" (score.ts), by the same schedule Home shows.
import { cycleDay, fixedGap, getScheduledOn, type Dose } from '../streak';
import { daysBetween, localDateStr, parseLocalDate } from '../dates';
import type { Protocol } from '../AppDataContext';

/** The LOCAL day of a stored date: a bare day as it is, an instant (a stack's startDate) in local time. */
export const dayOf = (d: string | null | undefined): string => {
  if (!d) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d; // nearly every log: no Date built, so years of doses stay quick
  const x = parseLocalDate(d);
  return isNaN(x.getTime()) ? '' : localDateStr(x);
};
export const dayOffset = (day: string, n: number): string => { const d = parseLocalDate(day); d.setDate(d.getDate() + n); return localDateStr(d); };
/** The local day a stack began: its startDate, else its creation time (id is Date.now() at creation). '' only
 *  for very old ids. */
export const bornDay = (p: Protocol): string => dayOf(p.startDate) || (typeof p.id === 'number' && p.id > 1e12 ? localDateStr(new Date(p.id)) : '');

const NONE: Dose[] = [];
/** One stack item, while it was active (both ends included). `plan` = Home's schedule for it, begun on `day`. */
type Planned = { name: string; begins: string; ends: string; gap: number | null; stack: Protocol; plan: (day: string) => Protocol[] };
const nameOf = (s: string | undefined) => (s || '').toLowerCase().trim();

/** The stack items a dose can be planned by. The app doesn't store when a compound joined a stack, so one
 *  without its own start date counts from its first logged dose in that stack: earlier days are not misses.
 *  Never logged: it may have just joined, so beside a logged compound it isn't counted until its first dose.
 *  Only a stack with nothing logged counts from its own start (none stored = not counted). */
function plannedItems(protocols: Protocol[], days: Map<string, string[]>): Planned[] {
  return (protocols || []).flatMap((stack) => {
    const born = bornDay(stack);
    const firstIn = (it: Protocol['items'][number]) => days.get(nameOf(it.compound))?.find((d) => d >= born);
    const untouched = !(stack.items || []).some(firstIn);
    return (stack.items || []).flatMap((it): Planned[] => {
      const name = nameOf(it.compound);
      const begins = dayOf(it.startDate) || firstIn(it) || (untouched ? born : '');
      if (!begins) return [];
      // As on Home: the item's own end date, else the stack's last week.
      const ends = dayOf(it.endDate) || (stack.weeks && stack.startDate ? dayOffset(dayOf(stack.startDate), stack.weeks * 7 - 1) : '9999-12-31');
      const plan = (day: string): Protocol[] => [{ id: stack.id, name: stack.name, startDate: day, items: [{ compound: it.compound, dose: '', freq: it.freq }] }];
      // As needed, or a frequency Home can't schedule: nothing is planned.
      const probe = plan(begins);
      if (!Array.from({ length: 7 }, (_, k) => dayOffset(begins, k)).some((d) => getScheduledOn(probe, parseLocalDate(d), NONE).length)) return [];
      return [{ name, begins, ends, gap: fixedGap(it.freq), stack, plan }];
    });
  });
}

/** Planned and taken from `from` to `to`, both included, by Home's own schedule (getScheduledOn). Taken is
 *  capped at planned for each compound: an extra dose never reads "13 of 12", nor hides another one's miss. */
function countPlan(items: Planned[], perDay: Map<string, Map<string, number>>, days: Map<string, string[]>, from: string, to: string): { taken: number; planned: number } {
  let taken = 0, planned = 0;
  const window = Array.from({ length: daysBetween(from, to) + 1 }, (_, k) => dayOffset(from, k));
  for (const name of new Set(items.map((x) => x.name))) {
    const mine = items.filter((x) => x.name === name && x.begins <= to && x.ends >= from).map((x) => {
      // Every other day, weekly and longer are due counting from the last dose, as on Home; overdue = due now.
      const last = x.gap ? days.get(name)?.filter((d) => d < from && d >= x.begins).pop() : undefined;
      const due = last ? dayOffset(last, x.gap!) : x.begins;
      const start = last && due < from ? from : due;
      // Home's answer for one round of the schedule (a week, or its gap), then repeated: years open quickly.
      const plan = x.plan(start);
      const round = Array.from({ length: x.gap ?? 7 }, (_, k) => { const s = getScheduledOn(plan, parseLocalDate(dayOffset(start, k)), NONE)[0]; return s ? s.perDay ?? 1 : 0; });
      return { ...x, round, offset: daysBetween(start, from) };
    });
    let got = 0, exp = 0;
    const had = perDay.get(name);
    for (let k = 0; mine.length && k < window.length; k++) {
      const d = window[k];
      // The same compound in two stacks is one plan, as on Home: the first that has it due.
      const on = mine.filter((x) => d >= x.begins && d <= x.ends && !cycleDay(x.stack, d)?.rest);
      if (!on.length) continue;
      const n = on.map((x) => (k + x.offset < 0 ? 0 : x.round[(k + x.offset) % x.round.length])).find(Boolean) ?? 0;
      exp += n;
      got += Math.min(had?.get(d) ?? 0, Math.max(1, n)); // a late dose still counts; two at once don't cover a missed day
    }
    planned += exp; taken += Math.min(got, exp);
  }
  return { taken, planned };
}

/** `all` = every dose up to `today`, oldest first; `counted` = the days of those a plan covers; `count` = taken
 *  and planned between two days, both included. */
export function dosePlan(doses: Dose[], protocols: Protocol[], today: string) {
  const all = (doses || []).map((d) => ({ n: nameOf(d.peptide), d: dayOf(d.date) })).filter((x) => x.d && x.d <= today).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
  const perDay = new Map<string, Map<string, number>>();
  all.forEach((x) => { const m = perDay.get(x.n) ?? new Map<string, number>(); perDay.set(x.n, m.set(x.d, (m.get(x.d) ?? 0) + 1)); });
  const days = new Map([...perDay].map(([n, m]) => [n, [...m.keys()]]));
  const items = plannedItems(protocols, days);
  const counted = all.filter((x) => items.some((i) => i.name === x.n && x.d >= i.begins && x.d <= i.ends)).map((x) => x.d);
  const active = (day: string) => items.some((x) => day >= x.begins && day <= x.ends && !cycleDay(x.stack, day)?.rest);
  return { all, counted, active, count: (from: string, to: string) => countPlan(items, perDay, days, from, to) };
}

/** Share of planned doses taken over the last 28 full days (null with no schedule, or none of it logged yet).
 *  The Doses shelf's own count (gainsMath.ts); score.ts reads it. Today joins once it is all there is: a dose due tonight isn't a miss. */
export function dosesOnSchedule(doses: Dose[], protocols: Protocol[], today: string): number | null {
  const { counted, count, active } = dosePlan(doses, protocols, today);
  if (!counted.length) return null;
  const end = dayOffset(today, -1);
  let r = counted[0] < today ? count(dayOffset(today, -28), end) : count(today, today);
  // A monthly dose can fall between two 28-day windows: while its plan runs, its last planned dose counts.
  if (!r.planned && active(end)) r = count(dayOffset(today, -30), end);
  const { taken, planned } = r;
  return planned ? taken / planned : null;
}
