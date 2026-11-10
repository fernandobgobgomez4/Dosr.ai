// Shared parse/clamp helpers for the height/weight number boxes (onboarding
// and the "About You" demographics sheet). The box holds the RAW STRING
// being typed while focused; parsing and clamping happen only on blur.
// Clamping mid-keystroke is what made these fields impossible to edit —
// "82." or "" are invalid numbers, so a per-keystroke parse rewrites them
// and the value appears to snap back to its default.

// Bounds per unit. Wide enough for real users at both ends — a 4'0" adult,
// a 250 lb bodybuilder — without accepting a typo (a stray extra digit) as
// a body stat. Only ever applied on blur/submit.
export const FIELD_LIMITS = {
  ft: { min: 4, max: 7 },
  in: { min: 0, max: 11 },
  cm: { min: 120, max: 250 },
  lb: { min: 60, max: 500 },
  kg: { min: 30, max: 225 },
} as const;

export type FieldUnit = keyof typeof FIELD_LIMITS;

// A typed number, with a comma accepted as the decimal point (11-10 audit): much of the world's
// decimal keypad types "2,5", and parseFloat("2,5") is 2, which silently dropped the decimal part
// (a 2.5 mg vial read as 2 mg in the calculator). Same result as parseFloat for anything without
// a comma; NaN for empty, like parseFloat.
export const parseNum = (v: string | number | null | undefined): number =>
  typeof v === 'number' ? v : parseFloat(String(v ?? '').trim().replace(',', '.'));

/** Turn a typed comma into the decimal point, for boxes whose text is saved as typed. */
export const commaToDot = (t: string) => t.replace(/,/g, '.');

// Digits only — for the integer fields (ft, in, lb).
export const digitsOnly = (t: string) => t.replace(/[^0-9]/g, '');

// Digits plus a single decimal separator — for cm/kg. The app ships to 177
// countries and much of the world types "82,5", so both '.' and ',' are
// accepted while typing; readField normalizes to a period on parse. Only
// the first separator typed is kept — later '.'/',' keystrokes are dropped
// rather than rewriting what's already there.
export const decimalInput = (t: string) => {
  const cleaned = t.replace(/[^0-9.,]/g, '');
  const sepIdx = cleaned.search(/[.,]/);
  if (sepIdx === -1) return cleaned;
  return cleaned.slice(0, sepIdx + 1) + cleaned.slice(sepIdx + 1).replace(/[.,]/g, '');
};

// Parse + clamp. null means "not filled in yet" so callers can tell an
// empty box from a real number — the distinction the old `parseInt(t) || 5`
// erased.
export const readField = (raw: string, unit: FieldUnit): number | null => {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  const n = parseFloat(trimmed.replace(',', '.'));
  if (Number.isNaN(n)) return null;
  const { min, max } = FIELD_LIMITS[unit];
  return Math.min(max, Math.max(min, n));
};

// Blur commit: normalize what's there (clamp into range), but leave an
// empty box empty — snapping a blank field back to a default on blur is the
// same silent overwrite, just later.
export const commitField =
  (raw: string, unit: FieldUnit, set: (v: string) => void) => () => {
    const n = readField(raw, unit);
    set(n === null ? '' : String(n));
  };
