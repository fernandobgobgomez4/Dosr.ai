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
  C,
  ACCENTS,
  THEMES,
  PICKABLE_THEMES,
  setPartAccent,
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
  setAccentKey: (k: AccentKey) => void;
  theme: Theme;
  themeKey: ThemeKey;
  setThemeKey: (k: ThemeKey) => void;
  hydrated: boolean;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [accentKey, setAccentKeyRaw, accentHydrated] = usePersistentState<AccentKey>(
    'accent',
    'emerald',
  );
  const [themeKey, setThemeKeyRaw, themeHydrated] = usePersistentState<ThemeKey>('theme', 'dark');

  // The accent the app is on now, read by setAccentKey without re-creating it.
  const accentNow = useRef(accentKey);
  accentNow.current = accentKey;
  const setAccentKey = useCallback(
    (k: AccentKey) => {
      // Same accent = nothing to do. The sign-in settings pull sets the accent it finds (every
      // cloud row carries 'emerald'), and changing the icon there swapped the store icon for the
      // Emerald one and raised iOS's "You have changed the icon" alert on first sign-in (C9 #14).
      if (k === accentNow.current) return;
      setAccentKeyRaw(k);
      // The home-screen icon follows (a no-op in a build without the native module).
      void setAppIconForAccent(k);
    },
    [setAccentKeyRaw],
  );
  // Light is held until the palette fix (C9 #9; see PICKABLE_THEMES in lib/theme). Any request for a
  // look that isn't pickable (an old cloud settings row, an older build) lands on Dark Premium.
  const setThemeKey = useCallback(
    (k: ThemeKey) => setThemeKeyRaw(PICKABLE_THEMES.includes(k) ? k : 'dark'),
    [setThemeKeyRaw],
  );
  // A user already on Light is moved to Dark Premium once, after the stored value loads. Light is
  // held until the palette fix, so this can't recur until PICKABLE_THEMES offers it again.
  useEffect(() => {
    if (themeHydrated && !PICKABLE_THEMES.includes(themeKey)) setThemeKeyRaw('dark');
  }, [themeHydrated, themeKey, setThemeKeyRaw]);

  const value = useMemo<ThemeContextValue>(() => {
    const accent = ACCENTS[accentKey] ?? ACCENTS.emerald;
    // Notifications wear the accent too. Set while rendering (not in an effect) so it is in place
    // before any child effect schedules a notification on launch.
    setNotifyAccent(accent.hi);
    // Water's colour is read from plain code (lib/water, the nutrition kit); keep it on this accent. Set
    // while rendering, not in an effect, so it is in place before any child renders.
    setPartAccent(accentKey);
    const theme = THEMES[themeKey] ?? THEMES.dark;
    // Resolved palette: base tokens, with theme surfaces and accent-driven
    // emerald tokens overridden.
    const colors: Palette = {
      ...C,
      bg: theme.bg,
      surface: theme.surface,
      card: theme.card,
      text: theme.text,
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
