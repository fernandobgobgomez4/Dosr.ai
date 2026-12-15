// Progress scoring: the six blades of the shutter (Progress tab v2, 11-05).
// The rulebook is the vault page WIKI/Dosr-AI/Progress-Scoring-Spec.md; this
// file is that page in code. Pure: no React, no storage, so it can be tested
// with plain data and the screen only renders what comes out.
//
// Ground rules: last 28 days, the person's own targets, a blade only scores
// when its data exists ("off" = Not tracked, left out of the overall), a gap
// keeps the last score ("stale" = Out of date), never a diagnosis.
import { localDateStr, parseLocalDate } from '../dates';
import { sessionBest1RM, type LiftSession } from '../lifts';
import { cycleDay, doseWindow, type Dose } from '../streak';
import { ALL_MARKERS, judgeMarker, type MarkerMeta } from '../bloodworkPanels';
import { hctLines } from '../aasMode';
import type { Protocol } from '../AppDataContext';

export type BladeId = 'body' | 'strength' | 'fuel' | 'recovery' | 'consistency' | 'health';
export const BLADE_ORDER: BladeId[] = ['body', 'strength', 'fuel', 'recovery', 'consistency', 'health'];
/** recomp = onboarding's "both" (lose fat and build muscle): weight holds, waist should drop (C6 #7). */
export type Goal = 'fat' | 'muscle' | 'maintain' | 'recomp';
export type Feel = 1 | 2 | 3 | 4 | 5;
export type CheckIn = { date: string; weightKg?: number; waistIn?: number; feel?: Feel; photoId?: string };
export type DayFuel = { date: string; kcal: number; protein: number };

export type ScoreInput = {
  today?: string;
  goal: Goal;
  /** No direction picked in onboarding: scored as maintain, and the Body page says so. */
  goalUnset?: boolean;
  sex?: 'male' | 'female';
  /** The profile's sex as set, undefined when not set (E10): bloodwork ranges never assume one. */
  labSex?: 'male' | 'female';
  weights: { date: string; kg: number }[];
  checkins: CheckIn[];
  lifts: LiftSession[];
  plannedTrainingDays: number; // per week, from onboarding (0 = unknown → 3)
  fuel: DayFuel[]; // one entry per logged day
  targets: { kcal: number; protein: number };
  defaultTargets: boolean;
  doses: Dose[];
  protocols: Protocol[];
  anyLogDays: string[]; // every date with any log at all
  draws: { date: string; values: Record<string, number>; meta?: Record<string, MarkerMeta> }[];
  bp: { date: string; sys: number; dia: number }[];
};

export type BladeState = 'active' | 'stale' | 'off';
export type Part = { label: string; score: number; weight: number };
export type BladeResult = {
  id: BladeId;
  state: BladeState;
  score: number | null;
  parts: Part[];
  /** Plain-language extras the page shows: "Using default targets", "Last weigh-in 12 days ago". */
  note?: string;
  /** A guard-rail fired: the blade was capped and the page says so. */
  cap?: { at: number; why: string };
  /** For stale/off: what to do. */
  invite?: string;
};

// ── small helpers ────────────────────────────────────────────────────────
const DAY = 86_400_000;
const day = (s: string) => (s || '').slice(0, 10);
// Day strings repeat thousands of times in one scoring pass (every log x every window), so each is
// parsed once (C6 #20). Keyed by the day string; a year of history is a few hundred entries.
const DAY_MS = new Map<string, number>();
const ms = (s: string) => { let v = DAY_MS.get(s); if (v === undefined) { v = parseLocalDate(s).getTime(); DAY_MS.set(s, v); } return v; };
const diff = (a: string, b: string) => Math.round((ms(b) - ms(a)) / DAY);
const addDays = (s: string, n: number) => { const d = parseLocalDate(s); d.setDate(d.getDate() + n); return localDateStr(d); };
const inLast = (date: string, today: string, n: number) => { const k = diff(day(date), today); return k >= 0 && k < n; };
const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
/** Straight lines between anchor points [x, score], flat beyond the ends. */
export function lerp(x: number, pts: [number, number][]): number {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return pts[pts.length - 1][1];
}
const weighted = (parts: Part[]) => { const w = parts.reduce((t, p) => t + p.weight, 0); return w ? Math.round(parts.reduce((t, p) => t + p.score * p.weight, 0) / w) : 0; };
const lastDate = (dates: string[]) => dates.map(day).sort().pop();

