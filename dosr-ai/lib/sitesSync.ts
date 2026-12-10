// PUSH (11-14): only changed rows are uploaded and only removed ids deleted (lib/syncRows.ts,
// migration 0032). Older notes below that say "replace-all" describe the previous model.
// Injection-sites sync — two pieces from the Sites screen mirrored to Supabase.
// Local-first: AppDataContext stays the primary store; these mirror it.
//
//   siteLogs    ↔ `site_logs`         (one row per logged injection)
//   restPeriods ↔ `site_rest_periods` (a per-site config MAP — stored as a
//                                       single jsonb doc, one row per user)
//
// Site logs: replace-all push, merge by local id on pull. Rest periods: a small
// Record<siteId, number>, so it's upserted whole and merged key-wise on pull.
// Each pull returns null on a genuine error so the caller SKIPS pushing.
import { selectAll } from './selectAll';
import { supabase } from './supabase';
import { pushChanged } from './syncRows';
import type { SiteLog } from './sites';

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

// jsonb → Record<string, number>, coercing/skipping anything non-numeric.
function reviveNumberMap(v: unknown): Record<string, number> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Record<string, number> = {};
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    const n = typeof val === 'number' ? val : Number(val);
    if (!Number.isNaN(n)) out[k] = n;
  }
  return out;
}

// ── Site logs ─────────────────────────────────────────────────────────────────
export async function pullSiteLogs(userId: string): Promise<SiteLog[] | null> {
  const { data, error } = await selectAll('site_logs', userId);
  if (error) {
    console.warn('[sitesSync] logs pull failed:', error.message);
    return null;
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  return rows.map((row, i) => ({
    id: str(row.local_id) || `site_${Date.now()}_${i}`,
    siteId: str(row.site_id),
    compound: str(row.compound),
    dose: str(row.dose),
    date: str(row.log_date),
    route: str(row.route),
  }));
}

// Uploads only what changed since `prev` (the last confirmed push): lib/syncRows.ts.
export async function pushSiteLogs(userId: string, logs: SiteLog[], prev: SiteLog[] | null = null): Promise<boolean> {
  const toRow = (l: SiteLog) => ({
    user_id: userId,
    local_id: l.id,
    site_id: l.siteId || null,
    compound: l.compound || null,
    dose: l.dose || null,
    log_date: l.date || null,
    route: l.route || null,
  });
  const ok = await pushChanged('site_logs', userId, logs.map(toRow), prev ? prev.map(toRow) : null, '[sitesSync] logs');
  if (!ok) return false;
  return true;
}

// ── Rest periods (single jsonb doc per user) ─────────────────────────────────
export async function pullRestPeriods(userId: string): Promise<Record<string, number> | null> {
  const { data, error } = await supabase
    .from('site_rest_periods')
    .select('periods')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    console.warn('[sitesSync] rest-periods pull failed:', error.message);
    return null;
  }
  return reviveNumberMap(data?.periods); // no row → {}
}

export async function pushRestPeriods(
  userId: string,
  periods: Record<string, number>,
): Promise<boolean> {
  const { error } = await supabase.from('site_rest_periods').upsert({
    user_id: userId,
    periods: periods && typeof periods === 'object' ? periods : {},
    updated_at: new Date().toISOString(),
  });
  if (error) {
    console.warn('[sitesSync] rest-periods push failed:', error.message);
    return false;
  }
  return true;
}
