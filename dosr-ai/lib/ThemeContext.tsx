// Theme provider — exposes the resolved color palette plus the accent/theme
// keys, both persisted. The whole app re-skins from these two keys: the
// accent recolors the emerald-family tokens, the theme swaps the surfaces.
import React, { createContext, useContext, useMemo } from 'react';
import { usePersistentState } from './storage';
import {
  C,
  ACCENTS,
  THEMES,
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
  const [accentKey, setAccentKey, accentHydrated] = usePersistentState<AccentKey>(
    'accent',
    'emerald',
  );
  const [themeKey, setThemeKey, themeHydrated] = usePersistentState<ThemeKey>('theme', 'dark');

  const value = useMemo<ThemeContextValue>(() => {
    const accent = ACCENTS[accentKey] ?? ACCENTS.emerald;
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

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within <ThemeProvider>');
  return ctx;
}
