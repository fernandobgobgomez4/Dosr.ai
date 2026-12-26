// Streak + schedule helpers — pure functions, no React. Ported from the web
// build (App.jsx.txt:3523+, 3871+).
import type { Protocol } from './AppDataContext';
import { daysBetween, localDateStr, parseLocalDate } from './dates';

export type Dose = {
  id: number;
  peptide: string;
  amount?: string;
  unit?: string;
  dose?: string;
  date: string;
  time?: string;
  route?: string;
  notes?: string;
  site?: string; // injection-site id (when logged with a site); synced via 0014
};

export type StreakTier = {
  min: number;
  max: number;
  label: string;
  next: number | null;
};

// Milestone tiers: 1d / 3d / 1wk / 2wk / 1mo / 2mo. Short on purpose: a new
// user sees two colour changes in their first week (decided 2026-09-29; was
// 1/7/30/90/180/365, which put the top tier a year away).
export const STREAK_TIERS: StreakTier[] = [
  { min: 0, max: 0, label: 'Ember', next: 1 },
  { min: 1, max: 2, label: 'Spark', next: 3 },
  { min: 3, max: 6, label: 'Burning', next: 7 },
  { min: 7, max: 13, label: 'Blazing', next: 14 },
  { min: 14, max: 29, label: 'Inferno', next: 30 },
  { min: 30, max: 59, label: 'White hot', next: 60 },
  { min: 60, max: Infinity, label: 'Plasma', next: null },
];

// The streak counts that earn a celebration: the start of every tier.
export const STREAK_MILESTONES = STREAK_TIERS.filter((t) => t.min > 0).map((t) => t.min);

export const streakTier = (n: number): StreakTier =>
  STREAK_TIERS.find((t) => n >= t.min && n <= t.max) || STREAK_TIERS[0];

// How many days a dose of this frequency may take before it is overdue:
// its interval, plus a day's grace for anything less often than daily (a
// weekly shot taken a day late keeps the streak; a skipped one breaks it).
// null = no due date (as needed, or a frequency we can't read).
// Exported for Progress scoring (lib/progress/score.ts): one definition of "on schedule".
export function doseWindow(freq: ProtocolItemFreq): number | null {
  if (freq && typeof freq === 'object') {
    if (freq.type === 'interval') return 1;
    if (freq.type === 'weekday') {
      const n = Array.isArray(freq.days) ? freq.days.length : 0;
      return n > 0 ? Math.ceil(7 / n) + (n < 7 ? 1 : 0) : null;
    }
    return null;
  }
  // '' = the user hasn't picked one yet (a new stack row): no due date. A note in brackets
  // ("Weekly (titrated)", a template) doesn't change the schedule.
  const f = freqKey(freq);
  if (['daily', '1x daily', 'am daily', 'pm daily', '2x daily', '3x daily'].includes(f)) return 1;
  if (f === 'every other day' || f === 'eod') return 3;
  if (f === '3x weekly') return 4;
  if (f === '2x weekly') return 5;
  if (f === 'weekly') return 8;
  if (f === 'bi-weekly' || f === 'biweekly') return 15;
  if (f === 'monthly') return 32;
  return null;
}
type ProtocolItemFreq = Protocol['items'][number]['freq'];

/** A string frequency as the schedulers read it: lower case, a trailing "(note)" dropped.
 *  Missing (an old item) reads as Daily; '' (not picked yet) stays ''. */
const freqKey = (freq: unknown): string =>
  String(freq ?? 'Daily').toLowerCase().trim().replace(/\s*\(.*\)$/, '');

const dayKey = (s: string | null | undefined): string | null => {
  if (!s) return null;
  const d = parseLocalDate(s);
  return isNaN(d.getTime()) ? null : localDateStr(d);
};
const addDays = (key: string, n: number): string => {
  const d = parseLocalDate(key);
  d.setDate(d.getDate() + n);
  return localDateStr(d);
};

/**
 * A stack's on/off cycle (audit C8 #19: "8 on / 4 off" was drawn but never stopped doses being
 * due). Weeks count from the stack's start: weeks 0..on-1 are on, the next `off` weeks rest, and
 * so on. `rest` = the day falls in an off block; `blockStart` = the first day of the current on
 * block. null when the stack doesn't cycle (no start, or on / off not both set).
 */
