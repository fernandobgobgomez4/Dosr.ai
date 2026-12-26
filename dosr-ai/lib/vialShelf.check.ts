// Checks for lib/vialShelf.ts. Run: npx sucrase-node lib/vialShelf.check.ts. Not shipped.
import { EMPTY_SHELF, mergeShelf, reviveShelf, shelfKey, stampMixes, stampVials, trimShelf, type Mix, type Shelf } from './vialShelf';
import { daysBetween, outlivesMix, returnDoseByKey, takeDose, type Vial } from './vials';
import { localDateStr } from './dates';

let fails = 0;
const ok = (cond: boolean, msg: string) => { if (!cond) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const v = (id: string, p: Partial<Vial> = {}): Vial => ({ id, compound: 'X', form: 'powder', label: '10 mg', dose: '1', doseUnit: 'mg', ml: 0.1, per: 10, taken: 0, opened: '2026-12-01', everyDays: 1, locked: true, createdAt: 1000, ...p });
const s = (p: Partial<Shelf>): Shelf => ({ ...EMPTY_SHELF, ...p });
const ids = (x: Shelf) => x.vials.map((y) => y.id).join();

ok(ids(mergeShelf(EMPTY_SHELF, s({ vials: [v('a'), v('b')] }))) === 'a,b', 'a new phone gets the whole shelf back');
ok(ids(mergeShelf(s({ vials: [v('a')] }), EMPTY_SHELF)) === 'a', 'an empty account never empties a phone');
ok(mergeShelf(s({ vials: [v('a', { taken: 3, mod: 5 })] }), s({ vials: [v('a', { taken: 2, mod: 4 })] })).vials[0].taken === 3, 'the newer copy of a vial wins (phone)');
ok(mergeShelf(s({ vials: [v('a', { taken: 3, mod: 5 })] }), s({ vials: [v('a', { taken: 4, mod: 9 })] })).vials[0].taken === 4, 'the newer copy of a vial wins (account)');
ok(ids(mergeShelf(s({ gone: { a: 2000 } }), s({ vials: [v('a')] }))) === '', 'a vial removed on the phone stays removed');
ok(ids(mergeShelf(s({ vials: [v('a')] }), s({ gone: { a: 2000 } }))) === '', 'a vial removed on another phone goes here too');
{
  const m = mergeShelf(s({ vials: [v('a', { mod: 3000 })], gone: {} }), s({ gone: { a: 2000 } }));
  ok(ids(m) === 'a' && m.gone.a === undefined, 'Undo after a removal wins over the removal');
}
{
  const a = v('a'); const b = v('b');
  const r = stampVials([a, b], [a, { ...b, taken: 1 }], 9000);
  ok(r.vials[0] === a && r.vials[1].mod === 9000 && !Object.keys(r.left).length, 'only the vial that changed is stamped');
  ok(Object.keys(stampVials([a, b], [b]).left).join() === 'a', 'a removed vial is named');
  ok((stampVials([v('a', { mod: 99999 })], [v('a', { mod: 99999, taken: 1 })], 5).vials[0].mod ?? 0) > 99999, 'a phone clock set back still counts forward');
}
ok(ids(mergeShelf(s({ vials: [v('b', { createdAt: 5 })] }), s({ vials: [v('a', { createdAt: 1 })] }))) === 'a,b', 'kept in the order they were made');
ok(reviveShelf({ vials: [v('a'), { id: 'x' }, null, 3], gone: { a: 1, b: 'no' }, mixes: [{ name: 'm' }] }).vials.length === 1 && reviveShelf('nope').vials.length === 0 && reviveShelf(null).mixes.length === 0, 'a broken copy never reaches the screen');
ok(trimShelf(s({ vials: [v('open'), ...Array.from({ length: 90 }, (_, i) => v(`u${i}`, { emptied: '2026-12-01', mod: i }))] })).vials.length === 61, 'every vial in use goes up, plus the newest used ones');
ok(shelfKey(s({ gone: { b: 1, a: 2 } })) === shelfKey(s({ gone: { a: 2, b: 1 } })), 'key order never looks like a change');
{
  const m = mergeShelf(s({ vials: [v('a', { mod: 7 })], mixes: [{ name: 'M', vialSize: '1', vialUnit: 'mg', bac: '1', dose: '1', doseUnit: 'mg' }] }), s({ vials: [v('b')] }));
  ok(shelfKey(mergeShelf(m, m)) === shelfKey(m), 'joining twice changes nothing');
}
ok(daysBetween('2026-12-26', '2026-12-26') === 0 && daysBetween('2026-12-26', '2026-12-27') === 1 && daysBetween('2026-10-31', '2026-11-02') === 2, 'a vial opened today is 0 days old, all day, and across a clock change');
{
  // Day 28, on the stack's own days.
  const today = localDateStr();
  const late = (p: Partial<Vial>, freq?: string, more: Vial[] = []) => {
    const x = v('a', { opened: today, ...p });
    const stack = freq ? [{ id: 1, name: 's', startDate: today, items: [{ compound: 'X', dose: '', freq }] }] : [];
    return outlivesMix(x, [...more, x], stack as never, [], today);
  };
  ok(late({ per: 25, everyDays: 7 }) && late({ per: 5, everyDays: 7 }) && !late({ per: 4, everyDays: 7 }), 'no stack: 4 weekly doses fit in 28 days, the 5th does not');
  ok(late({ per: 8, everyDays: 1 }, 'Weekly'), 'a weekly stack wins over the daily fallback: 8 doses run past day 28');
  ok(!late({ per: 40, everyDays: 1 }, '2x daily'), 'twice a day: 40 doses are done by day 20');
  ok(!late({ per: 20, everyDays: 1 }) && late({ per: 20, everyDays: 1 }, undefined, [v('old', { opened: '2020-01-01', per: 15, createdAt: 1 })]), 'doses still in an older open vial come first');
  ok(!late({ opened: null, per: 25, everyDays: 7 }), 'a sealed vial has no clock');
}
{
  // Two phones, one account. Each sync reads, joins, sends: exactly what VialCloudSync does.
  let cloud: Shelf = EMPTY_SHELF;
  let clock = 10_000;
  class Phone {
    s: Shelf = EMPTY_SHELF;
    skew: number;
    constructor(skew = 0) { this.skew = skew; }
    change(fn: (x: Vial[]) => Vial[]) {
      const r = stampVials(this.s.vials, fn(this.s.vials), ++clock + this.skew);
      const gone = { ...this.s.gone, ...r.left };
      for (const id of r.back) delete gone[id];
      this.s = { ...this.s, vials: r.vials, gone };
    }
    mix(fn: (x: Mix[]) => Mix[]) {
      const r = stampMixes(this.s.mixes, fn(this.s.mixes), ++clock + this.skew);
      const gone = { ...this.s.gone, ...r.left };
      for (const id of r.back) delete gone[id];
      this.s = { ...this.s, mixes: r.mixes, gone };
    }
    sync() { this.s = mergeShelf(this.s, cloud); cloud = reviveShelf(JSON.parse(JSON.stringify(trimShelf(this.s)))); }
  }
  const A = new Phone(); const B = new Phone();
  const draw = (k: string) => (x: Vial[]) => takeDose(x, 'X', '2026-12-26', k);
  A.change((x) => [...x, v('a')]); A.sync(); B.sync();
  B.change((x) => [...x, v('b', { compound: 'Y' })]); B.sync();
  A.change(draw('id:1')); A.sync();
  ok(ids(cloud) === 'a,b', 'a phone open since morning never erases a vial the other one added');
  B.change(draw('id:2')); B.sync(); A.sync();
  ok(A.s.vials[0].taken === 2 && [...(A.s.vials[0].drew ?? [])].sort().join() === 'id:1,id:2', 'a dose on each phone counts as two');
  A.change((x) => returnDoseByKey(x, 'id:2')); A.sync(); B.sync(); A.sync();
  ok(B.s.vials[0].taken === 1 && B.s.vials[0].drew?.join() === 'id:1', 'deleting that log gives its dose back, on both');
  B.change((x) => x.filter((y) => y.id !== 'b')); B.sync(); A.change(draw('id:3')); A.sync(); B.sync();
  ok(ids(A.s) === 'a' && ids(B.s) === 'a', 'a vial removed on one phone goes on both, and stays gone');
  {
    let c: Shelf = EMPTY_SHELF;
    const P = new Phone(); const Q = new Phone();
    const go = (x: Phone) => { x.s = mergeShelf(x.s, c); c = reviveShelf(JSON.parse(JSON.stringify(trimShelf(x.s)))); };
    P.change(() => [v('z', { per: 10, taken: 8 })]); P.change(draw('id:9')); go(P); go(Q);
    Q.change(draw('id:10')); P.change((x) => returnDoseByKey(x, 'id:9')); go(Q); go(P); go(Q);
    ok(P.s.vials[0].taken === 9 && !P.s.vials[0].emptied && !Q.s.vials[0].emptied, 'last dose on one phone, one given back on the other: still one left, not marked empty');
    P.change(() => [v('y', { per: 10, taken: 8 })]); go(P); go(Q);
    P.change(draw('id:11')); Q.change(draw('id:12')); go(P); go(Q); go(P);
    const [p, q2] = [P, Q].map((x) => x.s.vials.find((y) => y.id === 'y')!);
    ok(p.taken === 10 && !!p.emptied && p.emptied === q2.emptied, 'the last two doses on two phones: empty on both, same day');
  }
  const m = (p: Partial<Mix> = {}): Mix => ({ name: 'M', vialSize: '10', vialUnit: 'mg', bac: '2', dose: '250', doseUnit: 'mcg', ...p });
  A.mix((x) => [...x, m()]); B.mix((x) => [...x, m({ dose: '500' })]); A.sync(); B.sync(); A.sync();
  ok(A.s.mixes.length === 2 && B.s.mixes.length === 2, 'two mixes with one name and different doses are both kept');
  A.mix((x) => x.filter((y) => y.dose !== '250')); B.sync(); A.sync(); B.sync();
  ok(A.s.mixes.length === 1 && B.s.mixes.length === 1, 'a deleted mix stays deleted');
  A.mix((x) => [...x, m()]); A.sync(); B.sync();
  ok(B.s.mixes.length === 2, 'and Undo, or saving it again, brings it back');
  const before = shelfKey(cloud); A.sync(); B.sync(); A.sync();
  ok(shelfKey(cloud) === before && shelfKey(trimShelf(A.s)) === shelfKey(trimShelf(B.s)), 'once both agree, nothing more is sent');
  const C = new Phone(-9000); C.sync(); C.change((x) => x.filter((y) => y.id !== 'a')); C.sync(); A.sync();
  ok(ids(A.s) === '', 'a phone with a slow clock can still remove a vial');
}
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