// ── trend weight (the same smoothing the app draws) ──────────────────────
/** Exponentially smoothed daily trend; days without a weigh-in carry the last value. */
export function trendSeries(weights: { date: string; kg: number }[], from: string, to: string): Record<string, number> {
  const byDay = new Map<string, number>();
  weights.forEach((w) => byDay.set(day(w.date), w.kg));
  const sorted = [...byDay.keys()].sort();
  const out: Record<string, number> = {};
  if (!sorted.length) return out;
  let t = byDay.get(sorted[0])!;
  for (let d = sorted[0]; d <= to; d = addDays(d, 1)) {
    const v = byDay.get(d);
    if (v != null) t += 0.12 * (v - t);
    if (d >= from) out[d] = t;
  }
  return out;
}
/** Trend change per week as % of body weight over the last 28 days (negative = losing).
 *  A young history is measured from the raw weigh-ins instead (C6 #1): the trend starts at the
 *  first weigh-in and lags about a week, so it reads a real loss as "no change". That fit needs
 *  6 weigh-in days spanning 14+ days; before then the pace is unknown (null), never 0. Between
 *  RATE_BLEND_FROM and RATE_BLEND_TO days of history the two are blended, so the pace never jumps
 *  when the 28-day trend takes over. */
export const RATE_MIN_WEIGHINS = 6; // distinct days
export const RATE_MIN_SPAN_DAYS = 14;
const RATE_BLEND_FROM = 28, RATE_BLEND_TO = 49;
const median = (a: number[]) => { const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
/** %/week from the raw weigh-ins of the last 28 days: one value per day (the day's median), then a
 *  Theil-Sen line (the median of every pairwise slope), so one typo can't swing the pace. */
function fitRate(weights: { date: string; kg: number }[], today: string): number | null {
  const byDay = new Map<number, number[]>();
  weights.forEach((w) => { const x = -diff(day(w.date), today); if (x <= 0 && x > -28 && w.kg > 0) byDay.set(x, [...(byDay.get(x) || []), w.kg]); });
  const pts = [...byDay].map(([x, v]) => ({ x, kg: median(v) }));
  if (pts.length < RATE_MIN_WEIGHINS) return null;
  const xs = pts.map((p) => p.x);
  if (Math.max(...xs) - Math.min(...xs) < RATE_MIN_SPAN_DAYS) return null;
  const slopes: number[] = [];
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) slopes.push((pts[j].kg - pts[i].kg) / (pts[j].x - pts[i].x));
  const level = median(pts.map((p) => p.kg));
  return level ? ((median(slopes) * 7) / level) * 100 : null;
}
export function ratePctPerWeek(weights: { date: string; kg: number }[], today: string): number | null {
  const from = addDays(today, -28);
  const tr = trendSeries(weights, from, today);
  const a = tr[from], b = tr[today];
  if (b == null) return null;
  const fit = fitRate(weights, today);
  if (a == null) return fit; // under 28 days of history
  const ema = ((b - a) / a) * 100 / 4;
  const first = weights.map((w) => day(w.date)).filter((d) => d <= today).sort()[0];
  const age = first ? diff(first, today) : RATE_BLEND_TO;
  if (fit == null || age >= RATE_BLEND_TO) return ema;
  const t = Math.max(0, (age - RATE_BLEND_FROM) / (RATE_BLEND_TO - RATE_BLEND_FROM));
  return fit * (1 - t) + ema * t;
}