export function cycleDay(
  stack: { startDate?: string; cycleOnWeeks?: number; cycleOffWeeks?: number },
  day: string,
): { rest: boolean; blockStart: string } | null {
  const on = stack.cycleOnWeeks ?? 0;
  const off = stack.cycleOffWeeks ?? 0;
  const start = dayKey(stack.startDate);
  if (!(on > 0) || !(off > 0) || !start || day < start) return null;
  const days = daysBetween(start, day);
  const period = (on + off) * 7;
  const into = days % period;
  return { rest: into >= on * 7, blockStart: addDays(start, days - into) };
}

export type StreakExtras = {
  // Active stacks; each scheduled compound must not go overdue.
  protocols?: Protocol[];
  // Dates of every other kind of log (meals, lifts, weigh-ins, symptoms,
  // sites, water), as day keys or ISO instants.
  activity?: (string | null | undefined)[];
};

// Day-based streak: consecutive days (ending today, or yesterday if today
// doesn't count yet) that were "kept". A day is kept when:
//   1. something was logged that day (a dose or any other log), and
//   2. no scheduled compound was overdue that day (see doseWindow).
// With no protocols and no other activity this is exactly the old rule:
// consecutive days with a dose.
export function computeStreak(doses: Dose[], extras: StreakExtras = {}): number {
  return computeStreakInternal(doses, extras).streak;
}

function computeStreakInternal(doses: Dose[], extras: StreakExtras = {}): StreakDetail {
  // LOCAL date keys throughout (localDateStr, never toISOString) — a UTC key
  // would shift to the previous/next calendar day in some timezones and
  // miscount whether "today" has a dose, which stopped the streak counting at
  // all in those zones.
  const active = new Set<string>();
  const dosedOn = new Map<string, Set<string>>(); // compound (lowercase) → days
  const firstDose = new Map<string, string>();
  (doses || []).forEach((d) => {
    const k = dayKey(d.date);
    if (!k) return;
    active.add(k);
    const c = (d.peptide || '').toLowerCase().trim();
    if (!dosedOn.has(c)) dosedOn.set(c, new Set());
    dosedOn.get(c)!.add(k);
    if (!firstDose.has(c) || k < firstDose.get(c)!) firstDose.set(c, k);
  });
  (extras.activity || []).forEach((s) => {
    const k = dayKey(s);
    if (k) active.add(k);
  });
  if (active.size === 0) return { streak: 0, freezes: 0, frozen: [], keptLast45: 0 };

  // Each scheduled compound, with the window its dose must land in and the
  // span it applies to. A compound with no known start is only held to its
  // schedule from its first logged dose, so an old stack never breaks a streak.
  const due = (extras.protocols || []).flatMap((p) =>
    (p.items || []).flatMap((it) => {
      const window = doseWindow(it.freq);
      if (!window) return [];
      const compound = (it.compound || '').toLowerCase().trim();
      const start = dayKey(it.startDate) ?? dayKey(p.startDate) ?? firstDose.get(compound) ?? null;
      if (!start) return [];
      const end =
        // A cycle of N weeks is days 0..N*7-1 (matches stackStats' 'Cycle complete'); an item's own endDate is inclusive.
        dayKey(it.endDate) ?? (p.weeks && dayKey(p.startDate) ? addDays(dayKey(p.startDate)!, p.weeks * 7 - 1) : null);
      return [{ compound, window, start, end, stack: p }];
    }),
  );
  const overdue = (day: string) =>
    due.some(({ compound, window, start, end, stack }) => {
      if (end && day > end) return false;
      // still inside the first window after starting: nothing is due yet
      if (addDays(start, window - 1) > day) return false;
      // an off week, or the first window of an on block after one: nothing is due either
      const cyc = cycleDay(stack, day);
      if (cyc && (cyc.rest || addDays(cyc.blockStart, window - 1) > day)) return false;
      const days = dosedOn.get(compound);
      for (let i = 0; i < window; i++) if (days?.has(addDays(day, -i))) return false;
      return true;
    });
  const kept = (day: string) => active.has(day) && !overdue(day);
  return walk(kept, [...active].sort()[0]);
}

