// Demographics sync — the user's body stats (age/gender/height/weight + macro
// activity/goal) mirrored to Supabase. Local-first: AppDataContext stays the
// primary store; this mirrors it to/from the cloud.
//
//   demographics ↔ `demographics` (ONE jsonb doc per user, upserted)
//
// Kept separate from the profile sync on purpose so it can't affect the
// auth/profile flow. pullDemographics returns { demographics } on success
// (demographics may itself be null = no data yet) and null only on a genuine
// error, so the caller can tell "no data" apart from "read failed".
import { supabase } from './supabase';
import type { Demographics } from './demographics';

const numOr0 = (v: unknown): number => (typeof v === 'number' ? v : Number(v) || 0);

function reviveDemographics(v: unknown): Demographics | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const g = o.gender;
  return {
    age: numOr0(o.age),
    gender: g === 'male' || g === 'female' ? g : null,
    heightCm: numOr0(o.heightCm),
    weightKg: numOr0(o.weightKg),
    activity: typeof o.activity === 'string' ? (o.activity as Demographics['activity']) : undefined,
    goal: typeof o.goal === 'string' ? (o.goal as Demographics['goal']) : undefined,
    heightGuessed: o.heightGuessed === true ? true : undefined,
    weightGuessed: o.weightGuessed === true ? true : undefined,
  };
}

export async function pullDemographics(
  userId: string,
): Promise<{ demographics: Demographics | null } | null> {
  const { data, error } = await supabase
    .from('demographics')
    .select('data')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    console.warn('[demographicsSync] pull failed:', error.message);
    return null;
  }
  return { demographics: data ? reviveDemographics(data.data) : null };
}

export async function pushDemographics(
  userId: string,
  demographics: Demographics | null,
): Promise<boolean> {
  const { error } = await supabase.from('demographics').upsert({
    user_id: userId,
    data: demographics,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    console.warn('[demographicsSync] push failed:', error.message);
    return false;
  }
  return true;
}
