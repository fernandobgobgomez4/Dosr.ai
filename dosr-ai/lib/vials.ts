// Vials — the calculator's "My vials" shelf. A vial is one physical vial in the
// user's fridge: what's in it, the dose drawn from it, how many doses it holds
// and how many are gone. Pure logic, no React (the hook is lib/useVials.ts).
//
// Rules (Fernando, 11-03 vial lab):
// - Several vials per compound. Doses come from the OLDEST open vial first;
//   when it runs dry the next sealed spare is opened ("mixed") that day.
// - An empty vial moves to Used on its own.
// - Restock warning 7 days before the compound runs out, counting every vial
//   of it, sealed spares too. The schedule comes from the user's stacks
//   (lib/streak getScheduledOn); a compound in no stack uses the "how often"
//   picked when the vial was saved.
import type { Dose } from './streak';
import { getScheduledOn } from './streak';
import type { Protocol } from './AppDataContext';
import { localDateStr } from './dates';
import { LIBRARY } from './compounds';

export const RESTOCK_DAYS = 7;
/** The standard use-by for a punctured multi-dose vial (USP <797>, via CDC): 28 days unless its label says otherwise. */
export const MIXED_DAYS = 28;
const HORIZON_DAYS = 366;

export type Vial = {
  id: string;
  compound: string;
  form: 'powder' | 'liquid';
  /** What's on the label: "10 mg", "5000 IU", "250 mg/mL · 10 mL". */
  label: string;
  /** One dose, as logged: amount + unit ("250" + "mcg"). */
  dose: string;
  doseUnit: string;
  /** mL drawn per dose. */
  ml: number;
  /** Doses a full vial holds. */
  per: number;
  /** Doses already drawn. */
  taken: number;
  /** mL of water added (powder vials). */
  bac?: number;
  /** Day it was mixed / first opened (YYYY-MM-DD); null = sealed spare. */
  opened: string | null;
  /** Day it ran dry; set = it lives under Used. */
  emptied?: string;
  /** Fallback schedule when the compound is in no stack: days between doses. */
  everyDays: number;
  /** Lock the dose in Log Dose (on by default): tap to change it once. */
  locked: boolean;
  createdAt: number;
  /** Keys of the logged doses drawn from this vial (doseKey), so deleting a log gives its dose back. */
  drew?: string[];
};

/**
 * The key a vial keeps for each dose it gave (`drew`), so deleting the log gives it back.
 * Since 11-19 it's the dose's own id: two compounds logged the same minute at the same amount
 * no longer share a key, and editing a dose's time or amount no longer orphans it.
 */
export const doseKey = (d: { id: number }) => `id:${d.id}`;
/** The pre-11-19 key (date|time|amount): only for finding doses logged before then. */
export const legacyDoseKey = (d: { date: string; time?: string; amount?: string }) => `${d.date}|${d.time ?? ''}|${d.amount ?? ''}`;

export const left = (v: Vial) => Math.max(0, v.per - v.taken);
export const isEmpty = (v: Vial) => !!v.emptied || left(v) === 0;

const norm = (s: string) => (s || '').toLowerCase().trim();
export const sameCompound = (a: string, b: string) => norm(a) === norm(b);

/** Active vials of one compound in draw order: open ones oldest first, then sealed spares. */
export function drawOrder(vials: Vial[], compound: string): Vial[] {
  return vials
    .filter((v) => !v.emptied && sameCompound(v.compound, compound))
    .sort((a, b) => {
      if (!!a.opened !== !!b.opened) return a.opened ? -1 : 1;
      if (a.opened && b.opened && a.opened !== b.opened) return a.opened < b.opened ? -1 : 1;
      return a.createdAt - b.createdAt;
    });
}

/** The vial the next dose of this compound comes from, if any. */
export function nextVial(vials: Vial[], compound: string): Vial | undefined {
  return drawOrder(vials, compound).find((v) => left(v) > 0);
}

