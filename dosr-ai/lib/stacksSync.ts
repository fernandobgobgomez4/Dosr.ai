// Stacks / Protocols sync — pull/push between the local `protocols` array
// (AppDataContext) and the Supabase `stacks` table. Local-first: AppDataContext
// stays the primary store; these mirror it to/from the cloud.
//
// The `stacks` table is row-per-compound, so one local Protocol fans out to N
// rows (one per item) sharing a stack_local_id / stack_name. Pull groups them
// back into Protocols. Push is "replace-all" (delete the user's rows, insert
// the current set) — simple and idempotent for a single-user, local-first app.
//
// dose_raw holds the exact dose string the user typed and is the source of
// truth on read; dose_amount/dose_unit are a parsed, queryable convenience.
import { supabase } from './supabase';
import { swapRows } from './syncRows';
import { localDateStr } from './dates';
import { LIBRARY } from './compounds';
import type { Protocol, ProtocolItem } from './AppDataContext';

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const optStr = (v: unknown): string | undefined =>
  typeof v === 'string' && v ? v : undefined;
const optNum = (v: unknown): number | undefined =>
  typeof v === 'number' ? v : undefined;

// "250mcg" → { amount: 250, unit: "mcg" }. Best-effort; dose_raw keeps the
// original so a non-numeric dose ("as directed") survives even when this can't
// parse it.
function parseDose(dose?: string): { amount: number | null; unit: string | null } {
  if (!dose) return { amount: null, unit: null };
  const m = dose.trim().match(/^([\d.]+)\s*(.*)$/);
  if (!m) return { amount: null, unit: dose.trim() || null };
  const amount = parseFloat(m[1]);
  return { amount: Number.isNaN(amount) ? null : amount, unit: m[2]?.trim() || null };
}

function compoundMeta(name: string): { id: string | null; cat: string | null } {
  const found = LIBRARY.find((c) => c.name === name);
  return found ? { id: String(found.id), cat: found.cat } : { id: null, cat: null };
}

// freq is `string | { type, ... }` locally. Object freqs are JSON-encoded into
// the text column and parsed back on read.
export function freqToText(freq: ProtocolItem['freq']): string | null {
  if (freq == null) return null;
  return typeof freq === 'string' ? freq : JSON.stringify(freq);
}
// A null / missing cloud frequency comes back as undefined, which every reader treats as Daily
// (the old behaviour), so stacks synced before C8 never silently stop being due. Only an
// explicit '' (a row the user hasn't picked yet) stays '' = not scheduled.
export function freqFromText(v: unknown): ProtocolItem['freq'] {
  if (v == null) return undefined as unknown as ProtocolItem['freq'];
  const s = typeof v === 'string' ? v : '';
  if (s.startsWith('{')) {
    try {
      return JSON.parse(s);
    } catch {
      /* not valid JSON — treat as a plain label */
    }
  }
  return s;
}

