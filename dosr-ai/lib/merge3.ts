// Three-way merge for the nutrition v2 docs (plan, water, kitchen), plus keepLocalFields for the
// food-log / custom-food pulls and merge3Rows for the synced lists (end of file).
//
// `base` is the last version this device and the cloud agreed on (what the cloud held after the
// last pull, or what the last successful push sent). Against it a pull can tell what changed
// where: something gone from local but in base was deleted HERE and stays deleted; something gone
// from the cloud but in base was deleted on another device; a local copy still equal to base
// wasn't touched here, so the cloud's newer edit wins. With no base (first sync on this device, or
// before this existed) everything falls back to a union with local winning clashes, as before.

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A whole value (the plan, the water settings): local only if it changed here since base. */
export function pick3<T>(base: T | undefined, cloud: T | null | undefined, local: T): T {
  if (cloud == null) return local;
  if (base === undefined) return cloud;
  return same(local, base) ? cloud : local;
}

/** Keyed items (pantry, recipes, grocery, planned days, water entries). Local's order first, then new cloud items. */
export function merge3By<T>(base: T[] | undefined, cloud: T[], local: T[], key: (x: T) => string): T[] {
  const c = new Map(cloud.map((x) => [key(x), x]));
  const l = new Set(local.map(key));
  if (!base) {
    const out = [...local];
    for (const x of cloud) if (!l.has(key(x))) out.push(x);
    return out;
  }
  const b = new Map(base.map((x) => [key(x), x]));
  const out: T[] = [];
  for (const x of local) {
    const k = key(x);
    const cx = c.get(k);
    if (b.has(k) && !cx) continue; // deleted on another device
    out.push(cx && same(x, b.get(k)) ? cx : x); // untouched here: the cloud's edit wins
  }
  for (const x of cloud) {
    const k = key(x);
    if (l.has(k) || b.has(k)) continue; // already in, or deleted here
    out.push(x);
  }
  return out;
}

/** Plain string sets (the grocery basket). */
export function merge3Set(base: string[] | undefined, cloud: string[], local: string[]): string[] {
  return merge3By(base, cloud, local, (x) => x);
}

/** Records keyed by string (planned days). */
export function merge3Record<V>(base: Record<string, V> | undefined, cloud: Record<string, V>, local: Record<string, V>): Record<string, V> {
  const entries = merge3By(
    base && Object.entries(base),
    Object.entries(cloud),
    Object.entries(local),
    ([k]) => k,
  );
  return Object.fromEntries(entries);
}

/**
 * Cloud rows win on a pull (SessionContext mergeById). A cloud copy WITHOUT one of these fields
 * (written before 0036 ran, or by an older app) must not wipe the phone's: keep the local value.
 * `filled` = something was kept, i.e. the cloud is behind and the next push should send it.
 */
export function keepLocalFields<T extends { id: string }>(local: T[], merged: T[], keys: (keyof T)[]): { list: T[]; filled: boolean } {
  const mine = new Map(local.map((x) => [x.id, x]));
  let filled = false;
  const list = merged.map((x) => {
    const l = mine.get(x.id);
    if (!l || l === x) return x;
    const add: Partial<T> = {};
    for (const k of keys) if (x[k] === undefined && l[k] !== undefined) add[k] = l[k];
    if (!Object.keys(add).length) return x;
    filled = true;
    return { ...x, ...add };
  });
  return { list, filled };
}

// ── Synced lists (from fix/two-device-deletes-3, 11-19; edits and recorded deletes added D10, 12-27) ──
// `seen` = ids this phone last knew to be in the cloud, `edited` / `gone` = changed / deleted here and
// not sent yet (lib/syncMarks.ts). Per id:
//   both sides           edited here -> this phone's copy; else the cloud's (through `combine`)
//   only on this phone   its delete is recorded in the cloud, it was seen there and not edited here
//                        -> dropped; anything else -> kept, and uploaded
//   only in the cloud    gone -> left out, and the push deletes it; else -> added
// A row missing on one side with no recorded delete is never treated as deleted.
export type Merge3Opts<T> = {
  key: (x: T) => string;
  /** One row from this phone's copy and the cloud's when it wasn't edited here (default: the cloud's).
   *  Returning `local` itself means this phone's copy is ahead and must be sent. */
  combine?: (local: T, cloud: T) => T;
  /** The same for a row edited here (default: this phone's). */
  combineEdited?: (local: T, cloud: T) => T;
  /** Ids the cloud has a recorded delete for. */
  deletedThere?: Set<string>;
};

export function merge3Rows<T>(
  local: T[],
  cloud: T[],
  marks: { seen?: string[]; edited: string[]; gone: string[] },
  { key, combine = (_l, c) => c, combineEdited = (l) => l, deletedThere }: Merge3Opts<T>,
): { merged: T[]; snap: string; toSend: boolean } {
  const byId = new Map(cloud.map((x) => [key(x), x]));
  const here = new Set(local.map(key));
  const seen = new Set(marks.seen);
  const edited = new Set(marks.edited);
  const gone = new Set(marks.gone);
  const agreed = new Map<string, T>(); // rows both sides now hold the same
  let toSend = false;
  const merged: T[] = [];
  for (const l of local) {
    const k = key(l);
    const c = byId.get(k);
    if (c === undefined) {
      if (deletedThere?.has(k) && seen.has(k) && !edited.has(k)) continue;
      toSend = true;
      merged.push(l);
      continue;
    }
    const row = edited.has(k) ? combineEdited(l, c) : combine(l, c);
    merged.push(row);
    if ((edited.has(k) || row === l) && !same(row, c)) toSend = true;
    else agreed.set(k, row);
  }
  for (const c of cloud) {
    const k = key(c);
    if (here.has(k)) continue;
    if (gone.has(k)) toSend = true;
    else {
      merged.push(c);
      agreed.set(k, c);
    }
  }
  // What the push compares with: the cloud's rows, so it sends and deletes exactly the difference;
  // the merge itself when there is nothing to send.
  return { merged, snap: JSON.stringify(toSend ? cloud.map((c) => agreed.get(key(c)) ?? c) : merged), toSend };
}
