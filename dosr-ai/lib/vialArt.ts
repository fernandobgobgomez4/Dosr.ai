// His vial and syringe drawings (the 12-26 "DOSR-Inline" design kit), as plain shapes. components/calc/KitArt.tsx
// draws them. Only what the app shows is here: the clear barrel with a fine needle, and the serum vial.
// Glass, metal and the printed scale stay neutral; one tint drives the liquid and the hub.
import { mixColor } from './theme';
import type { SyringeSpec } from './syringes';

export type Shape = { tag: 'g' | 'rect' | 'path' | 'ellipse' | 'linearGradient' | 'stop' | 'defs' | 'clipPath'; props: Record<string, string | number>; children: Shape[] };
type Kid = Shape | false | null | undefined;
type Extra = Record<string, string | number>;

const r = (n: number) => Math.round(n * 1000) / 1000;
export const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
const el = (tag: Shape['tag'], props: Extra, ...kids: (Kid | Kid[])[]): Shape => ({ tag, props, children: kids.flat().filter(Boolean) as Shape[] });
const group = (...kids: (Kid | Kid[])[]) => el('g', {}, ...kids);
const move = (transform: string, ...kids: (Kid | Kid[])[]) => el('g', { transform }, ...kids);
const rect = (x: number, y: number, width: number, height: number, rx: number, fill: string, extra: Extra = {}) => el('rect', { x, y, width, height, rx, fill, ...extra });
const path = (d: string, fill: string, extra: Extra = {}) => el('path', { d, fill, ...extra });
const line = (d: string, stroke: string, strokeWidth = 1, opacity = 1) => path(d, 'none', { stroke, strokeWidth, opacity, strokeLinecap: 'round', strokeLinejoin: 'round' });
const oval = (cx: number, cy: number, rx: number, ry: number, fill: string, extra: Extra = {}) => el('ellipse', { cx, cy, rx, ry, fill, ...extra });
const p = (name: string) => `url(#${name})`;
type Stop = string | [number, string] | [number, string, number];
function ramp(id: string, colors: Stop[], vertical = false) {
  return el('linearGradient', { id, x1: '0%', y1: '0%', x2: vertical ? '0%' : '100%', y2: vertical ? '100%' : '0%' },
    colors.map((s, i) => {
      const [at, stopColor, stopOpacity = 1] = Array.isArray(s) ? s : ([r((100 * i) / (colors.length - 1)), s] as [number, string]);
      return el('stop', { offset: `${at}%`, stopColor, stopOpacity });
    }));
}
const GLASS = '#101015';
const tones = (a: string) => ({ a, light: mixColor(a, '#f6f7f0', 0.32), dark: mixColor(a, '#0c1016', 0.42), rim: mixColor(a, '#e9f0ec', 0.38) });

// ── The vial ────────────────────────────────────────────────────────────────
/** The part of the drawing a vial fills: x, y, width, height. */
/** Cools a cap away from the liquid's own colour. */
export const CAP_STEEL = '#647b9c';
export const VIAL_BOX = { x: 18, y: 10, w: 164, h: 336 };
const JAR = 'M56 60H144V78C144 90 177 89 177 112V317Q177 340 155 341Q99 344 45 341Q23 340 23 317V112C23 90 56 91 56 78Z';
const CAVITY = 'M32 112H168V314Q168 330 151 330.5Q100 333 49 330.5Q32 330 32 314Z';
export const VIAL_LEVEL = { top: 175, bottom: 332 };

