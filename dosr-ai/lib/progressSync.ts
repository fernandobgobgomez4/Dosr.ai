// Progress sync — three collections from the Progress screen mirrored to
// Supabase. Local-first: AppDataContext stays the primary store; these mirror
// it to/from the cloud.
//
//   weights        ↔ `weight_entries`  (body-weight log, keyed by date)
//   liftSessions   ↔ `lift_sessions`   (strength sessions; sets ride as jsonb)
//   customExercises↔ `custom_exercises`(user-defined exercises)
//
// Progress PHOTOS are deliberately NOT synced here — they're base64 dataURLs
// that belong in Supabase Storage, not a Postgres row. That's a separate task.
//
// Replace-all on push; pull returns null on a genuine error (network / RLS /
// missing table) so the caller SKIPS pushing and never wipes the cloud.
import { supabase } from './supabase';
import type { WeightEntry, LiftSession, CustomExercise, LiftSet } from './lifts';

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const opt = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);
const numOr0 = (v: unknown): number => (typeof v === 'number' ? v : Number(v) || 0);

// ── Weight entries (no local id — identity is the date) ──────────────────────
export async function pullWeights(userId: string): Promise<WeightEntry[] | null> {
  const { data, error } = await supabase
    .from('weight_entries')
    .select('*')
    .eq('user_id', userId);
  if (error) {
    console.warn('[progressSync] weights pull failed:', error.message);
    return null;
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  return rows.map((row) => ({ date: str(row.entry_date), kg: numOr0(row.weight_kg) }));
}

export async function pushWeights(userId: string, weights: WeightEntry[]): Promise<boolean> {
  const del = await supabase.from('weight_entries').delete().eq('user_id', userId);
  if (del.error) {
    console.warn('[progressSync] weights push (delete) failed:', del.error.message);
    return false;
  }
  if (weights.length === 0) return true;
  const rows = weights.map((w) => ({
    user_id: userId,
    entry_date: w.date || null,
    weight_kg: typeof w.kg === 'number' ? w.kg : null,
  }));
  const ins = await supabase.from('weight_entries').insert(rows);
  if (ins.error) {
    console.warn('[progressSync] weights push (insert) failed:', ins.error.message);
    return false;
  }
  return true;
}

// ── Lift sessions ─────────────────────────────────────────────────────────────
function reviveSets(v: unknown): LiftSet[] {
  if (!Array.isArray(v)) return [];
  return (v as unknown[]).map((s) => {
    const o = (s ?? {}) as Record<string, unknown>;
    return { weight: numOr0(o.weight), reps: numOr0(o.reps) };
  });
}

export async function pullLiftSessions(userId: string): Promise<LiftSession[] | null> {
  const { data, error } = await supabase.from('lift_sessions').select('*').eq('user_id', userId);
  if (error) {
    console.warn('[progressSync] lifts pull failed:', error.message);
    return null;
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  return rows.map((row, i) => ({
    id: str(row.local_id) || `lift_${Date.now()}_${i}`,
    date: str(row.session_date),
    exerciseId: str(row.exercise_id),
    sets: reviveSets(row.sets),
    notes: opt(row.notes),
  }));
}

export async function pushLiftSessions(
  userId: string,
  sessions: LiftSession[],
): Promise<boolean> {
  const del = await supabase.from('lift_sessions').delete().eq('user_id', userId);
  if (del.error) {
    console.warn('[progressSync] lifts push (delete) failed:', del.error.message);
    return false;
  }
  if (sessions.length === 0) return true;
  const rows = sessions.map((s) => ({
    user_id: userId,
    local_id: s.id,
    session_date: s.date || null,
    exercise_id: s.exerciseId || null,
    sets: Array.isArray(s.sets) ? s.sets : [],
    notes: s.notes || null,
  }));
  const ins = await supabase.from('lift_sessions').insert(rows);
  if (ins.error) {
    console.warn('[progressSync] lifts push (insert) failed:', ins.error.message);
    return false;
  }
  return true;
}

// ── Custom exercises ──────────────────────────────────────────────────────────
export async function pullCustomExercises(userId: string): Promise<CustomExercise[] | null> {
  const { data, error } = await supabase.from('custom_exercises').select('*').eq('user_id', userId);
  if (error) {
    console.warn('[progressSync] exercises pull failed:', error.message);
    return null;
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  return rows.map((row, i) => ({
    id: str(row.local_id) || `ex_${Date.now()}_${i}`,
    l: str(row.label),
    cat: str(row.category),
    muscle: str(row.muscle),
    equip: str(row.equip),
    custom: true,
  }));
}

export async function pushCustomExercises(
  userId: string,
  exercises: CustomExercise[],
): Promise<boolean> {
  const del = await supabase.from('custom_exercises').delete().eq('user_id', userId);
  if (del.error) {
    console.warn('[progressSync] exercises push (delete) failed:', del.error.message);
    return false;
  }
  if (exercises.length === 0) return true;
  const rows = exercises.map((e) => ({
    user_id: userId,
    local_id: e.id,
    label: e.l || null,
    category: e.cat || null,
    muscle: e.muscle || null,
    equip: e.equip || null,
  }));
  const ins = await supabase.from('custom_exercises').insert(rows);
  if (ins.error) {
    console.warn('[progressSync] exercises push (insert) failed:', ins.error.message);
    return false;
  }
  return true;
}
