// The calculator's syringe, moved out of app/more/calc.tsx so other screens
// draw the same one (the Pro welcome's Entry #1 card, the accent preview).
// Nothing here changed in the move: specs, geometry, colours and the body
// are the calculator's, and calc.tsx imports them back from here.
//
// SyringeBody draws in the syringe's own coordinates (x 3…354, y 24…92 on a
// 360-wide design). The calculator wraps it with a lens; SyringeStrip below
// is the plain strip the welcome uses.
import React from 'react';
import { View } from 'react-native';
import Svg, { G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { fonts, livePalette } from '../lib/theme';
import { usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { parseNum } from '../lib/numericField';

// `step` is the smallest mark; `mid` and `label` count steps between the longer
// and the numbered marks.
export type SyringeSpec = {
  id: string;
  name: string;
  detail: string;
  perMl: number | null; // units per mL; null = a plain mL-scale syringe
  cap: number; // full scale, in units (or mL)
  step: number;
  mid?: number;
  label: number;
  dif?: boolean;
};

export const SYRINGES: SyringeSpec[] = [
  { id: 'u100', name: 'U-100 · 1 mL', detail: '100 units', perMl: 100, cap: 100, step: 2, label: 5 },
  { id: 'u50', name: 'U-100 · 0.5 mL', detail: '50 units', perMl: 100, cap: 50, step: 1, mid: 5, label: 10 },
  { id: 'u30', name: 'U-100 · 0.3 mL', detail: '30 units', perMl: 100, cap: 30, step: 1, mid: 5, label: 5 },
  { id: 'u40', name: 'U-40 · 1 mL', detail: '40 units', perMl: 40, cap: 40, step: 1, mid: 5, label: 10, dif: true },
  { id: '1ml', name: '1 mL', detail: '0.01 mL marks', perMl: null, cap: 1, step: 0.01, mid: 5, label: 10 },
  { id: '3ml', name: '3 mL', detail: '0.1 mL marks', perMl: null, cap: 3, step: 0.1, label: 5 },
  { id: '5ml', name: '5 mL', detail: '0.2 mL marks', perMl: null, cap: 5, step: 0.2, label: 5 },
];

// What the barrel reads for a draw of `ml`: units on an insulin syringe, mL otherwise.
export const readingOf = (s: SyringeSpec, ml: number) => (s.perMl ? ml * s.perMl : ml);

// How a reading prints: units to 0.1 (whole when it's within 0.05 of a mark), mL to 0.01.
export function fmtReading(s: SyringeSpec, v: number) {
  if (!s.perMl) return v.toFixed(2);
  const whole = Math.round(v);
  return Math.abs(v - whole) < 0.05 ? String(whole) : v.toFixed(1);
}

/**
 * A saved vial's per-dose draw, read on the syringe it was worked out on (audit C8 #5): units
 * with the syringe's scale on an insulin syringe ("10 units · U-40"), mL on a mL syringe. A vial
 * saved before the syringe was stored has no syringeId: it reads in mL, never a guessed U-100
 * unit count (on a U-40, "25 units" of a 0.25 mL draw is 2.5x the dose).
 */
export function vialDrawText(ml: number, syringeId?: string): string {
  const s = syringeId ? SYRINGES.find((x) => x.id === syringeId) : undefined;
  if (!s) return `${+ml.toFixed(3)} mL`;
  if (!s.perMl) return `${fmtReading(s, readingOf(s, ml))} mL`;
  return `${fmtReading(s, readingOf(s, ml))} units · ${s.perMl === 40 ? 'U-40' : 'U-100'}`;
}

// 0.5 mL syringes one unit is about 6 px on a phone. Cap colour follows the
// real code: orange for U-100 insulin syringes, red for U-40.
export const SY = { L: 66, R: 292, top: 40, bot: 76 }; // scale ends and barrel edges
export const SY_MID = (SY.top + SY.bot) / 2;
export const INK = '#000';
export const OUTLINE = 2.2;

export function capColor(s: SyringeSpec) {
  if (!s.perMl) return livePalette().muted;
  return s.perMl === 40 ? '#dc2626' : livePalette().amber;
}

// Finger-grip wings at the back of the barrel.
export const wingsPath = (() => {
  const x = SY.R + 7;
  const t = SY.top - 16;
  const b = SY.bot + 16;
  return `M${x} ${t + 6} Q${x} ${t} ${x + 5} ${t} H${x + 8} V${b} H${x + 5} Q${x} ${b} ${x} ${b - 6} Z`;
})();

// Everything in the syringe's own coordinates. The calculator draws it twice:
// once full size, once magnified inside the lens.
export function SyringeBody({ spec, frac, over, fill }: { spec: SyringeSpec; frac: number; over: boolean; fill: string }) {
  const steps = Math.round(spec.cap / spec.step);
  const fx = SY.L + frac * (SY.R - SY.L);
  const rod = 316 + frac * 30;
  const cap = capColor(spec);
  const h = SY.bot - SY.top;
  return (
    <G>
      {/* Solid shadow, offset down-right */}
      <G transform="translate(3 3)">
        <Rect x={61} y={SY.top} width={SY.R - 53} height={h} rx={7} fill={INK} />
        <Rect x={50} y={SY_MID - 10} width={11} height={20} rx={3} fill={INK} />
        <Path d={wingsPath} fill={INK} />
        <Rect x={rod} y={SY.top - 4} width={7} height={h + 8} rx={3.5} fill={INK} />
      </G>
      {/* Needle, hub, cap-colour collar */}
      <Path d={`M3 ${SY_MID + 1} L9 ${SY_MID - 1} H44 V${SY_MID + 1} Z`} fill="#d4d4d8" stroke={INK} strokeWidth={1} />
      <Rect x={42} y={SY_MID - 4.5} width={9} height={9} rx={1.5} fill="#71717a" stroke={INK} strokeWidth={OUTLINE} />
      <Rect x={50} y={SY_MID - 10} width={11} height={20} rx={3} fill={cap} stroke={INK} strokeWidth={OUTLINE} />
      {/* Barrel and liquid */}
      <Rect x={61} y={SY.top} width={SY.R - 53} height={h} rx={7} fill={livePalette().borderHi} stroke={INK} strokeWidth={OUTLINE} />
      {frac > 0 && <Rect x={SY.L - 1} y={SY.top + 3} width={fx - SY.L + 1} height={h - 6} rx={3} fill={over ? livePalette().red : fill} />}
      {/* Plunger rod and thumb press */}
      <Rect x={fx + 15} y={SY_MID - 5} width={rod - fx - 15} height={10} fill={livePalette().muted} stroke={INK} strokeWidth={OUTLINE} />
      <Line x1={fx + 15} y1={SY_MID} x2={rod} y2={SY_MID} stroke="#3f3f46" strokeWidth={1.4} />
      <Rect x={rod} y={SY.top - 4} width={7} height={h + 8} rx={3.5} fill="#a1a1aa" stroke={INK} strokeWidth={OUTLINE} />
      {/* Ribbed rubber stopper; its white front edge is the reading line */}
      <Rect x={fx} y={SY.top + 2} width={15} height={h - 4} rx={3} fill="#18181b" stroke={INK} strokeWidth={OUTLINE} />
      <Line x1={fx + 5} y1={SY.top + 3.5} x2={fx + 5} y2={SY.bot - 3.5} stroke="#3f3f46" strokeWidth={1.3} />
      <Line x1={fx + 10} y1={SY.top + 3.5} x2={fx + 10} y2={SY.bot - 3.5} stroke="#3f3f46" strokeWidth={1.3} />
      <Line x1={fx} y1={SY.top + 2} x2={fx} y2={SY.bot - 2} stroke="#ffffff" strokeWidth={2.4} />
      <Path d={wingsPath} fill="#a1a1aa" stroke={INK} strokeWidth={OUTLINE} />
      {/* Printed scale, last: it's on the outside of the barrel */}
      {Array.from({ length: steps + 1 }, (_, i) => { // index key: static list (ticks)
        const x = SY.L + (i / steps) * (SY.R - SY.L);
        const big = i % spec.label === 0;
        const mid = !big && spec.mid !== undefined && i % spec.mid === 0;
        const v = i * spec.step;
        return (
          <G key={i}>
            <Line x1={x} y1={SY.top + 1} x2={x} y2={SY.top + (big ? 14 : mid ? 10 : 6.5)} stroke="#fafafa" strokeWidth={big ? 1.6 : 1} />
            {/* A number under the stopper's edge would be cut in half; the readout shows it. */}
            {big && Math.abs(x - fx) > 8 && (
              <SvgText x={x} y={SY.top + 25} fontSize={9} /* own geometry: viewBox scale numbers */ fill="#fafafa" fontFamily={fonts.mono} textAnchor="middle">
                {spec.perMl ? String(Math.round(v)) : String(parseNum(v.toFixed(2)))}
              </SvgText>
            )}
          </G>
        );
      })}
    </G>
  );
}

// The syringe as a plain strip, full width, drawn to `frac` of the scale.
// Memoised: ~80 SVG nodes that only need redrawing when the draw or colour changes.
export const SyringeStrip = React.memo(function SyringeStrip({ spec, frac, fill }: { spec: SyringeSpec; frac: number; fill: string }) {
  return (
    <View style={{ width: '100%', aspectRatio: 360 / 74 }}>
      <Svg viewBox="0 22 360 74" width="100%" height="100%">
        <SyringeBody spec={spec} frac={Math.max(0, Math.min(1, frac))} over={false} fill={fill} />
      </Svg>
    </View>
  );
});

// The user's own last draw, from what the calculator remembers (the same
// per-account keys calc.tsx writes): the syringe they picked and how far
// their dose fills it. Nothing is invented: with no calculator history the
// syringe is shown drawn to nothing.
type ReconLast = { vialSize: string; vialUnit: string; bac: string; dose: string; doseUnit: string };
export function useLastDraw(): { spec: SyringeSpec; frac: number; known: boolean } {
  const { userId } = useLocalUserId();
  const [r] = usePersistentState<ReconLast | null>(scopedKey('reconLast', userId), null);
  const [syrId] = usePersistentState<string>(scopedKey('reconSyringe', userId), 'u100');
  const spec = SYRINGES.find((s) => s.id === syrId) ?? SYRINGES[0];
  if (!r) return { spec, frac: 0, known: false };
  const vialMcg = parseNum(r.vialSize) * (r.vialUnit === 'mg' ? 1000 : 1);
  const doseMcg = parseNum(r.dose) * (r.doseUnit === 'mg' ? 1000 : 1);
  const bacMl = parseNum(r.bac);
  const valid = vialMcg > 0 && doseMcg > 0 && bacMl > 0;
  if (!valid) return { spec, frac: 0, known: false };
  const mlDraw = doseMcg / (vialMcg / bacMl);
  const frac = readingOf(spec, mlDraw) / spec.cap;
  return { spec, frac: Math.max(0, Math.min(1, frac)), known: frac > 0 && frac <= 1 };
}
