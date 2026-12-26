// node lib/stackRows.check.ts
import { stackRows } from './stackRows';
import type { Protocol } from './AppDataContext';

let failed = 0;
const is = (name: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) === JSON.stringify(want)) return;
  failed++;
  console.log(`FAIL ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
};
const meta = (name: string) => (name === 'In library' ? { id: '7', cat: 'peptide' } : { id: null, cat: null });
const rows = stackRows('u', [
  { id: 1, name: 'Mine', items: [{ compound: 'In library', dose: '1mg', freq: 'Daily' }, { compound: 'Made by me', dose: '2 caps', freq: 'Daily' }, { compound: '', dose: '', freq: '' }] },
] as unknown as Protocol[], meta);
is('one row per compound', rows.length, 3);
// The live table refuses a row without these, and one refused row stops the whole stack backing up (12-26).
for (const col of ['user_id', 'compound_id', 'compound_name']) is(`${col} is never empty-handed`, rows.filter((r) => typeof r[col] !== 'string').length, 0);
is('a library compound keeps its id', rows[0].compound_id, '7');
is('a custom compound keeps its name', rows[1].compound_name, 'Made by me');
console.log(failed ? `${failed} FAILED` : 'lib/stackRows.check.ts: all passed');
if (failed) process.exitCode = 1;