// ── 1 · Body ─────────────────────────────────────────────────────────────
const PACE: Record<Goal, (r: number) => number> = {
  // r = % body weight per week (negative = losing)
  fat: (r) => lerp(-r, [[-0.25, 0], [0, 40], [0.5, 100], [1.0, 100], [1.5, 40], [2.0, 0]]),
  // Muscle gain zone 0.25–0.5%/wk: Iraki, Fitschen, Espinar & Helms, Sports 2019 (doi 10.3390/sports7070154),
  // novice/intermediate; ~0.25% for advanced. Verified against the paper 11-05.
  muscle: (r) => lerp(r, [[-0.5, 0], [-0.25, 40], [0.25, 100], [0.5, 100], [1.0, 40], [1.5, 0]]),
  maintain: (r) => lerp(Math.abs(r), [[0.15, 100], [0.65, 40], [1.0, 0]]),
  // Recomp holds weight like maintain; the waist part is what shows it working.
  recomp: (r) => lerp(Math.abs(r), [[0.15, 100], [0.65, 40], [1.0, 0]]),
};
function body(i: ScoreInput, today: string): BladeResult {
  const w28 = i.weights.filter((w) => inLast(w.date, today, 28));
  const last = lastDate(i.weights.map((w) => w.date));
  const invite = 'Weigh in 6 times over 2 weeks to light this up';
  if (w28.length < RATE_MIN_WEIGHINS || !last) return { id: 'body', state: 'off', score: null, parts: [], invite };
  const stale = diff(last, today) > 10;
  const at = stale ? last : today;
  // No pace yet (under 2 weeks of weigh-ins): Pace is left out, not scored as "no change" (C6 #1).
  const r = ratePctPerWeek(i.weights, at);
  const parts: Part[] = [];
  const waist = i.checkins.filter((c) => c.waistIn != null && inLast(c.date, at, 56)).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (waist.length >= 2) {
    const a = waist[0], b = waist[waist.length - 1], perMonth = ((b.waistIn! - a.waistIn!) / Math.max(1, diff(a.date, b.date))) * 30;
    const s = i.goal === 'fat' || i.goal === 'recomp' ? (perMonth < -0.1 ? 100 : Math.abs(perMonth) <= 0.1 ? 60 : 30)
      : i.goal === 'maintain' ? (Math.abs(perMonth) <= 0.25 ? 100 : 60)
        : perMonth < 0.25 ? 100 : perMonth < 0.5 ? 60 : 30;
    parts.push({ label: 'Waist', score: s, weight: 25 });
  }
  // Weigh-ins alone are a logging count, not a body result: with no pace and no waist trend, stay off.
  if (r == null && !parts.length) return { id: 'body', state: 'off', score: null, parts: [], invite };
  if (r != null) parts.unshift({ label: 'Pace', score: PACE[i.goal](r), weight: parts.length ? 60 : 80 });
  const perWeek = i.weights.filter((w) => inLast(w.date, at, 28)).length / 4;
  parts.push({ label: 'Weigh-ins', score: lerp(perWeek, [[0, 0], [1, 30], [3, 70], [5, 100]]), weight: waist.length >= 2 ? 15 : 20 });
  const notes = [i.goalUnset ? 'No goal set, so pace is scored as holding steady' : '', stale ? `Last weigh-in ${diff(last, today)} days ago` : ''].filter(Boolean);
  return { id: 'body', state: stale ? 'stale' : 'active', score: weighted(parts), parts, note: notes.join(' · ') || undefined };
}

// ── 2 · Strength ─────────────────────────────────────────────────────────
function strength(i: ScoreInput, today: string): BladeResult {
  const s28 = i.lifts.filter((s) => inLast(s.date, today, 28));
  const counts = new Map<string, number>();
  i.lifts.filter((s) => inLast(s.date, today, 56)).forEach((s) => counts.set(s.exerciseId, (counts.get(s.exerciseId) || 0) + 1));
  const repeated = s28.some((s) => s28.filter((x) => x.exerciseId === s.exerciseId).length >= 2);
  const last = lastDate(i.lifts.map((s) => s.date));
  if (s28.length < 4 || !repeated || !last) return { id: 'strength', state: 'off', score: null, parts: [], invite: 'Log 4 sessions, one lift twice, to light this up' };
  const stale = diff(last, today) > 14, at = stale ? last : today;
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => id);
  const best = (id: string, from: number, to: number) => Math.max(0, ...i.lifts.filter((s) => s.exerciseId === id && diff(day(s.date), at) >= from && diff(day(s.date), at) < to).map((s) => sessionBest1RM(s.sets)));
  const pcts = top.map((id) => { const a = best(id, 0, 28), b = best(id, 28, 56); return a && b ? ((a - b) / b) * 100 : null; }).filter((v): v is number => v != null);
  const trendPts: [number, number][] = i.goal === 'fat' ? [[-5, 20], [-2, 55], [0, 90], [2, 100]] : [[-5, 20], [-2, 50], [0, 80], [2, 100]];
  const parts: Part[] = [];
  if (pcts.length) parts.push({ label: 'Est. 1RM trend', score: lerp(mean(pcts), trendPts), weight: 70 });
  const sessionDays = new Set(i.lifts.filter((s) => inLast(s.date, at, 28)).map((s) => day(s.date))).size / 4;
  const plan = i.plannedTrainingDays > 0 ? i.plannedTrainingDays : 3;
  parts.push({ label: 'Sessions vs plan', score: clamp((sessionDays / plan) * 100), weight: 30 });
  return { id: 'strength', state: stale ? 'stale' : 'active', score: weighted(parts), parts, note: stale ? `Last session ${diff(last, today)} days ago` : undefined };
}

