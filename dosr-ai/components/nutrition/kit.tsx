// The Plate Planner kit — Alex's canvas (Tz1bwzZZjSn4w7nrmXk4Ya), as React Native
// primitives. Every nutrition screen builds from these so the look is the
// canvas's, not an approximation of it:
//   · 11-21 standard (Fernando's picks): cards #15151a, 1 px border, RADIUS.lg 16;
//     inner tiles colors.surface, RADIUS.md 11; greys read the app theme
//   · only filled (primary) buttons keep the pressed bottom edge (4 px; 5 px on
//     the big ones); secondary buttons, chips, option cards and icon buttons are
//     flat 1 px
//   · chips: 40 px tall, RADIUS.md 11, flat 1 px; selected = filled (no edge)
//   · segment: 1 px border, RADIUS.lg 16, 3 px padding; selected pill = accent
//   · bars: dark track, filled with a faint white stripe along the top
//   · labels: 13 px bold, muted, sentence case; titles 800 white
// Accent = the app's accent (lib/ThemeContext): the canvas's own accent swatches
// aren't the app's, so {{accent}} maps to colors.em everywhere. Water is always
// #22d3ee. Macros: lib/theme.ts MACRO, all accents (protein Crimson, carbs
// Amber, fat Violet; Fernando 11-04).
import React, { createContext, useContext, useEffect, useRef } from 'react';
import { Modal, StyleSheet, Text, View, type DimensionValue, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useReducedMotion } from 'react-native-reanimated';
import { SheetSurface } from '../SheetSurface';
import { MOTION } from '../../lib/motion';
import { KeyboardRoom, SheetKeyboard } from '../SheetKeyboard';
import Svg, { Circle, Path } from 'react-native-svg';
import { GestureDetector } from 'react-native-gesture-handler';
import { SheetGrip, SheetRoot, SheetScroll, useSheetDrag } from '../SheetDrag';
import { Pressable, type PressFeel } from '../Pressable';
import { Icon } from '../Icon';
import { useNeutralTheme, useTheme } from '../../lib/ThemeContext';
import { KIT_DARK, RADIUS, SIZE, SPACE, THEMES, fonts, isPaperLook, livePalette, waterColor, waterEdge } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { MACROS, type Macro } from '../../lib/nutritionPlan';

// ── Palette ──────────────────────────────────────────────────────────────────
/** The canvas's exact colours. Surfaces follow the theme (useKit). E9: every value is read when it's
 *  used, so on Paper it's Paper's; on every other look it is the Dark value it always was. */
const D = THEMES.dark.palette;
const P = () => (isPaperLook() ? livePalette() : null);
export const A = {
  get bg() { return P()?.bg ?? D.bg; },
  get card() { return P()?.card ?? D.card; },
  get tile() { return P()?.cardHi ?? KIT_DARK.tile; },
  get line() { return P()?.borderHi ?? D.borderHi; },
  get line2() { return P()?.border ?? KIT_DARK.line2; },
  get hair() { return P()?.borderHi ?? KIT_DARK.hair; },
  get text() { return P()?.text ?? D.text; },
  get muted() { return P()?.mutedHi ?? D.mutedHi; },
  get dim() { return P()?.muted ?? D.muted; },
  /** The inverse fill (the white button and chip): Paper's is its ink. */
  get white() { return P()?.ink ?? D.ink; },
  /** Text on the inverse fill and on macro fills: dark on Dark, white on Paper (where those fills are ink). */
  get ink() { return P() ? '#ffffff' : D.bg; }, // on-fill
  // Water follows the part-colour rule (Cyan, or Violet for a Cyan-accent user), read at render time.
  get water(): string {
    return waterColor();
  },
  get waterEdge(): string {
    return waterEdge();
  },
  get amber() { return P()?.amber ?? D.amber; },
  get red() { return P()?.red ?? D.red; },
  get gray() { return P()?.mutedHi ?? KIT_DARK.gray; },
  get lime() { return P()?.greenHi ?? D.greenHi; },
  get whiteEdge() { const p = P(); return p ? shade(p.ink, 0.5) : KIT_DARK.gray; },
};

/** Read when used (E9), so it follows the look like MACROS does. */
export const MACRO_COLOR: Record<Macro, string> = {
  get p() { return MACROS[0].color; },
  get c() { return MACROS[1].color; },
  get f() { return MACROS[2].color; },
};

