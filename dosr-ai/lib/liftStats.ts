// Lift statistics for the Tracked Lifts screens (Lifts tab, Tracked lifts list,
// lift detail; canvas boards 1-3, 2026-09-24). Pure functions over the stored
// sessions — no React. Weights in and out are kg, as stored; screens convert.
//
// A lift's progress is the weight you actually moved: each session's heaviest
// set (cofounder feedback 2026-09-28; it was estimated 1RM before). A lift only
// ever logged at body weight tracks its most reps instead.
import { sessionBest1RM, sessionTopWeight, sessionVolume, type LiftSession, type LiftSet } from './lifts';
import { localDateStr, parseLocalDate } from './dates';
import { roundWeight, splitPerSide, type PlateUnit } from './plates';

const DAY = 86400000;
const byDate = (a: LiftSession, b: LiftSession) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
const validDate = (d: string) => /^\d{4}-\d{2}-\d{2}/.test(d);

/** Whole days from `date` to today (0 = today). */
export function daysAgo(date: string, today = localDateStr()): number {
  if (!validDate(date)) return 0;
  return Math.round((parseLocalDate(today).getTime() - parseLocalDate(date).getTime()) / DAY);
}

/** "today", "yesterday", "14d ago", or "Sep 3" once it is a month back. */
export function agoLabel(date: string, today = localDateStr()): string {
  if (!validDate(date)) return '';
  const n = daysAgo(date, today);
  if (n <= 0) return 'today';
  if (n === 1) return 'yesterday';
  if (n < 30) return `${n}d ago`;
  return shortDate(date);
}

