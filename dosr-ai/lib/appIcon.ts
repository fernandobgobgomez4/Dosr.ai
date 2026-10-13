// The home-screen icon follows the accent (Pro, 10-13): the DOSR-AI mark with
// its blade and dot in the chosen colour. The icons themselves are in
// assets/images/app-icons (made from the shipped icon by recolouring its
// green) and registered in app.json under expo-alternate-app-icons.
//
// Changing the icon needs that package's native module, which only ships
// with a store build (not by OTA). The module is resolved at runtime and a
// build without it makes every call here a no-op, so this file is safe in
// any bundle. Emerald is the shipped icon, so it resets to the default.
import { Platform } from 'react-native';
import type { AccentKey } from './theme';

// Accent key → icon name in app.json. Emerald (and anything unknown) → default.
const ICON_FOR: Partial<Record<AccentKey, string>> = {
  violet: 'Violet',
  cyan: 'Cyan',
  amber: 'Amber',
  rose: 'Crimson',
};

type IconModule = {
  supportsAlternateIcons: boolean;
  setAlternateAppIcon: (name: string | null) => Promise<string | null>;
  getAppIconName: () => string | null;
};

let cached: IconModule | null | undefined;
function iconModule(): IconModule | null {
  if (cached !== undefined) return cached;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cached = require('expo-alternate-app-icons') as IconModule;
  } catch {
    cached = null; // the native module isn't in this build
  }
  return cached;
}

/** Points the home-screen icon at the accent. Resolves without doing anything where it can't. */
export async function setAppIconForAccent(accent: AccentKey): Promise<void> {
  if (Platform.OS === 'web') return;
  const m = iconModule();
  if (!m?.supportsAlternateIcons) return;
  const name = ICON_FOR[accent] ?? null;
  try {
    if (m.getAppIconName() === name) return;
    await m.setAlternateAppIcon(name);
  } catch {
    // the OS declined (e.g. the app is in the background); the accent still applies
  }
}
