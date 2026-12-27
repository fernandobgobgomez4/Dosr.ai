// npx sucrase-node lib/syncMarks.check.ts: two phones, one made-up cloud (D10). Deleted things stay deleted, offline
// edits survive, one account never touches another's, and nothing is removed on a guess. No network.
import { createSyncMarks, NO_EDITS, type Edits, type IdMap, type Stored } from './syncMarks';

let failed = 0;
const is = (name: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) === JSON.stringify(want)) return;
  failed++;
  console.log(`FAIL ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
};
type R = { id: string; v: number };
const key = (r: R) => r.id;
const copy = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const L = 'doses';

// The cloud: rows and recorded deletes. `record` false = migration 0044 hasn't run.
const cloudOf = (rows: R[], record = true) => ({ rows: new Map(rows.map((r) => [r.id, r])), deleted: new Set<string>(), record });
type Cloud = ReturnType<typeof cloudOf>;

// One phone, wired as lib/SessionContext wires the app: note every change, pull, push the difference.
const phone = async (cloud: Cloud, start: R[] = [], disk: Record<string, Stored> = {}, owner = 'A') => {
  const make = () => createSyncMarks({
    load: async (o) => copy(disk[o] ?? { seen: {}, edits: NO_EDITS }),
    save: (o, what, v) => {
      disk[o] = { ...(disk[o] ?? { seen: {}, edits: NO_EDITS }), ...(what === 'seen' ? { seen: copy(v as IdMap) } : { edits: copy(v as Edits) }) };
    },
  });
  let marks = make();
  let rows = copy(start);
  let snap: R[] = [];
  const p = {
    disk,
    get rows() { return rows; },
    show: () => rows.map((r) => `${r.id}${r.v}`).sort().join(' '),
    open: async (o = owner) => { await marks.open(o); marks.track(o, L, rows, key); },
    set: (next: R[]) => { rows = next; marks.track(owner, L, rows, key); },
    put: (r: R) => p.set([...rows.filter((x) => x.id !== r.id), r]),
    del: (id: string) => p.set(rows.filter((x) => x.id !== id)),
    pull: (answer = [...cloud.rows.values()], canAsk = true) => {
      const missing = marks.missingThere(owner, L, answer, key);
      if (missing.length && !canAsk) return;
      const deletedThere = new Set(cloud.record ? missing.filter((id) => cloud.deleted.has(id)) : []);
      const m = marks.merge(owner, L, rows, copy(answer), { key, deletedThere });
      rows = m.merged;
      snap = JSON.parse(m.snap);
    },
    push: (reuses = false, dieAfterSend = false) => {
      const { add, clear } = marks.deletesFor(owner, L, rows, key, reuses);
      if (cloud.record) {
        add.forEach((id) => cloud.deleted.add(id));
        clear.forEach((id) => cloud.deleted.delete(id));
        marks.deletesTold(owner, L, add, clear);
      }
      const was = new Map(snap.map((r) => [r.id, JSON.stringify(r)]));
      for (const r of rows) if (was.get(r.id) !== JSON.stringify(r)) cloud.rows.set(r.id, copy(r));
      for (const id of was.keys()) if (!rows.some((r) => r.id === id)) cloud.rows.delete(id);
      if (dieAfterSend) return;
      snap = copy(rows);
      marks.pushed(owner, L, rows, key);
    },
    known: () => marks.knownIds(owner, L, rows, key),
    // Killed and reopened: only what's on disk is left.
    relaunch: async () => { marks = make(); rows = copy(rows); snap = []; await p.open(); },
    switchTo: async (o: string, list: R[]) => { owner = o; rows = list; snap = []; await p.open(o); },
    marks: () => marks,
  };
  await p.open();
  return p;
};
const inCloud = (c: Cloud) => [...c.rows.values()].map((r) => `${r.id}${r.v}`).sort().join(' ');
const a: R = { id: 'a', v: 1 };
const b: R = { id: 'b', v: 1 };
const two = async (record = true) => {
  const cloud = cloudOf([a, b], record);
  const A = await phone(cloud);
  const B = await phone(cloud);
  A.pull(); A.push(); B.pull(); B.push();
  return { cloud, A, B };
};

const main = async () => {
  // Items 1 and 2: changed or deleted, then killed before the push.
  let { cloud, A, B } = await two();
  A.del('a'); await A.relaunch(); A.pull();
  is('1. deleted, killed before the push: stays deleted', A.show(), 'b1');
  A.push();
  is('1. and the delete reaches the cloud', inCloud(cloud), 'b1');
  A.put({ id: 'b', v: 2 }); await A.relaunch(); A.pull();
  is('2. edited offline, relaunched: the edit survives', A.show(), 'b2');
  A.push(); A.pull();
  is('2. and it reaches the cloud', inCloud(cloud), 'b2');
  is('2. nothing is left waiting after a push', [A.disk.A.edits.edited[L], A.disk.A.edits.gone[L]], [[], []]);
  A.put({ id: 'c', v: 1 }); await A.relaunch(); A.pull(); A.push();
  is('2. a row added offline reaches the cloud', inCloud(cloud), 'b2 c1');

  // Two phones.
  ({ cloud, A, B } = await two());
  A.del('a'); A.push(); B.pull(); B.push();
  is('deleted on A: gone on B, and B does not put it back', [B.show(), inCloud(cloud)], ['b1', 'b1']);
  ({ cloud, A, B } = await two());
  B.put({ id: 'a', v: 9 }); A.del('a'); A.push(); B.pull(); B.push(); A.pull();
  is('edited on B, deleted on A: the edit wins on both', [B.show(), inCloud(cloud), A.show()], ['a9 b1', 'a9 b1', 'a9 b1']);
  B.push(); A.del('a'); A.push(); B.pull();
  is('and it can still be deleted later', B.show(), 'b1');
  ({ cloud, A, B } = await two());
  A.put({ id: 'c', v: 1 }); B.put({ id: 'd', v: 1 }); A.pull(); A.push(); B.pull(); B.push(); A.pull();
  is('added on both: both keep both', [A.show(), B.show()], ['a1 b1 c1 d1', 'a1 b1 c1 d1']);
  ({ cloud, A, B } = await two());
  B.put({ id: 'a', v: 5 }); B.push(); A.pull();
  is('edited on B only: A takes it', A.show(), 'a5 b1');
  ({ cloud, A, B } = await two());
  A.del('a'); A.push(); A.put(a); A.push(); B.pull(); cloud.rows.delete('a'); B.pull();
  is('Undo after the delete was sent: the record is cleared, so a lost row is kept', [cloud.deleted.size, B.show()], [0, 'a1 b1']);

  // Never on a guess.
  ({ cloud, A, B } = await two());
  cloud.rows.delete('a'); B.pull(); B.push();
  is('missing with no recorded delete: put back', [B.show(), inCloud(cloud)], ['a1 b1', 'a1 b1']);
  B.pull([]);
  is('an empty answer removes nothing', B.show(), 'a1 b1');
  B.del('a'); B.pull([]); B.pull(); B.push();
  is('and does not forget a delete that is waiting', [B.show(), inCloud(cloud)], ['b1', 'b1']);
  ({ cloud, A, B } = await two());
  A.del('a'); A.push(); B.pull([...cloud.rows.values()], false);
  is("couldn't ask about the delete: nothing changes", B.show(), 'a1 b1');
  ({ cloud, A, B } = await two());
  const blank = await phone(cloud, [], B.disk); blank.pull();
  is('a list that failed to load comes back from the cloud', blank.show(), 'a1 b1');
  ({ cloud, A, B } = await two(false));
  A.del('a'); A.push(); B.pull(); B.push();
  is('before the migration: put back, as today', [B.show(), inCloud(cloud)], ['a1 b1', 'a1 b1']);
  cloud = cloudOf([{ id: 'a', v: 2 }]);
  const fresh = await phone(cloud, [a, b]);
  fresh.pull(); fresh.push();
  is('first launch after the update: the cloud wins, nothing is lost', [fresh.show(), inCloud(cloud)], ['a2 b1', 'a2 b1']);

  // A push that landed but was never confirmed, and a change while it was out.
  ({ cloud, A, B } = await two());
  A.del('a'); A.push(false, true); await A.relaunch(); A.pull(); A.push(); B.pull();
  is('killed right after sending a delete', [A.show(), B.show(), inCloud(cloud)], ['b1', 'b1', 'b1']);
  const m = A.marks();
  const sent = A.rows;
  A.put({ id: 'b', v: 7 }); m.pushed('A', L, sent, key);
  is('changed while the push was out: still waiting', A.disk.A.edits.edited[L], ['b']);

  // Sent, landed, no answer, killed: a row the phone never saw confirmed can still be deleted.
  ({ cloud, A } = await two());
  A.put({ id: 'n', v: 1 }); A.marks().sending('A', L, ['n']); A.push(false, true);
  A.del('n'); await A.relaunch(); A.pull(); A.push();
  is('added, landed unconfirmed, deleted, killed: stays deleted', [A.show(), inCloud(cloud)], ['a1 b1', 'a1 b1']);

  // Ids that come round again (a weigh-in's id is its date).
  ({ cloud, A, B } = await two());
  A.del('a'); A.push(); B.pull(); B.put({ id: 'a', v: 3 }); B.push(true);
  is('a new row under a deleted id clears the record', [cloud.deleted.size, inCloud(cloud)], [0, 'a3 b1']);
  const C = await phone(cloud, []);
  C.put({ id: 'z', v: 1 }); C.del('z');
  // (`seen` unknown yet, so the delete is kept; once known, a never-sent row leaves no mark.)
  C.pull(); C.put({ id: 'y', v: 1 }); C.del('y');
  is('a row never sent leaves no delete behind', C.disk.A.edits.gone[L].includes('y'), false);
  is('a whole-table push knows only its own rows', [...C.known()].includes('someone-elses'), false);

  // Item 3: signing out, and a second account on the same phone.
  ({ cloud, A } = await two());
  A.put({ id: 'b', v: 4 }); A.del('a');
  const mine = A.rows;
  await A.switchTo('', []); await A.switchTo('B', [{ id: 'b', v: 1 }]);
  is("3. another account reads none of the first one's marks", [A.disk.B, A.marks().missingThere('B', L, [], key)], [undefined, []]);
  await A.switchTo('A', mine); A.pull(); A.push();
  is('3. signed back in: the unsent edit and delete still count', inCloud(cloud), 'b4');
  const late = A.disk.A;
  A.marks().track('B', L, [], key); A.marks().pushed('B', L, [], key);
  is('3. a late answer for another account changes nothing', A.disk.A, late);

  // Single values.
  const d = A.marks();
  d.trackDoc('A', 'theme', 'x'); d.trackDoc('A', 'theme', 'y');
  is('a value set before this account ever synced here gives way to the saved one', d.docWaiting('A', 'theme'), false);
  d.docsPulled('A', ['theme']); d.adoptDoc('A', 'theme', 'cloud'); d.trackDoc('A', 'theme', 'cloud');
  is("the cloud's value is not a change made here", d.docWaiting('A', 'theme'), false);
  d.trackDoc('A', 'theme', 'mine');
  is('changed offline: waiting', d.docWaiting('A', 'theme'), true);
  d.docPushed('A', 'theme', 'older');
  is('changed again while it was being sent: still waiting', d.docWaiting('A', 'theme'), true);
  d.docPushed('A', 'theme', 'mine');
  is('sent: not waiting', d.docWaiting('A', 'theme'), false);

  console.log(failed ? `${failed} FAILED` : 'lib/syncMarks.check.ts: all passed');
  if (failed) process.exitCode = 1;
};
void main();
