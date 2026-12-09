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
import type { MarkerMeta } from './bloodworkPanels';

// E10: a draw's per-result meta (units as printed, the lab's own range, unjudged results) rides inside the same
// `values` jsonb under this key, so no migration. An app from before E10 drops it on pull (Number(object) is NaN
// in reviveValues), so it never reads as a marker; that app judges `values` as it always did.
const META_KEY = '~meta';
function reviveMeta(v: unknown): Record<string, MarkerMeta> | undefined {
  const m = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>)[META_KEY] : undefined;
  if (!m || typeof m !== 'object' || Array.isArray(m)) return undefined;
  const num = (x: unknown) => (typeof x === 'number' && isFinite(x) ? x : undefined);
  const out: Record<string, MarkerMeta> = {};
  for (const [k, raw] of Object.entries(m as Record<string, unknown>)) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const e: MarkerMeta = {};
    if (typeof r.unit === 'string') e.unit = r.unit.slice(0, 24);
    if (num(r.raw) !== undefined) e.raw = num(r.raw);
    if (num(r.low) !== undefined) e.low = num(r.low);
    if (num(r.high) !== undefined) e.high = num(r.high);
    if (r.unjudged === true) e.unjudged = true;
    out[k] = e;
  }
  return Object.keys(out).length ? out : undefined;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const opt = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

// jsonb → Record<string, number>, coercing/skipping anything non-numeric.
function reviveValues(v: unknown): Record<string, number> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Record<string, number> = {};
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    const n = typeof val === 'number' ? val : Number(val);
    if (k !== META_KEY && !Number.isNaN(n)) out[k] = n;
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
    ...(reviveMeta(row.values) ? { meta: reviveMeta(row.values) } : {}),
  }));
}

// Uploads only what changed since `prev` (the last confirmed push): lib/syncRows.ts.
export async function pushBloodworkDraws(userId: string, draws: BloodworkDraw[], prev: BloodworkDraw[] | null = null): Promise<boolean> {
  const toRow = (d: BloodworkDraw) => ({
    user_id: userId,
    local_id: d.id,
    draw_date: d.date || null,
    label: d.label || null,
    values: { ...(d.values && typeof d.values === 'object' ? d.values : {}), ...(d.meta && Object.keys(d.meta).length ? { [META_KEY]: d.meta } : {}) },
    source: d.source || null,
  });
  const ok = await pushChanged('bloodwork_draws', userId, draws.map(toRow), prev ? prev.map(toRow) : null, '[bloodworkSync]');
  if (!ok) return false;
  return true;
}
