// PUSH (11-14): only changed rows are uploaded and only removed ids deleted (lib/syncRows.ts,
// migration 0032). Older notes below that say "replace-all" describe the previous model.
// Symptoms sync — two coupled collections mirrored to Supabase. Local-first:
// AppDataContext stays the primary store; these mirror it to/from the cloud.
//
//   symptomEntries ↔ `symptom_entries`  (logged symptom events)
//   customSymptoms ↔ `custom_symptoms`  (user-defined symptom types)
//
// Both use STRING local ids (the app generates string ids for symptoms). Sync
// model is "replace-all" on push (delete the user's rows, insert the current
// set); pull MERGES by local_id so a symptom logged offline isn't wiped when
// the cloud is read. Each pull returns null on a genuine error (network / RLS /
// missing table before the migration is run) so the caller SKIPS pushing — a
// failed read must never lead to wiping the cloud.
import { supabase } from './supabase';
import { pushChanged } from './syncRows';
import type { SymptomEntry, CustomSymptom } from './symptoms';

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

// ── Symptom entries ─────────────────────────────────────────────────────────
export async function pullSymptomEntries(userId: string): Promise<SymptomEntry[] | null> {
  const { data, error } = await supabase
    .from('symptom_entries')
    .select('*')
    .eq('user_id', userId);
  if (error) {
    console.warn('[symptomsSync] entries pull failed:', error.message);
    return null;
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  return rows.map((row, i) => ({
    id: str(row.local_id) || `sym_${Date.now()}_${i}`,
    date: str(row.entry_date),
    time: str(row.entry_time),
    symptomId: str(row.symptom_id),
    severity: typeof row.severity === 'number' ? row.severity : Number(row.severity) || 0,
    notes: str(row.notes),
    linkedDoseId: typeof row.linked_dose_id === 'number' ? row.linked_dose_id : null,
  }));
}

// Uploads only what changed since `prev` (the last confirmed push): lib/syncRows.ts.
export async function pushSymptomEntries(userId: string, entries: SymptomEntry[], prev: SymptomEntry[] | null = null): Promise<boolean> {
  const toRow = (e: SymptomEntry) => ({
    user_id: userId,
    local_id: e.id,
    symptom_id: e.symptomId || null,
    entry_date: e.date || null,
    entry_time: e.time || null,
    severity: typeof e.severity === 'number' ? e.severity : null,
    notes: e.notes || null,
    linked_dose_id: typeof e.linkedDoseId === 'number' ? e.linkedDoseId : null,
  });
  const ok = await pushChanged('symptom_entries', userId, entries.map(toRow), prev ? prev.map(toRow) : null, '[symptomsSync] entries');
  if (!ok) return false;
  return true;
}

// ── Custom symptom types ──────────────────────────────────────────────────────
export async function pullCustomSymptoms(userId: string): Promise<CustomSymptom[] | null> {
  const { data, error } = await supabase
    .from('custom_symptoms')
    .select('*')
    .eq('user_id', userId);
  if (error) {
    console.warn('[symptomsSync] custom pull failed:', error.message);
    return null;
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  return rows.map((row, i) => ({
    id: str(row.local_id) || `csym_${Date.now()}_${i}`,
    name: str(row.name),
    system: str(row.system),
    ic: str(row.ic),
    related: Array.isArray(row.related)
      ? (row.related.filter((x) => typeof x === 'string') as string[])
      : [],
    custom: true,
  }));
}

// Uploads only what changed since `prev` (the last confirmed push): lib/syncRows.ts.
export async function pushCustomSymptoms(userId: string, customSymptoms: CustomSymptom[], prev: CustomSymptom[] | null = null): Promise<boolean> {
  const toRow = (c: CustomSymptom) => ({
    user_id: userId,
    local_id: c.id,
    name: c.name || null,
    system: c.system || null,
    ic: c.ic || null,
    related: Array.isArray(c.related) ? c.related : [],
  });
  const ok = await pushChanged('custom_symptoms', userId, customSymptoms.map(toRow), prev ? prev.map(toRow) : null, '[symptomsSync] custom');
  if (!ok) return false;
  return true;
}
