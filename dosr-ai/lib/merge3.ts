// Three-way merge for the nutrition v2 docs (plan, water, kitchen), plus keepLocalFields
// for the food-log / custom-food pulls and merge3Rows for the synced row lists (end of file).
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

// ── Synced lists (11-19): the same idea for the row lists in SessionContext ─────────────────
// `seen` = the ids this phone last saw in the cloud for the list (syncBase). A row missing on
// one side reads as:
//   on this phone, not in the cloud:  seen -> deleted on another phone: dropped here;
//                                     unseen -> new on this phone: kept (it uploads)
//   in the cloud, not on this phone:  seen -> deleted here, not pushed yet: left out (the push
//                                     deletes it); unseen -> new from another phone: added
// `snap` is what the push compares against (its "last confirmed" list): the cloud, so the push
// uploads and deletes exactly the difference; or the merge itself when it already equals the
// cloud (no push at all). `keepBase` false = don't record this pull as seen.
//
// A bad read is never a delete. Merged without deletes, base kept as it was; the push sends
// only rows new on this phone (never seen in the cloud), nothing else up and nothing deleted:
//   - the phone is missing EVERY seen cloud row (its copy failed to load or was reset)
//   - the cloud came back empty while this phone had seen rows
//   - either side missing more than half of a list of over 20 seen rows
// The cost: deleting a whole list offline and relaunching brings it back.
type Row = { id: string | number };

function unionCloudWins<T extends Row>(local: T[], cloud: T[]): T[] {
  const c = new Map(cloud.map((x) => [String(x.id), x]));
  const l = new Set(local.map((x) => String(x.id)));
  const out = local.map((x) => c.get(String(x.id)) ?? x);
  for (const x of cloud) if (!l.has(String(x.id))) out.push(x);
  return out;
}

export function merge3Rows<T extends Row>(
  local: T[],
  cloud: T[],
  seen: string[] | undefined,
): { merged: T[]; snap: string; keepBase: boolean } {
  const cloudIds = new Set(cloud.map((x) => String(x.id)));
  if (!seen) {
    const merged = unionCloudWins(local, cloud);
    const localOnly = local.some((l) => !cloudIds.has(String(l.id)));
    return { merged, snap: localOnly ? '' : JSON.stringify(merged), keepBase: true };
  }
  const was = new Set(seen);
  const localIds = new Set(local.map((x) => String(x.id)));
  const seenCloud = cloud.filter((c) => was.has(String(c.id))).length;
  const goneHere = cloud.filter((c) => was.has(String(c.id)) && !localIds.has(String(c.id))).length;
  const goneThere = local.filter((l) => was.has(String(l.id)) && !cloudIds.has(String(l.id))).length;
  const bad =
    (seenCloud > 0 && goneHere === seenCloud) ||
    (cloud.length === 0 && goneThere > 0) ||
    (goneHere > 20 && goneHere > cloud.length / 2) ||
    (goneThere > 20 && goneThere > local.length / 2);
  if (bad) {
    const merged = unionCloudWins(local, cloud);
    // The snapshot leaves out rows only this phone has and the cloud never had, so those
    // upload; everything else already counts as confirmed (no re-upload, no delete).
    const confirmed = merged.filter((m) => cloudIds.has(String(m.id)) || was.has(String(m.id)));
    return { merged, snap: JSON.stringify(confirmed), keepBase: false };
  }
  const cById = new Map(cloud.map((x) => [String(x.id), x]));
  const merged = local
    .filter((l) => cloudIds.has(String(l.id)) || !was.has(String(l.id)))
    .map((l) => cById.get(String(l.id)) ?? l);
  for (const c of cloud) if (!localIds.has(String(c.id)) && !was.has(String(c.id))) merged.push(c);
  // Already the same rows as the cloud (any order): nothing to push.
  const sameAsCloud = merged.length === cloud.length && merged.every((m) => JSON.stringify(m) === JSON.stringify(cById.get(String(m.id))));
  return { merged, snap: JSON.stringify(sameAsCloud ? merged : cloud), keepBase: true };
}
