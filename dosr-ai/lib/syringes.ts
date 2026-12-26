// The seven syringes the app knows and how each one reads. Pure (no React), so the maths and its check share it.
// Insulin syringes are named by concentration (U-100 = 100 units per mL) and sized by capacity: a 0.3 mL
// U-100 holds 30 units. There is no U-50 or U-30.
// `step` is the smallest mark; `mid` and `label` count steps between the longer and the numbered marks.
export type SyringeSpec = {
  id: string;
  name: string;
  detail: string;
  perMl: number | null; // units per mL; null = a plain mL-scale syringe
  cap: number; // full scale, in units (or mL)
  step: number;
  /** The same syringe is also sold with these marks (his kit, 12-26): the user says which one they hold. */
  alt: number;
  mid?: number;
  label: number;
  dif?: boolean;
};

export const SYRINGES: SyringeSpec[] = [
  { id: 'u100', name: 'U-100 · 1 mL', detail: '100 units', perMl: 100, cap: 100, step: 2, alt: 1, label: 5 },
  { id: 'u50', name: 'U-100 · 0.5 mL', detail: '50 units', perMl: 100, cap: 50, step: 1, alt: 0.5, mid: 5, label: 10 },
  { id: 'u30', name: 'U-100 · 0.3 mL', detail: '30 units', perMl: 100, cap: 30, step: 1, alt: 0.5, mid: 5, label: 5 },
  { id: 'u40', name: 'U-40 · 1 mL', detail: '40 units', perMl: 40, cap: 40, step: 1, alt: 2, mid: 5, label: 10, dif: true },
  { id: '1ml', name: '1 mL', detail: '0.01 mL marks', perMl: null, cap: 1, step: 0.01, alt: 0.02, mid: 5, label: 10 },
  { id: '3ml', name: '3 mL', detail: '0.1 mL marks', perMl: null, cap: 3, step: 0.1, alt: 0.2, label: 5 },
  { id: '5ml', name: '5 mL', detail: '0.2 mL marks', perMl: null, cap: 5, step: 0.2, alt: 0.1, label: 5 },
];
export const syringeOf = (id: string | undefined) => SYRINGES.find((s) => s.id === id) ?? SYRINGES[0];
/** The syringe with the marks the user picked (its usual ones unless they said otherwise). */
export const withMarks = (s: SyringeSpec, step: number | undefined): SyringeSpec => (step === s.alt ? { ...s, step: s.alt, alt: s.step } : s);
/** "2-unit", "0.1 mL": what one small line on it is worth. */
export const markName = (s: SyringeSpec, step = s.step) => (s.perMl ? `${step}-unit` : `${step} mL`);

// What the barrel reads for a draw of `ml`: units on an insulin syringe, mL otherwise.
export const readingOf = (s: SyringeSpec, ml: number) => (s.perMl ? ml * s.perMl : ml);

// How a reading prints: units to 0.1 (whole when it's within 0.05 of a mark), mL to 0.01, or
// 0.001 when it isn't a whole hundredth (0.025 read as "0.03", the next mark up).
export function fmtReading(s: SyringeSpec, v: number) {
  if (!s.perMl) return Math.abs(v - +v.toFixed(2)) < 0.0005 ? v.toFixed(2) : v.toFixed(3);
  const whole = Math.round(v);
  return Math.abs(v - whole) < 0.05 ? String(whole) : v.toFixed(1);
}

/** Whether a reading lands on a printed mark (as near as the reading itself is shown), else the two it's between. */
export function markOf(s: SyringeSpec, v: number): { on: true } | { on: false; lo: string; hi: string } {
  const k = v / s.step;
  if (Math.abs(v - Math.round(k) * s.step) < (s.perMl ? 0.05 : 0.0005)) return { on: true };
  const at = (n: number) => String(+(n * s.step).toFixed(2));
  return { on: false, lo: at(Math.floor(k)), hi: at(Math.ceil(k)) };
}
