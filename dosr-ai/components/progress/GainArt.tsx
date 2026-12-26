// One reading of one part, as its drawing. The shelves and the then-and-now cards draw through this, so the
// same number always looks the same.
import React from 'react';
import { ArtBottle, ArtLift, ArtPlate, ArtVial } from '../parts/PartArt';
import type { PlateUnit } from '../../lib/plates';
import type { Gain, LiftGain, Read } from '../../lib/progress/gains';
import type { HistoryPart } from '../../lib/history';

/** Width over height of each part's drawing. */
export const ART_RATIO: Record<HistoryPart, number> = { dose: 184 / 338, lift: 212 / 246, food: 1, water: 162 / 376 };
/** No reading = the drawing empty; a lift shows its own kit, or a bar with one plate a side. */
export function GainArt({ p, w, gain, r, unit }: { p: HistoryPart; w: number; gain: Gain | null; r: Read | null; unit: PlateUnit }) {
  const f = r?.f ?? 0;
  if (p === 'dose') return <ArtVial w={w} f={f} />;
  if (p === 'water') return <ArtBottle w={w} f={f} />;
  if (p === 'food') return <ArtPlate w={w} f={f} />;
  const l = gain as LiftGain | null;
  const read = r ?? l?.then;
  return <ArtLift w={w} art={l?.art ?? { kind: 'bar' }} v={read?.v ?? 0} plates={read?.plates ?? [unit === 'lb' ? 45 : 20]} max={l?.max ?? 0} unit={unit} />;
}