// A `date` column wants YYYY-MM-DD; the app stores an ISO timestamp. Slice the
// date part; anything that isn't an ISO-ish date becomes null.
function toDateOnly(s?: string): string | null {
  if (typeof s !== 'string') return null;
  // A date-only value is already a local day. A full timestamp (stacks are made with
  // new Date().toISOString()) is read as the LOCAL day it was made, not its UTC date: a stack
  // made at 8 pm EST would otherwise come back from the cloud starting tomorrow (audit 11-21).
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  if (!isNaN(d.getTime())) return localDateStr(d);
  const m = s.match(/^\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : null;
}

// Read the user's stack rows and regroup them into local Protocols.
//
// Returns null on a genuine error (network / RLS) so the caller can SKIP
// pushing — a failed read must never lead to wiping the cloud. [] means the
// read succeeded and there are no rows.
//
// Rows predating the 0002 migration (no stack_local_id / stack_name) are still
// surfaced: they group by name when present, otherwise collapse into a single
// "Imported Stack" so existing data isn't hidden.
export async function pullStacks(userId: string): Promise<Protocol[] | null> {
  const { data, error } = await supabase.from('stacks').select('*').eq('user_id', userId);
  if (error) {
    console.warn('[stacksSync] pull failed:', error.message);
    return null;
  }
  const rows = (data ?? []) as Record<string, unknown>[];

  const groups = new Map<string, Record<string, unknown>[]>();
  for (const row of rows) {
    const lid = row.stack_local_id;
    const key =
      typeof lid === 'number'
        ? `id:${lid}`
        : str(row.stack_name)
          ? `nm:${str(row.stack_name)}`
          : '__imported__';
    const arr = groups.get(key) ?? [];
    arr.push(row);
    groups.set(key, arr);
  }

  let synth = 0;
  const protocols: Protocol[] = [];
  for (const all of groups.values()) {
    // A push that died between its insert and its delete leaves two copies of an item
    // (lib/syncRows.ts swapRows): one row per item_order, the newest wins.
    all.sort((a, b) => str(a.created_at).localeCompare(str(b.created_at)));
    const byOrder = new Map<number, Record<string, unknown>>();
    const unordered: Record<string, unknown>[] = [];
    for (const r of all) {
      const o = optNum(r.item_order);
      if (o === undefined) unordered.push(r);
      else byOrder.set(o, r);
    }
    const rs = [...byOrder.values(), ...unordered];
    rs.sort((a, b) => (optNum(a.item_order) ?? 0) - (optNum(b.item_order) ?? 0));
    const first = rs[0];
    const lid = first.stack_local_id;
    const id = typeof lid === 'number' ? lid : Date.now() * 1000 + synth++;
    const items: ProtocolItem[] = rs.map((r) => {
      const rebuilt =
        typeof r.dose_amount === 'number' ? `${r.dose_amount}${str(r.dose_unit)}` : '';
      return {
        compound: str(r.compound_name),
        dose: optStr(r.dose_raw) ?? rebuilt,
        freq: freqFromText(r.frequency),
      };
    });
    protocols.push({
      id,
      name: str(first.stack_name) || 'Imported Stack',
      items,
      weeks: optNum(first.weeks),
      cycleOnWeeks: optNum(first.cycle_on),
      cycleOffWeeks: optNum(first.cycle_off),
      startDate: optStr(first.started_at),
    });
  }
  return protocols;
}

// Replace the user's stack rows with the current local set: insert the new set
// first, then delete the old rows by id (lib/syncRows.ts swapRows), so a crash
// part-way leaves a duplicate the pull ignores, never a wiped cloud. Returns true
// only on a fully confirmed write.
export async function pushStacks(userId: string, protocols: Protocol[]): Promise<boolean> {
  const rows: Record<string, unknown>[] = [];
  for (const p of protocols) {
    const items = Array.isArray(p.items) ? p.items : [];
    items.forEach((item, idx) => {
      const parsed = parseDose(item.dose);
      const meta = compoundMeta(item.compound);
      rows.push({
        user_id: userId,
        stack_local_id: p.id,
        stack_name: p.name || null,
        weeks: typeof p.weeks === 'number' ? p.weeks : null,
        cycle_on: typeof p.cycleOnWeeks === 'number' ? p.cycleOnWeeks : null,
        cycle_off: typeof p.cycleOffWeeks === 'number' ? p.cycleOffWeeks : null,
        item_order: idx,
        compound_name: item.compound || null,
        compound_id: meta.id,
        category: meta.cat,
        dose_raw: item.dose || null,
        dose_amount: parsed.amount,
        dose_unit: parsed.unit,
        frequency: freqToText(item.freq),
        is_active: true,
        notes: null,
        started_at: toDateOnly(p.startDate),
      });
    });
  }

  return swapRows('stacks', userId, rows, '[stacksSync]');
}
