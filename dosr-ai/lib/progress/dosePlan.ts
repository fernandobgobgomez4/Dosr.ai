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
/** One stack item, while it was active (both ends included). `gap` = days between doses when that is all its
 *  schedule says (every other day, weekly, bi-weekly, monthly). Otherwise `round` = the doses Home plans on each
 *  of seven days from `begins`, repeated. `phase` = the day Home counts a gap from before any dose is logged. */
type Planned = { name: string; begins: string; ends: string; phase: string; gap: number | null; round: number[]; stack: Protocol };
type Days = Map<string, string[]>;
type PerDay = Map<string, Map<string, number>>;
const nameOf = (s: string | undefined) => (s || '').toLowerCase().trim();

/** The stack items a dose can be planned by. The app doesn't store when a compound joined a stack, so one
 *  without its own start date counts from its first logged dose in that stack: earlier days are not misses.
 *  Never logged: it may have just joined, so it isn't counted until its first dose, unless nothing at all was
 *  logged since its stack began. */
function plannedItems(protocols: Protocol[], days: Days, latest: string): Planned[] {
  return (protocols || []).flatMap((stack) => {
    const born = bornDay(stack);
    return (stack.items || []).flatMap((it): Planned[] => {
      const name = nameOf(it.compound);
      const own = dayOf(it.startDate);
      const begins = own || days.get(name)?.find((d) => d >= born) || (latest < born ? born : '');
      if (!begins) return [];
      // As on Home: the item's own end date, else the stack's last week.
      const ends = dayOf(it.endDate) || (stack.weeks && stack.startDate ? dayOffset(dayOf(stack.startDate), stack.weeks * 7 - 1) : '9999-12-31');
      // Home's own answer for one week, repeated, so years of doses open quickly.
      const plan: Protocol[] = [{ id: stack.id, name: stack.name, startDate: begins, items: [{ compound: it.compound, dose: '', freq: it.freq }] }];
      const round = Array.from({ length: 7 }, (_, k) => { const s = getScheduledOn(plan, parseLocalDate(dayOffset(begins, k)), NONE)[0]; return s ? s.perDay ?? 1 : 0; });
      if (!round.some(Boolean)) return []; // as needed, or a frequency Home can't schedule: nothing is planned
      return [{ name, begins, ends, phase: (own && dayOf(stack.startDate)) || begins, gap: fixedGap(it.freq), round, stack }];
    });
  });
}

/** A dose with a gap, over days it was active (`from` to `to`). Due counting from the last dose, as on Home. A late
 *  dose fills the slot it is late for, an early one the slot ahead; a slot nobody filled is a miss. */
function countGap(x: Planned, had: (day: string) => number, before: string | undefined, from: string, to: string, today: string): { taken: number; planned: number } {
  const gap = x.gap!, grace = gap >= 7 ? 1 : 0;
  let last = before;
  // Overdue on the first day = due that day. Nothing logged yet: the next slot of the stack's own count.
  let due = last ? dayOffset(last, gap) : dayOffset(from, ((daysBetween(from, x.phase) % gap) + gap) % gap);
  if (due < from) due = from;
  let taken = 0, planned = 0;
  for (let d = from; d <= to; d = dayOffset(d, 1)) {
    if (!had(d)) continue;
    last = d;
    const late = daysBetween(due, d);
    if (late >= 0) {
      planned += Math.floor(late / gap) + 1; taken++;
      const by = late % gap;
      due = dayOffset(d, gap - (by <= grace ? 0 : by)); // within the grace the next one moves too; later than that, the plan's own days hold
    } else if (-late < gap && (due <= to || !planned)) { planned++; taken++; due = dayOffset(due, gap); }
  }
  // What is still open. Not due yet by the last dose = no miss; a weekly or rarer one has a day's grace.
  if (!last || dayOffset(last, gap) <= to) {
    for (; due <= to; due = dayOffset(due, gap)) if (!grace || !inGrace(due, to, today, had)) planned++;
  }
  return { taken, planned };
}
/** Due yesterday and not taken yet, or taken the day after the stretch ended: late, not missed. */
const inGrace = (due: string, to: string, today: string, had: (day: string) => number) => {
  const next = dayOffset(due, 1);
  return next === today || (due === to && had(next) > 0);
};

/** Planned and taken from `from` to `to`, both included, by Home's own schedule. Taken is capped at planned for
 *  each compound: an extra dose never reads "13 of 12", nor hides another one's miss. */
function countPlan(items: Planned[], perDay: PerDay, days: Days, from: string, to: string, today: string): { taken: number; planned: number } {
  let taken = 0, planned = 0;
  const window = Array.from({ length: daysBetween(from, to) + 1 }, (_, k) => dayOffset(from, k));
  for (const name of new Set(items.map((x) => x.name))) {
    const mine = items.filter((x) => x.name === name && x.begins <= to && x.ends >= from);
    if (!mine.length) continue;
    const had = (d: string) => perDay.get(name)?.get(d) ?? 0;
    // The same compound in two stacks is one plan, as on Home: day by day, the one that asks most often.
    const on = window.map((d) => {
      const live = mine.filter((x) => d >= x.begins && d <= x.ends && !cycleDay(x.stack, d)?.rest);
      return { live, gap: live.length && live.every((x) => x.gap) ? live.reduce((m, x) => (x.gap! < m.gap! ? x : m)) : null };
    });
    let got = 0, exp = 0;
    for (let k = 0; k < window.length; k++) {
      const d = window[k], { live, gap } = on[k];
      if (gap) {
        let e = k;
        while (e + 1 < window.length && on[e + 1].gap === gap) e++;
        const r = countGap(gap, had, days.get(name)?.filter((x) => x < d).pop(), d, window[e], today);
        planned += r.planned; taken += r.taken;
        k = e;
      } else if (live.length) {
        const x = live.find((y) => !y.gap && y.round[daysBetween(y.begins, d) % 7]);
        const n = x ? x.round[daysBetween(x.begins, d) % 7] : 0;
        const weekly = x && x.round.filter(Boolean).length === 1;
        if (!(weekly && !had(d) && inGrace(d, to, today, had))) exp += n;
        got += Math.min(had(d), Math.max(1, n)); // a late dose still counts; two at once don't cover a missed day
      }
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
  const items = plannedItems(protocols, days, all.length ? all[all.length - 1].d : '');
  const counted = all.filter((x) => items.some((i) => i.name === x.n && x.d >= i.begins && x.d <= i.ends)).map((x) => x.d);
  const active = (day: string) => items.some((x) => day >= x.begins && day <= x.ends && !cycleDay(x.stack, day)?.rest);
  return { all, counted, active, count: (from: string, to: string) => countPlan(items, perDay, days, from, to, today) };
}

/** Share of planned doses taken over the last 28 full days (null with no schedule, or no dose logged yet).
 *  The Doses shelf's own count (gainsMath.ts); score.ts reads it. A dose due tonight isn't a miss: today only
 *  counts on a plan's first day, once a dose is in. */
export function dosesOnSchedule(doses: Dose[], protocols: Protocol[], today: string): number | null {
  const { all, count, active } = dosePlan(doses, protocols, today);
  if (!all.length) return null;
  const end = dayOffset(today, -1);
  let r = count(dayOffset(today, -28), end);
  // A monthly dose can fall between two 28-day windows: while its plan runs, its last planned dose counts.
  if (!r.planned && active(end)) r = count(dayOffset(today, -31), end); // its gap, and the day's grace
  if (!r.planned && !active(end)) { const first = count(today, today); if (first.taken) r = first; }
  return r.planned ? r.taken / r.planned : null;
}