export function dosesLeft(vials: Vial[], compound: string): number {
  return drawOrder(vials, compound).reduce((n, v) => n + left(v), 0);
}

/** Take one dose: from the oldest open vial, opening a sealed spare if needed. Empties move to Used. */
export function takeDose(vials: Vial[], compound: string, today = localDateStr(), key?: string): Vial[] {
  const v = nextVial(vials, compound);
  if (!v) return vials;
  return vials.map((x) => {
    if (x.id !== v.id) return x;
    const taken = x.taken + 1;
    return {
      ...x,
      taken,
      opened: x.opened ?? today,
      ...(key ? { drew: [...(x.drew ?? []), key].slice(-400) } : {}),
      ...(taken >= x.per ? { emptied: today } : {}),
    };
  });
}

/** A deleted log: give its dose back to the vial it came from. No-op if it didn't come from one. */
export function returnDoseByKey(vials: Vial[], key: string): Vial[] {
  const v = vials.find((x) => x.drew?.includes(key));
  if (!v) return vials;
  return giveBackTo(vials, v, key);
}

/** A deleted dose: its id key first; a dose logged before 11-19 falls back to its old key, on
 *  that compound's vials only (the old key had no compound in it). */
export function returnLoggedDose(vials: Vial[], dose: { id: number; peptide: string; date: string; time?: string; amount?: string }): Vial[] {
  const key = doseKey(dose);
  if (vials.some((x) => x.drew?.includes(key))) return returnDoseByKey(vials, key);
  const old = legacyDoseKey(dose);
  const v = vials.find((x) => sameCompound(x.compound, dose.peptide) && x.drew?.includes(old));
  return v ? giveBackTo(vials, v, old) : vials;
}

function giveBackTo(vials: Vial[], v: Vial, key: string): Vial[] {
  return vials.map((x) =>
    x.id === v.id ? { ...x, taken: Math.max(0, x.taken - 1), emptied: undefined, drew: x.drew!.filter((k) => k !== key) } : x,
  );
}

/** Undo the last dose taken from a compound's vials. */
export function returnDose(vials: Vial[], compound: string): Vial[] {
  const cands = vials
    .filter((v) => sameCompound(v.compound, compound) && v.taken > 0)
    .sort((a, b) => (b.emptied ?? '9999').localeCompare(a.emptied ?? '9999') || b.createdAt - a.createdAt);
  // the vial in use (not emptied) first; else the one emptied most recently
  const v = cands.find((x) => !x.emptied) ?? cands[0];
  if (!v) return vials;
  return vials.map((x) => (x.id === v.id ? { ...x, taken: x.taken - 1, emptied: undefined } : x));
}

function addDays(day: string, n: number) {
  const [y, m, d] = day.split('-').map(Number);
  return localDateStr(new Date(y, m - 1, d + n));
}

/** Upcoming dose days for a compound, from today on (today counts if not yet logged). */
export function upcomingDoseDays(
  compound: string,
  protocols: Protocol[],
  doses: Dose[],
  fallbackEveryDays: number,
  count: number,
  today = localDateStr(),
): string[] {
  const loggedToday = doses.some((d) => d.date === today && sameCompound(d.peptide, compound));
  const inStack = protocols.some((p) => (p.items || []).some((it) => sameCompound(it.compound, compound)));
  const out: string[] = [];
  if (inStack) {
    for (let i = 0; i < HORIZON_DAYS && out.length < count; i++) {
      const day = addDays(today, i);
      if (i === 0 && loggedToday) continue;
      const [y, m, d] = day.split('-').map(Number);
      const due = getScheduledOn(protocols, new Date(y, m - 1, d), doses).some((s) => sameCompound(s.compound, compound));
      if (due) out.push(day);
    }
    if (out.length) return out;
  }
  // No stack: every N days from the last logged dose (or today).
  const gap = Math.max(1, Math.round(fallbackEveryDays || 1));
  const last = doses
    .filter((d) => sameCompound(d.peptide, compound))
    .map((d) => d.date)
    .sort()
    .pop();
  let day = last ? addDays(last, gap) : today;
  if (day < today) day = today;
  if (loggedToday && day === today) day = addDays(today, gap);
  for (let i = 0; i < count; i++) out.push(addDays(day, i * gap));
  return out;
}

