// What this phone changed and the cloud doesn't have yet, per account (D10, 12-27).
//
// Before: a pull let the cloud win every row, and a change only counted as "waiting" after a push had
// FAILED. So an edit made offline, or in the 2 s before a push, was undone by the next launch's pull,
// and a row deleted in that window came back.
//
// Now every change to a synced list is noted the moment it happens, in the same disk write as the change:
//   edited  ids added or changed here       -> on a pull, this phone's copy wins
//   gone    ids deleted here                -> on a pull, the cloud's copy is left out, and the push deletes it
//   seen    ids this phone last knew to be in the cloud (from fix/two-device-deletes-3's syncBase)
//   maybe   ids in a push that was sent but never confirmed: they may be in the cloud, so deleting one counts
//   docs    single values (goals, units, nickname...) changed here
//   told    ids whose delete is recorded in the cloud (lib/syncDeletes.ts), so putting one back clears it
// A mark goes only when a push that carried it succeeds. All of it is stored under the account's own key:
// signing out keeps it, another account never reads it, delete-account's wipe takes it.
//
// Nothing here deletes on a guess. A row missing from the phone with no `gone` mark (a list that failed
// to load) comes back from the cloud; a row missing from the cloud stays on the phone unless its delete
// is recorded there by exact id (merge3Rows' `deletedThere`).
//
// No app imports, so lib/syncMarks.check.ts runs it in node.
import { merge3Rows, type Merge3Opts } from './merge3';

export type IdMap = Record<string, string[]>;
export type Edits = { edited: IdMap; gone: IdMap; told: IdMap; maybe: IdMap; docs: string[]; docsSynced: string[] };
export type Stored = { seen: IdMap; edits: Edits };
export type MarksStore = {
  load: (owner: string) => Promise<Stored>;
  save: (owner: string, what: 'seen' | 'edits', value: IdMap | Edits) => void;
};
export const NO_EDITS: Edits = { edited: {}, gone: {}, told: {}, maybe: {}, docs: [], docsSynced: [] };

type KeyOf<T> = (x: T) => string;
const json = (x: unknown) => JSON.stringify(x);

/** What it takes to get from `sent` to `now`: ids added or changed, and ids gone. */
export function diffIds<T>(sent: readonly T[], now: readonly T[], key: KeyOf<T>): { edited: string[]; gone: string[] } {
  if (sent === now) return { edited: [], gone: [] };
  const was = new Map(sent.map((x) => [key(x), x]));
  const edited: string[] = [];
  for (const x of now) {
    const k = key(x);
    const old = was.get(k);
    if (!was.has(k) || (old !== x && json(old) !== json(x))) edited.push(k);
    was.delete(k);
  }
  return { edited, gone: [...was.keys()] };
}

/** Every id that differs between the last confirmed list and this one (all of them when that's unknown). */
export function touchedIds<T>(prev: readonly T[] | null, now: readonly T[], key: KeyOf<T>): Set<string> {
  const d = diffIds(prev ?? [], now, key);
  return new Set([...d.edited, ...d.gone]);
}