export function vialArt({ tint, level, sealed, powder, cap, doses = 0, small }: {
  tint: string;
  /** How full, 0-1. */
  level: number;
  /** The flip-off cap is still on. */
  sealed: boolean;
  /** Dry powder instead of liquid. */
  powder: boolean;
  cap: string;
  /** One mark down the glass per dose left. */
  doses?: number;
  /** Small on screen: leave out the fine reflections nobody could see. */
  small?: boolean;
}): Shape {
  const c = tones(tint);
  const t = clamp01(level);
  const y = r(332 - 157 * t);
  const marks = doses > 0 && doses <= 60 && t > 0 && !powder ? Array.from({ length: doses }, (_, i) => `M150 ${r(332 - ((332 - y) / doses) * (i + 1))}H165`).join('') : '';
  return group(
    el('defs', {},
      el('clipPath', { id: 'reservoir' }, path(CAVITY, '#fff')),
      ramp('alloy', ['#61636d', [18, '#d7dce5'], [29, '#aaadbb'], [63, '#777983'], '#51525d']),
      ramp('bottle', ['#393941', [11, '#24242b'], [40, '#16161b'], [82, '#101015'], '#25252b']),
      ramp('liquidTone', [c.a, mixColor(c.a, GLASS, 0.26)], true)),
    path(JAR, p('bottle'), { stroke: '#747780', strokeWidth: small ? 4 : 2.8 }),
    path(CAVITY, GLASS),
    !small && path('M28 109C33 91 62 93 61 78L68 80Q65 92 55 96Q38 101 36 109Z', '#cccfda', { opacity: 0.59 }),
    // Stopper and crimp; the cap over them until it's opened.
    rect(62, 45, 76, 40, 5, '#070709'),
    rect(46, 36, 108, 31, 6, p('alloy'), { stroke: '#17181d', strokeWidth: 2 }),
    !small && line('M50 61Q100 65 150 61', '#e2e4e9', 1.85, 0.68),
    path('M46 40Q47 32 100 32Q153 32 154 40Q145 46 100 46Q55 46 46 40Z', '#a2a4af'),
    oval(100, 38, 36, 6, '#42454f'),
    oval(100, 37, 31, 4.8, '#656874'),
    !sealed && oval(100, 38.5, 4.7, 2.75, '#17171b'),
    sealed && group(
      path('M41 23Q41 14 50 14H150Q159 14 159 23V35Q159 42 152 42H48Q41 42 41 35Z', cap),
      path('M43 25Q43 16 52 16H127L105 30H43Z', '#ffffff', { opacity: 0.11 }),
      path('M104 41L127 15H153Q157 16 157 22Z', '#050507', { opacity: 0.27 }),
      line('M50 15H115', '#ffffff', 1.8, 0.36)),
    powder
      ? el('g', { clipPath: p('reservoir') },
        path('M36 291Q51 288 77 291T114 291T164 290V333H36Z', '#b9bac3'),
        path('M36 291Q56 286 80 289Q136 292 164 290Q156 299 104 297Q54 298 36 291Z', '#e2e2e6'))
      : t > 0 && el('g', { clipPath: p('reservoir') },
        rect(32, y, 136, 336 - y, 0, p('liquidTone')),
        move(`translate(0 ${y})`,
          path('M32 -2Q43 0 55 0H145Q157 0 168 -2V3H32Z', c.a),
          oval(100, 1, 67, 3.8, c.light, { opacity: 0.84 }),
          !small && line('M32 -2C52 2 76 0 100 0S149 1 168 -2', c.rim, 2.9))),
    // Reflections, and the label.
    path('M33 171Q37 168 43 171L37 283L33 290Z', '#f0f4fa', { opacity: 0.31 }),
    !small && path('M28 113H35L33 309L28 317Z', '#ced0d8', { opacity: 0.26 }),
    !small && line('M171 172V311Q171 324 165 328', '#c9cdd6', 2.4, 0.6),
    !small && path('M32 323Q37 336 65 336H156Q144 341 62 339Q36 339 32 323Z', '#a4a5ad', { opacity: 0.7 }),
    !!marks && line(marks, '#0b0c10', small ? 2.4 : 1.8, 0.5),
    path('M23 116Q100 120 177 116V164Q100 168 23 164Z', '#303139'),
    path('M23 116L43 117L37 165L23 164Z', '#404149'),
    !small && path('M141 165L176 127V152Z', '#212229'),
    line('M24 116Q101 120 176 116', '#777983', 1.5, 0.57));
}