// ── 3 · Fuel ─────────────────────────────────────────────────────────────
function fuel(i: ScoreInput, today: string): BladeResult {
  const days = i.fuel.filter((f) => inLast(f.date, today, 28) && (f.kcal > 0 || f.protein > 0));
  const last = lastDate(i.fuel.map((f) => f.date));
  if (days.length < 10 || !last) return { id: 'fuel', state: 'off', score: null, parts: [], invite: 'Log meals on 10 days to light this up' };
  const stale = diff(last, today) > 7;
  const pDays = days.filter((d) => d.protein >= 0.9 * i.targets.protein).length / days.length;
  const kDays = days.filter((d) => Math.abs(d.kcal - i.targets.kcal) <= 0.1 * i.targets.kcal).length / days.length;
  // Without their own targets, only logging counts: no grading against the app's defaults (11-18).
  const parts: Part[] = i.defaultTargets
    ? [{ label: 'Days logged', score: clamp((days.length / 24) * 100), weight: 100 }]
    : [
        { label: 'Protein days', score: pDays * 100, weight: 50 },
        { label: 'Calorie days', score: kDays * 100, weight: 35 },
        { label: 'Days logged', score: clamp((days.length / 24) * 100), weight: 15 },
      ];
  const notes = [i.defaultTargets ? 'Set your plan to score protein and calories' : '', stale ? `Last meal logged ${diff(last, today)} days ago` : ''].filter(Boolean);
  return { id: 'fuel', state: stale ? 'stale' : 'active', score: weighted(parts), parts, note: notes.join(' · ') || undefined };
}

// ── 4 · Recovery ─────────────────────────────────────────────────────────
const FEEL_SCORE: Record<Feel, number> = { 5: 100, 4: 85, 3: 65, 2: 40, 1: 20 };
function recovery(i: ScoreInput, today: string): BladeResult {
  const felt = i.checkins.filter((c) => c.feel != null).sort((a, b) => (a.date < b.date ? -1 : 1));
  const recent = felt.filter((c) => inLast(c.date, today, 28));
  const last = felt.length ? day(felt[felt.length - 1].date) : undefined;
  if (recent.length < 2 || !last) return { id: 'recovery', state: 'off', score: null, parts: [], invite: 'Do 2 check-ins with a feel to light this up' };
  const stale = diff(last, today) > 14;
  const parts: Part[] = [{ label: 'How weeks felt', score: mean(felt.slice(-4).map((c) => FEEL_SCORE[c.feel!])), weight: 70 }];
  const weeks = [0, 1, 2, 3].map((w) => { const liftDays = new Set(i.lifts.filter((s) => { const k = diff(day(s.date), today); return k >= w * 7 && k < w * 7 + 7; }).map((s) => day(s.date))).size; return liftDays < 7 ? 100 : 60; });
  parts.push({ label: 'Rest days', score: mean(weeks), weight: 30 });
  return { id: 'recovery', state: stale ? 'stale' : 'active', score: weighted(parts), parts, note: stale ? `Last check-in ${diff(last, today)} days ago` : undefined };
}

