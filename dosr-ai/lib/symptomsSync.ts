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

export async function pushSymptomEntries(
  userId: string,
  entries: SymptomEntry[],
): Promise<boolean> {
  const del = await supabase.from('symptom_entries').delete().eq('user_id', userId);
  if (del.error) {
    console.warn('[symptomsSync] entries push (delete) failed:', del.error.message);
    return false;
  }
  if (entries.length === 0) return true;
  const rows = entries.map((e) => ({
    user_id: userId,
    local_id: e.id,
    symptom_id: e.symptomId || null,
    entry_date: e.date || null,
    entry_time: e.time || null,
    severity: typeof e.severity === 'number' ? e.severity : null,
    notes: e.notes || null,
    linked_dose_id: typeof e.linkedDoseId === 'number' ? e.linkedDoseId : null,
  }));
  const ins = await supabase.from('symptom_entries').insert(rows);
  if (ins.error) {
    console.warn('[symptomsSync] entries push (insert) failed:', ins.error.message);
    return false;
  }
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

export async function pushCustomSymptoms(
  userId: string,
  customSymptoms: CustomSymptom[],
): Promise<boolean> {
  const del = await supabase.from('custom_symptoms').delete().eq('user_id', userId);
  if (del.error) {
    console.warn('[symptomsSync] custom push (delete) failed:', del.error.message);
    return false;
  }
  if (customSymptoms.length === 0) return true;
  const rows = customSymptoms.map((c) => ({
    user_id: userId,
    local_id: c.id,
    name: c.name || null,
    system: c.system || null,
    ic: c.ic || null,
    related: Array.isArray(c.related) ? c.related : [],
  }));
  const ins = await supabase.from('custom_symptoms').insert(rows);
  if (ins.error) {
    console.warn('[symptomsSync] custom push (insert) failed:', ins.error.message);
    return false;
  }
  return true;
}