export type Runway = {
  /** Doses left across every vial of the compound. */
  left: number;
  /** The first dose day nothing is left for (YYYY-MM-DD), or null past the horizon. */
  out: string | null;
  /** Days from today until `out`. */
  days: number | null;
  status: 'ok' | 'amber' | 'red';
};

export function runway(
  vials: Vial[],
  compound: string,
  protocols: Protocol[],
  doses: Dose[],
  today = localDateStr(),
): Runway {
  const n = dosesLeft(vials, compound);
  const every = drawOrder(vials, compound)[0]?.everyDays ?? 1;
  const days = upcomingDoseDays(compound, protocols, doses, every, n + 1, today);
  const out = days[n] ?? null;
  const diff = out ? Math.round((parseDay(out) - parseDay(today)) / 86_400_000) : null;
  const status = n === 0 ? 'red' : diff !== null && diff <= RESTOCK_DAYS ? 'amber' : 'ok';
  return { left: n, out, days: diff, status };
}

function parseDay(day: string) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}

/** Compounds on the shelf (active vials), in the order they were first added. */
export function shelfCompounds(vials: Vial[]): string[] {
  const out: string[] = [];
  [...vials]
    .filter((v) => !v.emptied)
    .sort((a, b) => a.createdAt - b.createdAt)
    .forEach((v) => {
      if (!out.some((c) => sameCompound(c, v.compound))) out.push(v.compound);
    });
  return out;
}

/** Dose math shared by the calculator and saved vials. Units: mcg | mg | g | IU. */
const FACTOR: Record<string, number> = { mcg: 1, mg: 1000, g: 1_000_000, IU: 1 };
export const toBase = (n: number, unit: string) => n * (FACTOR[unit] ?? 1);

/** How many whole doses fit; the epsilon stops 0.7 / 0.1 = 6.999… reading as 6. */
export const wholeDoses = (total: number, each: number) => (each > 0 ? Math.floor(total / each + 1e-9) : 0);

export function newVialId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** "How often" choices for a compound in no stack. */
export const EVERY_OPTIONS: { v: number; l: string }[] = [
  { v: 1, l: 'Daily' },
  { v: 2, l: 'Every other day' },
  { v: 3, l: '2× a week' },
  { v: 7, l: 'Weekly' },
];

type LibLike = { name: string; cat?: string; route?: string };
const findLib = (name: string, custom: LibLike[]) => [...(LIBRARY as LibLike[]), ...custom].find((c) => sameCompound(c.name, name));
const OIL = /testosterone|sustanon|nandrolone|\bdeca\b|trenbolone|\btren\b|masteron|drostanolone|primobolan|boldenone|equipoise/i;

/** How it goes in, from the compound library (custom compounds included). Unknown names: IM if it reads as an oil, else SubQ. */
export function routeOf(name: string, custom: LibLike[] = []): string {
  return findLib(name, custom)?.route || (OIL.test(name) ? 'IM' : 'SubQ');
}

/**
 * Where a vial lives. Oil-based steroids (testosterone and the like) stay at room temperature,
 * 20-25 °C: the labels say so, and the cold thickens the oil and can crystallise it (Alex 1.0.5).
 * Peptides, mixed or premixed, go in the fridge at 2-8 °C.
 */
export function storageOf(v: Pick<Vial, 'compound' | 'form'>, custom: LibLike[] = []): 'fridge' | 'room' {
  if (v.form !== 'liquid') return 'fridge';
  const c = findLib(v.compound, custom);
  return c?.cat === 'steroid' || (!c && OIL.test(v.compound)) ? 'room' : 'fridge';
}