/** Every 7 kept days earns a freeze; up to this many are held at once. */
export const MAX_FREEZES = 2;
const EARN_EVERY = 7;

export type StreakDetail = {
  streak: number;
  /** Freezes held now. */
  freezes: number;
  /** Missed days inside the current streak that a freeze covered (oldest first). */
  frozen: string[];
  /** Kept days among the last 45 (today included once it counts). */
  keptLast45: number;
};

// Forgiving streaks (competitor research #3, 11-03): a broken streak is the
// thing that makes people quit, so a missed day spends a freeze (earned one per
// 7 kept days, MAX_FREEZES held) instead of resetting. Back-dating the missed
// log repairs it outright, because the streak is recomputed from the data.
// Walks forward from the first log; today never breaks it (it isn't over yet).
function walk(kept: (day: string) => boolean, first: string | undefined): StreakDetail {
  const today = localDateStr();
  if (!first) return { streak: 0, freezes: 0, frozen: [], keptLast45: 0 };
  let streak = 0;
  let run = 0;
  let freezes = 0;
  let frozen: string[] = [];
  let keptLast45 = 0;
  const from45 = addDays(today, -44);
  for (let d = first; d <= today; d = addDays(d, 1)) {
    const k = kept(d);
    if (k && d >= from45) keptLast45++;
    if (d === today) {
      if (k) streak++;
      break;
    }
    if (k) {
      streak++;
      run++;
      if (run % EARN_EVERY === 0) freezes = Math.min(MAX_FREEZES, freezes + 1);
    } else if (streak > 0 && freezes > 0) {
      freezes--;
      frozen.push(d);
    } else {
      streak = 0;
      run = 0;
      freezes = 0;
      frozen = [];
    }
  }
  return { streak, freezes, frozen, keptLast45 };
}

/** The streak plus its freezes, for the streak sheet. Same rules as computeStreak. */
export function computeStreakDetail(doses: Dose[], extras: StreakExtras = {}): StreakDetail {
  return computeStreakInternal(doses, extras);
}

export type ScheduledItem = {
  compound: string;
  dose: string;
  freq: string;
  slot: string;
  slots?: string[];
  stackName: string;
  /** How many doses of it today (2x / 3x daily, every N hours). Home keeps it pending until that many are logged. */
  perDay?: number;
};

// Days between doses for the "N× weekly" strings, and the day offsets (from
// the stack's start) used before the first dose is logged.
const WEEKLY_GAP: Record<string, { gap: number; offsets: number[] }> = {
  weekly: { gap: 7, offsets: [0] },
  '2x weekly': { gap: 3, offsets: [0, 3] },
  '3x weekly': { gap: 2, offsets: [0, 2, 4] },
  // The same gaps lib/pk.ts uses (1/14 and 1/30 a day); doseWindow adds its day of grace on top.
  'bi-weekly': { gap: 14, offsets: [0] },
  biweekly: { gap: 14, offsets: [0] },
  monthly: { gap: 30, offsets: [0] },
};
// Before the first dose, the offsets repeat every week, or every gap when that's longer.
const cycleOf = (rule: { gap: number }) => Math.max(7, rule.gap);
/** Days from one dose to the next for a frequency with one fixed gap (every other day, weekly, bi-weekly,
 *  monthly); null for the rest. Progress counts planned doses with it (lib/progress/gainsMath.ts). */
export function fixedGap(freq: ProtocolItemFreq): number | null {
  const f = freqKey(freq);
  if (f === 'every other day' || f === 'eod') return 2;
  const rule = WEEKLY_GAP[f];
  return rule?.offsets.length === 1 ? rule.gap : null;
}
const warnedFreqs = new Set<string>();

// Derive the compounds scheduled today from active stacks, deduped.
// "Weekly" strings carry no weekday, so they are due counting from the last
// logged dose of that compound (a Thursday shot is next due Thursday), not on
// fixed weekdays — that used to put every weekly shot on Monday.
export function getScheduledToday(protocols: Protocol[], doses: Dose[] = []): ScheduledItem[] {
  return getScheduledOn(protocols, new Date(), doses);
}

