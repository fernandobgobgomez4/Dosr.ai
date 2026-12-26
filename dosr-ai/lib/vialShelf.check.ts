// Checks for lib/vialShelf.ts. Run: npx sucrase-node lib/vialShelf.check.ts. Not shipped.
import { EMPTY_SHELF, mergeShelf, reviveShelf, shelfKey, stampVials, trimShelf, type Shelf } from './vialShelf';
import { daysBetween, outlivesMix, type Vial } from './vials';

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
  ok(r.vials[0] === a && r.vials[1].mod === 9000 && !r.left.length, 'only the vial that changed is stamped');
  ok(stampVials([a, b], [b]).left.join() === 'a', 'a removed vial is named');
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
ok(outlivesMix(v('a', { opened: '2026-12-26', per: 25, everyDays: 7 }), '2026-12-26'), '25 weekly doses go past day 28');
ok(!outlivesMix(v('a', { opened: '2026-12-26', per: 4, everyDays: 7 }), '2026-12-26') && outlivesMix(v('a', { opened: '2026-12-26', per: 5, everyDays: 7 }), '2026-12-26'), '4 weekly doses fit in 28 days, the 5th does not');
ok(!outlivesMix(v('a', { opened: null, per: 25, everyDays: 7 }), '2026-12-26'), 'a sealed vial has no clock');
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