export function shortDate(date: string): string {
  if (!validDate(date)) return '';
  return parseLocalDate(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export type LiftPoint = {
  session: LiftSession;
  best: number; // the session's top weight, kg (most reps for a 'reps' lift)
  // A new best estimated 1RM, so more reps at the same weight counts too
  // (owner's call 2026-09-28): the chart plots weight, the dot marks the PR.
  pr: boolean;
  prev: number | null; // previous session's best
};

// 'reps' when every set of the lift was at body weight (weight 0): its weight
// would chart flat at zero, so reps are what move.
export type LiftMetric = 'weight' | 'reps';

export type LiftSummary = {
  exerciseId: string;
  metric: LiftMetric;
  points: LiftPoint[]; // oldest first
  best: number;
  best1RM: number; // best estimated 1RM of any session, kg: what a PR must beat
  first: number;
  last: number;
  delta: number; // last - first
  stalling: boolean; // four sessions or more, and none of the latest three set a new best (`effort`)
  lastDate: string;
  firstDate: string;
};

/** A session's value on a lift's chart: its top weight (kg), or its most reps. */
export const sessionValue = (sets: LiftSet[], metric: LiftMetric): number =>
  metric === 'reps' ? Math.max(0, ...sets.map((s) => s.reps || 0)) : sessionTopWeight(sets);

/**
 * What a session has to beat for the lift to still be moving: est. 1RM, so more reps at one weight counts, or most
 * reps for a 'reps' lift (its est. 1RM is always 0). Not rounded like `estimate1RM`: 5 kg for 10, 11, then 12 reps
 * all round to the same kilo, and that lifter is not stalling.
 */
const effort = (sets: LiftSet[], metric: LiftMetric): number =>
  metric === 'reps' ? sessionValue(sets, metric) : Math.max(0, ...sets.map((s) => (s.weight || 0) * (s.reps > 1 ? 1 + s.reps / 30 : s.reps === 1 ? 1 : 0)));

/** Four sessions or more, and none of the latest three beat everything before them. */
function isStalling(list: LiftSession[], metric: LiftMetric): boolean {
  // Pull-ups, once with a belt and since then without: the last three are bodyweight, so compare those by reps.
  const bw = metric === 'reps' || list.slice(-3).every((s) => sessionTopWeight(s.sets) === 0);
  const efforts = (bw ? list.filter((s) => sessionTopWeight(s.sets) === 0) : list).map((s) => effort(s.sets, bw ? 'reps' : 'weight'));
  // 0.03 kg: a weight re-saved after switching kg and lb comes back a hair off, and that is no new best.
  return efforts.length >= 4 && Math.max(...efforts.slice(-3)) <= Math.max(...efforts.slice(0, -3)) + 0.03;
}

/** A summary's value in the unit it's shown in: weight converted, reps as they are. */
export const shownValue = (s: Pick<LiftSummary, 'metric'>, v: number, toDisplay: (kg: number) => number): number =>
  s.metric === 'reps' ? v : toDisplay(v);

/**
 * A session's sets, compactly: "200 lb · 3×8" when every set matched,
 * "200 lb · 8/6/5" at one weight, otherwise "200×8 · 185×8".
 */
export function setsLabel(sets: LiftSet[], toDisplay: (kg: number) => number, unit: string): string {
  if (!sets.length) return '';
  const w = (kg: number) => (kg > 0 ? String(roundWeight(toDisplay(kg), unit)) : 'bw');
  if (sets.every((s) => w(s.weight) === w(sets[0].weight))) {
    const head = sets[0].weight > 0 ? `${w(sets[0].weight)} ${unit}` : 'bw';
    if (sets.length === 1) return `${head} × ${sets[0].reps}`;
    const sameReps = sets.every((s) => s.reps === sets[0].reps);
    return `${head} · ${sameReps ? `${sets.length}×${sets[0].reps}` : sets.map((s) => s.reps).join('/')}`;
  }
  return sets.map((s) => `${w(s.weight)}×${s.reps}`).join(' · ');
}

/** One summary per exercise that has at least one session. */
export function summarise(sessions: LiftSession[]): Map<string, LiftSummary> {
  const groups = new Map<string, LiftSession[]>();
  for (const s of sessions) {
    if (!s.sets.length) continue;
    const g = groups.get(s.exerciseId) ?? [];
    g.push(s);
    groups.set(s.exerciseId, g);
  }
  const out = new Map<string, LiftSummary>();
  for (const [id, list] of groups) {
    list.sort(byDate);
    const metric: LiftMetric = list.some((s) => sessionTopWeight(s.sets) > 0) ? 'weight' : 'reps';
    let running = 0;
    const points = list.map((session, i) => {
      const best = sessionValue(session.sets, metric);
      const e1rm = sessionBest1RM(session.sets);
      const p: LiftPoint = { session, best, pr: i > 0 && e1rm > running, prev: i > 0 ? sessionValue(list[i - 1].sets, metric) : null };
      running = Math.max(running, e1rm);
      return p;
    });
    const bests = points.map((p) => p.best);
    out.set(id, {
      exerciseId: id,
      metric,
      points,
      best: Math.max(...bests),
      best1RM: running,
      first: bests[0],
      last: bests[bests.length - 1],
      delta: bests[bests.length - 1] - bests[0],
      stalling: isStalling(list, metric),
      lastDate: list[list.length - 1].date,
      firstDate: list[0].date,
    });
  }
  return out;
}

/** Monday (local) of the week containing `date`. */
function mondayOf(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dow = (d.getDay() + 6) % 7; // Mon = 0
  d.setDate(d.getDate() - dow);
  return d;
}

export type WeekStats = { volume: number; lifts: number; days: number };

/** This week (Monday on): volume moved (kg), distinct lifts, distinct days. */
export function thisWeek(sessions: LiftSession[], today = localDateStr()): WeekStats {
  const start = localDateStr(mondayOf(parseLocalDate(today)));
  const week = sessions.filter((s) => validDate(s.date) && s.date >= start && s.date <= today);
  return {
    volume: week.reduce((sum, s) => sum + sessionVolume(s.sets), 0),
    lifts: new Set(week.filter((s) => !s.cardio).map((s) => s.exerciseId)).size, // cardio (D19) isn't a lift
    days: new Set(week.map((s) => s.date)).size,
  };
}

/**
 * Consecutive weeks with at least one session, counting back from this week.
 * An empty current week doesn't break the streak yet — it counts from last week.
 */
export function weekStreak(sessions: LiftSession[], today = localDateStr()): number {
  const weeks = new Set(
    sessions.filter((s) => validDate(s.date)).map((s) => localDateStr(mondayOf(parseLocalDate(s.date)))),
  );
  const cur = mondayOf(parseLocalDate(today));
  if (!weeks.has(localDateStr(cur))) cur.setDate(cur.getDate() - 7);
  let n = 0;
  while (weeks.has(localDateStr(cur))) {
    n++;
    cur.setDate(cur.getDate() - 7);
  }
  return n;
}

/**
 * The training calendar: `weeks` columns (oldest first) of seven days, Mon-Sun.
 * Level 0 = rest, 1-3 = how much you moved that day relative to your biggest
 * day in the window, -1 = a day that hasn't happened yet.
 */
export function trainingGrid(sessions: LiftSession[], weeks = 12, today = localDateStr()): { level: number; date: string; today: boolean }[][] {
  const vol = new Map<string, number>();
  for (const s of sessions) if (validDate(s.date)) vol.set(s.date, (vol.get(s.date) ?? 0) + sessionVolume(s.sets) + 1);
  const start = mondayOf(parseLocalDate(today));
  start.setDate(start.getDate() - 7 * (weeks - 1));
  const cells: { level: number; date: string; today: boolean }[][] = [];
  let max = 0;
  const cursor = new Date(start);
  for (let w = 0; w < weeks; w++) {
    const col = [];
    for (let d = 0; d < 7; d++) {
      const ds = localDateStr(cursor);
      const v = vol.get(ds) ?? 0;
      max = Math.max(max, v);
      col.push({ level: ds > today ? -1 : v, date: ds, today: ds === today });
      cursor.setDate(cursor.getDate() + 1);
    }
    cells.push(col);
  }
  return cells.map((col) =>
    col.map((c) => ({ ...c, level: c.level <= 0 ? c.level : Math.min(3, Math.max(1, Math.ceil((c.level / max) * 3))) })),
  );
}

/** The most recent PR session within `withinDays`, newest first. */
export function latestPr(summaries: Map<string, LiftSummary>, withinDays = 14, today = localDateStr()) {
  let bestHit: { exerciseId: string; metric: LiftMetric; point: LiftPoint } | null = null;
  for (const s of summaries.values()) {
    for (const p of s.points) {
      if (!p.pr || daysAgo(p.session.date, today) > withinDays) continue;
      if (!bestHit || p.session.date > bestHit.point.session.date) bestHit = { exerciseId: s.exerciseId, metric: s.metric, point: p };
    }
  }
  return bestHit;
}

export function prsWithin(summaries: Map<string, LiftSummary>, days = 30, today = localDateStr()): number {
  let n = 0;
  for (const s of summaries.values()) for (const p of s.points) if (p.pr && daysAgo(p.session.date, today) <= days) n++;
  return n;
}

// Round-number targets lifters actually chase. Barbell ones are plate loads.
const MILESTONES: Record<PlateUnit, number[]> = {
  lb: [95, 135, 185, 225, 275, 315, 365, 405, 455, 495, 545, 585, 635, 675, 725, 765, 815],
  kg: [40, 60, 80, 100, 120, 140, 160, 180, 200, 220, 240, 260, 280, 300, 320],
};

export type Milestone = {
  target: number; // display unit
  passed: number | null; // the milestone already cleared
  passedOn: string | null; // date it was first cleared
  toGo: number;
  progress: number; // 0..1 between passed and target
  weeksAway: number | null; // at the current pace, if climbing
};

/** Next round-number target above the heaviest weight, in the display unit. */
export function nextMilestone(s: LiftSummary, unit: PlateUnit, toDisplay: (kg: number) => number): Milestone | null {
  // Stored kg round-trips a typed 185 lb to 184.99, so compare to within 0.05.
  const best = toDisplay(s.best);
  const list = MILESTONES[unit];
  const target = list.find((m) => m > best + 0.05);
  if (target == null) return null;
  const passedList = list.filter((m) => m <= best + 0.05);
  const passed = passedList.length ? passedList[passedList.length - 1] : null;
  const hit = passed == null ? null : s.points.find((p) => toDisplay(p.best) >= passed - 0.05);
  const weeks = Math.max(1 / 7, (parseLocalDate(s.lastDate).getTime() - parseLocalDate(s.firstDate).getTime()) / (7 * DAY));
  const pace = s.points.length > 1 ? (toDisplay(s.last) - toDisplay(s.first)) / weeks : 0;
  const toGo = target - best;
  return {
    target,
    passed,
    passedOn: hit ? hit.session.date : null,
    toGo,
    progress: passed == null ? best / target : (best - passed) / (target - passed),
    weeksAway: pace > 0.05 ? Math.ceil(toGo / pace) : null,
  };
}

/** Weekly change in top weight (reps for a 'reps' lift), display unit per week (0 with one session). */
export function pacePerWeek(s: LiftSummary, toDisplay: (kg: number) => number): number {
  if (s.points.length < 2) return 0;
  const weeks = Math.max(1 / 7, (parseLocalDate(s.lastDate).getTime() - parseLocalDate(s.firstDate).getTime()) / (7 * DAY));
  return (toDisplay(s.last) - toDisplay(s.first)) / weeks;
}

/** Plates a side for a barbell milestone: what you've earned, and what's left. */
export function milestonePlates(target: number, passed: number | null, unit: PlateUnit, bar: number) {
  const need = splitPerSide(unit, (target - bar) / 2).plates;
  const have = passed == null ? [] : splitPerSide(unit, (passed - bar) / 2).plates;
  const earned: number[] = [];
  const pool = [...need];
  for (const w of have) {
    const i = pool.indexOf(w);
    if (i >= 0) {
      earned.push(w);
      pool.splice(i, 1);
    }
  }
  return { earned, toEarn: pool };
}
