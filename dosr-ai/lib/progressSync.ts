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
import { pushChanged, swapRows, readAll } from './syncRows';
import { touchedIds } from './syncMarks';
import { uploadImage } from './storageUploads';
import type { WeightEntry, LiftSession, CustomExercise, LiftSet, ProgressPhoto } from './lifts';
import { reviveCardio } from './cardio';
import { localDateStr } from './dates';

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const opt = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);
const numOr0 = (v: unknown): number => (typeof v === 'number' ? v : Number(v) || 0);

// ── Weight entries (no local id — identity is the date) ──────────────────────
// `source` (migration 0037, D27): the Health tag has to survive the cloud, or a reinstall brings
// Health weights back untagged and they reach the AI coach. Same guard as nutritionSync's 0036
// columns: a push only names the column once it's known to exist (a pull's rows show it, else one
// probe per session), so the app works before the migration runs.
let sourceCol: boolean | undefined;
async function hasSourceCol(): Promise<boolean> {
  if (sourceCol !== undefined) return sourceCol;
  const { error } = await supabase.from('weight_entries').select('source').limit(1);
  if (!error) sourceCol = true;
  else if (error.code === '42703' || error.code === 'PGRST204' || /source/i.test(error.message)) sourceCol = false;
  return sourceCol === true;
}

export async function pullWeights(userId: string): Promise<WeightEntry[] | null> {
  const { data, error } = await readAll('weight_entries', userId);
  if (error) {
    console.warn('[progressSync] weights pull failed:', error.message);
    return null;
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  if (rows.length) sourceCol = 'source' in rows[0];
  // One entry per date. A push that died between its insert and its delete leaves an old
  // copy beside the new one (lib/syncRows.ts swapRows): the newest row for a date wins.
  rows.sort((a, b) => str(a.created_at).localeCompare(str(b.created_at)));
  const byDate = new Map<string, WeightEntry>();
  for (const row of rows) {
    const source = opt(row.source);
    byDate.set(str(row.entry_date), { date: str(row.entry_date), kg: numOr0(row.weight_kg), ...(source ? { source } : {}) });
  }
  return [...byDate.values()];
}

// The days that changed since `prev`: insert the new rows first, then delete the old ones (lib/syncRows.ts swapRows).
// `known` = every date this phone knows of (lib/syncMarks.ts).
export async function pushWeights(userId: string, weights: WeightEntry[], prev: WeightEntry[] | null, known: Set<string>): Promise<boolean> {
  const withSource = await hasSourceCol();
  const rows = weights.map((w) => ({
    user_id: userId,
    entry_date: w.date || null,
    weight_kg: typeof w.kg === 'number' ? w.kg : null,
    ...(withSource ? { source: w.source ?? null } : {}),
  }));
  return swapRows('weight_entries', userId, rows, '[progressSync] weights', { col: 'entry_date', touched: touchedIds(prev, weights, (w) => w.date), known });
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
  const { data, error } = await readAll('lift_sessions', userId);
  if (error) {
    console.warn('[progressSync] lifts pull failed:', error.message);
    return null;
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  return rows.map((row, i) => {
    const s: LiftSession = {
      id: str(row.local_id) || `lift_${Date.now()}_${i}`,
      date: str(row.session_date),
      exerciseId: str(row.exercise_id),
      sets: reviveSets(row.sets),
      notes: opt(row.notes),
    };
    // A cardio entry rides in the sets jsonb as [{ cardio }] (no migration): lift it back out.
    const cardio = Array.isArray(row.sets) && row.sets.length === 1 ? reviveCardio((row.sets[0] as Record<string, unknown> | null)?.cardio) : null;
    if (cardio) {
      s.sets = [];
      s.cardio = cardio;
    }
    return s;
  });
}

// Uploads only what changed since `prev` (the last confirmed push): lib/syncRows.ts.
export async function pushLiftSessions(userId: string, sessions: LiftSession[], prev: LiftSession[] | null = null): Promise<boolean> {
  const toRow = (s: LiftSession) => ({
    user_id: userId,
    local_id: s.id,
    session_date: s.date || null,
    exercise_id: s.exerciseId || null,
    sets: s.cardio ? [{ cardio: s.cardio }] : Array.isArray(s.sets) ? s.sets : [],
    notes: s.notes || null,
  });
  const ok = await pushChanged('lift_sessions', userId, sessions.map(toRow), prev ? prev.map(toRow) : null, '[progressSync] lifts');
  if (!ok) return false;
  return true;
}

// ── Custom exercises ──────────────────────────────────────────────────────────
export async function pullCustomExercises(userId: string): Promise<CustomExercise[] | null> {
  const { data, error } = await readAll('custom_exercises', userId);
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
    // The day it was added (C25): the row's first save, on this phone's calendar. No column needed.
    ...(str(row.created_at) ? { addedAt: localDateStr(new Date(str(row.created_at))) } : {}),
  }));
}

