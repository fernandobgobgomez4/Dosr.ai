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
import type { AccentKey, ThemeKey } from './theme';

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
  return {
    settings: {
      unitSystem: typeof data.unit_system === 'string' ? data.unit_system : undefined,
      mascotChatter: typeof data.mascot_chatter === 'boolean' ? data.mascot_chatter : undefined,
      homeSections: reviveHomeSections(data.home_sections),
      accent: typeof data.accent === 'string' ? (data.accent as AccentKey) : undefined,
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
    accent: s.accent,
    home_sections: s.homeSections,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    console.warn('[settingsSync] push failed:', error.message);
    return false;
  }
  return true;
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