/** Darken a #rrggbb colour; the bottom edge of a filled button. */
export function shade(hex: string, amt = 0.38): string {
  const n = parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(n)) return hex;
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * (1 - amt))));
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/** WCAG relative luminance of a #rrggbb colour. */
function luminance(hex: string): number {
  const n = parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(n)) return 0.5;
  const ch = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
}
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** Ink for a given fill: white or the app's dark ink, whichever reads better on it (WCAG contrast). */
export function inkOn(fill: string): string {
  const l = luminance(fill);
  // The dark choice is the look's dark ink: Dark's bg (as always), Paper's ink on Paper (E9; A.ink is white there).
  const dark = isPaperLook() ? livePalette().ink : A.ink;
  return contrast(l, 1) > contrast(l, luminance(dark)) ? '#ffffff' : dark; // on-fill
}

/** Text on an accent fill. Picked by contrast against the live accent, not by name (E14), so a new or
 *  changed accent (C47) gets readable ink with no edit here: today white on Crimson, dark ink on the rest. */
export function useOnAccent() {
  const { colors } = useTheme();
  return inkOn(colors.em);
}

/**
 * The kit's colours for this theme. On the dark theme they are the canvas's
 * hexes exactly; Midnight and Light swap the surfaces from the theme, and Paper reads
 * its own through A (E9).
 */
export function useKit() {
  const { colors, themeKey } = useTheme();
  const dark = themeKey === 'dark';
  const light = themeKey === 'light';
  const accent = colors.em;
  return {
    colors,
    accent,
    accentEdge: shade(accent),
    onAccent: inkOn(accent),
    bg: dark ? A.bg : colors.bg,
    card: dark ? A.card : colors.card,
    tile: dark ? colors.surface : light ? '#e9e9ec' : themeKey === 'paper' ? colors.cardHi : colors.surface, // Paper: a white tile on a white card would vanish (E9)
    line: dark ? A.line : light ? '#d4d4d8' : colors.borderHi,
    line2: dark ? colors.border : light ? '#e4e4e7' : colors.border,
    hair: A.hair,
    text: colors.text,
    muted: A.muted,
    dim: A.dim,
    white: light ? colors.text : A.white,
    ink: light ? '#ffffff' : A.ink,
    water: A.water,
    amber: A.amber,
    red: A.red,
    gray: A.gray,
  };
}
export type Kit = ReturnType<typeof useKit>;

export const round = (n: number) => Math.round(n);

// ── Text ─────────────────────────────────────────────────────────────────────
/** 800-weight text, the canvas's default. Only Regular/Bold are bundled, so 800 → bold. */
export const BOLD: TextStyle = { fontFamily: fonts.bold };
export const MONO: TextStyle = { fontFamily: fonts.mono, fontWeight: '700' };

/** "Daily goal", "How", "By when?" — the canvas's section label: 13 px bold, muted. */
export function Label({ text, right, style }: { text: string; right?: React.ReactNode; style?: ViewStyle }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, style]}>
      <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{text}</Text>
      {right}
    </View>
  );
}

/** Centered helper line under a control: 13 px bold, muted. */
export function Hint({ text, style, children }: { text?: string; style?: TextStyle; children?: React.ReactNode }) {
  return (
    <Text style={[{ fontSize: SIZE.sm, lineHeight: 16, ...BOLD, color: A.muted, textAlign: 'center' }, style]}>
      {text}
      {children}
    </Text>
  );
}

// ── Surfaces ─────────────────────────────────────────────────────────────────
export function Card({
  children,
  style,
  pad = 20,
  border,
  onPress,
  feel = 'dim',
  accessibilityLabel,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  pad?: number;
  /** Border colour; the accent for a selected / hero card. */
  border?: string;
  onPress?: () => void;
  feel?: PressFeel;
  accessibilityLabel?: string;
}) {
  const k = useKit();
  const s: ViewStyle = { backgroundColor: k.card, borderWidth: 1, borderColor: border ?? k.line, borderRadius: RADIUS.lg, padding: pad, gap: SPACE.lg };
  if (onPress)
    return (
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} feel={feel} style={[s, style]}>
        {children}
      </Pressable>
    );
  return <View style={[s, style]}>{children}</View>;
}

/** The dark inner tile (#0b0b0e) a card holds numbers and rows in. */
export function Tile({ children, style, radius = RADIUS.md, border }: { children: React.ReactNode; style?: ViewStyle; radius?: number; border?: string }) {
  const k = useKit();
  return (
    <View style={[{ backgroundColor: k.tile, borderRadius: radius, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md, borderWidth: border ? 1 : 0, borderColor: border }, style]}>
      {children}
    </View>
  );
}

