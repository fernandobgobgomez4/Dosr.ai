// The rows one push sends to the `stacks` table, one per compound. No app imports, so the gate can run it.
import { localDateStr } from './dates';
import type { Protocol, ProtocolItem } from './AppDataContext';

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

// freq is `string | { type, ... }` locally. Object freqs are JSON-encoded into
// the text column and parsed back on read.
export function freqToText(freq: ProtocolItem['freq']): string | null {
  if (freq == null) return null;
  return typeof freq === 'string' ? freq : JSON.stringify(freq);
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

/** A compound's own dates and dose steps (0044). '' = cleared on purpose, null = never set (or an older app's
 *  row), so a phone that still holds a value isn't wiped by a row that never knew it. */
const kept = (v: unknown): string | null => (v === null ? '' : typeof v === 'string' ? v : null);

export function stackRows(userId: string, protocols: Protocol[], metaOf: (name: string) => { id: string | null; cat: string | null }, withItemPlan = false): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = [];
  for (const p of protocols) {
    const items = Array.isArray(p.items) ? p.items : [];
    items.forEach((item, idx) => {
      const parsed = parseDose(item.dose);
      const meta = metaOf(item.compound);
      rows.push({
        user_id: userId,
        stack_local_id: p.id,
        stack_name: p.name || null,
        weeks: typeof p.weeks === 'number' ? p.weeks : null,
        cycle_on: typeof p.cycleOnWeeks === 'number' ? p.cycleOnWeeks : null,
        cycle_off: typeof p.cycleOffWeeks === 'number' ? p.cycleOffWeeks : null,
        item_order: idx,
        // The live table refused a null in either (compound_name still does, 0042). A compound they made themselves has no library id,
        // and sending null refused the whole push (23502): the stack never backed up. Nothing reads the id back.
        compound_name: item.compound || '',
        compound_id: meta.id ?? 'custom',
        category: meta.cat,
        dose_raw: item.dose || null,
        dose_amount: parsed.amount,
        dose_unit: parsed.unit,
        frequency: freqToText(item.freq),
        is_active: true,
        notes: null,
        started_at: toDateOnly(p.startDate),
        ...(withItemPlan ? { item_start: kept(item.startDate), item_end: kept(item.endDate), dose_steps: kept(item.titration) } : {}),
      });
    });
  }
  return rows;
}
