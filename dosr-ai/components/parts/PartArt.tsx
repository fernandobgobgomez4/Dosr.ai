// The four parts' own drawings, cut from the Learn deck art (assets/learn/deck-*.png) into layers, so the
// drawing itself carries the value: the liquid's level, the plates on the bar, how much of the plate is
// covered. Every value drawn comes from the caller. Progress and History share them.
// They always stand on a dark ground (`artGround`), on Light and Paper too: the art's lines are cream.
import React, { memo, useId } from 'react';
import { Image, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Image as SvgImage, Path, Polygon, Rect } from 'react-native-svg';
import { DARK_PALETTE, mixColor, PART_ART, type PartKey } from '../../lib/theme';
import { PLATES, plateSpec, type PlateUnit } from '../../lib/plates';
import { MachineDrawing } from '../lifts/MachineDrawing';
import { PartScope } from '../../lib/ThemeContext';
import type { LiftArt } from '../../lib/progress/gains';

const VIAL = require('../../assets/parts/vial.png');
const BOTTLE = require('../../assets/parts/bottle.png');
const FOOD = require('../../assets/parts/food.png');
const RACK_FAR = require('../../assets/parts/rack-far.png');
const RACK_NEAR = require('../../assets/parts/rack-near.png');

const { ink: INK, cream: CREAM, rice: RICE } = PART_ART;
/** The dark card under a part's drawing, `k` of its colour mixed in. */
export const artGround = (p: PartKey, k = 0.17) => mixColor(DARK_PALETTE.card, PART_ART[p], k);

const c01 = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);
const useClip = () => `pa${useId().replace(/[^a-z0-9]/gi, '')}`;

/** The vial from the A deck; `f` = how full. */
export const ArtVial = memo(function ArtVial({ w, f, ink = artGround('dose', 0.1) }: { w: number; f: number; ink?: string }) {
  const id = useClip(); const h = (w * 338) / 184; const v = c01(f); const y = 281 - v * 168; const col = PART_ART.dose;
  return (
    <View style={{ width: w, height: h }}>
      <Svg width={w} height={h} viewBox="0 0 184 338" style={{ position: 'absolute' }}>
        <Defs><ClipPath id={id}><Path d="M14 130C14 112 20 103 38 97H147C166 103 171.6 112 171.6 130V255C171.6 277 160 284 140 286Q93 291 46 286C26 284 14 277 14 255Z" /></ClipPath></Defs>
        {v > 0 && (
          <G clipPath={`url(#${id})`}>
            <Rect x={0} y={y} width={184} height={338} fill={col} />
            <Ellipse cx={92.8} cy={y} rx={79} ry={7} fill={col} />
            <Path d={`M13.8 ${y}A79 7 0 0 0 171.8 ${y}`} fill="none" stroke={ink} strokeWidth={2.2} />
          </G>
        )}
      </Svg>
      <Image source={VIAL} style={{ width: w, height: h }} resizeMode="stretch" />
    </View>
  );
});

/** The bottle from the J deck; the drawing is 210 wide with its strap, 162 without. */
export const ArtBottle = memo(function ArtBottle({ w, f }: { w: number; f: number }) {
  const id = useClip(); const s = w / 162; const v = c01(f); const y = 335 - v * 219;
  return (
    <View style={{ width: w, height: 376 * s }}>
      <Svg width={210 * s} height={376 * s} viewBox="0 0 210 376" style={{ position: 'absolute' }}>
        <Defs><ClipPath id={id}><Path d="M11.7 128C11.7 112 18 104 34 100H132C148 104 154 112 154 128V312C154 328 146 334 130 335H36C20 334 11.7 328 11.7 312Z" /></ClipPath></Defs>
        {v > 0 && <G clipPath={`url(#${id})`}><Path d={`M0 ${y + 5}C40 ${y + 10} 60 ${y + 5} 92 ${y - 3}S134 ${y - 10} 170 ${y - 7}V350H0Z`} fill={PART_ART.water} /></G>}
      </Svg>
      <Image source={BOTTLE} style={{ position: 'absolute', width: 210 * s, height: 376 * s }} resizeMode="stretch" />
    </View>
  );
});

