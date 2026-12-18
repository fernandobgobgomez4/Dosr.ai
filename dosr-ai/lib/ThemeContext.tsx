// Theme provider — exposes the resolved color palette plus the accent/theme
// keys, both persisted. The whole app re-skins from these two keys: the
// accent recolors the emerald-family tokens, the theme swaps the surfaces.
//
// A pick just changes the colours. The whole-screen opacity "wash" that used
// to dip the app to 70% on every accent or theme change is gone (Fernando
// 10-13: it read as the screen darkening, not as a transition).
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { usePersistentState } from './storage';
import { setAppIconForAccent } from './appIcon';
import { setNotifyAccent } from './notifyBudget';
import {
  ACCENTS,
  ACCENTS_PAPER,
  THEMES,
  onAccentFor,
  PICKABLE_THEMES,
  setPartAccent,
  setLiveTheme,
  partAccent,
  DEFAULT_ACCENT,
  isPickableAccent,
  pickableAccent,
  type Accent,
  type AccentKey,
  type Palette,
  type Theme,
  type ThemeKey,
} from './theme';

type ThemeContextValue = {
  colors: Palette;
  accent: Accent;
  accentKey: AccentKey;
  /** `tapped`: the user picked it in a picker, so the icon follows even if the accent is already on. */
  setAccentKey: (k: AccentKey, tapped?: boolean) => void;
  theme: Theme;
  themeKey: ThemeKey;
  setThemeKey: (k: ThemeKey) => void;
  hydrated: boolean;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [accentKey, setAccentKeyRaw, accentHydrated] = usePersistentState<AccentKey>(
    'accent',
    DEFAULT_ACCENT,
  );
  const [themeKey, setThemeKeyRaw, themeHydrated] = usePersistentState<ThemeKey>('theme', 'dark');

  // The accent the app is on now, read by setAccentKey without re-creating it.
  const accentNow = useRef(accentKey);
  accentNow.current = accentKey;
  const setAccentKey = useCallback(
    (k: AccentKey, tapped?: boolean) => {
      // Same accent = nothing to do. The sign-in settings pull sets the accent it finds (every
      // cloud row carries 'emerald'), and changing the icon there swapped the store icon for the
      // Emerald one and raised iOS's "You have changed the icon" alert on first sign-in (C9 #14).
      // An accent that isn't pickable any more (an old cloud row, an older build) lands on its move or the
      // default (E20, E27).
      const next = pickableAccent(k);
      // A tap on the accent already on still points the icon at it: a migrated user (old icon kept)
      // gets the right icon back by tapping the accent they're on (E21). setAppIconForAccent skips if it's right.
      if (next === accentNow.current) {
        if (tapped && next === k) void setAppIconForAccent(next);
        return;
      }
      setAccentKeyRaw(next);
      // The home-screen icon follows (a no-op in a build without the native module). A migrated
      // user (below) never comes through here, so nobody gets iOS's icon alert without a tap.
      if (next === k) void setAppIconForAccent(next);
    },
    [setAccentKeyRaw],
  );
  // Light is held until the palette fix (C9 #9; see PICKABLE_THEMES in lib/theme). Any request for a
  // look that isn't pickable (an old cloud settings row, an older build) lands on Dark Premium.
  const setThemeKey = useCallback(
    (k: ThemeKey) => setThemeKeyRaw(PICKABLE_THEMES.includes(k) ? k : 'dark'),
    [setThemeKeyRaw],
  );
  // E20/E27: a user on a retired accent moves once, after the stored value loads (ACCENT_MOVES, else the
  // default). The icon is left as it is (changing it raises iOS's "You have changed the icon" alert);
  // it follows the next accent they pick.
  useEffect(() => {
    if (accentHydrated && !isPickableAccent(accentKey)) setAccentKeyRaw(pickableAccent(accentKey));
  }, [accentHydrated, accentKey, setAccentKeyRaw]);
  // A user already on Light is moved to Dark Premium once, after the stored value loads. Light is
  // held until the palette fix, so this can't recur until PICKABLE_THEMES offers it again.
  useEffect(() => {
    if (themeHydrated && !PICKABLE_THEMES.includes(themeKey)) setThemeKeyRaw('dark');
  }, [themeHydrated, themeKey, setThemeKeyRaw]);

  const value = useMemo<ThemeContextValue>(() => {
    // Paper wears its own darker version of each accent (none of it is pickable until 1.1.2).
    const accent = (themeKey === 'paper' ? ACCENTS_PAPER[accentKey] : undefined) ?? ACCENTS[accentKey] ?? ACCENTS[DEFAULT_ACCENT];
    // Notifications wear the accent too. Set while rendering (not in an effect) so it is in place
    // before any child effect schedules a notification on launch.
    setNotifyAccent(accent.hi);
    // Water's colour is read from plain code (lib/water, the nutrition kit); keep it on this accent. Set
    // while rendering, not in an effect, so it is in place before any child renders.
    setPartAccent(accentKey);
    // The look, for plain code that reads colours outside React (MACRO, the kit, the Hand; E9). Same timing.
    setLiveTheme(themeKey);
    const theme = THEMES[themeKey] ?? THEMES.dark;
    // Resolved palette: the look's whole palette (D5 batch 1; Dark's is C), with the
    // accent-driven emerald tokens and the ink on them overridden.
    const colors: Palette = {
      ...theme.palette,
      onAccent: onAccentFor(accent.base, theme.palette),
      em: accent.base,
      emHi: accent.hi,
      emGlow: accent.glow,
      emDim: accent.dim,
      emLine: accent.line,
    };
    return {
      colors,
      accent,
      accentKey,
      setAccentKey,
      theme,
      themeKey,
      setThemeKey,
      hydrated: accentHydrated && themeHydrated,
    };
  }, [accentKey, themeKey, accentHydrated, themeHydrated, setAccentKey, setThemeKey]);

  return (
    <ThemeContext.Provider value={value}>
      <View style={{ flex: 1 }}>{children}</View>
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within <ThemeProvider>');
  return ctx;
}

// ── The domain owns its colour (E20, D18 colour A) ─────────────────────────────────────────────
// PartScope: a logging page (or sheet) wears its domain's colour as `colors.em` inside it, so the
// page's own marks read dose / lift / food / water. The neutral chrome inside it (switches, the Seg,
// the split switch, the backdrop edge, unit pills) reads the user's accent through useNeutralTheme().
type ScopePart = 'dose' | 'lift' | 'food' | 'water';
const NeutralContext = createContext<ThemeContextValue | null>(null);
export function PartScope({ part, children }: { part: ScopePart; children: React.ReactNode }) {
  const parent = useTheme();
  const neutral = useContext(NeutralContext) ?? parent; // a nested scope keeps the user's accent as neutral
  const value = useMemo<ThemeContextValue>(() => {
    const a = partAccent(part); // E9: Paper's own part colour on Paper; Dark's ACCENTS entry otherwise
    return { ...parent, accent: a, colors: { ...parent.colors, onAccent: onAccentFor(a.base, parent.colors), em: a.base, emHi: a.hi, emGlow: a.glow, emDim: a.dim, emLine: a.line } };
  }, [parent, part]);
  return (
    <NeutralContext.Provider value={neutral}>
      <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
    </NeutralContext.Provider>
  );
}
/** The user's own accent, even inside a PartScope: for chrome that isn't part of any domain. */
export function useNeutralTheme() {
  const t = useTheme();
  return useContext(NeutralContext) ?? t;
}
