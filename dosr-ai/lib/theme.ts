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
  cyan:      '#22d3ee',
  white:     '#ffffff',
  text:      '#dcdce0',
  muted:     '#52525b',
  mutedHi:   '#71717a',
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

// Type scale — one definition per text ROLE, so the same kind of label never
// drifts between screens (kickers were 9.5/10/11 with three letter-spacings
// before this existed). Spread into an inline style and add `color`:
//   <Text style={{ ...TYPE.kicker, color: colors.mutedHi }}>
export const TYPE = {
  // Small uppercase section/kicker label ("TODAY", "MECHANISM", "ADD TO STACK").
  kicker: {
    fontSize: 10.5,
    fontWeight: '700',
    fontFamily: 'Geist-Bold',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  // Primary name on a list row / card item (stack rows, posts, compounds).
  rowTitle: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Geist-Bold',
    letterSpacing: -0.2,
  },
  // Supporting line under a row title (counts, timestamps, meta).
  rowSub: {
    fontSize: 11,
    fontWeight: '500',
    fontFamily: 'GeistMono-Regular',
  },
  // Body copy / prose.
  body: {
    fontSize: 12.5,
    lineHeight: 19.5,
    fontFamily: 'Geist-Regular',
  },
  // Caption / fine print under controls.
  caption: {
    fontSize: 10.5,
    lineHeight: 16,
    fontFamily: 'Geist-Regular',
  },
  // Bottom-sheet header title.
  sheetTitle: {
    fontSize: 20,
    fontWeight: '800',
    fontFamily: 'Geist-Bold',
    letterSpacing: -0.5,
  },
} as const;

// Spacing scale — pick from these instead of inventing one-off gaps.
export const SPACE = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;

// Corner shapes (Fernando 11-18): four shapes plus one for sheet tops. Bars and dots under 6 px
// keep their own geometry. The existing ~1,500 radii move onto these in the 1.0.7 sweep;
// scripts/gate.mjs blocks any NEW radius that isn't one of them.
export const RADIUS = { sm: 6, md: 11, lg: 16, sheet: 22, pill: 999 } as const;

// Category color tags — used by the compound library and protocol cards.
export const CAT_COLOR: Record<string, string> = {
  healing: C.em, gut: C.em, tendon: C.em,
  recovery: C.cyan, inflammation: C.cyan,
  'GH pulse': C.violet, sleep: C.violet, 'GH release': C.violet, anabolic: C.violet,
  anxiety: C.amber, cognition: C.amber,
  immune: C.cyan, antiviral: C.cyan,
};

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
};

export type Theme = {
  name: string;
  desc: string;
  bg: string;
  surface: string;
  card: string;
  text: string;
};

export const THEMES: Record<string, Theme> = {
  dark:     { name: 'Dark Premium', desc: 'The signature look',    bg: '#070709', surface: '#0e0e11', card: '#15151a', text: '#dcdce0' },
  midnight: { name: 'Midnight',     desc: 'Deeper, OLED-friendly', bg: '#000000', surface: '#080808', card: '#101010', text: '#dcdce0' },
  light:    { name: 'Light',        desc: 'Bright & clean',        bg: '#fafafa', surface: '#ffffff', card: '#f4f4f5', text: '#18181b' },
};

export type AccentKey = keyof typeof ACCENTS;

/** Macro colours, each one an accent (Fernando 11-04): protein Crimson, carbs
 *  Amber, fat Violet, fiber Emerald. Water stays Cyan (lib/water.ts). */
export const MACRO = {
  p: ACCENTS.rose.hi,
  c: ACCENTS.amber.base,
  f: ACCENTS.violet.base,
  fib: ACCENTS.emerald.hi,
} as const;

// ── Part colours (Fernando 11-10, colour lab WT6m8e6rNsSYh4BCTBD1f5, "Rule 1") ──
// The accent leads: it is the dose (the Ace), every button, the active tab, Consistency.
// The other three parts keep one meaning on every screen: lift = Crimson, food = Amber,
// water = Cyan. When the user's accent IS one of those, that part steps aside to Violet, on
// every screen at once (a Violet accent collides with none of them, so Violet is always free).
// Macros (MACRO above) are sub-parts of food and keep their own colours.
export type PartKey = 'dose' | 'lift' | 'food' | 'water';

/** Which accent each part wears for this user's accent. */
export function partAccents(accentKey: AccentKey): Record<PartKey, AccentKey> {
  const key = ACCENTS[accentKey] ? accentKey : 'emerald';
  const pick = (k: AccentKey) => (k === key ? 'violet' : k);
  return { dose: key, lift: pick('rose'), food: pick('amber'), water: pick('cyan') };
}

/** An accent's readable colour on a dark card (Crimson's base is too dark; its hi is the readable red). */
export const readableAccent = (k: AccentKey) => (k === 'rose' ? ACCENTS.rose.hi : (ACCENTS[k] ?? ACCENTS.emerald).base);

/** The colour each part wears for this user's accent. */
export function partColors(accentKey: AccentKey): Record<PartKey, string> {
  const a = partAccents(accentKey);
  return { dose: readableAccent(a.dose), lift: readableAccent(a.lift), food: readableAccent(a.food), water: readableAccent(a.water) };
}

/** The Progress shutter's "more serious" version of each accent (his 11-05 call). */
export const MUTED_ACCENT: Record<AccentKey, string> = {
  emerald: '#29b387',
  violet: '#9585e0',
  cyan: '#2fb4c9',
  amber: '#d6952e',
  rose: '#c8443f',
};

// Water is read from plain (non-hook) code in many places (lib/water, the nutrition kit), so the
// current water accent lives here. ThemeContext sets it while rendering, before any child reads it.
let waterAccent: AccentKey = 'cyan';
export function setPartAccent(accentKey: AccentKey) {
  waterAccent = partAccents(accentKey).water;
}
/** Water's colour right now: Cyan, or Violet for a Cyan-accent user. */
export const waterColor = () => readableAccent(waterAccent);
/** Water's colour at an alpha (tints, borders). */
export const waterTint = (alpha: number) => `rgba(${(ACCENTS[waterAccent] ?? ACCENTS.cyan).rgb},${alpha})`;
/** Water's darker edge (vessel buttons). */
export const waterEdge = () => (waterAccent === 'violet' ? '#6d28d9' : '#0e7490');
export type ThemeKey = keyof typeof THEMES;
export type Palette = typeof C;

// Dynamic Type cap (large-text pass, 11-06). 1.35 = iOS's largest standard text
// size (xxxL), so every normal "bigger text" setting is honoured in full; only the
// accessibility sizes (up to 3.1x) are held there, which is where fixed-size
// buttons, the paywall and the calculator's boxes overflow.
export const TEXT_SCALE_CAP = 1.35;