export function createSyncMarks(store: MarksStore) {
  let owner = '';
  let ready = false;
  let seen: IdMap = {};
  let edits: Edits = NO_EDITS;
  // The rows / values as last looked at. The next look is compared with these.
  const lists = new Map<string, readonly unknown[]>();
  const docs = new Map<string, string>();

  const mine = (o: string) => !!o && o === owner;
  const saveEdits = (next: Edits) => {
    if (json(next) === json(edits)) return;
    edits = next;
    store.save(owner, 'edits', edits);
  };
  const saveSeen = (list: string, ids: string[]) => {
    const was = seen[list];
    if (was && was.length === ids.length && was.every((x, i) => x === ids[i])) return;
    seen = { ...seen, [list]: ids };
    store.save(owner, 'seen', seen);
  };

  function close() {
    owner = '';
    ready = false;
    seen = {};
    edits = NO_EDITS;
    lists.clear();
    docs.clear();
  }

  /** Start keeping marks for an account. Resolves true once its stored marks are loaded (false = the account changed meanwhile). */
  async function open(next: string): Promise<boolean> {
    if (next === owner && ready) return true;
    close();
    owner = next;
    if (!next) return false;
    const got = await store.load(next);
    if (owner !== next) return false;
    seen = got.seen ?? {};
    edits = { ...NO_EDITS, ...(got.edits ?? {}) };
    ready = true;
    return true;
  }

  /** Look at a list. Anything different from the last look was done on this phone. */
  function track<T>(o: string, list: string, rows: readonly T[], key: KeyOf<T>) {
    if (!mine(o)) return;
    const prev = lists.get(list) as readonly T[] | undefined;
    if (!prev) {
      lists.set(list, rows);
      return;
    }
    if (prev === rows || !ready) return; // marks still loading: the first look stays, so nothing is missed
    lists.set(list, rows);
    const d = diffIds(prev, rows, key);
    if (!d.edited.length && !d.gone.length) return;
    const inCloud = seen[list] && new Set([...seen[list], ...(edits.maybe[list] ?? [])]);
    const edited = new Set(edits.edited[list]);
    const gone = new Set(edits.gone[list]);
    for (const id of d.edited) {
      edited.add(id);
      gone.delete(id); // put back (Undo)
    }
    for (const id of d.gone) {
      edited.delete(id);
      // Never uploaded = nothing to delete there. Noting it could hit another phone's row that later
      // takes the same id (a weigh-in's id is its date).
      if (!inCloud || inCloud.has(id)) gone.add(id);
    }
    saveEdits({ ...edits, edited: { ...edits.edited, [list]: [...edited] }, gone: { ...edits.gone, [list]: [...gone] } });
  }

  /** Merge a pull into the list as it is right now. Call it inside the list's setter. */
  function merge<T>(o: string, list: string, local: T[], cloud: T[], opts: Merge3Opts<T> & { allPending?: boolean }) {
    const live = mine(o) && ready;
    if (live) track(o, list, local, opts.key);
    const known = live ? seen[list] : undefined;
    const r = merge3Rows(local, cloud, {
      seen: known,
      // First pull with marks: a table that was already failing to upload holds newer rows here.
      edited: !known && opts.allPending ? local.map(opts.key) : live ? edits.edited[list] ?? [] : [],
      gone: live ? edits.gone[list] ?? [] : [],
    }, opts);
    if (live) {
      lists.set(list, r.merged);
      const cloudIds = cloud.map(opts.key);
      // An empty answer where rows were known proves nothing (an expired sign-in reads as "no rows").
      if (cloud.length || !known?.length) saveSeen(list, cloudIds);
      const next = { ...edits };
      // A delete the cloud has already done needs no mark (an empty answer clears none, as above).
      if (cloud.length) {
        const there = new Set(cloudIds);
        next.gone = { ...next.gone, [list]: (next.gone[list] ?? []).filter((id) => there.has(id)) };
      }
      if (opts.deletedThere?.size) next.told = { ...next.told, [list]: [...new Set([...(next.told[list] ?? []), ...opts.deletedThere])] };
      saveEdits(next);
    }
    return r;
  }

  /** Rows here that the cloud used to have and now lacks, unchanged on this phone: worth asking whether a delete is recorded. */
  function missingThere<T>(o: string, list: string, cloud: T[], key: KeyOf<T>): string[] {
    if (!mine(o) || !ready || !seen[list]) return [];
    const there = new Set(cloud.map(key));
    const was = new Set(seen[list]);
    const edited = new Set(edits.edited[list]);
    return ((lists.get(list) ?? []) as T[]).map(key).filter((id) => was.has(id) && !there.has(id) && !edited.has(id));
  }

  /** What a push is about to change in the record of deletes: ids to add, and ids put back since. `reusesIds`:
   *  a new row may carry an id another phone recorded as deleted, so every new one clears its record. */
  function deletesFor<T>(o: string, list: string, rows: readonly T[], key: KeyOf<T>, reusesIds = false, inCloud: (x: T) => boolean = () => true): { add: string[]; clear: string[] } {
    if (!mine(o) || !ready) return { add: [], clear: [] };
    const here = new Set(rows.filter(inCloud).map(key));
    const told = edits.told[list] ?? [];
    const known = new Set(told);
    const there = new Set(seen[list]);
    const fresh = reusesIds ? (edits.edited[list] ?? []).filter((id) => here.has(id) && !there.has(id)) : [];
    // Still here, but with nothing left to store (a stack whose last compound was removed): gone, to the cloud.
    const emptied = rows.filter((x) => !inCloud(x)).map(key).filter((id) => there.has(id));
    return {
      add: [...(edits.gone[list] ?? []), ...emptied].filter((id) => !here.has(id) && !known.has(id)),
      clear: [...new Set([...told.filter((id) => here.has(id)), ...fresh])],
    };
  }

  /** The record of deletes now holds `add` and no longer `clear`. */
  function deletesTold(o: string, list: string, add: string[], clear: string[]) {
    if (!mine(o) || !ready || (!add.length && !clear.length)) return;
    const told = new Set(edits.told[list]);
    add.forEach((id) => told.add(id));
    clear.forEach((id) => told.delete(id));
    saveEdits({ ...edits, told: { ...edits.told, [list]: [...told].slice(-TOLD_KEPT) } });
  }

  /** `ids` are about to be sent. Until pushed(), the cloud may or may not have them. */
  function sending(o: string, list: string, ids: string[]) {
    if (!mine(o) || !ready || !ids.length) return;
    saveEdits({ ...edits, maybe: { ...edits.maybe, [list]: [...new Set([...(edits.maybe[list] ?? []), ...ids])] } });
  }

  /** A push of `sent` succeeded: what's left to send is only what changed since. */
  function pushed<T>(o: string, list: string, sent: readonly T[], key: KeyOf<T>, inCloud: (x: T) => boolean = () => true) {
    if (!mine(o) || !ready) return;
    const now = (lists.get(list) ?? sent) as readonly T[];
    const d = diffIds(sent, now, key);
    saveSeen(list, sent.filter(inCloud).map(key));
    saveEdits({ ...edits, edited: { ...edits.edited, [list]: d.edited }, gone: { ...edits.gone, [list]: d.gone }, maybe: { ...edits.maybe, [list]: [] } });
  }

  /** Every id this phone knows of in a list: what a whole-table push may replace (lib/syncRows.ts swapRows). */
  function knownIds<T>(o: string, list: string, rows: readonly T[], key: KeyOf<T>): Set<string> {
    const out = new Set(rows.map(key));
    if (mine(o) && ready) for (const id of [...(seen[list] ?? []), ...(edits.gone[list] ?? []), ...(edits.maybe[list] ?? [])]) out.add(id);
    return out;
  }

  // ── Single values ─────────────────────────────────────────────────────────
  function trackDoc(o: string, name: string, value: unknown) {
    if (!mine(o)) return;
    const now = json(value) ?? 'null';
    const prev = docs.get(name);
    if (prev === undefined) {
      docs.set(name, now);
      return;
    }
    if (prev === now || !ready) return;
    docs.set(name, now);
    if (!edits.docs.includes(name)) saveEdits({ ...edits, docs: [...edits.docs, name] });
  }
  /** Changed here and not sent yet. Only counts once this account has synced on this phone: on a new
   *  phone the account's saved value still wins over whatever setup just wrote. */
  const docWaiting = (o: string, name: string) => mine(o) && ready && edits.docsSynced.includes(name) && edits.docs.includes(name);
  /** The cloud has nothing saved for this value and this phone does: is it owed? Yes if it was changed here, or
   *  has never synced. No once it has: another phone may have cleared it. */
  const docOwed = (o: string, name: string) => mine(o) && ready && (!edits.docsSynced.includes(name) || edits.docs.includes(name));
  /** The value now comes from the cloud (or a new day): not a change made here. */
  function adoptDoc(o: string, name: string, value: unknown) {
    if (!mine(o) || !ready) return;
    docs.set(name, json(value) ?? 'null');
    saveEdits({ ...edits, docs: edits.docs.filter((d) => d !== name) });
  }
  function docsPulled(o: string, names: string[]) {
    if (!mine(o) || !ready) return;
    saveEdits({ ...edits, docsSynced: [...new Set([...edits.docsSynced, ...names])] });
  }
  function docPushed(o: string, name: string, sent: unknown) {
    if (!mine(o) || !ready) return;
    const still = docs.get(name) !== undefined && docs.get(name) !== (json(sent) ?? 'null');
    saveEdits({
      ...edits,
      docs: still ? edits.docs : edits.docs.filter((d) => d !== name),
      docsSynced: edits.docsSynced.includes(name) ? edits.docsSynced : [...edits.docsSynced, name],
    });
  }

  return { open, close, track, merge, missingThere, deletesFor, deletesTold, sending, pushed, knownIds, trackDoc, docWaiting, docOwed, adoptDoc, docsPulled, docPushed };
}

/** Recorded deletes remembered per list, so an Undo long after can still clear its record. */
const TOLD_KEPT = 1000;
export type SyncMarks = ReturnType<typeof createSyncMarks>;
