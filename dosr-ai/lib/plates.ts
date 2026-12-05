// Plate maths for the Log a lift loaders — which plates exist, what bars weigh,
// how much fits on a sleeve, and how to split a total back into plates. Pure
// data + functions, no React, safe to import anywhere.
//
// Everything here works in the user's DISPLAY unit (lb plates for imperial,
// kg plates for metric). Sessions are still stored in kg; the loaders convert
// on save exactly as the typed entry always has.

export type PlateUnit = 'lb' | 'kg';

export type PlateSpec = {
  weight: number;
  // Thickness on the drawn sleeve and half-height of the drawn plate, in the
  // loader's SVG units. Heavier plates are both taller and thicker: size, not
  // colour, tells them apart (design decision 2026-09-24).
  thickness: number;
  halfHeight: number;
};

// Heaviest first — the order they go on the bar and the order the greedy split
// tries them in.
export const PLATES: Record<PlateUnit, PlateSpec[]> = {
  lb: [
    { weight: 45, thickness: 15, halfHeight: 56 },
    { weight: 35, thickness: 13, halfHeight: 50 },
    { weight: 25, thickness: 11.5, halfHeight: 43 },
    { weight: 10, thickness: 9.5, halfHeight: 33 },
    { weight: 5, thickness: 7.5, halfHeight: 26 },
    { weight: 2.5, thickness: 6, halfHeight: 20 },
  ],
  kg: [
    { weight: 25, thickness: 15, halfHeight: 57 },
    { weight: 20, thickness: 13.5, halfHeight: 53 },
    { weight: 15, thickness: 12, halfHeight: 48 },
    { weight: 10, thickness: 10.5, halfHeight: 42 },
    { weight: 5, thickness: 8.5, halfHeight: 33 },
    { weight: 2.5, thickness: 6.5, halfHeight: 25 },
    { weight: 1.25, thickness: 5, halfHeight: 20 },
  ],
};

// Standard bar first, then the lighter bars gyms stock (they vary by gym,
// 2026-09-28). The loader adds "Custom" after these for anything else.
export const BARS: Record<PlateUnit, number[]> = {
  lb: [45, 35, 25, 15],
  kg: [20, 15, 10, 7],
};

// EZ-bar lifts use the short curl bar instead (2026-09-25): 15 or 10 lb.
export const EZ_BARS: Record<PlateUnit, number[]> = {
  lb: [15, 10],
  kg: [7, 5],
};
export const EZ_BAR_LIFTS = new Set(['ezcurl', 'skullcr', 'bbpreacher']);

// The bars the loader offers for a lift, default first. A Smith machine adds
// "No bar" for people who log the plates alone. Custom is not in this list.
export const barsFor = (exerciseId: string, unit: PlateUnit): number[] =>
  EZ_BAR_LIFTS.has(exerciseId) ? EZ_BARS[unit] : exerciseId.startsWith('smith') ? [...BARS[unit], 0] : BARS[unit];

// Room on one sleeve (barbell) or one horn (plate-loaded machine), in the same
// SVG units as PlateSpec.thickness. 1 unit of gap sits between plates.
export const SLEEVE_ROOM = 97;
export const HORN_ROOM = 150;
const PLATE_GAP = 1;

export const plateUnit = (unitSystem: string): PlateUnit => (unitSystem === 'imperial' ? 'lb' : 'kg');

/**
 * A lift weight in display units, rounded for the screen: to 0.1, except a kg weight on the 0.25 kg
 * grid keeps it. The 1.25 kg stack add-on makes 8.75 kg; rounded to 8.8 the pin stack can't rebuild
 * it and Gym Mode drops to the typed panel (12-05). Every other weight rounds as before.
 */
export const roundWeight = (v: number, unit: string): number => {
  if (unit === 'kg') {
    const q = Math.round(v * 4) / 4;
    if (Math.abs(v - q) < 1e-6) return q;
  }
  return Math.round(v * 10) / 10;
};

export const plateSpec = (unit: PlateUnit, weight: number): PlateSpec | undefined =>
  PLATES[unit].find((p) => p.weight === weight);

/** Sleeve space a list of plates takes up (plates the unit doesn't have count as 0). */
export function plateRoomUsed(unit: PlateUnit, plates: number[]): number {
  return plates.reduce((sum, w) => sum + (plateSpec(unit, w)?.thickness ?? 0) + PLATE_GAP, 0);
}

/** True when one more `weight` plate would still fit in `room`. */
export function plateFits(unit: PlateUnit, plates: number[], weight: number, room: number): boolean {
  return plateRoomUsed(unit, [...plates, weight]) <= room;
}

/**
 * Splits the load for ONE side into plates, heaviest first. Used for "Load
 * last", "Go ↑" and reopening a saved session. `perSide` is in the display
 * unit. Whatever can't be made from the unit's plates is returned as
 * `remainder` (e.g. a typed 211 lb) so the caller can say so rather than
 * silently rounding.
 */
export function splitPerSide(unit: PlateUnit, perSide: number): { plates: number[]; remainder: number } {
  const plates: number[] = [];
  // Work in hundredths so 1.25 and 2.5 never drift through float error.
  let left = Math.round(Math.max(0, perSide) * 100);
  for (const { weight } of PLATES[unit]) {
    const w = Math.round(weight * 100);
    while (left >= w) {
      plates.push(weight);
      left -= w;
    }
  }
  return { plates, remainder: left / 100 };
}

// The heaviest bar the Custom field accepts (trap bars run 55-75 lb).
export const MAX_CUSTOM_BAR: Record<PlateUnit, number> = { lb: 150, kg: 70 };

/** Barbell total → plates per side, given the bar. */
export function splitBarbell(unit: PlateUnit, total: number, bar: number) {
  return splitPerSide(unit, (total - bar) / 2);
}

/** Total on a barbell: the bar plus both sides. */
export const barbellTotal = (bar: number, perSide: number[]): number =>
  bar + perSide.reduce((sum, w) => sum + w, 0) * 2;