// Changed photos only (11-19). `prev` is the last confirmed push (the caller's snapshot):
//   - a photo that is new, or whose fields changed since `prev`, is upserted. One unchanged
//     since `prev` is skipped.
//   - an id in `prev` that is gone now is deleted from the table (the photo was removed on
//     this phone). Before 11-19 nothing was ever deleted, so a removed photo came back on the
//     next pull. The image bytes are removed by deleteProgressPhotoCloud once Undo closes.
//   - `prev` unknown (first push of a session): upsert everything, delete nothing. An empty
//     or unknown list is never read as "wipe the cloud".
//
// The phone's copy keeps its file:// uri until the next pull swaps in the Storage path, so
// this run remembers what each photo was uploaded as (`uploaded`). Without it every push
// re-uploaded every new photo, and a photo taken and deleted in one run left its image in
// Storage with nothing pointing at it. `gone` = deletes made final this run: a push already
// uploading one of them drops it, and deleteProgressPhotoCloud waits for that push first.
const uploaded = new Map<string, string>();
const gone = new Set<string>();
let inflight: Promise<boolean> | null = null;
// Never wait on a stuck push for more than 30 s (RN fetch has no timeout of its own).
const settle = (p: Promise<boolean> | null) =>
  p ? Promise.race([p.catch(() => true), new Promise<boolean>((r) => setTimeout(() => r(true), 30_000))]) : Promise.resolve(true);

export function pushProgressPhotos(
  userId: string,
  photos: ProgressPhoto[],
  prev: ProgressPhoto[] | null = null,
): Promise<boolean> {
  const run = settle(inflight).then(() => pushPhotosNow(userId, photos, prev));
  inflight = run;
  run
    .finally(() => {
      if (inflight === run) inflight = null;
    })
    .catch(() => {});
  return run;
}

async function pushPhotosNow(userId: string, photos: ProgressPhoto[], prev: ProgressPhoto[] | null): Promise<boolean> {
  const before = new Map((prev ?? []).map((p) => [p.id, JSON.stringify(p)]));
  const todo = (prev ? photos.filter((p) => before.get(p.id) !== JSON.stringify(p)) : photos).filter((p) => !gone.has(p.id));

  // Upload-once: a dataUrl that still contains '://' is a local URI and needs uploading,
  // unless this run already uploaded it; one with no '://' is already a bare Storage path.
  let ok = true;
  const rows: Record<string, unknown>[] = [];
  for (const photo of todo) {
    let photoPath = photo.dataUrl;
    if (photo.dataUrl.includes('://')) {
      // Only a path in this user's own folder (the map outlives a sign-out / account switch).
      const kept = uploaded.get(photo.id);
      const known = kept && kept.startsWith(`${userId}/`) ? kept : undefined;
      const uploadedPath = known ?? (await uploadImage(photo.dataUrl, 'progress'));
      if (!uploadedPath) {
        // Upload failed (fail-soft): skip this photo, and report the push as not done so the
        // snapshot isn't advanced past it; it retries on the next change or launch.
        console.warn('[progressSync] progress photo upload failed, skipping:', photo.id);
        ok = false;
        continue;
      }
      uploaded.set(photo.id, uploadedPath);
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

  // Deleted while it was uploading: never write its row (its image is removed by the delete).
  const keep = rows.filter((r) => !gone.has(String(r.local_id)));
  if (keep.length) {
    const ins = await supabase
      .from('progress_photos')
      .upsert(keep, { onConflict: 'user_id,local_id' });
    if (ins.error) {
      console.warn('[progressSync] progress photos push failed:', ins.error.message);
      return false;
    }
  }

  if (prev) {
    const now = new Set(photos.map((p) => p.id));
    const removed = prev.map((p) => p.id).filter((id) => !now.has(id));
    if (removed.length) {
      const del = await supabase
        .from('progress_photos')
        .delete()
        .eq('user_id', userId)
        .in('local_id', removed)
        .select('local_id, photo_path');
      if (del.error) {
        console.warn('[progressSync] progress photos delete failed:', del.error.message);
        return false;
      }
      // Keep the image paths: Undo may still bring the photo back (reuse, no re-upload), and
      // the final delete needs them once the row is gone.
      for (const r of (del.data ?? []) as Record<string, unknown>[]) {
        const id = str(r.local_id), path = str(r.photo_path);
        if (id && path) uploaded.set(id, path);
      }
    }
  }
  return ok;
}

// A photo's delete is final (its Undo window closed, or the screen has no Undo): remove its
// table row (if the push hasn't already) and its image from Storage. Waits for a push that
// may still be uploading it. Signed out = nothing in the cloud to remove. Fail-soft: a
// failure leaves an orphan image, never a photo that comes back (the push removes the row).
export async function deleteProgressPhotoCloud(photo: Pick<ProgressPhoto, 'id' | 'dataUrl'>): Promise<void> {
  gone.add(photo.id);
  try {
    await settle(inflight);
    const { data: auth } = await supabase.auth.getUser();
    const userId = auth?.user?.id;
    if (!userId) return;
    const paths = new Set<string>();
    if (photo.dataUrl && !photo.dataUrl.includes('://')) paths.add(photo.dataUrl);
    const known = uploaded.get(photo.id);
    if (known) paths.add(known);
    const { data, error } = await supabase
      .from('progress_photos')
      .delete()
      .eq('user_id', userId)
      .eq('local_id', photo.id)
      .select('photo_path');
    if (error) console.warn('[progressSync] photo row delete failed:', error.message);
    for (const r of (data ?? []) as Record<string, unknown>[]) {
      const path = str(r.photo_path);
      if (path) paths.add(path);
    }
    // Only this user's own folder (Storage RLS would refuse anything else anyway).
    const mine = [...paths].filter((x) => x.startsWith(`${userId}/`));
    if (mine.length) {
      const rm = await supabase.storage.from('user-images').remove(mine);
      if (rm.error) console.warn('[progressSync] photo image delete failed:', rm.error.message);
      else uploaded.delete(photo.id);
    }
  } catch (e) {
    console.warn('[progressSync] photo cloud delete threw:', e instanceof Error ? e.message : e);
  }
}