/** The dinner plate from the Q deck, covered clockwise from the top: `f` = share of the plate with food on it. */
export const ArtPlate = memo(function ArtPlate({ w, f, well = artGround('food', 0.08) }: { w: number; f: number; well?: string }) {
  const id = useClip(); const v = c01(f); const a0 = -Math.PI / 2 + 0.09, a = a0 + v * Math.PI * 2; // starts at the chicken's own edge
  const from = `${(170 + 170 * Math.cos(a0)).toFixed(1)} ${(170 + 170 * Math.sin(a0)).toFixed(1)}`;
  const edge = `${(170 + 170 * Math.cos(a)).toFixed(1)} ${(170 + 170 * Math.sin(a)).toFixed(1)}`;
  return (
    <Svg width={w} height={w} viewBox="0 0 340 340">
      <Defs><ClipPath id={id}>{v >= 0.995 ? <Rect x={0} y={0} width={340} height={340} /> : <Path d={`M170 170L${from}A170 170 0 ${v > 0.5 ? 1 : 0} 1 ${edge}Z`} />}</ClipPath></Defs>
      <Circle cx={170} cy={170} r={166} fill={well} stroke={RICE} strokeWidth={4.5} />
      <Circle cx={170} cy={170} r={157.5} fill="none" stroke={RICE} strokeWidth={2} />
      {v < 0.995 && <Circle cx={170} cy={170} r={112} fill="none" stroke={RICE} strokeOpacity={0.28} strokeWidth={2} />}
      {v < 0.995 && <SvgImage href={FOOD} x={18} y={18} width={304} height={304} opacity={0.09} />}
      <SvgImage href={FOOD} x={18} y={18} width={304} height={304} clipPath={`url(#${id})`} />
    </Svg>
  );
});

// ── The bar from the K deck, with the plates that are really on it ───────────
const TILT = -12;
function Disc({ x, y, s, red, lead }: { x: number; y: number; s: number; red: string; lead?: boolean }) {
  const el = (dx: number, dy: number, k: number) => ({ cx: x + dx * s, cy: y + dy * s, rx: 65 * s * k, ry: 109 * s * k, transform: `rotate(${TILT} ${x + dx * s} ${y + dy * s})` });
  return (
    <G>
      <Ellipse {...el(-12, 2.6, 1)} fill={INK} />
      <Ellipse {...el(-7, 0.8, 1)} fill={red} stroke={lead ? CREAM : INK} strokeWidth={lead ? 3.4 : 2.2} />
      <Ellipse {...el(0.5, -2, 0.77)} fill="none" stroke={INK} strokeWidth={2.2} />
      <Ellipse {...el(0, 0, 0.385)} fill={INK} stroke={CREAM} strokeWidth={3} />
    </G>
  );
}
function Sleeve({ x, y }: { x: number; y: number }) {
  const X = 342, Y = 222.5; // the sleeve's end, from the drawing
  const k = (X - x) / 130, r = 18 - 4 * k; // it narrows as it goes away
  const P = (a: number, b: number) => `${x},${y + r * a} ${X},${Y + 18.5 * a} ${X},${Y + 18.5 * b} ${x},${y + r * b}`;
  return (
    <G>
      <Ellipse cx={x} cy={y} rx={9} ry={r * 1.28} transform={`rotate(${TILT} ${x} ${y})`} fill={CREAM} stroke={INK} strokeWidth={2.4} />
      <Polygon points={P(-1, 1)} fill={CREAM} stroke={INK} strokeWidth={2.4} />
      <Polygon points={P(0.42, 0.86)} fill={INK} />
      <Polygon points={P(-0.66, -0.6)} fill={INK} />
      <Polygon points={P(0.02, 0.1)} fill={INK} />
      <Ellipse cx={X} cy={Y} rx={11.5} ry={19.5} transform={`rotate(${TILT} ${X} ${Y})`} fill={CREAM} stroke={INK} strokeWidth={2.4} />
      <Ellipse cx={X + 0.6} cy={Y} rx={7.4} ry={13} transform={`rotate(${TILT} ${X} ${Y})`} fill={INK} />
    </G>
  );
}
/** `plates` = one side, heaviest first, in the user's unit. `view` crops the 360 × 540 drawing. */
export const ArtBar = memo(function ArtBar({ w, plates, unit, view = [0, 110, 360, 430], rack = true }: { w: number; plates: number[]; unit: PlateUnit; view?: [number, number, number, number]; rack?: boolean }) {
  const red = PART_ART.lift;
  const top = unit === 'lb' ? 56 : 57;
  let d = 0;
  const near = plates.map((p) => { const sp = plateSpec(unit, p); const t = ((sp?.thickness ?? 8) / 15) * 17.5; const at = d + t / 2; d += t + 2; return { s: ((sp?.halfHeight ?? 24) / top), x: 224 + at, y: 261 - at * 0.33, at }; });
  const whole = rack && view[0] < 100; // the far end is in the picture
  const bx = whole ? 154 : 120, by = whole ? 268 : 278;
  const end = near.length ? near[near.length - 1] : { x: 214, y: 264 };
  return (
    <Svg width={w} height={(w * view[3]) / view[2]} viewBox={view.join(' ')}>
      {whole && [...near].reverse().map((p, i) => <Disc key={i} x={53 - p.at * 0.41} y={326 + p.at * 0.14} s={p.s * 0.408} red={red} />)}
      {whole && <SvgImage href={RACK_FAR} x={0} y={240} width={180} height={272} preserveAspectRatio="none" />}
      <Polygon points={`${bx},${by} 216,250 216,276 ${bx},${by + 23}`} fill={CREAM} stroke={INK} strokeWidth={2} />
      <Polygon points={`${bx},${by + 13} 216,266 216,272 ${bx},${by + 19}`} fill={INK} />
      <Sleeve x={214} y={264} />
      {near.map((p, i) => <Disc key={i} x={p.x} y={p.y} s={p.s} red={red} lead />)}
      <Sleeve x={end.x} y={end.y} />
      {rack && <SvgImage href={RACK_NEAR} x={150} y={270} width={70} height={242} preserveAspectRatio="none" />}
    </Svg>
  );
});

