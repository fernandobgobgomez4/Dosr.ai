// PUSH (11-14): only changed rows are uploaded and only removed ids deleted (lib/syncRows.ts,
// migration 0032). Older notes below that say "replace-all" describe the previous model.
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
import { pushChanged } from './syncRows';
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

// Uploads only what changed since `prev` (the last confirmed push): lib/syncRows.ts.
export async function pushCustomCompounds(userId: string, comps: CustomCompound[], prev: CustomCompound[] | null = null): Promise<boolean> {
  const toRow = (c: CustomCompound) => ({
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
  });
  const ok = await pushChanged('custom_compounds', userId, comps.map(toRow), prev ? prev.map(toRow) : null, '[customCompoundsSync]');
  if (!ok) return false;
  return true;
}
