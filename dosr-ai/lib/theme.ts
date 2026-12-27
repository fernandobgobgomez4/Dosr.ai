// DOSR-AI — design tokens. Pure constants, no React, safe to import anywhere.

export const C = {
  bg:        '#070709',
  surface:   '#0e0e11',
  card:      '#15151a',
  cardHi:    '#1a1a20',
  border:    '#1d1d24',   // 10-28: a tad darker (was #22222a)
  borderHi:  '#2d2d36',
  em:        '#10b981',
  emHi:      '#34d399',
  emGlow:    'rgba(16,185,129,0.35)',
  emDim:     'rgba(16,185,129,0.12)',
  emLine:    'rgba(16,185,129,0.28)',
  red:       '#ef4444',
  redDim:    'rgba(239,68,68,0.12)',
  redLine:   'rgba(239,68,68,0.28)',
  amber:     '#f59e0b',
  amberDim:  'rgba(245,158,11,0.12)',
  amberLine: 'rgba(245,158,11,0.28)',
  violet:    '#a78bfa',
  violetDim: 'rgba(167,139,250,0.12)',
  violetLine: 'rgba(167,139,250,0.28)',
  cyan:      '#22d3ee',
  // E9 (Paper batch 3): the fixed green of "good / in range / dose", which `em` can't be (em is the
  // user's accent). It was read as C.em; on Paper it is the dose green.
  green:     '#10b981',
  greenHi:   '#34d399',
  greenDim:  'rgba(16,185,129,0.12)',
  greenLine: 'rgba(16,185,129,0.28)',
  white:     '#ffffff',   // the old name of `ink` (D5 batch 1): kept until every reader moves (batch 2)
  // D5 batch 1 (12-17), semantic tokens (vault WIKI/Dosr-AI/Paper-Theme-Plan.md):
  ink:       '#ffffff',   // the strongest text: titles, numbers
  onAccent:  '#070709',   // text on an accent fill: read colors.onAccent or inkOn(fill), never C.onAccent (fixed, wrong on red)
  hair:      '255,255,255', // rgb of the faint lines: `rgba(${colors.hair},0.08)`
  scrim:     'rgba(0,0,0,0.7)', // the overlay behind sheets and modals (= SCRIM)
  text:      '#dcdce0',
  // D5 batch 0 (12-17): both greys lifted to pass 4.5:1 as text on every surface (were #52525b 2.4:1 and
  // #71717a 3.8:1 on card). muted is now 5.0+ on bg/surface/card/cardHi/sub, mutedHi 6.6+.
  muted:     '#8a8a94',
  mutedHi:   '#a1a1aa',
  sub:       '#1c1c22',
};

// Geist + Geist Mono — loaded in app/_layout.tsx via expo-font. Values are the
// family names the fonts register under. Only Regular + Bold weights of Geist
// are bundled, so the web build's 600/700/800 weights all map to `bold`, and
// 400/500 to `regular`.
// Geist is the app's one typeface (the original design). Every weight the UI
// asks for has its own file, because iOS and Android can't build a 600 or an
// 800 out of a single-weight custom font: they fall back to the system font.
export const fonts = {
  regular: 'Geist-Regular',
  medium: 'Geist-Medium',
  semibold: 'Geist-SemiBold',
  bold: 'Geist-Bold',
  extrabold: 'Geist-ExtraBold',
  black: 'Geist-Black',
  mono: 'GeistMono-Regular',
};

/** The Geist face for a fontWeight, so text never asks for a weight that isn't installed. */
export function geist(weight?: string | number): string {
  switch (String(weight ?? '400')) {
    case '100': case '200': case '300': case '400': case 'normal': return fonts.regular;
    case '500': return fonts.medium;
    case '600': return fonts.semibold;
    case '700': case 'bold': return fonts.bold;
    case '800': return fonts.extrabold;
    case '900': return fonts.black;
    default: return fonts.regular;
  }
}

// Type ladder B (Fernando 11-26, A1 lab XfPPuxoZf4WSTKEk7QCDVA: "cleaner"). Every font size in the
// app is one of these seven steps, about 1.2x apart (a "minor third" modular scale), whole numbers
// only. Feature pieces with their own geometry (the Hand's card ranks, the habit dial number) keep
// their own size. scripts/gate.mjs flags any new fontSize that is not on the ladder.
export const SIZE = { xs: 11, sm: 13, md: 15, lg: 18, xl: 22, xxl: 28, display: 40 } as const;
export const SIZE_STEPS: readonly number[] = Object.values(SIZE);

