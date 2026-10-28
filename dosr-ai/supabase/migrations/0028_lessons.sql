-- Learn lessons — content-as-data for the Learn tab (decision 07, lab v3 §05).
--   lessons ← one row per lesson; `body` is the same JSON as the lesson's file
--             in content/learn/lessons/*.json
--
-- WHY THIS EXISTS: the lesson player ships in the app, but lessons don't have
-- to. A row published here reaches every install on its next launch, with no
-- build and no OTA. The app bundles its own copy of every lesson it shipped
-- with, so an empty or missing table changes nothing; a row only adds a
-- lesson or replaces the bundled one with the same id.
--
-- HOW TO USE: write or edit the lesson as a JSON file in the repo (that keeps
-- history, and Alex can review it as a PR), then
--   node scripts/lessons-sql.mjs > lessons.sql
-- and paste lessons.sql into the SQL editor. `published = false` hides a row
-- without deleting it.
--
-- The client validates every row against the lesson schema and drops anything
-- malformed (lib/learn/content.ts isLesson), and lesson actions may only open
-- in-app routes.
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

create table if not exists public.lessons (
  id          text primary key,
  body        jsonb not null,
  published   boolean not null default true,
  updated_at  timestamptz not null default now(),
  constraint lessons_body_id check (body->>'id' = id)
);

alter table public.lessons enable row level security;

-- Read-only to every client: lessons are public education, nothing personal.
-- No write policy — rows are changed from the SQL editor only.
drop policy if exists "lessons readable by all" on public.lessons;
create policy "lessons readable by all"
  on public.lessons for select
  to anon, authenticated
  using (published);
