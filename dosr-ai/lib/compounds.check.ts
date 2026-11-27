// Sanity checks for the Library search (C7 #5). Run: npx sucrase-node lib/compounds.check.ts
// Not shipped (no screen imports it).
import { LIBRARY, compoundMatchesQuery, compoundSearchKeys } from './compounds';

let fails = 0;
const ok = (cond: boolean, msg: string) => { if (!cond) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const index = LIBRARY.map((p) => ({ p, keys: compoundSearchKeys(p) }));
const search = (q: string) => index.filter(({ keys }) => compoundMatchesQuery(keys, q)).map(({ p }) => p.name);

const cases: [string, string][] = [
  ['bpc 157', 'BPC-157'],
  ['pt141', 'PT-141'],
  ['ghkcu', 'GHK-Cu'],
  ['mk 677', 'MK-677 (Ibutamoren)'],
  ['aod9604', 'AOD-9604'],
  ['cjc 1295', 'CJC-1295 no DAC'],
  ['ss31', 'SS-31'],
  ['ll37', 'LL-37'],
  ['tren ', 'Trenbolone Acetate'],
  ['  BPC-157  ', 'BPC-157'],
  ['Aromasin', 'Exemestane'],
];
for (const [q, want] of cases) {
  const got = search(q);
  ok(got.includes(want), `"${q}" -> ${got.length} result(s), includes ${want}${got.length <= 4 ? ` [${got.join(', ')}]` : ''}`);
}
ok(search('').length === LIBRARY.length && search('   ').length === LIBRARY.length, 'empty / spaces-only query shows everything');
ok(search('zzzz').length === 0, 'nonsense query shows nothing');

if (fails) { console.log(`\n${fails} failed`); process.exit(1); }
console.log('\nall passed');
