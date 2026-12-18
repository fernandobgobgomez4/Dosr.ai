// Theme palette checks (D5 batch 1, 12-17): run by scripts/gate.mjs, or `npx sucrase-node lib/theme.check.ts`.
// Dark must render exactly as before the per-theme palettes; every text token must reach 4.5:1 (WCAG AA)
// on the surfaces it sits on, in Dark and in Paper.
import { ACCENTS, ACCENTS_PAPER, C, PART_COLORS_PAPER, PAPER_PALETTE, PICKABLE_ACCENTS, PICKABLE_THEMES, THEMES, contrastRatio, onAccentFor, partColors, partFill, type Palette } from './theme';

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
console.log(failed ? `\n${failed} failed` : '\nall passed');
if (failed) process.exit(1);
