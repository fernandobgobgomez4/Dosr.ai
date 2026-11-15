// PUSH (11-14): only changed rows are uploaded and only removed ids deleted (lib/syncRows.ts,
// migration 0032). Older notes below that say "replace-all" describe the previous model.
// Bloodwork sync — the lab-draw log mirrored to Supabase. Local-first:
// AppDataContext stays the primary store; these mirror it to/from the cloud.
//
//   bloodworkDraws ↔ `bloodwork_draws`
//
// A draw's `values` (marker id → numeric result) rides along as jsonb. Numeric
// local ids (Date.now()) → merge by id on pull. Replace-all on push; pull
// returns null on a genuine error so the caller SKIPS pushing (never wipes).
import { supabase } from './supabase';
import { pushChanged } from './syncRows';
import type { BloodworkDraw } from '../components/BloodworkUploadSheet';

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const opt = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

// jsonb → Record<string, number>, coercing/skipping anything non-numeric.
function reviveValues(v: unknown): Record<string, number> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Record<string, number> = {};
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    const n = typeof val === 'number' ? val : Number(val);
    if (!Number.isNaN(n)) out[k] = n;
  }
  return out;
}

export async function pullBloodworkDraws(userId: string): Promise<BloodworkDraw[] | null> {
  const { data, error } = await supabase
    .from('bloodwork_draws')
    .select('*')
    .eq('user_id', userId);
  if (error) {
    console.warn('[bloodworkSync] pull failed:', error.message);
    return null;
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  return rows.map((row, i) => ({
    id: typeof row.local_id === 'number' ? row.local_id : Date.now() + i,
    date: str(row.draw_date),
    label: str(row.label),
    values: reviveValues(row.values),
    source: opt(row.source),
  }));
}

// Uploads only what changed since `prev` (the last confirmed push): lib/syncRows.ts.
export async function pushBloodworkDraws(userId: string, draws: BloodworkDraw[], prev: BloodworkDraw[] | null = null): Promise<boolean> {
  const toRow = (d: BloodworkDraw) => ({
    user_id: userId,
    local_id: d.id,
    draw_date: d.date || null,
    label: d.label || null,
    values: d.values && typeof d.values === 'object' ? d.values : {},
    source: d.source || null,
  });
  const ok = await pushChanged('bloodwork_draws', userId, draws.map(toRow), prev ? prev.map(toRow) : null, '[bloodworkSync]');
  if (!ok) return false;
  return true;
}
