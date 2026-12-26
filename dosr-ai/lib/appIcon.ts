// The home-screen icon follows the accent (Pro, 10-13): the DOSR-AI mark
// with every blade and the dot in the chosen colour, the look Fernando
// picked on 2026-10-13. The icons are the same flat files the in-app accent
// options show (assets/images/app-icons, drawn by scripts/app-icons.py) and
// are registered in app.json under expo-alternate-app-icons.
//
// Changing the icon needs that package's native module, which only ships
// with a store build (not by OTA). The module is resolved at runtime and a
// build without it makes every call here a no-op, so this file is safe in
// any bundle. The store icon (one lit blade) stays the default for anyone
// who has never picked an accent; Emerald is its all-blades twin.
import { Platform } from 'react-native';
import type { AccentKey } from './theme';

// Accent key → icon name in app.json. Anything unknown → the store icon.
const ICON_FOR: Partial<Record<AccentKey, string>> = {
  emerald: 'Emerald',
  violet: 'Violet',
  cyan: 'Cyan',
  amber: 'Amber',
  rose: 'Crimson',
  // E24 set (1.1 TestFlight only): kept so a tester's icon still resolves.
  ink: 'Ink',
  bone: 'Bone',
  rosegold: 'RoseGold',
  orchid: 'Orchid',
  // E27: every pickable accent has its own icon, Petrol (the default) too. Anyone who never picked keeps
  // the store icon (one lit blade).
  petrol: 'Petrol',
  mulberry: 'Mulberry',
  lime: 'Lime',
  azure: 'Azure',
  coral: 'Coral',
  // 1.1.2: his six. Blue keeps the azure key and its icon name.
  raspberry: 'Raspberry',
  peach: 'Peach',
  yellow: 'Yellow',
  purple: 'Purple',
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
