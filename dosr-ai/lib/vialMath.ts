// Vial math: one sum for every place that draws a syringe (the calculator's Powder, Liquid and Blend, and
// the Dose card). Pure arithmetic on what the user typed: it never fills in or suggests a dose.
// Checked against his exact-fraction design kit (12-26) in lib/vialMath.check.ts.
import { fmtReading, markOf, readingOf, type SyringeSpec } from './syringes';
import { parseNum } from './numericField';
import { toBase, wholeDoses } from './vials';

export type MassUnit = 'mcg' | 'mg' | 'g' | 'IU';
export type VialInputs = {
  form: 'powder' | 'liquid';
  /** Powder: everything in the vial. Liquid: what the label says is in 1 mL. */
  amount: string;
  amountUnit: string;
  /** Powder: mL of water added. Liquid: mL in the vial (optional). */
  volume: string;
  dose: string;
  doseUnit: string;
};
export type Field = 'amount' | 'volume' | 'dose';

/** IU measures activity, not weight: it never converts to mg. */
export const unitsMatch = (a: string, b: string) => (a === 'IU') === (b === 'IU');
/** The unit a dose moves to when the vial's unit changes sides. */
export const doseUnitFor = (amountUnit: string, doseUnit: string) => (unitsMatch(amountUnit, doseUnit) ? doseUnit : amountUnit === 'IU' ? 'IU' : 'mcg');

export type VialAnswer = {
  /** ok = lands on a mark. between = a real draw, but between two marks. The rest have no draw to show. */
  code: 'ok' | 'between' | 'missing' | 'units' | 'empty' | 'over' | 'tiny';
  /** The next box to fill, when code is missing. */
  next?: Field;
  /** mL to draw; 0 until it can be worked out. */
  ml: number;
  /** What the syringe reads at that draw, and how full the barrel is (0-1). */
  reading: number;
  frac: number;
  /** The marks either side, when it falls between two. */
  lo?: string;
  hi?: string;
  /** Per mL, in the vial's own unit. 0 until known. */
  perMl: number;
  doses: number;
};

export function solveVial(q: VialInputs, s: SyringeSpec): VialAnswer {
  const amount = parseNum(q.amount);
  const volume = parseNum(q.volume);
  const dose = parseNum(q.dose);
  const powder = q.form === 'powder';
  const perMl = powder ? (amount > 0 && volume > 0 ? amount / volume : 0) : amount > 0 ? amount : 0;
  const none = { ml: 0, reading: 0, frac: 0, perMl, doses: 0 };
  if (!(amount > 0)) return { ...none, code: 'missing', next: 'amount' };
  if (powder && !(volume > 0)) return { ...none, code: 'missing', next: 'volume' };
  if (!(dose > 0)) return { ...none, code: 'missing', next: 'dose' };
  if (!unitsMatch(q.amountUnit, q.doseUnit)) return { ...none, code: 'units' };

  const each = toBase(dose, q.doseUnit);
  const ml = each / toBase(perMl, q.amountUnit);
  const doses = powder ? wholeDoses(toBase(amount, q.amountUnit), each) : volume > 0 ? wholeDoses(volume, ml) : 0;
  const reading = readingOf(s, ml);
  const base = { ml, reading, frac: Math.min(1, reading / s.cap), perMl, doses };
  if ((powder || volume > 0) && doses < 1) return { ...base, code: 'empty' };
  if (reading > s.cap + 1e-9) return { ...base, code: 'over' };
  if (reading < s.step / 2 - 1e-9) return { ...base, code: 'tiny' };
  const m = markOf(s, reading);
  return m.on ? { ...base, code: 'ok' } : { ...base, code: 'between', lo: m.lo, hi: m.hi };
}

/** A number without float noise or trailing zeros. */
export const plain = (n: number, places = 3) => String(+n.toFixed(places));

/** Water amounts that make this dose land on a round mark (Vialmate's "water to add"), up to 3 mL. */
export function waterChoices(q: VialInputs, s: SyringeSpec): { mark: string; water: string }[] {
  const amount = parseNum(q.amount);
  const dose = parseNum(q.dose);
  if (q.form !== 'powder' || !(amount > 0) || !(dose > 0) || !unitsMatch(q.amountUnit, q.doseUnit)) return [];
  const doses = toBase(amount, q.amountUnit) / toBase(dose, q.doseUnit);
  if (doses < 1) return [];
  // Every choice sits on a line this syringe really has (5 units isn't one on 2-unit marks).
  const all: { t: number; w: number; rank: number }[] = [];
  for (let i = 1; i * s.step <= s.cap + 1e-9; i++) {
    const t = +(i * s.step).toFixed(3);
    const w = (t / (s.perMl ?? 1)) * doses;
    if (w < 0.5 - 1e-9 || w > 3 + 1e-9) continue;
    const near = (step: number) => Math.abs(w / step - Math.round(w / step)) < 1e-6;
    // Only water anyone can measure: half mLs first, then tenths; a numbered or longer line before a small one.
    const plainLine = i % 5 === 0 ? 0 : 1;
    if (near(0.5)) all.push({ t, w, rank: plainLine });
    else if (near(0.1)) all.push({ t, w, rank: 2 + plainLine });
  }
  return all
    .sort((a, b) => a.rank - b.rank || Math.abs(a.w - 2) - Math.abs(b.w - 2))
    .slice(0, 4)
    .sort((a, b) => a.w - b.w)
    .map((x) => ({ mark: s.perMl ? `${plain(x.t)} units` : `${plain(x.t)} mL`, water: plain(x.w, 1) }));
}

/** The working, one line per step, so anyone can check it by hand. */
export function vialSteps(q: VialInputs, s: SyringeSpec): string[] {
  const a = solveVial(q, s);
  if (!(a.ml > 0)) return [];
  const u = q.amountUnit;
  const out: string[] = [];
  if (q.form === 'powder') out.push(`${plain(parseNum(q.amount))} ${u} ÷ ${plain(parseNum(q.volume))} mL = ${plain(a.perMl)} ${u} per mL`);
  const dose = toBase(parseNum(q.dose), q.doseUnit) / toBase(1, u);
  if (u !== q.doseUnit) out.push(`${plain(parseNum(q.dose), 6)} ${q.doseUnit} = ${plain(dose, 6)} ${u}`);
  out.push(`${plain(dose, 6)} ${u} ÷ ${plain(a.perMl)} ${u} per mL = ${plain(a.ml, 4)} mL`);
  if (s.perMl) out.push(`${plain(a.ml, 4)} mL × ${s.perMl} units per mL = ${fmtReading(s, a.reading)} units`);
  return out;
}

export type BlendPart = { n: string; mg: string };
/** What one draw carries of each compound in a blend, in mg, worked out from the first one's dose. */
export function blendDraw(parts: BlendPart[], water: number, ml: number): { n: string; mg: number }[] {
  return parts.filter((p) => parseNum(p.mg) > 0).map((p) => ({ n: p.n, mg: water > 0 ? (parseNum(p.mg) / water) * ml : 0 }));
}
export const mgText = (mg: number) => (mg >= 1 ? `${plain(mg, 2)} mg` : `${plain(mg * 1000, 0)} mcg`);
