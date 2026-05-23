// Custom-compounds sync — pull/push between the local `customCompounds` array
// (AppDataContext) and the Supabase `custom_compounds` table. Local-first:
// AppDataContext stays the primary store; these mirror it to/from the cloud.
//
// Sync model is "replace-all" on push (delete the user's rows, insert the
// current set) — simple and idempotent for a single-user, local-first app.
// Pull MERGES by the local id so a compound added offline isn't wiped when the
// cloud is read on the same device.
//
// Column mapping (CustomCompound field → custom_compounds column):
//   id   → local_id         name → name        cat  → category
//   cls  → compound_class    hl   → half_life   risk → risk
//   unit → unit              route→ route       desc → description
// `custom` is always true on read (it's a constant, not a column).
import { supabase } from './supabase';
import type { CustomCompound } from './AppDataContext';

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const opt = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

// Read the user's custom-compound rows into local CustomCompound shape.
//
// Returns null on a genuine error (network / RLS / missing table before the
// migration is run) so the caller can SKIP pushing — pushing an empty local
// array after a failed read would otherwise wipe the cloud. An empty array []
// means the read succeeded and the user simply has no rows.
export async function pullCustomCompounds(userId: string): Promise<CustomCompound[] | null> {
  const { data, error } = await supabase
    .from('custom_compounds')
    .select('*')
    .eq('user_id', userId);
  if (error) {
    console.warn('[customCompoundsSync] pull failed:', error.message);
    return null;
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  return rows.map((row, i) => ({
    id: typeof row.local_id === 'number' ? row.local_id : Date.now() + i,
    name: str(row.name),
    cat: str(row.category),
    cls: str(row.compound_class),
    unit: str(row.unit),
    route: str(row.route),
    hl: opt(row.half_life),
    risk: opt(row.risk),
    desc: opt(row.description),
    custom: true,
  }));
}

// Replace the user's custom-compound rows with the current local set. Delete-
// then-insert; if the delete fails we abort before inserting so we never end up
// having wiped the cloud on a half-failed write. Returns true only on a fully
// confirmed write so the caller can advance its echo-guard snapshot.
export async function pushCustomCompounds(
  userId: string,
  comps: CustomCompound[],
): Promise<boolean> {
  const del = await supabase.from('custom_compounds').delete().eq('user_id', userId);
  if (del.error) {
    console.warn('[customCompoundsSync] push (delete) failed:', del.error.message);
    return false;
  }
  if (comps.length === 0) return true;
  const rows = comps.map((c) => ({
    user_id: userId,
    local_id: c.id,
    name: c.name || null,
    category: c.cat || null,
    compound_class: c.cls || null,
    half_life: typeof c.hl === 'string' ? c.hl : null,
    risk: typeof c.risk === 'string' ? c.risk : null,
    unit: c.unit || null,
    route: c.route || null,
    description: typeof c.desc === 'string' ? c.desc : null,
  }));
  const ins = await supabase.from('custom_compounds').insert(rows);
  if (ins.error) {
    console.warn('[customCompoundsSync] push (insert) failed:', ins.error.message);
    return false;
  }
  return true;
}