// Memo (audit C8 #23 / #25): runway, the week grid, adherence and reminders ask the same
// (stacks, doses, day) many times per render, and each answer walks every dose. The app replaces
// these arrays on every change (never mutates them), so the arrays themselves are the cache key;
// a new array = a fresh cache, and the WeakMaps let old ones go. Keyed by the real today too,
// since "due" depends on it. Callers must not mutate the returned list.
const scheduleMemo = new WeakMap<Protocol[], WeakMap<Dose[], Map<string, ScheduledItem[]>>>();

// The same, for any day (Home's week organizer reads the whole week).
export function getScheduledOn(protocols: Protocol[], day: Date, doses: Dose[] = []): ScheduledItem[] {
  if (!protocols || protocols.length === 0) return [];
  if (!Array.isArray(doses)) return computeScheduledOn(protocols, day, []);
  let byDoses = scheduleMemo.get(protocols);
  if (!byDoses) scheduleMemo.set(protocols, (byDoses = new WeakMap()));
  let byDay = byDoses.get(doses);
  if (!byDay) byDoses.set(doses, (byDay = new Map()));
  const key = `${localDateStr(new Date())}|${localDateStr(day)}`;
  let hit = byDay.get(key);
  if (!hit) byDay.set(key, (hit = computeScheduledOn(protocols, day, doses)));
  return hit;
}

