-- 0035: Learn progress, saved to the account (Learn families, his picks 12-05, lab
-- LYKKjTaKaaqDZcWgHntrL6). Until now which lessons a user had finished lived only on
-- the phone, so a new phone or a reinstall started Learn from zero. It also has to
-- reach the cloud before a finished lesson can count toward the habit flame (F1).
--
--   learn_progress <- ONE row per user: { read, did, known, termsOff } as jsonb
--
-- One row, not one row per lesson: it's a few dozen small entries, the app sends
-- the whole object, and the pull merges by union (a lesson read on either phone
-- stays read), so it can't drift. The app (components/LearnCloudSync.tsx) pulls this
-- row at sign-in, merges it with the phone, then upserts after each change.
--
-- WHO CAN DO WHAT: a signed-in user can read, insert and update their own row
-- only. Rows go when the account goes (on delete cascade). Until this migration
-- runs, the app's reads fail quietly: nothing breaks and progress stays on the phone.
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

create table if not exists public.learn_progress (
  user_id     uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  progress    jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now(),
  constraint learn_progress_obj check (jsonb_typeof(progress) = 'object'),
  constraint learn_progress_small check (pg_column_size(progress) <= 131072)
);

alter table public.learn_progress enable row level security;

drop policy if exists "own learn_progress select" on public.learn_progress;
create policy "own learn_progress select" on public.learn_progress
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "own learn_progress insert" on public.learn_progress;
create policy "own learn_progress insert" on public.learn_progress
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "own learn_progress update" on public.learn_progress;
create policy "own learn_progress update" on public.learn_progress
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