// ── Everything that isn't a barbell ──────────────────────────────────────────
// Dumbbells, the pin stack and loose plates are the app's own loader drawings (components/lifts/*Loader),
// standing still. Body weight counts the reps.
const METAL = { back: DARK_PALETTE.borderHi, body: DARK_PALETTE.surface, edge: DARK_PALETTE.muted, bar: DARK_PALETTE.mutedHi };
const BOX = { w: 212, h: 246 };
function Pair({ v, unit }: { v: number; unit: PlateUnit }) {
  const [tier, big] = unit === 'lb' ? [10, 120] : [5, 55];
  const k = 1.02 + (Math.min(Math.floor(v / tier) * tier, big) / big) * 0.42; // the rack's own steps: heavier looks bigger, never cartoonish
  const one = (cx: number, cy: number, back?: boolean) => (
    <G transform={`translate(${cx} ${cy}) scale(${k})`} opacity={back ? 0.6 : 1}>
      <Rect x={-34} y={-6} width={68} height={12} rx={5} fill={back ? METAL.back : METAL.bar} />
      {[-1, 1].map((s) => (
        <G key={s} transform={`scale(${s} 1)`}>
          <Rect x={50} y={-28} width={16} height={56} rx={6} fill={METAL.body} stroke={METAL.edge} strokeWidth={2} />
          <Rect x={24} y={-37} width={29} height={74} rx={8} fill={METAL.body} stroke={METAL.edge} strokeWidth={2} />
          <Rect x={28} y={-31} width={5} height={62} rx={2.5} fill={PART_ART.lift} />
        </G>
      ))}
    </G>
  );
  return <>{one(120, 92, true)}{one(96, 168)}</>;
}
/** The pin stack: `lit` of `of` plates lifted, counted from the top. */
function PinStack({ lit, of }: { lit: number; of: number }) {
  const n = Math.max(6, of), h = 214 / n;
  return (
    <>
      <Rect x={104} y={0} width={4} height={30} fill={METAL.bar} />
      {Array.from({ length: n }, (_, i) => (
        <Rect key={i} x={36} y={26 + i * h} width={140} height={h - Math.min(4, h * 0.25)} rx={3} fill={i < lit ? PART_ART.lift : METAL.body} stroke={i < lit ? 'none' : METAL.edge} strokeWidth={1.4} />
      ))}
      <Rect x={158} y={26 + (Math.max(1, lit) - 0.5) * h - 4} width={36} height={6} rx={3} fill={CREAM} />
    </>
  );
}
/** Loose plates lying in a pile, biggest at the bottom: one side of a plate-loaded machine, or a weight belt. */
function Pile({ plates, unit }: { plates: number[]; unit: PlateUnit }) {
  let y = 238;
  const all = plates.map((w) => plateSpec(unit, w) ?? PLATES[unit][PLATES[unit].length - 1]);
  const k = Math.min(1.7, 226 / Math.max(1, all.reduce((s, p) => s + p.thickness + 2, 0)));
  return <>{all.map((p, i) => { const t = p.thickness * k, r = p.halfHeight * 1.65; y -= t + 2 * k; return (
    <G key={i}>
      <Rect x={106 - r} y={y} width={r * 2} height={t} rx={Math.min(5, t / 2)} fill={PART_ART.lift} stroke={INK} strokeWidth={2} />
      <Rect x={106 - r * 0.7} y={y + t * 0.42} width={r * 1.4} height={Math.max(1.5, t * 0.14)} rx={1} fill={INK} />
    </G>); })}</>;
}
/** One mark per rep, five to a row, filling from the floor. */
function Reps({ n }: { n: number }) {
  const cols = n > 30 ? 10 : 5, s = 196 / cols, max = Math.floor(238 / (s * 0.72)) * cols;
  return <>{Array.from({ length: Math.min(n, max) }, (_, i) => (
    <Rect key={i} x={8 + (i % cols) * s + s * 0.1} y={240 - (Math.floor(i / cols) + 1) * s * 0.72 + s * 0.1} width={s * 0.8} height={s * 0.52} rx={s * 0.16} fill={PART_ART.lift} />
  ))}</>;
}

