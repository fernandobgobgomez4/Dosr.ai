// Theme provider — exposes the resolved color palette plus the accent/theme
// keys, both persisted. The whole app re-skins from these two keys: the
// accent recolors the emerald-family tokens, the theme swaps the surfaces.
//
// Palette changes are wrapped in a soft "wash": the app dips opacity on the
// exact frame the new colors land, then eases back to full — so switching the
// accent in Settings reads as a smooth transition instead of a hard snap.
// (Inline styles can't tween colors app-wide; this is the production-safe way
// to make the swap feel animated everywhere at once.)
import React, { createContext, useCallback, useContext, useMemo } from 'react';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { usePersistentState } from './storage';
import { setAppIconForAccent } from './appIcon';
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
  const [accentKey, setAccentKeyRaw, accentHydrated] = usePersistentState<AccentKey>(
    'accent',
    'emerald',
  );
  const [themeKey, setThemeKeyRaw, themeHydrated] = usePersistentState<ThemeKey>('theme', 'dark');

  // Color-wash driver. Dropping the value synchronously and easing back up is
  // deliberately race-free: rapid re-picks just re-dip and the single timing
  // animation always lands at 1.
  const wash = useSharedValue(1);
  const washStyle = useAnimatedStyle(() => ({ opacity: wash.value }));
  const runWash = useCallback(() => {
    wash.value = 0.7;
    wash.value = withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) });
  }, [wash]);

  const setAccentKey = useCallback(
    (k: AccentKey) => {
      runWash();
      setAccentKeyRaw(k);
      // The home-screen icon follows (a no-op in a build without the native module).
      void setAppIconForAccent(k);
    },
    [runWash, setAccentKeyRaw],
  );
  const setThemeKey = useCallback(
    (k: ThemeKey) => {
      runWash();
      setThemeKeyRaw(k);
    },
    [runWash, setThemeKeyRaw],
  );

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

  return (
    <ThemeContext.Provider value={value}>
      <Animated.View style={[{ flex: 1 }, washStyle]}>{children}</Animated.View>
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within <ThemeProvider>');
  return ctx;
}