// Type scale — one definition per text ROLE, so the same kind of label never
// drifts between screens (kickers were 9.5/10/11 with three letter-spacings
// before this existed). Spread into an inline style and add `color`:
//   <Text style={{ ...TYPE.kicker, color: colors.mutedHi }}>
export const TYPE = {
  // Small uppercase section/kicker label ("TODAY", "MECHANISM", "ADD TO STACK").
  kicker: {
    fontSize: SIZE.xs,
    fontWeight: '700',
    fontFamily: 'Geist-Bold',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  // Primary name on a list row / card item (stack rows, posts, compounds).
  rowTitle: {
    fontSize: SIZE.md,
    fontWeight: '700',
    fontFamily: 'Geist-Bold',
    letterSpacing: -0.2,
  },
  // Supporting line under a row title (counts, timestamps, meta).
  rowSub: {
    fontSize: SIZE.xs,
    fontWeight: '500',
    fontFamily: 'GeistMono-Regular',
  },
  // Body copy / prose.
  body: {
    fontSize: SIZE.sm,
    lineHeight: 20,
    fontFamily: 'Geist-Regular',
  },
  // Caption / fine print under controls.
  caption: {
    fontSize: SIZE.xs,
    lineHeight: 16,
    fontFamily: 'Geist-Regular',
  },
  // Bottom-sheet header title.
  sheetTitle: {
    fontSize: SIZE.xl,
    fontWeight: '800',
    fontFamily: 'Geist-Bold',
    letterSpacing: -0.5,
  },
} as const;

// Spacing scale — pick from these instead of inventing one-off gaps.
export const SPACE = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
/** Every bottom sheet's last gap, above the home indicator (D6, L2: it was 28, 30 or 34 by sheet). xl + sm. */
export const SHEET_FOOT = SPACE.xl + SPACE.sm;

// Corner shapes (Fernando 11-18): four shapes plus one for sheet tops. Bars and dots under 6 px
// keep their own geometry. The existing ~1,500 radii move onto these in the 1.0.7 sweep;
// scripts/gate.mjs blocks any NEW radius that isn't one of them.
export const RADIUS = { sm: 6, md: 11, lg: 16, sheet: 22, pill: 999 } as const;

// Surface roles (A1, 11-26): depth on black comes from lightness steps, not shadows. Four layers
// is the most the eye separates; anything new picks one of these instead of a new grey.
// Role -> palette key, so it follows the theme: read it as colors[SURFACE.raised] (useTheme), never C.
export const SURFACE = {
  bg: 'bg',             // the screen
  surface: 'surface',   // a section or a sheet body
  card: 'card',         // a card on the screen
  raised: 'cardHi',     // a card on a card, a pressed row
  border: 'border',     // the one hairline
  borderHi: 'borderHi', // a focused / selected edge
} as const satisfies Record<string, keyof typeof C>;

// The scrim behind every sheet and modal (Fernando 11-26: Medium 0.7). Replaces the 8 overlays
// (0.85, 0.55, ...) the 1.0.7 sweep moves onto this.
export const SCRIM_ALPHA = 0.7;
export const SCRIM = `rgba(0,0,0,${SCRIM_ALPHA})`;

// The background (Fernando 11-26, A1 lab round 3). components/Backdrop.tsx draws it.
//   obsidian: every screen. Three cut-glass facets off the top-right corner, one accent edge.
//   iris:     the full DOSR-AI mark as dark glass, kept for the big moments (onboarding welcome,
//             paywall) so the logo means something when it fills the screen.
// Dark Premium only: Midnight keeps true OLED black and Light its flat bg. Tones step up from the surface ladder.
export type BackdropKind = 'obsidian' | 'iris';
export const BACKDROP = {
  base: '#050507',
  obsidian: {
    // [from, to] per facet gradient, then the accent edge's opacity.
    facets: [['#22222b', '#070709'], ['#191920', '#050507'], ['#050507', '#15151b']],
    edgeOpacity: 0.4,
    inkEdge: 0.05,
  },
  // Midnight (Fernando 12-26): the same cut glass on true black. Each facet falls all the way to black, so its
  // edges are sharper than Dark's.
  midnight: {
    base: '#000000',
    facets: [['#2b2b36', '#000000'], ['#1e1e27', '#000000'], ['#000000', '#1a1a22']],
    edgeOpacity: 0.8,
    inkEdge: 0.14,
  },
  iris: {
    tones: ['#1b1b22', '#101015', '#212129', '#0c0c10', '#17171d'],
    cx: 220, cy: 250, scale: 9,
    // Low centre: for a screen that already shows a logo near the top (onboarding welcome), so the
    // two marks sit clearly apart instead of stacking off-register (verifier 11-26).
    lowCy: 640,
  },
} as const;

// Category color tags — used by the compound library and protocol cards.
// E9: read at render time, so each tag follows the look (Dark: the same C values as before).
const CAT_TONE: Record<string, 'green' | 'cyan' | 'violet' | 'amber'> = {
  healing: 'green', gut: 'green', tendon: 'green',
  recovery: 'cyan', inflammation: 'cyan',
  'GH pulse': 'violet', sleep: 'violet', 'GH release': 'violet', anabolic: 'violet',
  anxiety: 'amber', cognition: 'amber',
  immune: 'cyan', antiviral: 'cyan',
};
export const CAT_COLOR: Record<string, string> = liveLookup(CAT_TONE, (tone) => livePalette()[tone]);

export type Accent = {
  name: string;
  base: string;
  hi: string;
  rgb: string;
  glow: string;
  dim: string;
  line: string;
};

export const ACCENTS: Record<string, Accent> = {
  emerald: { name: 'Emerald', base: '#10b981', hi: '#34d399', rgb: '16,185,129',  glow: 'rgba(16,185,129,0.35)', dim: 'rgba(16,185,129,0.12)', line: 'rgba(16,185,129,0.28)' },
  violet:  { name: 'Violet',  base: '#a78bfa', hi: '#c4b5fd', rgb: '167,139,250', glow: 'rgba(167,139,250,0.4)', dim: 'rgba(167,139,250,0.14)', line: 'rgba(167,139,250,0.32)' },
  cyan:    { name: 'Cyan',    base: '#22d3ee', hi: '#67e8f9', rgb: '34,211,238',  glow: 'rgba(34,211,238,0.4)',  dim: 'rgba(34,211,238,0.14)',  line: 'rgba(34,211,238,0.32)' },
  amber:   { name: 'Amber',   base: '#f59e0b', hi: '#fbbf24', rgb: '245,158,11',  glow: 'rgba(245,158,11,0.4)',  dim: 'rgba(245,158,11,0.14)',  line: 'rgba(245,158,11,0.32)' },
  rose:    { name: 'Crimson', base: '#b91c1c', hi: '#dc2626', rgb: '185,28,28',   glow: 'rgba(185,28,28,0.4)',   dim: 'rgba(185,28,28,0.14)',   line: 'rgba(185,28,28,0.32)' },
  // E20 (D18 colour A, his pick 12-15): accents drawn away from the four Hand hues.
  platinum: { name: 'Platinum', base: '#e4e4e7', hi: '#fafafa', rgb: '228,228,231', glow: 'rgba(228,228,231,0.3)', dim: 'rgba(228,228,231,0.10)', line: 'rgba(228,228,231,0.26)' },
  // E24 (L6 set A with Orchid, his picks 12-16: C70 Orchid for Amethyst; C71 Bone warmed to cream,
  // OKLab ≥0.066 from Platinum and ≥0.143 from every Hand colour).
  ink: { name: 'Ink', base: '#4a80f0', hi: '#80a6f4', rgb: '74,128,240', glow: 'rgba(74,128,240,0.35)', dim: 'rgba(74,128,240,0.12)', line: 'rgba(74,128,240,0.30)' },
  bone: { name: 'Bone', base: '#f8e9bc', hi: '#fef3c4', rgb: '248,233,188', glow: 'rgba(248,233,188,0.35)', dim: 'rgba(248,233,188,0.12)', line: 'rgba(248,233,188,0.30)' },
  rosegold: { name: 'Rose gold', base: '#dfa0a8', hi: '#e9bcc2', rgb: '223,160,168', glow: 'rgba(223,160,168,0.35)', dim: 'rgba(223,160,168,0.12)', line: 'rgba(223,160,168,0.30)' },
  orchid: { name: 'Orchid', base: '#e879d6', hi: '#efa1e2', rgb: '232,121,214', glow: 'rgba(232,121,214,0.35)', dim: 'rgba(232,121,214,0.12)', line: 'rgba(232,121,214,0.30)' },
  // E27 (L8 bright set, his final 1.1 pick 12-17): Petrol (default), Mulberry, Lime, Azure, Coral + Violet.
  // OKLab ≥0.096 between any two of the six and ≥0.131 from every Hand colour (Petrol↔water 0.131,
  // Coral↔lift 0.135). Ink, Bone, Platinum, Rose gold and Orchid are retired (see ACCENT_MOVES).
  petrol: { name: 'Petrol', base: '#0ea5c6', hi: '#56c0d7', rgb: '14,165,198', glow: 'rgba(14,165,198,0.35)', dim: 'rgba(14,165,198,0.12)', line: 'rgba(14,165,198,0.30)' },
  mulberry: { name: 'Mulberry', base: '#e0479e', hi: '#e97ebb', rgb: '224,71,158', glow: 'rgba(224,71,158,0.35)', dim: 'rgba(224,71,158,0.12)', line: 'rgba(224,71,158,0.30)' },
  lime: { name: 'Lime', base: '#8cff2b', hi: '#b8ff7c', rgb: '140,255,43', glow: 'rgba(140,255,43,0.35)', dim: 'rgba(140,255,43,0.12)', line: 'rgba(140,255,43,0.30)' },
  azure: { name: 'Blue', base: '#4a6cff', hi: '#8fa4ff', rgb: '74,108,255', glow: 'rgba(74,108,255,0.35)', dim: 'rgba(74,108,255,0.12)', line: 'rgba(74,108,255,0.30)' },
  coral: { name: 'Coral', base: '#ff6b5a', hi: '#ff978c', rgb: '255,107,90', glow: 'rgba(255,107,90,0.35)', dim: 'rgba(255,107,90,0.12)', line: 'rgba(255,107,90,0.30)' },
  // The 1.1.2 six (his pick 12-26, accent colors lab): Blue (the azure key), Raspberry, Peach, Yellow, Lime,
  // Purple. Each sits ≥0.085 (OKLab) from every Hand colour; the first tries at red and orange sat on Lift and Food.
  raspberry: { name: 'Raspberry', base: '#ff2d95', hi: '#ff85c1', rgb: '255,45,149', glow: 'rgba(255,45,149,0.35)', dim: 'rgba(255,45,149,0.12)', line: 'rgba(255,45,149,0.30)' },
  peach: { name: 'Peach', base: '#ffc09a', hi: '#ffd9c2', rgb: '255,192,154', glow: 'rgba(255,192,154,0.35)', dim: 'rgba(255,192,154,0.12)', line: 'rgba(255,192,154,0.30)' },
  yellow: { name: 'Yellow', base: '#ffe81a', hi: '#fff171', rgb: '255,232,26', glow: 'rgba(255,232,26,0.35)', dim: 'rgba(255,232,26,0.12)', line: 'rgba(255,232,26,0.30)' },
  purple: { name: 'Purple', base: '#b04dff', hi: '#ce91ff', rgb: '176,77,255', glow: 'rgba(176,77,255,0.35)', dim: 'rgba(176,77,255,0.12)', line: 'rgba(176,77,255,0.30)' },
  steel:    { name: 'Steel',    base: '#94a3b8', hi: '#cbd5e1', rgb: '148,163,184', glow: 'rgba(148,163,184,0.35)', dim: 'rgba(148,163,184,0.12)', line: 'rgba(148,163,184,0.30)' },
};

/** The nutrition kit's own Dark greys (Alex's canvas), kept here with the other colours (E9). */
export const KIT_DARK = { tile: '#0b0b0e', line2: '#22222a', hair: '#3f3f4a', gray: '#a1a1aa' } as const;

// ── Paper's accents and Hand (D5 batch 1; read in 1.1.2) ─────────────────────────────────────────
// The pickable six, darkened until they read as text on Paper and carry white text as a fill.
const paperAccent = (name: string, base: string): Accent => {
  const n = parseInt(base.slice(1), 16);
  const rgb = `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
  return { name, base, hi: base, rgb, glow: `rgba(${rgb},0.30)`, dim: `rgba(${rgb},0.10)`, line: `rgba(${rgb},0.28)` };
};
export const ACCENTS_PAPER: Partial<Record<AccentKey, Accent>> = {
  petrol: paperAccent('Petrol', '#0b7591'),
  mulberry: paperAccent('Mulberry', '#be185d'),
  lime: paperAccent('Lime', '#3f6212'), // C102: olive, the lab's #4d7c0f missed 4.5:1 on cardHi
  azure: paperAccent('Blue', '#2f49c9'),
  raspberry: paperAccent('Raspberry', '#b4115f'),
  peach: paperAccent('Peach', '#94472a'),
  yellow: paperAccent('Yellow', '#6b5900'),
  purple: paperAccent('Purple', '#7a22c9'),
  coral: paperAccent('Coral', '#b8402f'),
  violet: paperAccent('Violet', '#6d28d9'),
};
/** The Hand's four colours on Paper (Water is C103's #0369a1). */
export const PART_COLORS_PAPER = { dose: '#047857', lift: '#b91c1c', food: '#a14d06', water: '#0369a1' } as const;

// WCAG contrast, for the on-accent ink (same rule as the nutrition kit's inkOn, kept here so plain code can use it).
function lum(hex: string): number {
  const n = parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(n)) return 0.5;
  const ch = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
}
export const contrastRatio = (a: string, b: string) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** Text on a fill: white, or the look's dark ink, whichever reads better (on Dark that's C.bg, as kit inkOn). */
export function onAccentFor(fill: string, p: Palette): string {
  // A dark look's ink is its bg; a light look's is its ink, unless that ink is itself light (Light's is white).
  const dark = lum(p.bg) < 0.2 ? p.bg : lum(p.ink) < 0.2 ? p.ink : '#18181b';
  return contrastRatio(fill, '#ffffff') > contrastRatio(fill, dark) ? '#ffffff' : dark;
}

/** The accents a user can pick, in picker order: THE one list (E20; Petrol, the one everybody starts on, plus his six for 1.1.2).
 *  Change it here only. Emerald, Crimson, Amber and Cyan are domain colours now, not accents. */
export const PICKABLE_ACCENTS = ['petrol', 'azure', 'raspberry', 'peach', 'yellow', 'lime', 'purple'] as const;
/** New users, and anyone whose stored accent isn't pickable and has no move below. */
export const DEFAULT_ACCENT = 'petrol';
export const isPickableAccent = (k: string): boolean => (PICKABLE_ACCENTS as readonly string[]).includes(k);
/** Retired accents → the one they become, so nobody lands on a dead value (E27). The 1.1 TestFlight set
 *  moves to its nearest new colour; the pre-1.1 ones (Emerald, Cyan, Amber, Crimson, Steel) go to the
 *  default as before: every old cloud row reads 'emerald', so mapping it to a colour would hand a fresh
 *  sign-in that colour instead of the default. */
const ACCENT_MOVES: Partial<Record<AccentKey, AccentKey>> = { platinum: 'petrol', bone: 'petrol', ink: 'azure', rosegold: 'peach', orchid: 'raspberry', mulberry: 'raspberry', coral: 'peach', violet: 'purple' };
/** The pickable accent a stored or cloud value lands on. */
export const pickableAccent = (k: AccentKey): AccentKey => (isPickableAccent(k) ? k : ACCENT_MOVES[k] ?? DEFAULT_ACCENT);
/** What the cloud's old `accent` column gets, so a phone still on an older build reads a value it knows
 *  (E21): Violet existed before; every newer accent reads as Emerald there. A new pick only needs an
 *  entry here if an old build already knew it. */
const LEGACY_ACCENT: Partial<Record<AccentKey, AccentKey>> = { violet: 'violet', purple: 'violet' };
export const legacyAccent = (k: AccentKey): AccentKey => LEGACY_ACCENT[k] ?? 'emerald';

export type Theme = {
  name: string;
  desc: string;
  bg: string;
  surface: string;
  card: string;
  text: string;
  /** D5 batch 1: the whole palette this look renders with (ThemeContext spreads it). */
  palette: Palette;
};

/** Paper (his C87, 12-17): warm light, every text token ≥4.5:1 on bg, card and cardHi (lib/theme.check.ts).
 *  Defined, not pickable: it opens in 1.1.2 (C101) once the fixed colours are swept (batches 3–6). */
export const PAPER_PALETTE: Palette = {
  ...C,
  bg: '#f7f5f2', surface: '#ffffff', card: '#ffffff', cardHi: '#f2efea', border: '#e7e3dd', borderHi: '#d9d4cc', sub: '#efebe5',
  white: '#1c1917', ink: '#1c1917', text: '#292524', mutedHi: '#57534e', muted: '#6b655f',
  red: '#b91c1c', redDim: 'rgba(185,28,28,0.10)', redLine: 'rgba(185,28,28,0.28)',
  amber: '#a14d06', amberDim: 'rgba(161,77,6,0.10)', amberLine: 'rgba(161,77,6,0.28)',
  violet: '#6d28d9', violetDim: 'rgba(109,40,217,0.10)', violetLine: 'rgba(109,40,217,0.28)',
  cyan: '#0369a1', // C103: Water goes bluer than the lab's #0e7490, away from Petrol
  green: '#047857', greenHi: '#047857', greenDim: 'rgba(4,120,87,0.10)', greenLine: 'rgba(4,120,87,0.28)', // the Hand's dose green on Paper
  // em* is always replaced by the live accent (ThemeContext); Paper's default is its Petrol, never the Dark green.
  em: '#0b7591', emHi: '#0b7591', emGlow: 'rgba(11,117,145,0.30)', emDim: 'rgba(11,117,145,0.10)', emLine: 'rgba(11,117,145,0.28)',
  onAccent: '#ffffff', hair: '28,25,23', scrim: 'rgba(28,25,23,0.4)',
};

// Each look is the whole palette. Dark is C itself, so Dark renders exactly as before (theme.check.ts).
export const THEMES: Record<string, Theme> = {
  dark:     { name: 'Dark Premium', desc: 'The signature look',    bg: '#070709', surface: '#0e0e11', card: '#15151a', text: '#dcdce0', palette: C },
  midnight: { name: 'Midnight',     desc: 'Deeper, OLED-friendly', bg: '#000000', surface: '#080808', card: '#101010', text: '#dcdce0', palette: { ...C, bg: '#000000', surface: '#080808', card: '#101010' } },
  light:    { name: 'Light',        desc: 'Bright & clean',        bg: '#fafafa', surface: '#ffffff', card: '#f4f4f5', text: '#18181b', palette: { ...C, bg: '#fafafa', surface: '#ffffff', card: '#f4f4f5', text: '#18181b' } },
  paper:    { name: 'Paper',        desc: 'Warm light',            bg: PAPER_PALETTE.bg, surface: PAPER_PALETTE.surface, card: PAPER_PALETTE.card, text: PAPER_PALETTE.text, palette: PAPER_PALETTE },
};

/** Dark's palette, for what stays dark on every look: the share card (an exported image), the splash,
 *  the crash screen, the Dark-only backdrop, and overlays on photos or the camera (E9). Anything that
 *  should follow the look reads useTheme().colors instead. */
export const DARK_PALETTE: Palette = C;

// ── The live look (E9, Paper batch 3) ───────────────────────────────────────────────────────────
// Plain code (lib/water, the nutrition kit's A, MACRO, CAT_COLOR, the Hand's part colours) reads
// colours outside React, so the look the app is on lives here too. ThemeContext sets it while
// rendering, before any child reads it (as it does the water accent). On Dark every reader gets
// exactly the values it had before.
let liveKey: string = 'dark';
export function setLiveTheme(k: string) {
  liveKey = THEMES[k] ? k : 'dark';
}
/** Paper is on (its Hand, accents and greys differ; every other look keeps Dark's). */
export const isPaperLook = () => liveKey === 'paper';
/** The whole palette of the look the app is on, for code outside React (in a component, use useTheme().colors). */
export const livePalette = (): Palette => (THEMES[liveKey] ?? THEMES.dark).palette;
/** An object whose values are read when they're used, so a module constant can follow the look. */
function liveLookup<K extends string, V>(keys: Record<K, V>, read: (v: V, k: K) => string): Record<K, string> {
  const o = {} as Record<K, string>;
  for (const k of Object.keys(keys) as K[]) Object.defineProperty(o, k, { enumerable: true, get: () => read(keys[k], k) });
  return o;
}

export type AccentKey = keyof typeof ACCENTS;

// Kuma's suit vault (E35, lab L4): one stand-in colour per outfit (the pod's backlight and the
// platform's ring, under the art), and the locked pod's frosted glass.
export const OUTFIT_COLOR = {
  rookie: '#10b981', field: '#9a9a52', coach: '#3b82f6', photo: '#a78bfa', iron: '#ef4444',
  podium: '#eab308', lab: '#e4e4e7', midnight: '#22d3ee', dojo: '#6366f1', astro: '#cbd5e1',
  nightshift: '#64748b', caped: '#1e40af', // E8: from the art (gunmetal armour; deep navy suit), apart from Midnight's cyan
} as const;
// The locked pod is a cryo pod (E36): cold ice over a navy silhouette, white rime, a cyan rim light.
export const FROST = {
  top: '#c8dceb', bottom: '#96afc3', line: '#dcebf5',
  deep: '#5b7a91', rim: '#bfe9ff', mist: '#e8f6ff', shadow: '#13283a',
} as const;
/** The vault room behind Kuma's sheet (E36): wall, floor and the cold overhead light. */
export const VAULT_ROOM = { wall: '#101014', floor: '#08080b', seam: '#ffffff', cold: '#9fd8f5' } as const;

/** Macros are labelled, not coloured (E20, D18 A): three greys, so no macro reads as another
 *  domain (protein red was lift, carbs amber was food). The macro you're behind on wears food. */
const MACRO_DARK = {
  p: '#fafafa',
  c: '#d4d4d8',
  f: '#a1a1aa', // the darkest still reads as small text on a card (about 7:1)
  fib: '#d4d4d8',
} as const;
/** E9: Paper's three greys are warm inks, darkest first (the lightest, f, is 7:1 on cardHi). */
const MACRO_PAPER: Record<keyof typeof MACRO_DARK, string> = { p: '#1c1917', c: '#44403c', f: '#57534e', fib: '#44403c' };
/** Read at render time (E9), so the greys follow the look. */
export const MACRO = liveLookup(MACRO_DARK, (dark, k) => (isPaperLook() ? MACRO_PAPER[k] : dark));

// ── Part colours (E20, D18 colour A, his pick 12-15: "the domain owns its colour") ──
// Each part keeps one colour on every screen, whatever the accent: dose = Emerald, lift = Crimson,
// food = Amber, water = Cyan. The accent (PICKABLE_ACCENTS) only colours neutral parts: buttons,
// switches, the tab bar. No pickable accent is one of the four, so nothing steps aside any more.
export type PartKey = 'dose' | 'lift' | 'food' | 'water';
const PART_ACCENT: Record<PartKey, AccentKey> = { dose: 'emerald', lift: 'rose', food: 'amber', water: 'cyan' };

/** Which accent each part wears. Fixed since E20; the argument stays so callers don't change. */
export function partAccents(_accentKey?: AccentKey): Record<PartKey, AccentKey> {
  return PART_ACCENT;
}

/** An accent's readable colour as text on a dark card. D5 batch 0: Crimson reads as C.red (#ef4444,
 *  4.6:1 on cardHi); its hi #dc2626 was 3.8:1 on a card, and its base is darker still. */
export const readableAccent = (k: AccentKey): string => {
  // E9: on Paper the four Hand colours are PART_COLORS_PAPER, and an accent its darker Paper version.
  if (isPaperLook()) return PAPER_PART_OF[k] ?? ACCENTS_PAPER[k]?.base ?? (ACCENTS[k] ?? ACCENTS.emerald).base;
  return k === 'rose' ? C.red : (ACCENTS[k] ?? ACCENTS.emerald).base;
};
const PAPER_PART_OF: Partial<Record<AccentKey, string>> = {
  emerald: PART_COLORS_PAPER.dose, rose: PART_COLORS_PAPER.lift, amber: PART_COLORS_PAPER.food, cyan: PART_COLORS_PAPER.water,
};
/** A part colour used as a FILL under ink (D5 batch 0). Lift's text red can't carry white (3.8:1), so its
 *  fills stay Crimson's hi #dc2626: white on it is 4.8:1, and onPartColor keeps white-on-red (C1 #15). */
export const partFill = (color: string) => (color === C.red ? ACCENTS.rose.hi : color);
/** `a` with `t` (0..1) of `b` mixed in, both #rrggbb: a surface tinted by its part's colour (C183). */
export function mixColor(a: string, b: string, t: number): string {
  const ch = (x: string, i: number) => parseInt(x.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(ch(a, i) * (1 - t) + ch(b, i) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** Text on a part-colour fill, by contrast (E9): Dark's ink on every look but Paper (dark ink on each part,
 *  white on Crimson's fill, as before), white on Paper's dark part colours. */
export const onPartInk = (fill: string) => onAccentFor(fill, isPaperLook() ? livePalette() : C);
/** Faded ink for secondary text on a solid fill (D5 verifier): white ink stays full strength, because white on
 *  Lift's #dc2626 is 4.8:1 at full and under 3:1 once faded; a dark ink fades to `a` as before. */
export const faintInk = (ink: string, a: number): string => {
  if (ink.toLowerCase() === '#ffffff') return ink;
  const n = parseInt(ink.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

/** A part's whole accent (fill, tints, lines) in the live look: a PartScope page wears it as `em` (E9). */
export function partAccent(part: PartKey): Accent {
  const a = ACCENTS[PART_ACCENT[part]];
  return isPaperLook() ? paperAccent(a.name, PART_COLORS_PAPER[part]) : a;
}

/** The part drawings (components/parts/PartArt, cut from the Learn deck art). Their inks come from the art
 *  itself, and the ground under them is dark on every look: the cream lines vanish on a pale card. */
export const PART_ART = {
  ink: '#2b161a', cream: '#f1d2d4', rice: '#f4deb6',
  dose: ACCENTS.emerald.base, lift: '#ef4444', food: ACCENTS.amber.base, water: ACCENTS.cyan.base,
} as const;

/** The colour each part wears for this user's accent. */
export function partColors(accentKey?: AccentKey): Record<PartKey, string> {
  const a = partAccents(accentKey);
  return { dose: readableAccent(a.dose), lift: readableAccent(a.lift), food: readableAccent(a.food), water: readableAccent(a.water) };
}

/** The Progress shutter's "more serious" version of each accent (his 11-05 call). On Paper (E9) the
 *  readable Paper colour is already the serious one. Read at render time. */
const MUTED_ACCENT_DARK: Record<AccentKey, string> = {
  emerald: '#29b387',
  violet: '#9585e0',
  cyan: '#2fb4c9',
  amber: '#d6952e',
  rose: '#c8443f',
  platinum: '#c4c4c8',
  steel: '#7f8ea3',
  ink: '#3f6dcc',
  bone: '#d3c6a0',
  rosegold: '#be888f',
  orchid: '#c567b6',
  petrol: '#0c8ca8',
  mulberry: '#be3c86',
  lime: '#77d42a',
  coral: '#d95b4c',
  azure: '#435fd9',
  raspberry: '#d62a7f',
  peach: '#d6a284',
  yellow: '#d6c31c',
  purple: '#9543d8',
};
export const MUTED_ACCENT: Record<AccentKey, string> = liveLookup(MUTED_ACCENT_DARK, (dark, k) => (isPaperLook() ? readableAccent(k) : dark));

// Water is read from plain (non-hook) code in many places (lib/water, the nutrition kit), so the
// current water accent lives here. ThemeContext sets it while rendering, before any child reads it.
let waterAccent: AccentKey = 'cyan';
export function setPartAccent(accentKey: AccentKey) {
  waterAccent = partAccents(accentKey).water;
}
/** Water's colour right now: Cyan, or Violet for a Cyan-accent user. */
export const waterColor = () => readableAccent(waterAccent);
/** Water's colour at an alpha (tints, borders). */
export const waterTint = (alpha: number) =>
  `rgba(${isPaperLook() ? '3,105,161' /* PART_COLORS_PAPER.water */ : (ACCENTS[waterAccent] ?? ACCENTS.cyan).rgb},${alpha})`;
/** Water's darker edge (vessel buttons). */
export const waterEdge = () => (isPaperLook() ? '#075985' : '#0e7490');
export type ThemeKey = keyof typeof THEMES;
/** The looks a user can pick. Light is held back until the palette fix (C9 #9: `colors.white` is
 *  used as "strongest text" in ~476 places and stays #ffffff on Light, so titles vanish). Anyone
 *  already on Light is moved to Dark Premium by ThemeProvider. Put 'light' back here once fixed. */
export const PICKABLE_THEMES: ThemeKey[] = ['dark', 'midnight'];
export type Palette = typeof C;

// Dynamic Type cap (large-text pass, 11-06). 1.35 = iOS's largest standard text
// size (xxxL), so every normal "bigger text" setting is honoured in full; only the
// accessibility sizes (up to 3.1x) are held there, which is where fixed-size
// buttons, the paywall and the calculator's boxes overflow.
export const TEXT_SCALE_CAP = 1.35;

/** His own colour, for his card (12-26): the orange of his fur, clear of the four part colours. */
export const KUMA_COLOR = '#f2702a';
/** The stage in his card: a deep burnt orange, so his dark body and every suit stand clear of it. */
export const KUMA_STAGE = { bg: '#8f2f12', word: '#a83c18', ink: '#fff1e6', shadow: '#2e0b03' };
