// My vials on the account: what is sent, and how a phone's shelf and the account's come together. Pure.
// components/VialCloudSync.tsx does the sending. Checked in lib/vialShelf.check.ts.
//   · every change stamps its vial (`mod`), so the newer copy of the same vial wins
//   · a removed vial leaves its id and the moment behind (`gone`), so an old copy can't bring it back
//   · doses drawn on both phones are both kept (`drew`), and a dose given back stays given back (`undrew`)
//   · saved mixes join by name and what's in them, and leave the same mark behind when deleted
import { localDateStr } from './dates';
import type { Vial } from './vials';

export type Mix = { name: string; compound?: string; vialSize: string; vialUnit: string; bac: string; dose: string; doseUnit: string; /** When it was saved (ms). */ at?: number };
export type Shelf = { vials: Vial[]; gone: Record<string, number>; mixes: Mix[] };
export const EMPTY_SHELF: Shelf = { vials: [], gone: {}, mixes: [] };

const USED_KEPT = 60; // empty vials sent to the account, newest first
const GONE_KEPT = 200;
const at = (v: Vial) => v.mod ?? v.createdAt ?? 0;

export const mixKey = (m: Mix) => `mix:${[m.name, m.compound ?? '', m.vialSize, m.vialUnit, m.bac, m.dose, m.doseUnit].join('|')}`;

const count = (keys: string[] | undefined) => {
  const n = new Map<string, number>();
  for (const k of keys ?? []) n.set(k, (n.get(k) ?? 0) + 1);
  return n;
};
/** The keys given back between two versions of one vial, on top of those it already remembers. */
function undrewOf(was: Vial, v: Vial): string[] | undefined {
  const has = new Set(v.drew ?? []);
  const lost = [...new Set(was.drew ?? [])].filter((k) => !has.has(k));
  const all = [...(v.undrew ?? []).filter((k) => !has.has(k) && !lost.includes(k)), ...lost].slice(-100);
  return all.length ? all : undefined;
}

/** Stamp what changed between two versions of the shelf, and name what left it (with the moment that outranks its last change). */
export function stampVials(prev: Vial[], next: Vial[], now = Date.now()): { vials: Vial[]; left: Record<string, number>; back: string[] } {
  const was = new Map(prev.map((v) => [v.id, v]));
  const vials = next.map((v) => {
    const old = was.get(v.id);
    if (old === v) return v;
    return { ...v, mod: Math.max(now, (old?.mod ?? v.mod ?? 0) + 1), undrew: old ? undrewOf(old, v) : v.undrew };
  });
  const has = new Set(next.map((v) => v.id));
  return {
    vials,
    left: Object.fromEntries(prev.filter((v) => !has.has(v.id)).map((v) => [v.id, Math.max(now, at(v) + 1)])),
    back: next.filter((v) => !was.has(v.id)).map((v) => v.id),
  };
}
/** The same for saved mixes. */
export function stampMixes(prev: Mix[], next: Mix[], now = Date.now()): { mixes: Mix[]; left: Record<string, number>; back: string[] } {
  const was = new Set(prev.map(mixKey));
  const has = new Set(next.map(mixKey));
  return {
    mixes: next.map((m) => (was.has(mixKey(m)) ? m : { ...m, at: Math.max(now, (m.at ?? 0) + 1) })),
    left: Object.fromEntries(prev.filter((m) => !has.has(mixKey(m))).map((m) => [mixKey(m), Math.max(now, (m.at ?? 0) + 1)])),
    back: next.map(mixKey).filter((k) => !was.has(k)),
  };
}

/** Two copies of one vial: the newer one, plus any dose only the older one saw. */
function joinVial(a: Vial, b: Vial): Vial {
  const [v, old] = at(b) > at(a) ? [b, a] : [a, b];
  const mine = count(v.drew);
  const back = new Set(v.undrew ?? []);
  const extra: string[] = [];
  for (const [k, n] of count(old.drew)) if (!back.has(k)) for (let i = mine.get(k) ?? 0; i < n; i++) extra.push(k);
  if (!extra.length) return v;
  const taken = Math.min(v.per, v.taken + extra.length);
  // Empty or not follows the joined count, not either phone's mark. The day comes from the vial itself, so both phones agree on it.
  const emptied = taken >= v.per ? v.emptied ?? old.emptied ?? localDateStr(new Date(at(v))) : undefined;
  return { ...v, taken, drew: [...(v.drew ?? []), ...extra].slice(-400), opened: v.opened ?? old.opened, emptied, mod: at(v) + 1 };
}

export function mergeShelf(phone: Shelf, cloud: Shelf): Shelf {
  const gone: Record<string, number> = { ...cloud.gone };
  for (const [id, t] of Object.entries(phone.gone)) gone[id] = Math.max(t, gone[id] ?? 0);
  const best = new Map<string, Vial>();
  for (const v of [...phone.vials, ...cloud.vials]) {
    const mine = best.get(v.id);
    best.set(v.id, mine ? joinVial(mine, v) : v);
  }
  const vials = [...best.values()].filter((v) => !((gone[v.id] ?? -1) >= at(v))).sort((a, b) => a.createdAt - b.createdAt);
  const mixes = new Map<string, Mix>();
  for (const m of [...phone.mixes, ...cloud.mixes]) {
    const k = mixKey(m);
    const mine = mixes.get(k);
    if (!mine) mixes.set(k, m);
    else if ((m.at ?? 0) > (mine.at ?? 0)) mixes.set(k, { ...mine, at: m.at });
  }
  for (const [k, m] of mixes) if ((gone[k] ?? -1) >= (m.at ?? 0)) mixes.delete(k);
  // Put back after its removal: no longer gone.
  for (const v of vials) delete gone[v.id];
  for (const k of mixes.keys()) delete gone[k];
  return { vials, gone, mixes: [...mixes.values()] };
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
  // Two phones can hold the same mixes in a different order: that isn't a change either.
  return JSON.stringify(sorted({ ...s, mixes: [...s.mixes].sort((a, b) => (mixKey(a) < mixKey(b) ? -1 : 1)) }));
}
