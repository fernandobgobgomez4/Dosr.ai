// Theme palette checks (D5 batch 1, 12-17): run by scripts/gate.mjs, or `npx sucrase-node lib/theme.check.ts`.
// Dark must render exactly as before the per-theme palettes; every text token must reach 4.5:1 (WCAG AA)
// on the surfaces it sits on, in Dark and in Paper.
import { ACCENTS, ACCENTS_PAPER, C, CAT_COLOR, MACRO, MUTED_ACCENT, PART_COLORS_PAPER, PAPER_PALETTE, PICKABLE_ACCENTS, PICKABLE_THEMES, THEMES, contrastRatio, faintInk, livePalette, mixColor, onAccentFor, onPartInk, partAccent, partColors, partFill, readableAccent, setLiveTheme, waterEdge, waterTint, type Palette } from './theme';

let failed = 0;
const ok = (name: string, cond: boolean, why = '') => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${cond || !why ? '' : ` (${why})`}`); if (!cond) failed++; };
const keys = Object.keys(C) as (keyof Palette)[];

// 1. Dark is C, key for key; Midnight and Light differ only in the surfaces they always swapped.
ok('Dark palette is C', keys.every((k) => THEMES.dark.palette[k] === C[k]));
// The surfaces each look had before D5 batch 1, pinned as literals so a drift shows up.
const OLD = { dark: ['#070709', '#0e0e11', '#15151a', '#dcdce0'], midnight: ['#000000', '#080808', '#101010', '#dcdce0'], light: ['#fafafa', '#ffffff', '#f4f4f5', '#18181b'] } as const;
for (const [t, v] of Object.entries(OLD)) {
  const p = THEMES[t].palette;
  ok(`${t}: bg/surface/card/text are the pre-D5 values`, [p.bg, p.surface, p.card, p.text].join() === v.join(), [p.bg, p.surface, p.card, p.text].join());
}
for (const t of ['dark', 'midnight', 'light'] as const) {
  const th = THEMES[t];
  const off = keys.filter((k) => th.palette[k] !== C[k] && !['bg', 'surface', 'card', 'text'].includes(k));
  ok(`${t}: only bg/surface/card/text differ from C`, off.length === 0, off.join(','));
  ok(`${t}: palette surfaces match the theme row`, th.palette.bg === th.bg && th.palette.surface === th.surface && th.palette.card === th.card && th.palette.text === th.text);
}
ok('Light onAccent on lime is dark (Light\'s ink is white)', onAccentFor(ACCENTS.lime.base, THEMES.light.palette) !== '#ffffff');
ok('Paper is not pickable yet (C101: 1.1.2)', !PICKABLE_THEMES.includes('paper'));
ok('Paper has every token', keys.every((k) => typeof PAPER_PALETTE[k] === 'string' && PAPER_PALETTE[k].length > 0));

// 2. Text contrast, both looks.
const surfaces = (p: Palette) => [p.bg, p.surface, p.card, p.cardHi, p.sub];
const worst = (fg: string, p: Palette) => Math.min(...surfaces(p).map((b) => contrastRatio(fg, b)));
for (const [name, p] of [['Dark', C], ['Paper', PAPER_PALETTE]] as const) {
  for (const k of ['ink', 'white', 'text', 'mutedHi', 'muted', 'red', 'amber'] as const) {
    const w = worst(p[k], p);
    ok(`${name} ${k} ${p[k]} ≥4.5 on every surface`, w >= 4.5, w.toFixed(2));
  }
}
for (const [part, hex] of Object.entries(partColors('petrol'))) {
  const w = Math.min(contrastRatio(hex, C.bg), contrastRatio(hex, C.card), contrastRatio(hex, C.cardHi));
  ok(`Dark Hand ${part} ${hex} ≥4.5 as text on bg/card/cardHi`, w >= 4.5, w.toFixed(2));
  const fill = partFill(hex), ink = part === 'lift' ? '#ffffff' : C.bg;
  ok(`Dark Hand ${part} as a fill ${fill} carries its ink ≥4.5`, contrastRatio(ink, fill) >= 4.5, contrastRatio(ink, fill).toFixed(2));
}
for (const [part, hex] of Object.entries(PART_COLORS_PAPER)) {
  const w = Math.min(contrastRatio(hex, PAPER_PALETTE.bg), contrastRatio(hex, PAPER_PALETTE.card), contrastRatio(hex, PAPER_PALETTE.cardHi));
  ok(`Paper Hand ${part} ${hex} ≥4.5 on bg/card/cardHi, white text on it ≥4.5`, w >= 4.5 && contrastRatio('#ffffff', hex) >= 4.5, w.toFixed(2));
}
for (const k of PICKABLE_ACCENTS) {
  const a = ACCENTS_PAPER[k];
  ok(`Paper accent ${k} defined`, !!a);
  if (!a) continue;
  const w = Math.min(contrastRatio(a.base, PAPER_PALETTE.bg), contrastRatio(a.base, PAPER_PALETTE.card), contrastRatio(a.base, PAPER_PALETTE.cardHi));
  ok(`Paper accent ${k} ${a.base} ≥4.5 as text, white on it ≥4.5`, w >= 4.5 && contrastRatio('#ffffff', a.base) >= 4.5, w.toFixed(2));
}

// 3. On-accent ink: always ≥4.5, and on Dark it is the kit's choice (white or C.bg).
for (const k of PICKABLE_ACCENTS) {
  const fill = ACCENTS[k].base, ink = onAccentFor(fill, C);
  ok(`Dark onAccent on ${k} is white or C.bg and reads ≥4.5`, (ink === '#ffffff' || ink === C.bg) && contrastRatio(ink, fill) >= 4.5, contrastRatio(ink, fill).toFixed(2));
  const pa = ACCENTS_PAPER[k];
  if (pa) ok(`Paper onAccent on ${k} reads ≥4.5`, contrastRatio(onAccentFor(pa.base, PAPER_PALETTE), pa.base) >= 4.5);
}
// 4. E9 batch 3: plain-code colours read the live look. On every look but Paper they are the values
// they were before (pinned here as literals); on Paper they read ≥4.5 as text.
const PRE_E9 = JSON.stringify({
  macro: { p: '#fafafa', c: '#d4d4d8', f: '#a1a1aa', fib: '#d4d4d8' },
  cat: { healing: '#10b981', recovery: '#22d3ee', sleep: '#a78bfa', anxiety: '#f59e0b' },
  muted: { petrol: '#0c8ca8', violet: '#9585e0', rose: '#c8443f' },
  parts: { dose: '#10b981', lift: '#ef4444', food: '#f59e0b', water: '#22d3ee' },
  edge: '#0e7490', tint: 'rgba(34,211,238,0.2)', dose: ACCENTS.emerald.base,
  onPart: ['#070709', '#ffffff', '#070709', '#070709'], // onPartColor on dose, lift fill, food, water: Dark's ink on every look but Paper
});
const snap = () => JSON.stringify({
  macro: { ...MACRO },
  cat: { healing: CAT_COLOR.healing, recovery: CAT_COLOR.recovery, sleep: CAT_COLOR.sleep, anxiety: CAT_COLOR.anxiety },
  muted: { petrol: MUTED_ACCENT.petrol, violet: MUTED_ACCENT.violet, rose: MUTED_ACCENT.rose },
  parts: partColors(), edge: waterEdge(), tint: waterTint(0.2), dose: partAccent('dose').base,
  onPart: ['#10b981', '#dc2626', '#f59e0b', '#22d3ee'].map(onPartInk),
});
for (const t of ['dark', 'midnight', 'light']) {
  setLiveTheme(t);
  ok(`${t}: live MACRO, CAT_COLOR, MUTED_ACCENT, Hand and water are the pre-E9 values`, snap() === PRE_E9, snap());
}
setLiveTheme('paper');
const pp = livePalette();
ok('Paper live palette is PAPER_PALETTE', pp === PAPER_PALETTE);
for (const [k, v] of Object.entries(MACRO)) ok(`Paper MACRO.${k} ${v} ≥4.5 on every surface`, worst(v, pp) >= 4.5, worst(v, pp).toFixed(2));
for (const k of ['green', 'cyan', 'violet'] as const) ok(`Paper ${k} ${pp[k]} ≥4.5 on every surface`, worst(pp[k], pp) >= 4.5, worst(pp[k], pp).toFixed(2));
ok('Paper Hand = PART_COLORS_PAPER', JSON.stringify(partColors()) === JSON.stringify(PART_COLORS_PAPER));
for (const k of PICKABLE_ACCENTS) ok(`Paper readableAccent(${k}) is its Paper colour`, readableAccent(k) === ACCENTS_PAPER[k]?.base);
ok('Paper lift fill carries white (partFill passes it through)', contrastRatio('#ffffff', partFill(partColors().lift)) >= 4.5);
for (const [k, v] of Object.entries(partColors())) ok(`Paper Hand ${k} ${v} is #rrggbb (hex-alpha safe)`, /^#[0-9a-f]{6}$/i.test(v), v);
for (const [k, v] of Object.entries(partColors())) { const ink = onPartInk(partFill(v)); ok(`Paper Hand ${k}: faint white ink stays full strength`, ink.toLowerCase() !== '#ffffff' || faintInk(ink, 0.62) === ink); }
setLiveTheme('dark');
// D5: part colours feed `${tint}1a` hex-alpha strings, and white ink on a part fill must not fade (white on #dc2626 fades under 3:1).
for (const [k, v] of Object.entries(partColors())) ok(`Dark Hand ${k} ${v} is #rrggbb (hex-alpha safe)`, /^#[0-9a-f]{6}$/i.test(v), v);
for (const [k, v] of Object.entries(partColors())) { const ink = onPartInk(partFill(v)); ok(`Dark Hand ${k}: faint white ink stays full strength`, ink.toLowerCase() !== '#ffffff' || faintInk(ink, 0.62) === ink); }
// C183: a waiting Hand card is cardHi with 6% of its part colour; a non-#rrggbb input would make '#NaNNaNNaN'.
for (const t of ['dark', 'paper'] as const) {
  setLiveTheme(t);
  const hi = livePalette().cardHi;
  for (const [k, v] of Object.entries(partColors())) ok(`${t} waiting ${k}: mixColor(cardHi, part) is #rrggbb`, /^#[0-9a-f]{6}$/i.test(mixColor(hi, v, 0.06)), mixColor(hi, v, 0.06));
}
setLiveTheme('dark');

// The accents never look like a Hand colour or like each other (his ask 12-26: red and orange overlapped Lift and Food).
{
  const lab = (h: string) => {
    const [x, y, z] = [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    const l = Math.cbrt(0.4122214708 * x + 0.5363325363 * y + 0.0514459929 * z), m = Math.cbrt(0.2119034982 * x + 0.6806995451 * y + 0.1073969566 * z), s = Math.cbrt(0.0883024619 * x + 0.2817188376 * y + 0.6299787005 * z);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  };
  const far = (a: string, b: string) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));
  for (const k of PICKABLE_ACCENTS) {
    for (const [part, hex] of Object.entries(partColors())) ok(`accent ${k} is clear of ${part}`, far(ACCENTS[k].base, hex) >= 0.08, far(ACCENTS[k].base, hex).toFixed(3));
    for (const j of PICKABLE_ACCENTS) if (j > k) ok(`accents ${k} and ${j} differ`, far(ACCENTS[k].base, ACCENTS[j].base) >= 0.08, far(ACCENTS[k].base, ACCENTS[j].base).toFixed(3));
  }
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
if (failed) process.exit(1);