function computeScheduledOn(protocols: Protocol[], day: Date, doses: Dose[]): ScheduledItem[] {
  const today = day;
  const todayDow = today.getDay();
  const todayKey = localDateStr(today);
  const out = new Map<string, ScheduledItem>();

  // compound (lowercase) → most recent dose day before today, and who dosed today
  const lastBefore = new Map<string, string>();
  const dosedToday = new Set<string>();
  (doses || []).forEach((d) => {
    const k = dayKey(d.date);
    if (!k) return;
    const c = (d.peptide || '').toLowerCase().trim();
    if (k === todayKey) dosedToday.add(c);
    else if (k < todayKey && (!lastBefore.has(c) || k > lastBefore.get(c)!)) lastBefore.set(c, k);
  });
  // `today` here is the day being asked about; `now` is the real today. Today: due on the
  // gap day and every day after until it's logged. A past day: due only on its exact gap day
  // (so a late shot is one miss, not a run of them). A future day: projected every `gap` days
  // from the next due date, which is never earlier than the real today.
  const nowKey = localDateStr(new Date());
  const weeklyDue = (compound: string, rule: { gap: number; offsets: number[] }, daysSinceStart: number) => {
    const c = (compound || '').toLowerCase().trim();
    if (dosedToday.has(c)) return true; // stays on the list, ticked off
    const last = lastBefore.get(c);
    if (!last) return rule.offsets.includes(daysSinceStart % cycleOf(rule));
    const due = addDays(last, rule.gap);
    if (todayKey === nowKey) return due <= todayKey;
    if (todayKey < nowKey) return due === todayKey;
    let next = due < nowKey ? nowKey : due;
    while (next < todayKey) next = addDays(next, rule.gap);
    return next === todayKey;
  };

  protocols.forEach((stack) => {
    // LOCAL calendar days, not hours since the minute the stack was made (audit 11-18 #1: an
    // every-other-day dose flipped due / not due at that clock time each day). daysBetween reads a
    // date-only start ('2026-11-10', what StackSheets + the cloud store) as a LOCAL day; new Date()
    // would read it as UTC midnight, a day early west of UTC.
    const rawDays = stack.startDate ? daysBetween(stack.startDate, todayKey) : 0;
    const preStart = rawDays < 0; // the stack hasn't started on this day
    const daysSinceStart = Math.max(0, rawDays);
    // An off week of an on/off cycle: nothing in this stack is due (C8 #19).
    if (cycleDay(stack, todayKey)?.rest) return;

    (stack.items || []).forEach((item: any) => {
      // Active range (audit 11-21 #2): the same start/end the streak uses. An item before its own
      // (or the stack's) start, or after its end date / the stack's last week, isn't due, so a
      // finished cycle stops showing on Home, the organizer, adherence, restock and reminders.
      const itemStart = dayKey(item.startDate) ?? dayKey(stack.startDate);
      const itemEnd = dayKey(item.endDate) ?? (stack.weeks && dayKey(stack.startDate) ? addDays(dayKey(stack.startDate)!, stack.weeks * 7 - 1) : null);
      if (itemStart && todayKey < itemStart) return;
      if (itemEnd && todayKey > itemEnd) return;

      // Structured freq object: { type:"interval" } or { type:"weekday" }.
      if (item.freq && typeof item.freq === 'object') {
        if (item.freq.type === 'interval') {
          const dosesPerDay = Math.max(1, Math.floor(24 / item.freq.hoursBetween));
          const slots: string[] = [];
          for (let d = 0; d < dosesPerDay; d++) {
            const h = (item.freq.startHour || 8) + d * item.freq.hoursBetween;
            slots.push(`${String(h % 24).padStart(2, '0')}:00`);
          }
          if (!out.has(item.compound)) {
            out.set(item.compound, {
              compound: item.compound,
              dose: item.dose,
              freq: `Every ${item.freq.hoursBetween}h`,
              slot: dosesPerDay > 1 ? `${dosesPerDay}×/day` : 'anytime',
              slots,
              stackName: stack.name,
              perDay: dosesPerDay,
            });
          }
          return;
        }
        if (item.freq.type === 'weekday') {
          const todayKey = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][todayDow];
          if (item.freq.days?.includes(todayKey) && !out.has(item.compound)) {
            out.set(item.compound, {
              compound: item.compound,
              dose: item.dose,
              freq: `${item.freq.days.length}× weekly`,
              slot: 'anytime',
              stackName: stack.name,
            });
          }
          return;
        }
      }

      // Legacy string-based frequencies.
      const f = freqKey(item.freq);
      let scheduled = false;
      let slot = 'anytime';
      // 'cycled' = the Epithalon template's "Cycled (10 days)": daily while it runs, as before.
      if (f === 'daily' || f === '1x daily' || f === 'cycled') scheduled = true;
      else if (f === 'am daily' || f === 'am') {
        scheduled = true;
        slot = 'AM';
      } else if (f === 'pm daily' || f === 'pm') {
        scheduled = true;
        slot = 'PM';
      } else if (f === '2x daily') {
        scheduled = true;
        slot = 'AM/PM';
      } else if (f === '3x daily') {
        scheduled = true;
        slot = '3x';
      } else if (f === 'every other day' || f === 'eod') {
        // From the last dose, like weekly (audit 11-21 #3): a shot taken a day late moves the next
        // one, so the app never asks for two days in a row. No dose yet: the stack's start parity.
        const c = (item.compound || '').toLowerCase().trim();
        scheduled = !preStart && (lastBefore.has(c) || dosedToday.has(c) ? weeklyDue(item.compound, { gap: 2, offsets: [] }, daysSinceStart) : daysSinceStart % 2 === 0);
      } else if (WEEKLY_GAP[f]) {
        scheduled = !preStart && weeklyDue(item.compound, WEEKLY_GAP[f], daysSinceStart);
      } else if (f === 'as needed' || f === '') {
        scheduled = false;
      } else {
        // A frequency we can't read is not due (audit C8 #3: it used to be due every day).
        scheduled = false;
        if (typeof __DEV__ !== 'undefined' && __DEV__ && !warnedFreqs.has(f)) {
          warnedFreqs.add(f);
          console.warn(`[streak] unknown frequency "${f}": not scheduled`);
        }
      }

      if (scheduled && !out.has(item.compound)) {
        out.set(item.compound, {
          compound: item.compound,
          dose: item.dose,
          freq: item.freq,
          slot,
          perDay: slot === 'AM/PM' ? 2 : slot === '3x' ? 3 : 1,
          stackName: stack.name,
        });
      }
    });
  });
  return [...out.values()];
}
