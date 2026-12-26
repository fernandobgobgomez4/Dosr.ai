// My vials on the account: what is sent, and how a phone's shelf and the account's come together. Pure.
// components/VialCloudSync.tsx does the sending. Checked in lib/vialShelf.check.ts.
//   · every change stamps its vial (`mod`), so the newer copy of the same vial wins
//   · a removed vial leaves its id and the moment behind (`gone`), so an old copy can't bring it back
//   · saved mixes have no id: they join by name
import type { Vial } from './vials';

export type Mix = { name: string; compound?: string; vialSize: string; vialUnit: string; bac: string; dose: string; doseUnit: string };
export type Shelf = { vials: Vial[]; gone: Record<string, number>; mixes: Mix[] };
export const EMPTY_SHELF: Shelf = { vials: [], gone: {}, mixes: [] };

const USED_KEPT = 60; // empty vials sent to the account, newest first
const GONE_KEPT = 200;
const at = (v: Vial) => v.mod ?? v.createdAt ?? 0;

/** Stamp what changed between two versions of the shelf, and name what left it. */
export function stampVials(prev: Vial[], next: Vial[], now = Date.now()): { vials: Vial[]; left: string[]; back: string[] } {
  const was = new Map(prev.map((v) => [v.id, v]));
  const vials = next.map((v) => (was.get(v.id) === v ? v : { ...v, mod: Math.max(now, (was.get(v.id)?.mod ?? 0) + 1) }));
  const has = new Set(next.map((v) => v.id));
  return { vials, left: prev.filter((v) => !has.has(v.id)).map((v) => v.id), back: next.filter((v) => !was.has(v.id)).map((v) => v.id) };
}

export function mergeShelf(phone: Shelf, cloud: Shelf): Shelf {
  const gone: Record<string, number> = { ...cloud.gone };
  for (const [id, t] of Object.entries(phone.gone)) gone[id] = Math.max(t, gone[id] ?? 0);
  const best = new Map<string, Vial>();
  for (const v of [...phone.vials, ...cloud.vials]) {
    const mine = best.get(v.id);
    if (!mine || at(v) > at(mine)) best.set(v.id, v);
  }
  const vials = [...best.values()].filter((v) => !((gone[v.id] ?? -1) >= at(v))).sort((a, b) => a.createdAt - b.createdAt);
  // A vial put back after its removal is no longer gone.
  for (const v of vials) delete gone[v.id];
  const names = new Set(phone.mixes.map((m) => m.name));
  return { vials, gone, mixes: [...phone.mixes, ...cloud.mixes.filter((m) => !names.has(m.name))] };
}

/** What goes up: everything in use, and only the newest of the long tail. */
export function trimShelf(s: Shelf): Shelf {
  const used = s.vials.filter((v) => v.emptied).sort((a, b) => at(b) - at(a)).slice(0, USED_KEPT);
  const keep = new Set(used.map((v) => v.id));
  return {
    vials: s.vials.filter((v) => !v.emptied || keep.has(v.id)),
    gone: Object.fromEntries(Object.entries(s.gone).sort((a, b) => b[1] - a[1]).slice(0, GONE_KEPT)),
    mixes: s.mixes.slice(-60),
  };
}

/** The account's copy, made safe to use: anything that isn't a whole vial is left out. */
export function reviveShelf(raw: unknown): Shelf {
  const r = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Partial<Record<keyof Shelf, unknown>>;
  const isVial = (v: unknown): v is Vial => {
    const x = v as Vial;
    return !!x && typeof x === 'object' && typeof x.id === 'string' && typeof x.compound === 'string' && typeof x.dose === 'string' && typeof x.label === 'string'
      && Number.isFinite(x.ml) && Number.isFinite(x.per) && Number.isFinite(x.taken) && Number.isFinite(x.createdAt) && (x.opened === null || typeof x.opened === 'string');
  };
  const isMix = (m: unknown): m is Mix => {
    const x = m as Mix;
    return !!x && typeof x === 'object' && [x.name, x.vialSize, x.vialUnit, x.bac, x.dose, x.doseUnit].every((s) => typeof s === 'string');
  };
  const gone = r.gone && typeof r.gone === 'object' && !Array.isArray(r.gone) ? Object.entries(r.gone as Record<string, unknown>).filter((e): e is [string, number] => Number.isFinite(e[1])) : [];
  return { vials: Array.isArray(r.vials) ? r.vials.filter(isVial) : [], gone: Object.fromEntries(gone), mixes: Array.isArray(r.mixes) ? r.mixes.filter(isMix) : [] };
}
/** Same shelf, whatever order the database handed its keys back in. */
export function shelfKey(s: Shelf): string {
  const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter((e) => e[1] !== undefined).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, x]) => [k, sorted(x)])) : v);
  return JSON.stringify(sorted(s));
}
