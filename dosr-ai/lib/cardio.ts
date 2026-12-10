// Cardio logging (D19, his C11 yes). A cardio entry is a LiftSession with no sets and a `cardio` block, so it
// syncs through lift_sessions (the block rides in the `sets` jsonb: lib/progressSync.ts), counts toward the
// K card and the streak, and every strength read already skips it (summarise and the set-based stats ignore
// sessions with no sets). Calories are left out on purpose: none shown unless they come from a cited MET table.
//
// One plain read for everything else, Apple Health / Health Connect included (E24): `cardioEntries(liftSessions)`
// gives CardioEntry rows; `cardioSession(entry)` builds the LiftSession to write. Stored units are metric.
import type { LiftSession } from './lifts';

export type CardioKind = 'walk' | 'run' | 'bike' | 'incline' | 'row' | 'stairs' | 'other';
/** 1 easy · 2 steady · 3 hard · 4 all out */
export type CardioEffort = 1 | 2 | 3 | 4;
export type Cardio = {
  kind: CardioKind;
  /** whole minutes, 1–600 */
  min: number;
  km?: number;
  kmh?: number;
  /** treadmill incline, % */
  incline?: number;
  effort?: CardioEffort;
};
/** The plain read: one row per cardio entry. */
export type CardioEntry = Cardio & { id: string; date: string; exerciseId: string };

/** Each kind logs against a library exercise id (history shows on Progress → Recent sessions). */
export const CARDIO_KINDS: { id: CardioKind; l: string; ex: string }[] = [
  { id: 'walk', l: 'Walk', ex: 'walking' },
  { id: 'run', l: 'Run', ex: 'run' },
  { id: 'bike', l: 'Bike', ex: 'cycling' },
  { id: 'incline', l: 'Incline treadmill', ex: 'inclinewalk' },
  { id: 'row', l: 'Row', ex: 'rowing' },
  { id: 'stairs', l: 'Stairs', ex: 'stairmaster' },
  { id: 'other', l: 'Other', ex: 'cardio_other' },
];
export const EFFORTS: { id: CardioEffort; l: string }[] = [
  { id: 1, l: 'Easy' },
  { id: 2, l: 'Steady' },
  { id: 3, l: 'Hard' },
  { id: 4, l: 'All out' },
];
/** Which optional fields make sense per kind. */
export const HAS_DISTANCE: CardioKind[] = ['walk', 'run', 'bike', 'incline', 'row', 'other'];
export const HAS_INCLINE: CardioKind[] = ['walk', 'run', 'incline'];

const KINDS = new Set(CARDIO_KINDS.map((k) => k.id));
const num = (v: unknown, lo: number, hi: number): number | undefined => {
  const n = Number(v);
  return v != null && v !== '' && Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n * 100) / 100 : undefined;
};

/** Clean a cardio block from storage or the cloud; null if it isn't one. */
export function reviveCardio(v: unknown): Cardio | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const kind = String(o.kind) as CardioKind;
  const min = num(o.min, 1, 600);
  if (!KINDS.has(kind) || min == null) return null;
  const c: Cardio = { kind, min: Math.round(min) };
  const km = num(o.km, 0.01, 500);
  const kmh = num(o.kmh, 0.1, 80);
  const incline = num(o.incline, 0, 40);
  const effort = num(o.effort, 1, 4);
  if (km != null) c.km = km;
  if (kmh != null) c.kmh = kmh;
  if (incline != null) c.incline = incline;
  if (effort != null) c.effort = Math.round(effort) as CardioEffort;
  return c;
}

export const isCardio = (s: LiftSession): s is LiftSession & { cardio: Cardio } => !!s.cardio;

/** Every cardio entry, newest first. */
export function cardioEntries(sessions: LiftSession[]): CardioEntry[] {
  return sessions
    .filter(isCardio)
    .map((s) => ({ ...s.cardio, id: s.id, date: s.date, exerciseId: s.exerciseId }))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

/** The LiftSession that stores a cardio entry. */
export function cardioSession(c: Cardio, date: string, id = `cd_${Date.now()}`): LiftSession {
  const ex = CARDIO_KINDS.find((k) => k.id === c.kind)?.ex ?? 'cardio_other';
  return { id, date, exerciseId: ex, sets: [], cardio: { ...c } };
}

export const cardioName = (k: CardioKind) => CARDIO_KINDS.find((x) => x.id === k)?.l ?? 'Cardio';

/** "30 min · 3.2 km · 12% · Hard", in the user's units. */
export function cardioLine(c: Cardio, imperial: boolean): string {
  const parts = [`${c.min} min`];
  if (c.km != null) parts.push(imperial ? `${(c.km / 1.60934).toFixed(2).replace(/\.?0+$/, '')} mi` : `${c.km.toFixed(2).replace(/\.?0+$/, '')} km`);
  if (c.kmh != null) parts.push(imperial ? `${(c.kmh / 1.60934).toFixed(1).replace(/\.0$/, '')} mph` : `${c.kmh.toFixed(1).replace(/\.0$/, '')} km/h`);
  if (c.incline != null) parts.push(`${c.incline}%`);
  if (c.effort != null) parts.push(EFFORTS.find((e) => e.id === c.effort)?.l ?? '');
  return parts.filter(Boolean).join(' · ');
}

/** Today's cardio minutes (the K card). */
export const cardioMinutesOn = (sessions: LiftSession[], date: string) =>
  sessions.reduce((t, s) => t + (s.cardio && s.date === date ? s.cardio.min : 0), 0);