/** A big number with a small unit after it, as the canvas's tiles show them. */
export function Stat({ value, unit, label, color, mono = true, size = SIZE.md }: { value: string | number; unit?: string; label: string; color?: string; mono?: boolean; size?: number }) {
  const k = useKit();
  return (
    <View style={{ gap: 2 }}>
      <Text style={{ fontSize: size, ...(mono ? MONO : BOLD), color: color ?? k.white, letterSpacing: mono ? 0 : -0.5 }}>
        {value}
        {unit ? <Text style={{ fontSize: SIZE.sm, color: A.muted, ...BOLD }}> {unit}</Text> : null}
      </Text>
      <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{label}</Text>
    </View>
  );
}

/** The 2 px rule between a card's sections. */
export function Rule({ style }: { style?: ViewStyle }) {
  const k = useKit();
  return <View style={[{ height: 2, backgroundColor: k.line2, borderRadius: 1 }, style]} />;
}

// ── Buttons ──────────────────────────────────────────────────────────────────
export type BtnKind = 'primary' | 'secondary' | 'white' | 'water' | 'color';

/**
 * The canvas's button: 2 px border with a 4 px bottom edge (5 px when big).
 *   primary   accent fill, darker accent edge, dark text
 *   secondary card fill, #2d2d36 border
 *   white     white fill, #a1a1aa edge
 *   water     cyan fill, teal edge
 *   color     any fill (`color`), its own darker edge
 */
export function Btn({
  label,
  onPress,
  kind = 'secondary',
  color,
  size = 'md',
  left,
  right,
  style,
  disabled,
  accessibilityLabel,
  textColor,
  flex,
  lines,
}: {
  label?: string;
  onPress: () => void;
  kind?: BtnKind;
  color?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  left?: React.ReactNode;
  right?: React.ReactNode;
  style?: ViewStyle;
  disabled?: boolean;
  accessibilityLabel?: string;
  textColor?: string;
  flex?: number;
  /** Cap the label to this many lines (ellipsis); unset = as before. */
  lines?: number;
}) {
  const k = useKit();
  const h = size === 'sm' ? 36 : size === 'md' ? 42 : size === 'lg' ? 46 : 54;
  const radius = size === 'xl' ? RADIUS.lg : size === 'sm' ? RADIUS.md : RADIUS.lg;
  const edge = size === 'xl' ? 5 : 4;
  // Own geometry: a fixed-height button whose label must fit two-up (Gym Mode, plan rows), so lg keeps 14.
  const fs = size === 'sm' ? SIZE.sm : size === 'xl' ? SIZE.md : size === 'lg' ? 14 : SIZE.sm;
  const fill = kind === 'primary' ? k.accent : kind === 'white' ? A.white : kind === 'water' ? A.water : kind === 'color' ? (color ?? k.accent) : k.card;
  const edgeColor =
    kind === 'primary' ? k.accentEdge : kind === 'white' ? A.whiteEdge : kind === 'water' ? A.waterEdge : kind === 'color' ? shade(color ?? k.accent) : k.line;
  const text = textColor ?? (kind === 'primary' ? k.onAccent : kind === 'secondary' ? k.white : A.ink);
  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        haptic('light');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled} // a disabled button doesn't shrink or dim on press either (queue #69)
      hitSlop={h < 44 ? { top: Math.ceil((44 - h) / 2), bottom: Math.ceil((44 - h) / 2) } : undefined}
      style={[
        {
          height: h,
          borderRadius: radius,
          backgroundColor: fill,
          // 11-21 standard: only filled (primary) buttons get the pressed edge; secondary is flat.
          borderWidth: kind === 'secondary' ? 1 : 0,
          borderColor: k.line,
          borderBottomWidth: kind === 'secondary' ? 1 : edge,
          borderBottomColor: edgeColor,
          paddingHorizontal: size === 'sm' ? SPACE.md : 14, // own geometry: two-up rows (see fs)
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: SPACE.sm,
          opacity: disabled ? 0.5 : 1,
          flex,
        },
        style,
      ]}
    >
      {left}
      {label ? <Text numberOfLines={lines} style={[{ fontSize: fs, ...BOLD, color: text }, lines ? { flexShrink: 1 } : null]}>{label}</Text> : null}
      {right}
    </Pressable>
  );
}

