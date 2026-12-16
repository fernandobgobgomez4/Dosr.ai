// App-settings sync — units, mascot toggle, home layout, and theme/accent
// mirrored to Supabase. Local-first: the values live in AppDataContext
// (unitSystem, mascotChatter, homeSections) and ThemeContext (accent, theme);
// this module just reads/writes the cloud copy.
//
//   user_settings (ONE row per user, upserted): unit_system, mascot_chatter,
//   theme, accent, home_sections (jsonb).
//
// pullSettings returns { settings } on success (settings may be null = no row
// yet) and null only on a genuine error, so the caller can tell "no cloud
// settings" apart from "read failed" and skip pushing on a real error.
import { supabase } from './supabase';
import type { HomeSection } from './AppDataContext';
import { legacyAccent, type AccentKey, type ThemeKey } from './theme';

export type CloudSettings = {
  unitSystem?: string;
  mascotChatter?: boolean;
  homeSections?: HomeSection[];
  accent?: AccentKey;
  theme?: ThemeKey;
};

function reviveHomeSections(v: unknown): HomeSection[] | undefined {
  return Array.isArray(v) ? (v as HomeSection[]) : undefined;
}

export async function pullSettings(
  userId: string,
): Promise<{ settings: CloudSettings | null } | null> {
  const { data, error } = await supabase
    .from('user_settings')
    .select('unit_system, mascot_chatter, theme, accent, home_sections')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    console.warn('[settingsSync] pull failed:', error.message);
    return null;
  }
  if (!data) return { settings: null };
  // The real pick lives in accent_v2 (migration 0038); `accent` holds what old builds understand.
  // v2 counts only while the legacy column still agrees with it: if an old build changed `accent`
  // since, that newer choice wins (and maps to a pickable accent on this build).
  const v2 = await pullAccentV2(userId);
  const legacy = typeof data.accent === 'string' ? (data.accent as AccentKey) : undefined;
  // A v2 from a retired accent (a 1.1 TestFlight pick like Ink) is passed through raw: setAccentKey moves it
  // (pickableAccent) and, since what it set differs from what it was asked, leaves the icon alone, so no
  // iOS "You have changed the icon" alert without a tap (E27, C9 #14).
  const accent = v2 && legacyAccent(v2) === legacy ? v2 : legacy;
  return {
    settings: {
      unitSystem: typeof data.unit_system === 'string' ? data.unit_system : undefined,
      mascotChatter: typeof data.mascot_chatter === 'boolean' ? data.mascot_chatter : undefined,
      homeSections: reviveHomeSections(data.home_sections),
      accent,
      theme: typeof data.theme === 'string' ? (data.theme as ThemeKey) : undefined,
    },
  };
}

export async function pushSettings(
  userId: string,
  s: {
    unitSystem: string;
    mascotChatter: boolean;
    homeSections: HomeSection[];
    accent: AccentKey;
    theme: ThemeKey;
  },
): Promise<boolean> {
  const { error } = await supabase.from('user_settings').upsert({
    user_id: userId,
    unit_system: s.unitSystem,
    mascot_chatter: s.mascotChatter,
    theme: s.theme,
    accent: legacyAccent(s.accent),
    home_sections: s.homeSections,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    console.warn('[settingsSync] push failed:', error.message);
    return false;
  }
  // A failed accent_v2 write retries with the rest (the column missing, before 0038, doesn't count).
  return pushAccentV2(userId, s.accent);
}

// accent_v2 (migration 0038) on its own calls, like gym_plan: until the migration runs these fail
// quietly and the accent simply stays on this phone (the cloud keeps the legacy one).
async function pullAccentV2(userId: string): Promise<AccentKey | undefined> {
  const { data, error } = await supabase.from('user_settings').select('accent_v2').eq('user_id', userId).maybeSingle();
  if (error || !data) return undefined;
  const v = (data as { accent_v2?: unknown }).accent_v2;
  return typeof v === 'string' ? (v as AccentKey) : undefined;
}
async function pushAccentV2(userId: string, accent: AccentKey): Promise<boolean> {
  const { error } = await supabase.from('user_settings').update({ accent_v2: accent }).eq('user_id', userId);
  if (!error) return true;
  const missing = error.code === '42703' || error.code === 'PGRST204';
  console.warn('[settingsSync] accent_v2 push', missing ? 'skipped (migration 0038 not run)' : 'failed:', error.message);
  return missing;
}

// ── Gym Mode plan (migration 0033: user_settings.gym_plan) ──────────────────
// Kept apart from the settings above on purpose: if the column isn't there yet (migration not
// run), only the plan sync fails; units, theme and the rest keep syncing.
export async function pullGymPlan(userId: string): Promise<{ plan: unknown } | null> {
  const { data, error } = await supabase.from('user_settings').select('gym_plan').eq('user_id', userId).maybeSingle();
  if (error) {
    console.warn('[settingsSync] gym plan pull failed:', error.message);
    return null;
  }
  return { plan: data?.gym_plan ?? null };
}

export async function pushGymPlan(userId: string, plan: unknown): Promise<boolean> {
  const { error } = await supabase
    .from('user_settings')
    .upsert({ user_id: userId, gym_plan: plan, updated_at: new Date().toISOString() });
  if (error) {
    console.warn('[settingsSync] gym plan push failed:', error.message);
    return false;
  }
  return true;
}
