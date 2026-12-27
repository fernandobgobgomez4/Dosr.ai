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
import { touchedIds } from './syncMarks';
import { stackRows } from './stackRows';
import { LIBRARY } from './compounds';
import type { Protocol, ProtocolItem } from './AppDataContext';

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const optStr = (v: unknown): string | undefined =>
  typeof v === 'string' && v ? v : undefined;
const optNum = (v: unknown): number | undefined =>
  typeof v === 'number' ? v : undefined;

// A compound's own start, end and dose steps (migration 0044). Named in a push only once the columns are
// known to exist (a pull's rows show it, else one probe), so the app works before the migration runs.
let planCols: boolean | undefined;
export const stackPlanColumns = () => planCols;
/** null = couldn't tell (no connection): the push waits rather than send rows without them. */
async function hasPlanCols(): Promise<boolean | null> {
  if (planCols) return true;
  const { error } = await supabase.from('stacks').select('item_start').limit(1);
  if (!error) planCols = true;
  else if (error.code === '42703' || error.code === 'PGRST204') planCols = false;
  else return null;
  return planCols;
}
// '' = cleared on purpose, so it comes back as null; a null column says nothing and stays undefined.
const itemPlan = (r: Record<string, unknown>): Partial<ProtocolItem> => {
  const out: Partial<ProtocolItem> = {};
  const put = (k: 'startDate' | 'endDate' | 'titration', v: unknown) => {
    if (typeof v === 'string') out[k] = v || null;
  };
  put('startDate', r.item_start);
  put('endDate', r.item_end);
  put('titration', r.dose_steps);
  return out;
};

function compoundMeta(name: string): { id: string | null; cat: string | null } {
  const found = LIBRARY.find((c) => c.name === name);
  return found ? { id: String(found.id), cat: found.cat } : { id: null, cat: null };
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

  if (rows.length) planCols = 'item_start' in rows[0];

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
        ...itemPlan(r),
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

// Replace the rows of the stacks that changed since `prev`: insert the new ones
// first, then delete the old rows by id (lib/syncRows.ts swapRows), so a crash
// part-way leaves a duplicate the pull ignores, never a wiped cloud. Returns true
// only on a fully confirmed write.
// `known` = every stack id this phone knows of (lib/syncMarks.ts).
export async function pushStacks(userId: string, protocols: Protocol[], prev: Protocol[] | null, known: Set<string>): Promise<boolean> {
  const plan = await hasPlanCols();
  if (plan === null) return false;
  return swapRows('stacks', userId, stackRows(userId, protocols, compoundMeta, plan), '[stacksSync]', { col: 'stack_local_id', touched: touchedIds(prev, protocols, (p) => String(p.id)), known });
}