// ── The syringe ─────────────────────────────────────────────────────────────
/** Where the scale starts, in the drawing's own units. */
export const SYRINGE_ZERO = 154;
/** How long the printed scale is: smaller syringes are shorter, as in the hand. */
export const scaleLength = (s: SyringeSpec) => (s.id === 'u50' ? 510 : s.id === 'u30' ? 438 : 602);
const numberEvery = (s: SyringeSpec) => (s.perMl ? (s.cap === 100 ? 20 : 10) : s.cap === 1 ? 0.2 : 1);
/** How many small lines from one long line to the next: always a whole number, and every printed number has one. */
export function longEvery(s: SyringeSpec): number {
  const whole = (v: number) => Math.abs(v / s.step - Math.round(v / s.step)) < 1e-6;
  const want = s.perMl ? (s.cap >= 50 ? 10 : 5) : s.cap === 1 ? 0.1 : s.cap === 3 ? 0.5 : 1;
  return Math.max(1, Math.round((whole(want) ? want : numberEvery(s)) / s.step));
}
/** Numbers along the scale. */
export function scaleNumbers(s: SyringeSpec): { at: number; text: string }[] {
  const every = numberEvery(s);
  return Array.from({ length: Math.round(s.cap / every) + 1 }, (_, i) => ({ at: (i * every) / s.cap, text: String(+(i * every).toFixed(1)) }));
}
const halfHeight = (s: SyringeSpec) => 46 + (s.id === '5ml' ? 17 : s.id === '3ml' ? 10 : 0);

/** Everything that stays still, split so the plunger can move between the two halves. */
export function syringeBody(s: SyringeSpec, tint: string): { back: Shape; front: Shape } {
  const c = tones(tint);
  const L = scaleLength(s);
  const end = SYRINGE_ZERO + L + 60;
  const h = halfHeight(s);
  const k = -h + 6;
  const bottom = h - 6;
  const steps = Math.round(s.cap / s.step);
  const major = longEvery(s);
  const ticks = ['', '', ''];
  for (let i = 0; i <= steps; i++) {
    const rank = i === steps || i % major === 0 ? 2 : (i * 2) % major === 0 ? 1 : 0;
    ticks[rank] += `M${r(SYRINGE_ZERO + (L * i) / steps)} ${-h + 10}v${[10, 16, 23][rank]}`;
  }
  return {
    back: group(
      el('defs', {},
        ramp('join', ['#444852', [20, '#c6cdd7'], [42, '#818896'], [76, '#474e59'], '#959da9'], true),
        ramp('hub', [c.light, c.a, c.dark], true),
        ramp('tube', [[0, '#c2d1dc', 0.44], [16, '#687482', 0.35], [50, '#464d5a', 0.08], [81, '#0b0c10', 0.39], [100, '#a5aebf', 0.39]], true)),
      path('M2 1L12 -2H87V2H9Z', '#a1a9b9'),
      line('M12 -1H87', '#fafbfd', 1.7),
      path('M79 -6L104 -12V12L79 6Z', p('join'), { stroke: '#b5b9c8', strokeWidth: 1.4 }),
      rect(101, -17, 16, 34, 4, p('join')),
      rect(114, -21, 17, 42, 4, p('hub')),
      path('M127 -22Q133 -23 140 -34L151 -35V35H140Q134 24 127 22Z', p('join'), { stroke: '#15171c', strokeWidth: 1.8 }),
      rect(139, -h, end - 139, h * 2, 12, '#090a0f', { fillOpacity: 0.33, stroke: '#0c0d11', strokeWidth: 6 }),
      rect(139, -h, end - 139, h * 2, 12, p('tube'), { stroke: '#969fac', strokeWidth: 2.6 })),
    front: group(
      el('defs', {},
        ramp('join', ['#444852', [20, '#c6cdd7'], [42, '#818896'], [76, '#474e59'], '#959da9'], true),
        ramp('wing', ['#a4adba', '#747d88', '#424855'])),
      line(`M150 ${-h + 4}H${end - 16}`, '#ffffff', 2.6, 0.78),
      line(`M151 ${h - 4}H${end - 16}`, '#b3bbcd', 2.2, 0.65),
      line(`M157 ${bottom - 5}H${end - 21}`, '#d6e0ec', 2, 0.19),
      path(`M168 ${k + 2}h50l-22 ${bottom - k - 4}h-48Z`, '#ffffff', { opacity: 0.064 }),
      rect(146, -h + 8, L + 17, 29, 2, '#151821', { opacity: 0.93 }),
      line(ticks[0], '#f6f8fb', 2.5, 0.88),
      line(ticks[1], '#f6f8fb', 2.9, 0.94),
      line(ticks[2], '#f6f8fb', 3.7),
      move(`translate(${end} 0)`,
        rect(-18, -h + 2, 20, 2 * h - 4, 4, p('join'), { stroke: '#101319', strokeWidth: 1.9 }),
        path('M-13 -39Q-6 -42 -6 -53L-5 -72Q-5 -80 4 -80H12Q19 -80 19 -70V70Q19 80 12 80H4Q-5 80 -5 72L-6 53Q-6 42 -13 39Z', p('wing'), { stroke: '#c3c9d3', strokeWidth: 2.1 }),
        line('M1 -66V62', '#ffffff', 2.2, 0.78),
        path('M10 -56L16 -66V63L10 70Z', '#0b101b', { opacity: 0.26 }))),
  };
}

