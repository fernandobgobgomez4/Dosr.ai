// Steroid / SARM mode (lab FX1FC5VGTKrscUjT5e7pUy, his calls 11-04):
// phases set by the user (the app only suggests a switch), years of use kept,
// harm reduction only. THE LINE: never doses, cycles, stacks, post-cycle
// protocols or sourcing — anywhere. Evidence + sources: vault
// WIKI/Dosr-AI/Compound-Modes-Research.md ("Steroid / SARM mode, full spec").
import { useCallback, useMemo } from 'react';
import type { Protocol } from './AppDataContext';
import type { Dose } from './streak';
import { LIBRARY } from './compounds';
import { runningCompounds } from './compoundModes';
import { isTestosterone } from './interactions';
import { localDateStr, parseLocalDate } from './dates';
import { usePersistentState } from './storage';
import { scopedKey, useLocalUserId } from './localUserId';
import { BLOODWORK_PANELS, judgeMarker, type MarkerMeta } from './bloodworkPanels';

export type Phase = 'on' | 'coming' | 'off';

type Lib = { name: string; cat?: string; cls?: string };
const find = (name: string, custom: Lib[]) =>
  [...(LIBRARY as Lib[]), ...custom].find((x) => x.name.toLowerCase() === name.toLowerCase().trim());

/** Testosterone alone is TRT mode (isTestosterone, lib/interactions); anything else anabolic (or a real SARM) turns this mode on. */
export function isAAS(name: string, custom: Lib[] = []): boolean {
  if (!name || isTestosterone(name)) return false;
  const c = find(name, custom);
  if (c?.cat === 'steroid') return true;
  // MK-677 and Cardarine sit in the 'sarm' category but aren't SARMs.
  if (c?.cat === 'sarm') return c.cls === 'SARM';
  return /trenbolone|\btren\b|nandrolone|\bdeca\b|\bnpp\b|masteron|drostanolone|primobolan|equipoise|boldenone|anavar|oxandrolone|dianabol|\bdbol\b|anadrol|oxymetholone|winstrol|stanozolol|turinabol|halotestin|superdrol|proviron|ostarine|mk-?2866|ligandrol|lgd|rad-?140|testolone|yk-?11|s-?4\b|andarine/i.test(name);
}

/** The compounds that put the user in this mode (their stack, else the last 30 days of doses), plus any testosterone alongside. */
export function aasCompounds(protocols: Protocol[], doses: Dose[], custom: Lib[] = []): string[] {
  const names = runningCompounds(protocols, doses);
  const uniq = [...new Set(names.map((n) => n.trim()))];
  if (!uniq.some((n) => isAAS(n, custom))) return [];
  return uniq.filter((n) => isAAS(n, custom) || isTestosterone(n));
}

const daysBetween = (a: string, b: string) => Math.round((parseLocalDate(b).getTime() - parseLocalDate(a).getTime()) / 86_400_000);
const addDays = (day: string, n: number) => {
  const d = parseLocalDate(day);
  d.setDate(d.getDate() + n);
  return localDateStr(d);
};

export type PhaseMark = { phase: Phase; date: string };
type Stored = { history: PhaseMark[]; priorYears: number; dismissed?: string };

/** Phase state, per account, on the phone (like the BP log). */
export function useAASPhase() {
  const { userId } = useLocalUserId();
  const [st, setSt] = usePersistentState<Stored>(scopedKey('aasPhase', userId), { history: [], priorYears: 0 });
  const setPhase = useCallback(
    (phase: Phase) => setSt((p) => ({ ...p, dismissed: undefined, history: [...p.history, { phase, date: localDateStr() }].slice(-60) })),
    [setSt],
  );
  const setPriorYears = useCallback((n: number) => setSt((p) => ({ ...p, priorYears: Math.max(0, Math.min(60, n)) })), [setSt]);
  const dismiss = useCallback((key: string) => setSt((p) => ({ ...p, dismissed: key })), [setSt]);
  return { history: st.history, priorYears: st.priorYears, dismissed: st.dismissed, setPhase, setPriorYears, dismiss };
}