// ── 5 · Consistency ──────────────────────────────────────────────────────
/** Share of scheduled doses taken over the last 28 days (null with no schedule). */
export function dosesOnSchedule(doses: Dose[], protocols: Protocol[], today: string): number | null {
  let expected = 0, taken = 0;
  (protocols || []).forEach((p) => (p.items || []).forEach((it) => {
    const w = doseWindow(it.freq as never); if (!w) return;
    const name = (it.compound || '').toLowerCase().trim();
    const days = new Set(doses.filter((d) => (d.peptide || '').toLowerCase().trim() === name && inLast(d.date, today, 28)).map((d) => day(d.date)));
    const first = doses.filter((d) => (d.peptide || '').toLowerCase().trim() === name).map((d) => day(d.date)).sort()[0];
    if (!first) return;
    const active = Math.min(28, diff(first, today) + 1);
    if (active <= 0) return; // started after `today`: nothing was due yet
    // Off weeks of an on/off cycle expect nothing (C8 #19): only on-days count toward `exp`.
    let onDays = 0;
    for (let k = 0; k < active; k++) {
      const d = parseLocalDate(today);
      d.setDate(d.getDate() - k);
      if (!cycleDay(p, localDateStr(d))?.rest) onDays++;
    }
    if (onDays <= 0) return;
    const exp = Math.ceil(onDays / w);
    expected += exp; taken += Math.min(exp, days.size);
  }));
  return expected ? taken / expected : null;
}
/** The consistency part that IS the Stack card's number; the deck's Stack window picks it by this label (E15). */
export const DOSES_PART = 'Doses on schedule';
function consistency(i: ScoreInput, today: string): BladeResult {
  const logged = new Set(i.anyLogDays.filter((d) => inLast(d, today, 28)).map(day)).size;
  const hasStack = (i.protocols || []).some((p) => (p.items || []).length > 0);
  if (!hasStack && logged < 7) return { id: 'consistency', state: 'off', score: null, parts: [], invite: 'Log anything on 7 days to light this up' };
  const sched = hasStack ? dosesOnSchedule(i.doses, i.protocols, today) : null;
  const ck = Math.min(4, i.checkins.filter((c) => inLast(c.date, today, 28)).length);
  const parts: Part[] = [];
  if (sched != null) parts.push({ label: DOSES_PART, score: sched * 100, weight: 50 });
  parts.push({ label: 'Days logged', score: clamp((logged / 26) * 100), weight: sched != null ? 30 : 60 });
  parts.push({ label: 'Check-ins', score: ck * 25, weight: sched != null ? 20 : 40 });
  return { id: 'consistency', state: 'active', score: weighted(parts), parts };
}

// ── 6 · Health markers ───────────────────────────────────────────────────
/** AHA categories on an average reading. */
export function bpBand(sys: number, dia: number): { label: string; score: number; crisis: boolean } {
  if (sys > 180 || dia > 120) return { label: 'Crisis', score: 0, crisis: true };
  if (sys >= 140 || dia >= 90) return { label: 'Stage 2', score: 25, crisis: false };
  if (sys >= 130 || dia >= 80) return { label: 'Stage 1', score: 50, crisis: false };
  if (sys >= 120) return { label: 'Elevated', score: 75, crisis: false };
  return { label: 'Normal', score: 100, crisis: false };
}
/** Guideline lines past which the app says "talk to a doctor" (BJGP 2024 for hematocrit). */
const GUIDELINE: Record<string, (v: number, sex?: string) => boolean> = {
  hct: (v, sex) => v > hctLines(sex).ask,
};
function health(i: ScoreInput, today: string): BladeResult {
  const draw = [...i.draws].filter((d) => diff(day(d.date), today) <= 183).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  const bp28 = i.bp.filter((b) => inLast(b.date, today, 28));
  const lastBp = lastDate(i.bp.map((b) => b.date));
  const bpStale = !!lastBp && diff(lastBp, today) > 21;
  if (!draw && bp28.length < 3) return { id: 'health', state: 'off', score: null, parts: [], invite: 'Add blood work or 3 BP readings to light this up', note: i.draws.length ? 'Due for a blood test' : undefined };
  const parts: Part[] = [];
  let cap: BladeResult['cap'];
  if (draw) {
    const known = Object.entries(draw.values).map(([id, v]) => ({ m: ALL_MARKERS.find((x) => x.id === id), id, v })).filter((x) => x.m && typeof x.v === 'number');
    if (known.length) {
      // Judged like Labs (E10); a result with no range to judge against counts neither way.
      const judged = known.map((x) => judgeMarker(x.m!, x.v, i.labSex, draw.meta?.[x.id]).status).filter((st) => st != null);
      const inRange = judged.filter((st) => st === 'ok' || st === 'borderline-low' || st === 'borderline-high').length;
      if (judged.length) parts.push({ label: 'Markers in range', score: (inRange / judged.length) * 100, weight: 60 });
      const over = known.find((x) => GUIDELINE[x.id]?.(x.v, i.labSex));
      if (over) cap = { at: 50, why: `${over.m!.name} is past its guideline line · talk to a doctor` };
    }
  }
  if (bp28.length >= 3) {
    const band = bpBand(mean(bp28.map((b) => b.sys)), mean(bp28.map((b) => b.dia)));
    parts.push({ label: `Blood pressure · ${band.label}`, score: band.score, weight: 40 });
    if (band.crisis) cap = { at: 20, why: 'Blood pressure at a crisis level · get care now' };
  }
  let score = weighted(parts);
  if (cap) score = Math.min(score, cap.at);
  return { id: 'health', state: !draw && bpStale ? 'stale' : 'active', score, parts, cap, note: !draw && i.draws.length ? 'Due for a blood test' : undefined };
}

