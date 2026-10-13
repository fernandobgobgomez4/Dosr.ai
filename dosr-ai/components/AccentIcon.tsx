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
};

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