/** Where they are now. Before they've ever set it, a sensible first guess from their doses. */
export function currentPhase(history: PhaseMark[], doses: Dose[], custom: Lib[] = [], today = localDateStr()): PhaseMark & { guessed: boolean } {
  const last = history[history.length - 1];
  if (last) return { ...last, guessed: false };
  const days = (doses || []).filter((d) => isAAS(d.peptide, custom)).map((d) => d.date).sort();
  const first = days[0] ?? today;
  const lastDose = days[days.length - 1];
  if (lastDose && daysBetween(lastDose, today) > 14) return { phase: 'coming', date: addDays(lastDose, 1), guessed: true };
  return { phase: 'on', date: first, guessed: true };
}

/**
 * A suggested switch, never automatic (his call): on cycle with no steroid/SARM
 * dose logged for 14 days -> "coming off?"; coming off/off with a new dose
 * logged after the switch -> "back on cycle?". Only when they've logged doses.
 */
export function phaseSuggestion(cur: PhaseMark, doses: Dose[], custom: Lib[] = [], today = localDateStr()): { to: Phase; text: string; key: string } | null {
  const days = (doses || []).filter((d) => isAAS(d.peptide, custom)).map((d) => d.date).sort();
  const lastDose = days[days.length - 1];
  if (!lastDose) return null;
  if (cur.phase === 'on' && daysBetween(lastDose, today) >= 14 && daysBetween(cur.date, today) >= 14) {
    return { to: 'coming', text: `No steroid or SARM dose logged in ${daysBetween(lastDose, today)} days. Coming off?`, key: `coming:${lastDose}` };
  }
  if (cur.phase !== 'on' && lastDose > cur.date) {
    return { to: 'on', text: 'You logged a dose since you switched. Back on cycle?', key: `on:${lastDose}` };
  }
  return null;
}

/** Years of use = the years they told us about + every on-cycle stretch since. */
export function yearsOfUse(history: PhaseMark[], priorYears: number, cur: PhaseMark, today = localDateStr()): number {
  const marks = history.length ? history : [cur];
  let onDays = 0;
  marks.forEach((m, i) => {
    if (m.phase !== 'on') return;
    const end = marks[i + 1]?.date ?? today;
    onDays += Math.max(0, daysBetween(m.date, end));
  });
  return priorYears + onDays / 365;
}

/**
 * The next lab check: before, during and ~3 months after a cycle, the points
 * the HAARLEM cohort tested at (Smit, Andrologia 2022 / Hum Reprod 2021); the
 * app reminds, their doctor sets the real schedule. On: 6 weeks into the
 * phase, then every 12 weeks. Coming off: recovery labs 12 weeks after the
 * switch (BJGP 2024 rechecks low testosterone at 12 weeks).
 */
export function aasLabsDue(cur: PhaseMark, drawDates: string[], today = localDateStr()): { due: string; days: number; label: string } | null {
  const since = (drawDates || []).filter((d) => d >= cur.date).sort();
  const last = since[since.length - 1];
  if (cur.phase === 'on') {
    const due = last ? addDays(last, 84) : addDays(cur.date, 42);
    return { due, days: daysBetween(today, due), label: last ? 'Next check' : 'Mid-cycle labs' };
  }
  if (cur.phase === 'coming' && !last) {
    const due = addDays(cur.date, 84);
    return { due, days: daysBetween(today, due), label: 'Recovery labs' };
  }
  return null;
}

/** The panel this mode cares about, in order. Ids from lib/bloodworkPanels.ts. */
export const AAS_LAB_IDS = ['hct', 'hgb', 'hdl', 'ldl', 'tg', 'alt', 'ast', 'bil', 'crt', 'egfr', 'cyc', 'tt', 'e2', 'lh', 'fsh'] as const;
export const RECOVERY_LAB_IDS = ['tt', 'lh', 'fsh'] as const;

/**
 * Hematocrit lines (men; women 48 / 56), from the primary-care guideline for
 * steroid users (Gibbons, BJGP 2024, PMC10962511): above 52% cut back or stop
 * and retest; above 60% stop + urgent haematology referral. (54% is the
 * Endocrine Society's line for prescribed testosterone.) Shown as "talk to a doctor".
 */
export const HCT = { low: 40, ask: 52, urgent: 60, askWomen: 48, urgentWomen: 56, max: 64 };
/** The guideline lines for this user (E10). Sex not set: the women's lines, the lower pair, so a real warning is
 *  never missed for want of a profile field. */