// ── All six + overall ─────────────────────────────────────────────────────
const BLADES: Record<BladeId, (i: ScoreInput, t: string) => BladeResult> = { body, strength, fuel, recovery, consistency, health };
export type Shutter = { blades: BladeResult[]; overall: number | null; open: number; focus: BladeId | null };
export function scoreShutter(i: ScoreInput, today = i.today || localDateStr()): Shutter {
  const blades = BLADE_ORDER.map((id) => BLADES[id](i, today));
  const counted = blades.filter((b) => b.state !== 'off' && b.score != null);
  const overall = counted.length >= 2 ? Math.round(mean(counted.map((b) => b.score!))) : null;
  const focus = counted.length ? counted.reduce((m, b) => (b.score! < m.score! ? b : m)).id : null;
  return { blades, overall, open: counted.length, focus };
}
/** The input as it stood at the end of `date`: nothing logged after it counts (C6 #10). */
/** The local day a stack began: its startDate (a bare YYYY-MM-DD as is, an ISO timestamp read in local
 *  time), else its creation time (id is Date.now() at creation). Null only for very old ids. */
function protocolBornDay(p: Protocol): string | null {
  if (p.startDate) return /^\d{4}-\d{2}-\d{2}$/.test(p.startDate) ? p.startDate : localDateStr(new Date(p.startDate));
  return typeof p.id === 'number' && p.id > 1e12 ? localDateStr(new Date(p.id)) : null;
}

export function asOf(i: ScoreInput, date: string): ScoreInput {
  const upTo = <T extends { date: string }>(a: T[]) => a.filter((x) => day(x.date) <= date);
  return {
    ...i,
    today: date,
    weights: upTo(i.weights),
    checkins: upTo(i.checkins),
    lifts: upTo(i.lifts),
    fuel: upTo(i.fuel),
    doses: upTo(i.doses),
    // A stack added after that day didn't exist yet (no fake "+N" on Consistency).
    protocols: (i.protocols || []).filter((p) => {
      const born = protocolBornDay(p);
      return !born || born <= date;
    }),
    anyLogDays: i.anyLogDays.filter((d) => day(d) <= date),
    draws: upTo(i.draws),
    bp: upTo(i.bp),
  };
}
/** Today vs 7 days ago, per blade and overall (the "+6" and the thin white line). */
export function weekChange(i: ScoreInput, today = i.today || localDateStr()) {
  const ago = addDays(today, -7);
  const now = scoreShutter(i, today), before = scoreShutter(asOf(i, ago), ago);
  const d = (a: number | null, b: number | null) => (a != null && b != null ? a - b : null);
  return {
    now,
    before,
    overall: d(now.overall, before.overall),
    blades: Object.fromEntries(now.blades.map((b, k) => [b.id, d(b.score, before.blades[k].score)])) as Record<BladeId, number | null>,
  };
}
export const statusWord = (s: number) => (s >= 85 ? 'Strong' : s >= 70 ? 'Good' : s >= 55 ? 'Fair' : 'Low');
