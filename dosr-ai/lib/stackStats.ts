// Read-only numbers for the Stacks page (11-08 rework): the week grid, the
// cycle timeline, per-stack and overall "on schedule", what's next, and the
// last sites used. Pure functions over data the app already stores (stacks,
// logged doses, vials); nothing here writes.
import type { Protocol, ProtocolItem } from './AppDataContext';
import type { Dose } from './streak';
import { getScheduledOn } from './streak';
import { localDateStr, parseLocalDate } from './dates';
import { drawOrder, runway, sameCompound, type Vial } from './vials';
import { INJECTION_SITES } from './sites';

const DAY = 86_400_000;
const DOW = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DOW_SHORT: Record<string, string> = { sun: 'Sun', mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat' };

const dayOf = (s: string) => localDateStr(parseLocalDate(s));
const addDays = (key: string, n: number) => {
  const d = parseLocalDate(key);
  d.setDate(d.getDate() + n);
  return localDateStr(d);
};

/** Monday → Sunday of the week holding `today`, as day keys. */
export function weekKeys(today = localDateStr()): string[] {
  const d = parseLocalDate(today);
  const back = (d.getDay() + 6) % 7; // Monday = 0
  const mon = addDays(today, -back);
  return Array.from({ length: 7 }, (_, i) => addDays(mon, i));
}

/** "Daily", "Mon, Thu", "Every 12h" — how a compound's schedule reads in a row. */
export function freqLabel(freq: ProtocolItem['freq']): string {
  if (freq && typeof freq === 'object') {
    if (freq.type === 'weekday' && Array.isArray(freq.days)) {
      const days = DOW.filter((d) => freq.days.includes(d));
      if (days.length === 7) return 'Daily';
      if (days.length === 5 && !days.includes('sat') && !days.includes('sun')) return 'Weekdays';
      return days.map((d) => DOW_SHORT[d]).join(', ');
    }
    if (freq.type === 'interval' && freq.hoursBetween) return `Every ${freq.hoursBetween}h`;
    return 'Custom';
  }
  if (freq === '') return 'No schedule set'; // a new row the user hasn't finished (C8 #1)
  const f = String(freq ?? 'Daily').trim();
  return f.replace(/^(\d)x /i, '$1× ');
}

export type DayState = 'logged' | 'due' | 'missed' | 'upcoming' | 'off';

// Shared indexes (audit C8 #25): every card, the summary and the grid used to re-walk all doses
// per day per compound. `day|compound` keys are built once per doses array, and a stack is
// always passed to getScheduledOn as the same one-item array, so its memo hits across cards.
const loggedIndex = new WeakMap<Dose[], Set<string>>();
function loggedKeys(doses: Dose[]): Set<string> {
  let set = loggedIndex.get(doses);
  if (!set) {
    set = new Set(doses.map((d) => `${dayOf(d.date)}|${(d.peptide || '').toLowerCase().trim()}`));
    loggedIndex.set(doses, set);
  }
  return set;
}
const loneStack = new WeakMap<Protocol, Protocol[]>();
function alone(stack: Protocol): Protocol[] {
  let one = loneStack.get(stack);
  if (!one) loneStack.set(stack, (one = [stack]));
  return one;
}
const lc = (s: string) => (s || '').toLowerCase().trim();

/** One compound's state on each day of the week. */
export function weekStates(stack: Protocol, compound: string, doses: Dose[], today = localDateStr()): DayState[] {
  const logged = loggedKeys(doses);
  return weekKeys(today).map((key) => {
    if (logged.has(`${key}|${lc(compound)}`)) return 'logged';
    const due = getScheduledOn(alone(stack), parseLocalDate(key), doses).some((s) => sameCompound(s.compound, compound));
    if (!due) return 'off';
    if (key < today) return 'missed';
    if (key === today) return 'due';
    return 'upcoming';
  });
}

/** Logged / due so far this week (today counts as due until it's logged). */
export function weekCount(stack: Protocol, doses: Dose[], today = localDateStr()) {
  let logged = 0;
  let due = 0;
  const keys = weekKeys(today);
  (stack.items || []).forEach((it) =>
    weekStates(stack, it.compound, doses, today).forEach((s, i) => {
      if (keys[i] > today) return;
      if (s === 'logged') {
        logged++;
        due++;
      } else if (s === 'missed' || s === 'due') due++;
    }),
  );
  return { logged, due };
}

/**
 * Adherence over the last 28 days, judged the same way as the week grid: each
 * day a compound was due counts once, and it's kept if a dose of it was logged
 * that day. Today only counts once it's logged (it isn't missed yet). Days
 * before the stack started don't count. null = nothing was due yet.
 */
export function adherence(stacks: Protocol[], doses: Dose[], today = localDateStr()): number | null {
  const logged = loggedKeys(doses);
  let due = 0;
  let kept = 0;
  for (const stack of stacks) {
    const start = stack.startDate ? dayOf(stack.startDate) : today;
    for (let i = 27; i >= 0; i--) {
      const key = addDays(today, -i);
      if (key < start) continue;
      for (const s of getScheduledOn(alone(stack), parseLocalDate(key), doses)) {
        const hit = logged.has(`${key}|${s.compound.toLowerCase().trim()}`);
        if (key === today && !hit) continue;
        due++;
        if (hit) kept++;
      }
    }
  }
  return due ? kept / due : null;
}

export type CycleInfo = {
  start: string;
  end: string;
  weeks: number;
  week: number; // 1-based, clamped to weeks
  daysLeft: number;
  progress: number; // 0..1
  done: boolean;
  offFrom: string | null; // first off-week day when the stack cycles on/off
};

/** The stack's cycle, when it has a length. Ongoing stacks return null. */
export function cycleInfo(stack: Protocol, today = localDateStr()): CycleInfo | null {
  if (!stack.weeks || !stack.startDate) return null;
  const start = dayOf(stack.startDate);
  const total = stack.weeks * 7;
  const end = addDays(start, total);
  const elapsed = Math.round((parseLocalDate(today).getTime() - parseLocalDate(start).getTime()) / DAY);
  const on = typeof stack.cycleOnWeeks === 'number' && stack.cycleOnWeeks > 0 ? stack.cycleOnWeeks : null;
  return {
    start,
    end,
    weeks: stack.weeks,
    week: Math.min(stack.weeks, Math.max(1, Math.floor(elapsed / 7) + 1)),
    daysLeft: Math.max(0, total - elapsed),
    progress: Math.max(0, Math.min(1, elapsed / total)),
    done: elapsed >= total,
    offFrom: on && on < stack.weeks ? addDays(start, on * 7) : null,
  };
}

/** The most recent dose of any compound in the stack. */
export function lastDose(stack: Protocol, doses: Dose[]): Dose | null {
  const names = (stack.items || []).map((i) => i.compound);
  let best: Dose | null = null;
  for (const d of doses) {
    if (!names.some((n) => sameCompound(n, d.peptide || ''))) continue;
    const k = `${dayOf(d.date)} ${d.time ?? ''}`;
    if (!best || k > `${dayOf(best.date)} ${best.time ?? ''}`) best = d;
  }
  return best;
}

/** "Today", "Yesterday", "Sat", or "Oct 19" for older days. */
export function shortDay(key: string, today = localDateStr()): string {
  if (key === today) return 'Today';
  if (key === addDays(today, -1)) return 'Yesterday';
  if (key === addDays(today, 1)) return 'Tomorrow';
  const d = parseLocalDate(key);
  const diff = Math.abs(Math.round((d.getTime() - parseLocalDate(today).getTime()) / DAY));
  if (diff < 7) return d.toLocaleDateString(undefined, { weekday: 'short' });
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function dateLabel(key: string): string {
  return parseLocalDate(key).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** The next dose still to take, from today forward (a week ahead at most). */
export function nextDue(stacks: Protocol[], doses: Dose[], today = localDateStr()): { day: string; compound: string } | null {
  for (let i = 0; i < 8; i++) {
    const key = addDays(today, i);
    const logged = loggedKeys(doses);
    const due = getScheduledOn(stacks, parseLocalDate(key), doses).find((s) => !logged.has(`${key}|${lc(s.compound)}`));
    if (due) return { day: key, compound: due.compound };
  }
  return null;
}

/** Compounds in a stack whose vials run low soon (only ones with a vial on the shelf). */
export function lowVials(stacks: Protocol[], vials: Vial[], doses: Dose[], today = localDateStr()) {
  const seen = new Set<string>();
  const out: { compound: string; left: number; out: string | null; status: 'amber' | 'red' }[] = [];
  stacks.forEach((s) =>
    (s.items || []).forEach((it) => {
      const key = it.compound.toLowerCase().trim();
      if (seen.has(key) || drawOrder(vials, it.compound).length === 0) return;
      seen.add(key);
      const r = runway(vials, it.compound, stacks, doses, today);
      if (r.status !== 'ok') out.push({ compound: it.compound, left: r.left, out: r.out, status: r.status });
    }),
  );
  return out;
}

/** The last two distinct injection sites logged for this stack's compounds. */
export function lastSites(stack: Protocol, doses: Dose[]): string[] {
  const names = (stack.items || []).map((i) => i.compound);
  const withSite = doses
    .filter((d) => d.site && names.some((n) => sameCompound(n, d.peptide || '')))
    .sort((a, b) => (`${dayOf(b.date)} ${b.time ?? ''}` > `${dayOf(a.date)} ${a.time ?? ''}` ? 1 : -1));
  const out: string[] = [];
  for (const d of withSite) {
    const site = INJECTION_SITES.find((s) => s.id === d.site);
    if (!site) continue;
    const label = site.name.replace(/\s*\(.*\)$/, '');
    if (!out.includes(label)) out.push(label);
    if (out.length === 2) break;
  }
  return out;
}