export function hctLines(sex?: string | null): { ask: number; urgent: number } {
  return sex === 'male' ? { ask: HCT.ask, urgent: HCT.urgent } : { ask: HCT.askWomen, urgent: HCT.urgentWomen };
}
const HCT_MARKER = BLOODWORK_PANELS.flatMap((p) => p.markers).find((m) => m.id === 'hct')!;
/** Guideline lines first, then the same range the bloodwork panel judges with: the lab's own when the sheet
 *  printed one, else the typical range for the user's sex (none when sex isn't set). */
export function hctNote(v: number, sex?: string | null, meta?: MarkerMeta): { text: string; tone: 'ok' | 'warn' | 'high' } {
  const { ask, urgent } = hctLines(sex);
  if (v >= urgent) return { text: 'Past the urgent line: see a doctor now', tone: 'high' }; // safety line, his call 11-18
  if (v > ask) return { text: `Past ${ask}%: talk to a doctor soon`, tone: 'warn' }; // safety line, his call 11-18
  const j = judgeMarker(HCT_MARKER, v, sex ?? undefined, meta);
  const which = j.kind === 'lab' ? "the lab's range" : 'the typical range';
  if (j.status === 'high' || j.status === 'high-far') return { text: `Above ${which}`, tone: 'warn' };
  // Hct 30 read "In the typical range" before the low side was checked (C8 #34).
  if (j.status === 'low' || j.status === 'low-far') return { text: `Below ${which}`, tone: 'warn' };
  if (!j.status) return { text: `Under the ${ask}% line`, tone: 'ok' };
  return { text: `In ${which}`, tone: 'ok' };
}

/** Red flags: any one opens "Get care now". `mind` routes to 988 instead of 911. */
export const RED_FLAGS: { l: string; mind?: boolean }[] = [
  { l: 'Chest pain or pressure' },
  { l: 'Short of breath' },
  { l: 'Sudden severe headache' },
  { l: 'Weakness or numbness on one side' },
  { l: 'Yellow skin or eyes, dark urine' },
  { l: 'Erection lasting 4+ hours' },
  { l: 'Thoughts of harming yourself', mind: true },
];

export const PHASE_LABEL: Record<Phase, string> = { on: 'On cycle', coming: 'Coming off', off: 'Off' };
export const PHASE_COLOR: Record<Phase, string> = { on: '#f59e0b', coming: '#a78bfa', off: '#10b981' };

/** "On cycle · week 6" / "Coming off · day 18" / "Off · week 14". */
export function phaseTag(cur: PhaseMark, today = localDateStr()): string {
  const d = Math.max(0, daysBetween(cur.date, today));
  if (cur.phase === 'coming') return `${PHASE_LABEL.coming} · day ${d + 1}`;
  return `${PHASE_LABEL[cur.phase]} · week ${Math.floor(d / 7) + 1}`;
}

/** Phase bands for a chart between two days (oldest first). */
export function phaseBands(history: PhaseMark[], cur: PhaseMark, from: string, to: string): { phase: Phase; from: string; to: string }[] {
  const marks = history.length ? history : [cur];
  const out: { phase: Phase; from: string; to: string }[] = [];
  marks.forEach((m, i) => {
    const a = m.date < from ? from : m.date;
    const bRaw = marks[i + 1]?.date ?? to;
    const b = bRaw > to ? to : bRaw;
    if (b > a) out.push({ phase: m.phase, from: a, to: b });
  });
  return out;
}

export function useAASMode(protocols: Protocol[], doses: Dose[], custom: Lib[], drawDates: string[]) {
  const st = useAASPhase();
  const compounds = useMemo(() => aasCompounds(protocols, doses, custom), [protocols, doses, custom]);
  const cur = useMemo(() => currentPhase(st.history, doses, custom), [st.history, doses, custom]);
  const suggestion = useMemo(() => {
    const s = phaseSuggestion(cur, doses, custom);
    return s && s.key !== st.dismissed ? s : null;
  }, [cur, doses, custom, st.dismissed]);
  const years = useMemo(() => yearsOfUse(st.history, st.priorYears, cur), [st.history, st.priorYears, cur]);
  const labs = useMemo(() => aasLabsDue(cur, drawDates), [cur, drawDates]);
  return { on: compounds.length > 0, compounds, cur, suggestion, years, labs, ...st };
}