/** The liquid, the rubber seal and the rod. The seal's white face is always exactly at the reading. */
export function syringePlunger(s: SyringeSpec, tint: string, frac: number, marked: boolean): Shape {
  const L = scaleLength(s);
  const end = SYRINGE_ZERO + L + 60;
  const h = halfHeight(s);
  const k = -h + 6;
  const bottom = h - 6;
  const fill = r(L * clamp01(frac));
  const x = SYRINGE_ZERO + fill;
  // The thumb rest travels less than it would in the hand, so the drawing fits a phone.
  const pad = end + 58 + r(108 * clamp01(frac));
  const ink = mixColor('#272f3a', tint, 0.72);
  return group(
    el('defs', {}, ramp('spine', ['#ffffff', '#d6d9e1', [60, '#c6cbd6'], '#878d9b'], true), ramp('pad', ['#f7f8fa', '#e0e3e9', '#a7acb8'])),
    rect(x + 20, -18, pad - x - 16, 36, 2, p('spine')),
    rect(x + 22, -9, pad - x - 17, 16, 1, '#585e6b'),
    rect(x + 18, -19, end - x - 18, 39, 0, '#10141c', { opacity: 0.31 }),
    move(`translate(${pad} 0)`, path('M-15 -14Q2 -14 2 -37V37Q2 14 -15 14Z', '#b8bdc7'), rect(0, -50, 24, 100, 10, p('pad'), { stroke: '#dde1ea', strokeWidth: 2 })),
    fill > 0 && rect(SYRINGE_ZERO, k, fill, bottom - k, 0, ink),
    move(`translate(${x} 0)`,
      rect(0, k, 32, bottom - k, 3, '#090b11'),
      rect(8, k + 4, 15, bottom - k - 8, 2, '#343943'),
      line(`M10 ${k + 6}V${bottom - 8}`, '#969da7', 2, 0.71),
      marked && line(`M0 ${k + 1}V${bottom - 2}`, '#f5f8fc', 3.6),
      marked && path(`M-13 ${bottom + 31}L0 ${bottom + 12}L13 ${bottom + 31}Z`, '#f1f2f6')));
}
