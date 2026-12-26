// The app icon in one accent, as a picture. Each accent is a single flat
// PNG (assets/images/app-icons/<accent>-swatch.png, drawn by
// scripts/app-icons.py from the store icon's own geometry, corners already
// rounded). Nothing is layered or scaled at runtime, which is why it stays
// crisp at 34 pt: the two earlier tries (an SVG mark on a tile, then on a
// disc) rasterised small and blurred. Fernando 10-13: this is the icon in
// every accent, and the same file goes on the home screen (lib/appIcon.ts).
import React from 'react';
import { Image } from 'expo-image';
import type { AccentKey } from '../lib/theme';

export const ACCENT_ICON: Record<AccentKey, number> = {
  emerald: require('../assets/images/app-icons/emerald-swatch.png'),
  violet: require('../assets/images/app-icons/violet-swatch.png'),
  cyan: require('../assets/images/app-icons/cyan-swatch.png'),
  amber: require('../assets/images/app-icons/amber-swatch.png'),
  rose: require('../assets/images/app-icons/crimson-swatch.png'),
  platinum: require('../assets/images/app-icons/platinum-swatch.png'),
  steel: require('../assets/images/app-icons/steel-swatch.png'),
  ink: require('../assets/images/app-icons/ink-swatch.png'),
  bone: require('../assets/images/app-icons/bone-swatch.png'),
  rosegold: require('../assets/images/app-icons/rosegold-swatch.png'),
  orchid: require('../assets/images/app-icons/orchid-swatch.png'),
  petrol: require('../assets/images/app-icons/petrol-swatch.png'),
  mulberry: require('../assets/images/app-icons/mulberry-swatch.png'),
  lime: require('../assets/images/app-icons/lime-swatch.png'),
  azure: require('../assets/images/app-icons/azure-swatch.png'),
  coral: require('../assets/images/app-icons/coral-swatch.png'),
  raspberry: require('../assets/images/app-icons/raspberry-swatch.png'),
  peach: require('../assets/images/app-icons/peach-swatch.png'),
  yellow: require('../assets/images/app-icons/yellow-swatch.png'),
  purple: require('../assets/images/app-icons/purple-swatch.png'),
};

// The mark alone (no tile, hub cut out), for the floating accent options.
export const ACCENT_MARK: Record<AccentKey, number> = {
  emerald: require('../assets/images/app-icons/emerald-mark.png'),
  violet: require('../assets/images/app-icons/violet-mark.png'),
  cyan: require('../assets/images/app-icons/cyan-mark.png'),
  amber: require('../assets/images/app-icons/amber-mark.png'),
  rose: require('../assets/images/app-icons/crimson-mark.png'),
  platinum: require('../assets/images/app-icons/platinum-mark.png'),
  steel: require('../assets/images/app-icons/steel-mark.png'),
  ink: require('../assets/images/app-icons/ink-mark.png'),
  bone: require('../assets/images/app-icons/bone-mark.png'),
  rosegold: require('../assets/images/app-icons/rosegold-mark.png'),
  orchid: require('../assets/images/app-icons/orchid-mark.png'),
  petrol: require('../assets/images/app-icons/petrol-mark.png'),
  mulberry: require('../assets/images/app-icons/mulberry-mark.png'),
  lime: require('../assets/images/app-icons/lime-mark.png'),
  azure: require('../assets/images/app-icons/azure-mark.png'),
  coral: require('../assets/images/app-icons/coral-mark.png'),
  raspberry: require('../assets/images/app-icons/raspberry-mark.png'),
  peach: require('../assets/images/app-icons/peach-mark.png'),
  yellow: require('../assets/images/app-icons/yellow-mark.png'),
  purple: require('../assets/images/app-icons/purple-mark.png'),
};

/** The icon as a tile (rounded dark square). */
export const AccentIcon = React.memo(function AccentIcon({ accentKey, size }: { accentKey: AccentKey; size: number }) {
  return (
    <Image
      source={ACCENT_ICON[accentKey] ?? ACCENT_ICON.emerald}
      style={{ width: size, height: size }}
      contentFit="contain"
      cachePolicy="memory"
      accessibilityIgnoresInvertColors
    />
  );
});

/** The mark alone, for anything that floats it on its own background. */
export const AccentMark = React.memo(function AccentMark({ accentKey, size }: { accentKey: AccentKey; size: number }) {
  return (
    <Image
      source={ACCENT_MARK[accentKey] ?? ACCENT_MARK.emerald}
      style={{ width: size, height: size }}
      contentFit="contain"
      cachePolicy="memory"
      accessibilityIgnoresInvertColors
    />
  );
});
