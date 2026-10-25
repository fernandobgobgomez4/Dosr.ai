// Turns content/learn/lessons/*.json into SQL for the Supabase SQL editor
// (supabase/migrations/0028_lessons.sql). Upserts every lesson, so re-running
// after an edit updates the row in place.
//
//   node scripts/lessons-sql.mjs > lessons.sql            every lesson
//   node scripts/lessons-sql.mjs deload-weeks > one.sql   just the ones named
//
// Prints SQL only; it never connects to anything, so no keys are involved.
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'content', 'learn', 'lessons');
const only = new Set(process.argv.slice(2));

const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
const rows = [];
for (const f of files) {
  const lesson = JSON.parse(readFileSync(join(dir, f), 'utf8'));
  if (only.size && !only.has(lesson.id)) continue;
  if (`${lesson.id}.json` !== f) {
    console.error(`${f}: id "${lesson.id}" doesn't match the file name`);
    process.exit(1);
  }
  // Dollar-quoting with a tag the JSON can't contain, so no escaping is needed.
  const json = JSON.stringify(lesson);
  if (json.includes('$lesson$')) {
    console.error(`${f}: contains the quote tag $lesson$`);
    process.exit(1);
  }
  rows.push(`  ('${lesson.id}', $lesson$${json}$lesson$::jsonb)`);
}

if (!rows.length) {
  console.error('No lessons matched.');
  process.exit(1);
}

console.log(`-- ${rows.length} lesson(s) from content/learn/lessons, generated ${new Date().toISOString()}`);
console.log('insert into public.lessons (id, body) values');
console.log(rows.join(',\n'));
console.log('on conflict (id) do update set body = excluded.body, updated_at = now();');
