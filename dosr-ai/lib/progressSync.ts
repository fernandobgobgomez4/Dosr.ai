// PUSH (11-14): only changed rows are uploaded and only removed ids deleted (lib/syncRows.ts,
// migration 0032). Older notes below that say "replace-all" describe the previous model.
// Progress sync — three collections from the Progress screen mirrored to
// Supabase. Local-first: AppDataContext stays the primary store; these mirror
// it to/from the cloud.
//
//   weights        ↔ `weight_entries`  (body-weight log, keyed by date)
//   liftSessions   ↔ `lift_sessions`   (strength sessions; sets ride as jsonb)
//   customExercises↔ `custom_exercises`(user-defined exercises)
//
// Progress PHOTOS now sync via upload-once + upsert: the image bytes go to
// Supabase Storage (storageUploads.uploadImage) and the returned path is
// upserted into `progress_photos` keyed on (user_id, local_id); an already-
// uploaded photo is never re-uploaded.
//
// Replace-all on push for the three text collections (photos upsert instead);
// pull returns null on a genuine error (network / RLS / missing table) so the
// caller SKIPS pushing and never wipes the cloud.
import { supabase } from './supabase';
import { pushChanged, swapRows } from './syncRows';
import { uploadImage } from './storageUploads';
import type { WeightEntry, LiftSession, CustomExercise, LiftSet, ProgressPhoto } from './lifts';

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
  // One entry per date. A push that died between its insert and its delete leaves an old
  // copy beside the new one (lib/syncRows.ts swapRows): the newest row for a date wins.
  rows.sort((a, b) => str(a.created_at).localeCompare(str(b.created_at)));
  const byDate = new Map<string, WeightEntry>();
  for (const row of rows) byDate.set(str(row.entry_date), { date: str(row.entry_date), kg: numOr0(row.weight_kg) });
  return [...byDate.values()];
}

// Insert the new set first, then delete the old rows by id (lib/syncRows.ts swapRows).
export async function pushWeights(userId: string, weights: WeightEntry[]): Promise<boolean> {
  const rows = weights.map((w) => ({
    user_id: userId,
    entry_date: w.date || null,
    weight_kg: typeof w.kg === 'number' ? w.kg : null,
  }));
  return swapRows('weight_entries', userId, rows, '[progressSync] weights');
}

// ── Lift sessions ─────────────────────────────────────────────────────────────
// Rebuilds each set from the `sets` jsonb. Every field LiftSet carries must be
// listed here: push sends whole set objects, so a field left out would upload
// fine and then vanish on the next pull (the assisted loader's `assist`).
function reviveSets(v: unknown): LiftSet[] {
  if (!Array.isArray(v)) return [];
  return (v as unknown[]).map((s) => {
    const o = (s ?? {}) as Record<string, unknown>;
    const set: LiftSet = { weight: numOr0(o.weight), reps: numOr0(o.reps) };
    const assist = Number(o.assist);
    if (o.assist != null && Number.isFinite(assist)) set.assist = assist;
    return set;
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

// Uploads only what changed since `prev` (the last confirmed push): lib/syncRows.ts.
export async function pushLiftSessions(userId: string, sessions: LiftSession[], prev: LiftSession[] | null = null): Promise<boolean> {
  const toRow = (s: LiftSession) => ({
    user_id: userId,
    local_id: s.id,
    session_date: s.date || null,
    exercise_id: s.exerciseId || null,
    sets: Array.isArray(s.sets) ? s.sets : [],
    notes: s.notes || null,
  });
  const ok = await pushChanged('lift_sessions', userId, sessions.map(toRow), prev ? prev.map(toRow) : null, '[progressSync] lifts');
  if (!ok) return false;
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

// Uploads only what changed since `prev` (the last confirmed push): lib/syncRows.ts.
export async function pushCustomExercises(userId: string, exercises: CustomExercise[], prev: CustomExercise[] | null = null): Promise<boolean> {
  const toRow = (e: CustomExercise) => ({
    user_id: userId,
    local_id: e.id,
    label: e.l || null,
    category: e.cat || null,
    muscle: e.muscle || null,
    equip: e.equip || null,
  });
  const ok = await pushChanged('custom_exercises', userId, exercises.map(toRow), prev ? prev.map(toRow) : null, '[progressSync] exercises');
  if (!ok) return false;
  return true;
}

// ── Progress photos ─────────────────────────────────────────────────────────
// Unlike the collections above, photos carry image bytes in Supabase Storage, so
// push is upload-once + upsert (NOT replace-all). On read, `dataUrl` holds the
// bare Storage path; the display layer mints signed URLs from it (see
// storageUploads.getSignedImageUrl). Never mint URLs here.
export async function pullProgressPhotos(userId: string): Promise<ProgressPhoto[] | null> {
  const { data, error } = await supabase.from('progress_photos').select('*').eq('user_id', userId);
  if (error) {
    console.warn('[progressSync] progress photos pull failed:', error.message);
    return null;
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  return rows.map((row, i) => ({
    id: str(row.local_id) || `p_${Date.now()}_${i}`,
    dataUrl: str(row.photo_path),
    date: str(row.date),
    weightKg: typeof row.weight_kg === 'number' ? row.weight_kg : null,
  }));
}

export async function pushProgressPhotos(
  userId: string,
  photos: ProgressPhoto[],
): Promise<boolean> {
  // NOT replace-all: no delete here. Photo removal is handled in the photo's own
  // delete path — an empty list means "nothing to push", never "wipe the cloud".
  if (photos.length === 0) return true;

  // Upload-once: a dataUrl that still contains '://' is a local URI and needs
  // uploading; one with no '://' is already a bare Storage path — reuse as-is.
  // Build rows in a real async loop so each upload is awaited (not a bare .map).
  const rows: Record<string, unknown>[] = [];
  for (const photo of photos) {
    let photoPath = photo.dataUrl;
    if (photo.dataUrl.includes('://')) {
      const uploadedPath = await uploadImage(photo.dataUrl, 'progress');
      if (!uploadedPath) {
        // Upload failed (fail-soft) — skip this photo; it retries next sync.
        console.warn('[progressSync] progress photo upload failed, skipping:', photo.id);
        continue;
      }
      photoPath = uploadedPath;
    }
    rows.push({
      user_id: userId,
      local_id: photo.id,
      photo_path: photoPath,
      date: photo.date || null,
      weight_kg: photo.weightKg ?? null,
    });
  }

  if (rows.length === 0) return true;
  const ins = await supabase
    .from('progress_photos')
    .upsert(rows, { onConflict: 'user_id,local_id' });
  if (ins.error) {
    console.warn('[progressSync] progress photos push failed:', ins.error.message);
    return false;
  }
  return true;
}
