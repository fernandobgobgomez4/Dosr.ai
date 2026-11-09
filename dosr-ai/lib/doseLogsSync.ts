// Dose-log sync — pull/push between the local `doses` array (AppDataContext)
// and the Supabase `dose_logs` table. Local-first: AppDataContext stays the
// primary store; these mirror it to/from the cloud.
//
// Sync model is "replace-all" on push (delete the user's rows, insert the
// current set) — simple and idempotent for a single-user, local-first app.
// Pull MERGES by the local id so a dose logged offline isn't wiped when the
// cloud is read on the same device.
//
// Column mapping (Dose field → dose_logs column):
//   id      → local_id        peptide → peptide    amount → amount
//   unit    → unit            dose    → dose        date   → log_date
//   time    → log_time        route   → route       notes  → notes
import { supabase } from './supabase';
import type { Dose } from './streak';
import { pingReferralsAfterDoseSync } from './referrals';

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const opt = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

// Read the user's dose-log rows into local Dose shape.
//
// Returns null on a genuine error (network / RLS / missing table before the
// migration is run) so the caller can SKIP pushing — pushing an empty local
// array after a failed read would otherwise wipe the cloud. An empty array []
// means the read succeeded and the user simply has no rows.
export async function pullDoseLogs(userId: string): Promise<Dose[] | null> {
  const { data, error } = await supabase
    .from('dose_logs')
    .select('*')
    .eq('user_id', userId);
  if (error) {
    console.warn('[doseLogsSync] pull failed:', error.message);
    return null;
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  return rows.map((row, i) => ({
    id: typeof row.local_id === 'number' ? row.local_id : Date.now() + i,
    peptide: str(row.peptide),
    amount: opt(row.amount),
    unit: opt(row.unit),
    dose: opt(row.dose),
    date: str(row.log_date),
    time: opt(row.log_time),
    route: opt(row.route),
    notes: opt(row.notes),
    site: opt(row.site),
  }));
}

// Replace the user's dose-log rows with the current local set. Delete-then-
// insert; if the delete fails we abort before inserting so we never end up
// having wiped the cloud on a half-failed write. Returns true only on a fully
// confirmed write so the caller can advance its echo-guard snapshot.
export async function pushDoseLogs(userId: string, doses: Dose[]): Promise<boolean> {
  const del = await supabase.from('dose_logs').delete().eq('user_id', userId);
  if (del.error) {
    console.warn('[doseLogsSync] push (delete) failed:', del.error.message);
    return false;
  }
  if (doses.length === 0) return true;
  const rows = doses.map((d) => ({
    user_id: userId,
    local_id: d.id,
    peptide: d.peptide || null,
    amount: d.amount || null,
    unit: d.unit || null,
    dose: d.dose || null,
    log_date: d.date || null,
    log_time: d.time || null,
    route: d.route || null,
    notes: d.notes || null,
    site: d.site || null,
  }));
  const ins = await supabase.from('dose_logs').insert(rows);
  if (ins.error) {
    console.warn('[doseLogsSync] push (insert) failed:', ins.error.message);
    return false;
  }
  // A new account's dose may complete a friend's referral (lib/referrals.ts).
  pingReferralsAfterDoseSync();
  return true;
}