/** The 42 × 42 icon button (back, options, search). `primary` fills it with the accent. */
export function IconBtn({
  name,
  onPress,
  label,
  size = 42,
  primary,
  color,
  iconSize,
  style,
  children,
}: {
  name?: React.ComponentProps<typeof Icon>['name'];
  onPress: () => void;
  label: string;
  size?: number;
  primary?: boolean;
  color?: string;
  iconSize?: number;
  style?: ViewStyle;
  children?: React.ReactNode;
}) {
  const k = useKit();
  return (
    <Pressable
      onPress={() => {
        haptic('light');
        onPress();
      }}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[
        {
          width: size,
          height: size,
          borderRadius: size >= 42 ? RADIUS.lg : RADIUS.md,
          backgroundColor: primary ? k.accent : k.card,
          borderWidth: primary ? 0 : 1,
          borderColor: k.line,
          borderBottomWidth: primary ? 4 : 1,
          borderBottomColor: primary ? k.accentEdge : k.line,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      {children ?? (name ? <Icon name={name} size={iconSize ?? (size >= 42 ? 17 : 15)} color={color ?? (primary ? k.onAccent : k.white)} strokeWidth={2.6} /> : null)}
    </Pressable>
  );
}

/** The chevron that sits inside "All meals ›", "Open ›" buttons. */
export function Chev({ color, size = 14, dir = 'r' }: { color?: string; size?: number; dir?: 'r' | 'l' | 'd' }) {
  const k = useKit();
  return <Icon name={dir === 'r' ? 'chevR' : dir === 'l' ? 'chevL' : 'chevD'} size={size} color={color ?? k.white} strokeWidth={2.6} />;
}

/**
 * A chip: 40 px, 12 px radius. Selected = filled (`color`: 'accent' | 'white' |
 * a hex) with a darker bottom edge; unselected = card with the 2 px border.
 */
export function Chip({
  label,
  on,
  onPress,
  color = 'accent',
  dot,
  left,
  right,
  height = 40,
  style,
  accessibilityLabel,
  dimmed,
}: {
  label: string;
  on?: boolean;
  onPress?: () => void;
  color?: 'accent' | 'white' | string;
  /** A small colour dot before the label (the canvas's "● Low · 3"). */
  dot?: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
  height?: number;
  style?: ViewStyle;
  accessibilityLabel?: string;
  dimmed?: boolean;
}) {
  const k = useKit();
  const fill = color === 'accent' ? k.accent : color === 'white' ? A.white : color;
  const text = on ? (color === 'accent' ? k.onAccent : A.ink) : k.white;
  const fs = SIZE.sm;
  return (
    <Pressable
      onPress={() => {
        if (!onPress) return;
        haptic('light');
        onPress();
      }}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      accessibilityLabel={accessibilityLabel}
      style={[
        {
          height,
          paddingHorizontal: height <= 34 ? 11 : 14,
          borderRadius: RADIUS.md,
          backgroundColor: on ? fill : k.card,
          // Chips are choices, not actions: flat (11-21 standard).
          borderWidth: 1,
          // A white chip on the light page keeps an edge, or it vanishes.
          borderColor: on ? (color === 'white' && k.white !== A.white ? k.line : fill) : k.line,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: SPACE.sm,
          opacity: dimmed ? 0.55 : 1,
        },
        style,
      ]}
    >
      {dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} /> : null}
      {left}
      <Text style={{ fontSize: fs, ...BOLD, color: text }} numberOfLines={1}>
        {label}
      </Text>
      {right}
    </Pressable>
  );
}

/** A row of chips that wraps (the canvas's "flex-wrap" groups). */
export function Chips({ children, style, wrap = true }: { children: React.ReactNode; style?: ViewStyle; wrap?: boolean }) {
  return <View style={[{ flexDirection: 'row', flexWrap: wrap ? 'wrap' : 'nowrap', gap: SPACE.sm }, style]}>{children}</View>;
}

/** The Today / Plan switch: 1 px border, RADIUS.lg, 3 px padding, accent pill. */
export function Seg<T extends string>({ options, value, onChange, color, style }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void; color?: 'accent' | 'white'; style?: ViewStyle }) {
  const k = useKit();
  const n = useNeutralTheme(); // the Today / Plan switch is chrome: the user's accent (E20)
  const fill = color === 'white' ? A.white : n.colors.em;
  const onText = color === 'white' ? A.ink : inkOn(n.colors.em);
  return (
    <View style={[{ flexDirection: 'row', backgroundColor: k.card, borderWidth: 1, borderColor: k.line, borderRadius: RADIUS.lg, padding: SPACE.xs }, style]}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable
            key={o.id}
            onPress={() => {
              haptic('light');
              onChange(o.id);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={{ paddingVertical: SPACE.sm, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.md, backgroundColor: on ? fill : 'transparent' }}
          >
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: on ? onText : A.muted }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** "Pro", "Fills it", "2 low" — the small filled tag: 11.5 px bold, 9 px radius. */
export function Tag({ text, color, textColor, style }: { text: string; color?: string; textColor?: string; style?: ViewStyle }) {
  const k = useKit();
  const fill = color ?? k.accent;
  return (
    <View style={[{ paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm, borderRadius: RADIUS.md, backgroundColor: fill }, style]}>
      <Text style={{ fontSize: SIZE.xs, ...BOLD, color: textColor ?? (fill === k.accent ? k.onAccent : A.ink) }}>{text}</Text>
    </View>
  );
}

/** The outlined pill ("22 g to go"): tile fill, 2 px border, 12 px radius. */
export function Pill({ text, color, border, style }: { text: string; color?: string; border?: string; style?: ViewStyle }) {
  const k = useKit();
  return (
    <View style={[{ paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: k.tile, borderWidth: 1, borderColor: border ?? k.line }, style]}>
      <Text style={{ fontSize: SIZE.sm, ...BOLD, color: color ?? k.white }}>{text}</Text>
    </View>
  );
}

/** 34 × 34 − / + pair with a mono value between (the canvas's steppers). */
export function Stepper({ value, onMinus, onPlus, color, size = 34, minWidth = 48, minusLabel = 'Less', plusLabel = 'More' }: { value: string; onMinus: () => void; onPlus: () => void; color?: string; size?: number; minWidth?: number; minusLabel?: string; plusLabel?: string }) {
  const k = useKit();
  const btn = (s: '−' | '+', on: () => void, label: string) => (
    <Pressable
      onPress={() => {
        haptic('light');
        on();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={{ width: size, height: size, borderRadius: RADIUS.md, backgroundColor: k.card, borderWidth: 1, borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>{s}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
      {btn('−', onMinus, minusLabel)}
      <Text style={{ fontSize: SIZE.md, ...MONO, color: color ?? k.white, minWidth, textAlign: 'center' }}>{value}</Text>
      {btn('+', onPlus, plusLabel)}
    </View>
  );
}

// ── Bars ─────────────────────────────────────────────────────────────────────
/**
 * A progress bar as the canvas draws it: dark track, filled bar with a faint
 * white stripe along its top, and an optional accent pace line with a "now" tag.
 */
export function Bar({
  pct,
  color,
  height = 18,
  pace,
  paceTag = 'now',
  style,
}: {
  pct: number;
  color: string;
  height?: number;
  /** 0..1 along the track; draws the accent line + tag. */
  pace?: number | null;
  paceTag?: string;
  style?: ViewStyle;
}) {
  const k = useKit();
  const w = Math.max(0, Math.min(1, pct));
  const stripeTop = height >= 24 ? 6 : 4;
  const stripeH = height >= 24 ? 4 : 3;
  const showPace = pace !== undefined && pace !== null && pace > 0.02 && pace < 0.98;
  return (
    <View style={[{ height, borderRadius: height / 2, backgroundColor: k.tile, marginTop: showPace ? 22 : 0 }, style]}>
      <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${w * 100}%`, borderRadius: height / 2, backgroundColor: color, overflow: 'hidden' }}>
        {w > 0.12 && <View style={{ position: 'absolute', left: 8, right: 8, top: stripeTop, height: stripeH, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.22)' }} />}
      </View>
      {showPace && (
        <>
          <View style={{ position: 'absolute', left: `${pace * 100}%`, top: -5, bottom: -5, width: 5, marginLeft: -2.5, borderRadius: 3, borderWidth: 1, borderColor: k.tile, backgroundColor: k.accent }} />
          <View style={{ position: 'absolute', left: `${pace * 100}%`, top: -24, transform: [{ translateX: -16 }], width: 32, height: 16, borderRadius: RADIUS.pill, backgroundColor: k.accent, alignItems: 'center', justifyContent: 'center' }}>
            {/* own geometry: fits the fixed 32 × 16 tag */}
            <Text style={{ fontSize: 9.5, ...BOLD, color: k.onAccent }}>{paceTag}</Text>
          </View>
        </>
      )}
    </View>
  );
}

/** The macro's coloured circle with its letter. */
export function MacroDot({ k, size = 34 }: { k: Macro; size?: number }) {
  const m = MACROS.find((x) => x.k === k)!;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: m.color, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: Math.round(size * 0.41), ...BOLD, color: A.ink }}>{m.letter}</Text>
    </View>
  );
}

/** "84/200" in mono, the value coloured, the goal muted. */
export function Fraction({ value, goal, color, size = 14, unit }: { value: number | string; goal: number | string; color: string; size?: number; unit?: string }) {
  return (
    <Text style={{ fontSize: size, ...MONO, color }}>
      {value}
      <Text style={{ fontSize: Math.round(size * 0.78), color: A.muted, fontFamily: fonts.regular }}>
        /{goal}
        {unit ? ` ${unit}` : ''}
      </Text>
    </Text>
  );
}

// ── Headers ──────────────────────────────────────────────────────────────────
/** Sub-screens: back button, centered title (22 px) with a line above or below, a right button. */
export function HeaderB({
  title,
  sub,
  subAbove,
  onBack,
  right,
  titleRight,
  titleLeft,
  subColor,
}: {
  title: string;
  sub?: React.ReactNode;
  /** The canvas puts the time/day ABOVE the meal name on the Plate, below it elsewhere. */
  subAbove?: boolean;
  onBack?: () => void;
  right?: React.ReactNode;
  titleRight?: React.ReactNode;
  titleLeft?: React.ReactNode;
  subColor?: string;
}) {
  const k = useKit();
  const subNode = sub ? (
    typeof sub === 'string' ? (
      <Text style={{ fontSize: SIZE.sm, ...BOLD, color: subColor ?? A.muted }}>{sub}</Text>
    ) : (
      sub
    )
  ) : null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      {onBack ? <IconBtn name="chevL" label="Back" onPress={onBack} iconSize={16} /> : <View style={{ width: 42 }} />}
      <View style={{ alignItems: 'center', gap: 2, flex: 1, paddingHorizontal: SPACE.sm }}>
        {subAbove && subNode}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
          {titleLeft}
          <Text style={{ fontSize: SIZE.xl, ...BOLD, color: k.white, letterSpacing: -0.6, lineHeight: 24 }} numberOfLines={1}>
            {title}
          </Text>
          {titleRight}
        </View>
        {!subAbove && subNode}
      </View>
      {right ?? <View style={{ width: 42 }} />}
    </View>
  );
}

// ── Rows ─────────────────────────────────────────────────────────────────────
/** A settings row: title + sub at left, a control at right, on the dark tile. */
export function Row({ title, sub, children, style, titleNode }: { title?: string; sub?: string; children?: React.ReactNode; style?: ViewStyle; titleNode?: React.ReactNode }) {
  const k = useKit();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.md, minHeight: 54, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile }, style]}>
      <View style={{ flex: 1, gap: 1 }}>
        {titleNode ?? (title ? <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>{title}</Text> : null)}
        {sub ? <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>{sub}</Text> : null}
      </View>
      {children}
    </View>
  );
}

/** The check circle at the right of a selectable card: filled accent + check, or a 2 px ring. */
export function Check({ on, size = 26 }: { on: boolean; size?: number }) {
  const k = useKit();
  if (!on) return <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: k.line }} />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: k.accent, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="check" size={Math.round(size * 0.54)} color={k.onAccent} strokeWidth={3.5} />
    </View>
  );
}

/**
 * A pick-one card (goal, "How", measurement): 18 px radius, 2 px border that
 * turns accent when chosen, 5 px bottom edge, an optional 40 px icon square.
 */
export function OptionCard({
  title,
  sub,
  on,
  onPress,
  icon,
  children,
  style,
  radius = RADIUS.lg,
}: {
  title: string;
  sub?: string;
  on: boolean;
  onPress: () => void;
  icon?: React.ReactNode;
  children?: React.ReactNode;
  style?: ViewStyle;
  radius?: number;
}) {
  const k = useKit();
  return (
    <Pressable
      onPress={() => {
        haptic('light');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      feel="dim"
      style={[{ gap: SPACE.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, borderRadius: radius, backgroundColor: k.card, borderWidth: 1, borderColor: on ? k.accent : k.line }, style]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
        {icon ? (
          <View style={{ width: 40, height: 40, borderRadius: RADIUS.md, backgroundColor: on ? k.accent : k.card, borderWidth: on ? 0 : 1, borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
        ) : null}
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>{title}</Text>
          {sub ? <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted, lineHeight: 15 }}>{sub}</Text> : null}
        </View>
        <Check on={on} />
      </View>
      {children}
    </Pressable>
  );
}

/** The canvas's text box: dark tile, 2 px border, 14 px radius, a mic/other button bottom-right. */
export function NoteBox({ children, corner, minHeight = 76, style }: { children: React.ReactNode; corner?: React.ReactNode; minHeight?: number; style?: ViewStyle }) {
  const k = useKit();
  return (
    <View style={[{ minHeight, borderRadius: RADIUS.md, backgroundColor: k.tile, borderWidth: 1, borderColor: k.line, paddingVertical: SPACE.md, paddingLeft: SPACE.lg, paddingRight: corner ? 56 : SPACE.lg }, style]}>
      {children}
      {corner ? <View style={{ position: 'absolute', right: 10, bottom: 10 }}>{corner}</View> : null}
    </View>
  );
}

/** The 36 × 36 square button inside a NoteBox corner (mic, send). */
export function CornerBtn({ name, label, onPress, children }: { name?: React.ComponentProps<typeof Icon>['name']; label: string; onPress: () => void; children?: React.ReactNode }) {
  const k = useKit();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={{ width: 36, height: 36, borderRadius: RADIUS.md, backgroundColor: k.card, borderWidth: 1, borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}>
      {children ?? (name ? <Icon name={name} size={16} color={k.white} strokeWidth={2.4} /> : null)}
    </Pressable>
  );
}

/** The onboarding progress: 8 px bars, the done ones accent. */
export function StepBars({ step, total }: { step: number; total: number }) {
  const k = useKit();
  return (
    <View style={{ flex: 1, flexDirection: 'row', gap: SPACE.xs }}>
      {Array.from({ length: total }, (_, i) => ( // index key: static list (step dots)
        <View key={i} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: i < step ? k.accent : k.card }} />
      ))}
    </View>
  );
}

// ── Sheet ────────────────────────────────────────────────────────────────────
/**
 * The bottom sheet: card fill, 2 px border, 28 px top radius, a 44 × 5 handle.
 * `top` = how far down it starts (the canvas's half = 446 px, full = 64 px).
 * `surface` + `backdrop` (E36, Kuma's room): a sheet with its own place, drawn behind the content.
 */
export function Sheet({
  children,
  onClose,
  top = 'half',
  scroll = true,
  footer,
  surface,
  backdrop,
  overlay,
  handle,
}: {
  children: React.ReactNode;
  onClose: () => void;
  top?: 'half' | 'full' | number;
  scroll?: boolean;
  footer?: React.ReactNode;
  surface?: string;
  backdrop?: React.ReactNode;
  /** A full-cover layer drawn over everything inside the same Modal (iOS won't stack a second Modal). */
  overlay?: React.ReactNode;
  /** From useSheetHandle(): lets the component that renders this sheet drop it from its own buttons. */
  handle?: SheetHandle;
}) {
  const k = useKit();
  // E5 Fill (C135): the sheet rises on its own spring with its liquid surface settling, and the scrim
  // fades in (the Modal's slide used to carry the scrim up with the sheet). Closing from the sheet (X,
  // scrim, swipe) drops it and fades the scrim; a sheet's own Done/Save can do the same with
  // useSheetDrop(). The Modal itself stays 'none': its 'fade' made the rising sheet see-through over the
  // screen behind (his "glitchy" complaint), and switching it to 'slide' once risen remounted the sheet.
  const reduced = useReducedMotion();
  const drag = useSheetDrag(onClose, { enter: true, enterSpring: MOTION.arrive.sheet, reduced });
  useEffect(() => {
    if (!handle) return;
    handle.bind(drag.drop);
    return () => handle.bind(null);
  }, [handle, drag.drop]);
  const scrim = useAnimatedStyle(() => ({ opacity: interpolate(drag.y.value, [0, SCRIM_FADE_PX], [1, 0], Extrapolation.CLAMP) }));
  const maxH = top === 'full' ? '92%' : top === 'half' ? '58%' : `${top}%`;
  const fill = surface ?? k.card;
  return (
    <Modal visible transparent animationType="none" onRequestClose={() => drag.drop()}>
      <SheetRoot>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: k.colors.scrim }, scrim]} />
      <SheetCloseCtx.Provider value={drag.drop}>
      {/* The keyboard lifts the sheet on iOS and Android, and lets it grow to full height (SheetKeyboard, 12-08). */}
      <SheetKeyboard>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={() => drag.drop()} accessibilityLabel="Close" feel="none" />
          <KeyboardRoom closedMax={maxH as DimensionValue} style={[{ backgroundColor: fill, borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet, borderWidth: 1, borderBottomWidth: 0, borderColor: k.line }, drag.style]}>
            <SheetSurface fill={fill} line={k.line} />
            {backdrop ? <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet, overflow: 'hidden' }}>{backdrop}</View> : null}
            <SheetGrip drag={drag} color={k.line} />
            {scroll ? (
              <SheetScroll drag={drag} contentContainerStyle={{ paddingTop: SPACE.sm, paddingHorizontal: 20 /* own geometry: screen gutter 20 */, paddingBottom: footer ? SPACE.md : 34, gap: SPACE.md }} keyboardShouldPersistTaps="handled">
                {children}
              </SheetScroll>
            ) : (
              <GestureDetector gesture={drag.grip}>
                <View collapsable={false} style={{ paddingTop: SPACE.sm, paddingHorizontal: 20 /* own geometry: screen gutter 20 */, paddingBottom: footer ? SPACE.md : 34, gap: SPACE.md }}>{children}</View>
              </GestureDetector>
            )}
            {footer ? <View style={{ paddingHorizontal: 20 /* own geometry: screen gutter */, paddingBottom: 34 /* own geometry: scroll-end clearance */, paddingTop: SPACE.xs, gap: SPACE.sm }}>{footer}</View> : null}
          </KeyboardRoom>
        </View>
      </SheetKeyboard>
      </SheetCloseCtx.Provider>
      {overlay}
      </SheetRoot>
    </Modal>
  );
}

// A kit Sheet's drop (SheetDrag): its title X falls the sheet away first, then runs the X's own handler.
const SheetCloseCtx = createContext<((cancelled?: () => void, then?: () => void) => void) | null>(null);

export type SheetHandle = {
  drop: (then: () => void) => void;
  /** True from a drop until its close has run: a Save/Log checks it so a second tap can't write twice. */
  readonly closing: boolean;
  bind: (d: ((cancelled?: () => void, then?: () => void) => void) | null) => void;
};

/**
 * For the component that renders a kit Sheet: pass it as `handle`, then `handle.drop(then)` from a
 * Done/Save/Add falls the sheet away (180 ms, the scrim fading) before `then` closes it, instead of a
 * cut. Not bound (no sheet up): runs `then` at once. Under Reduce Motion the drop is Reanimated's
 * instant timing. Check `closing` before a write: the sheet is still tappable while it falls.
 */
export function useSheetHandle(): SheetHandle {
  const ref = useRef<((cancelled?: () => void, then?: () => void) => void) | null>(null);
  const busy = useRef(false);
  const h = useRef<SheetHandle | null>(null);
  if (!h.current) {
    h.current = {
      drop: (then) => {
        if (busy.current) return;
        const run = () => {
          busy.current = false;
          then();
        };
        if (!ref.current) return then();
        busy.current = true;
        // A finger catching the sheet mid-drop keeps it open: let the next tap act again.
        ref.current(() => {
          busy.current = false;
        }, run);
      },
      get closing() {
        return busy.current;
      },
      bind: (d) => {
        ref.current = d;
        busy.current = false;
      },
    };
  }
  return h.current;
}

/**
 * Inside a kit Sheet: `drop(then)` falls the sheet away (180 ms, the scrim fading), then runs `then`
 * (say, the parent closing it after a save). Outside one: runs `then` at once.
 */
export function useSheetDrop(): (then: () => void) => void {
  const drop = useContext(SheetCloseCtx);
  return (then) => (drop ? drop(undefined, then) : then());
}
// The scrim is gone by the time the sheet has fallen this far.
const SCRIM_FADE_PX = 520;

/** The sheet's title row: 24 px title + 12 px sub at left, a 38 px close square at right. */
export function SheetTitle({ title, sub, onClose }: { title: string; sub?: string; onClose: () => void }) {
  const k = useKit();
  const drop = useContext(SheetCloseCtx);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <View style={{ gap: 2, flex: 1 }}>
        <Text style={{ fontSize: SIZE.xl, ...BOLD, color: k.white, letterSpacing: -0.7 }}>{title}</Text>
        {sub ? <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{sub}</Text> : null}
      </View>
      <Pressable onPress={() => (drop ? drop(undefined, onClose) : onClose())} accessibilityRole="button" accessibilityLabel="Close" hitSlop={6} style={{ width: 38, height: 38, borderRadius: RADIUS.md, backgroundColor: k.tile, borderWidth: 1, borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="x" size={14} color={k.white} strokeWidth={3} />
      </Pressable>
    </View>
  );
}

/** The fixed bottom action area every full screen ends with. */
export function Footer({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const k = useKit();
  return <View style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20 /* own geometry: screen gutter */, paddingTop: SPACE.md, paddingBottom: 34 /* own geometry: scroll-end clearance */, backgroundColor: k.bg, gap: SPACE.sm }, style]}>{children}</View>;
}

/** Screen padding as the canvas has it: 20 px sides. */
export const SCREEN_PAD = 20;

/** The cart (grocery) icon the canvas draws inline. */
export function CartIcon({ color, size = 15 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M3 4h2l2.5 11h11L21 7H6" />
      <Circle cx={9} cy={20} r={1.6} />
      <Circle cx={17} cy={20} r={1.6} />
    </Svg>
  );
}

/** The four-point star the canvas puts on AI buttons. */
export function SparkIcon({ color, size = 14 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
      <Path d="M12 2l2.2 6.3L21 10.5l-6.8 2.2L12 19l-2.2-6.3L3 10.5l6.8-2.2z" />
    </Svg>
  );
}