/** Cardio: a stopwatch, `f` of its face filled. */
function Watch({ f }: { f: number }) {
  const v = c01(f), a = v * 2 * Math.PI, R = 78;
  return (
    <>
      <Rect x={94} y={8} width={24} height={30} rx={5} fill={METAL.bar} />
      <Rect x={82} y={4} width={48} height={14} rx={6} fill={METAL.body} stroke={METAL.edge} strokeWidth={2} />
      <Rect x={164} y={44} width={24} height={14} rx={5} transform="rotate(45 176 51)" fill={METAL.body} stroke={METAL.edge} strokeWidth={2} />
      <Circle cx={106} cy={138} r={98} fill={METAL.body} stroke={METAL.edge} strokeWidth={2} />
      <Circle cx={106} cy={138} r={R} fill={INK} />
      {v >= 0.999 ? <Circle cx={106} cy={138} r={R} fill={PART_ART.lift} />
        : v > 0 && <Path d={`M106 138V${138 - R}A${R} ${R} 0 ${a > Math.PI ? 1 : 0} 1 ${106 + R * Math.sin(a)} ${138 - R * Math.cos(a)}Z`} fill={PART_ART.lift} />}
      <Path d={`M106 138L${106 + 60 * Math.sin(a)} ${138 - 60 * Math.cos(a)}`} stroke={CREAM} strokeWidth={6} strokeLinecap="round" />
      <Circle cx={106} cy={138} r={8} fill={CREAM} />
    </>
  );
}

/** A lift, drawn as what it is really done with. `w` wide; the box is the bar's own 212 × 246 crop. */
export const ArtLift = memo(function ArtLift({ w, art, v, plates, max, unit }: { w: number; art: LiftArt; v: number; plates: number[]; max: number; unit: PlateUnit }) {
  if (art.kind === 'bar') return <ArtBar w={w} plates={plates} unit={unit} view={[148, 124, 212, 246]} rack={false} />;
  if (art.kind === 'machine')
    return <View style={{ width: w, height: (w * BOX.h) / BOX.w, justifyContent: 'flex-end' }}><PartScope part="lift"><MachineDrawing family={art.family} name="Machine" caption={false} /></PartScope></View>;
  const step = unit === 'lb' ? 10 : 5;
  return (
    <Svg width={w} height={(w * BOX.h) / BOX.w} viewBox={`0 0 ${BOX.w} ${BOX.h}`}>
      {art.kind === 'pair' ? <Pair v={v} unit={unit} /> : art.kind === 'stack' ? <PinStack lit={Math.round(v / step)} of={Math.ceil((max * 1.25) / step)} /> : art.kind === 'pile' ? <Pile plates={plates} unit={unit} /> : art.kind === 'cardio' ? <Watch f={max ? v / max : 0} /> : <Reps n={v} />}
    </Svg>
  );
});
