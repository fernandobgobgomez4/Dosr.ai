-- Progress check-ins + body measurements, saved to the account (queue #52,
-- Fernando 11-08: "save to the account, not just the phone"). Until now the
-- weekly check-ins (weight, waist, feel) and the body measurements (neck,
-- hips) lived only on the phone, so a new phone or a reinstall lost them.
--
--   progress_checkins ← ONE row per user: the whole check-in list + measures
--
-- One row, not one row per check-in: the app keeps at most 260 check-ins and
-- always sends the whole list, so a jsonb column is simpler and can't drift.
-- The app (components/ProgressCloudSync.tsx) pulls this row at sign-in, merges
-- it with what's on the phone, then upserts the row after each change.
--
-- WHO CAN DO WHAT: a signed-in user can read, insert and update their own row
-- only. Rows go when the account goes (on delete cascade). Until this
-- migration runs, the app's reads and writes just fail quietly: nothing breaks
-- and the data stays on the phone as before.
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

create table if not exists public.progress_checkins (
  user_id        uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  checkins       jsonb not null default '[]'::jsonb,
  body_measures  jsonb not null default '{}'::jsonb,
  updated_at     timestamptz not null default now(),
  constraint progress_checkins_is_list check (jsonb_typeof(checkins) = 'array'),
  constraint progress_checkins_measures_obj check (jsonb_typeof(body_measures) = 'object'),
  constraint progress_checkins_small check (pg_column_size(checkins) + pg_column_size(body_measures) <= 262144)
);

alter table public.progress_checkins enable row level security;

drop policy if exists "own progress_checkins select" on public.progress_checkins;
create policy "own progress_checkins select" on public.progress_checkins
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "own progress_checkins insert" on public.progress_checkins;
create policy "own progress_checkins insert" on public.progress_checkins
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "own progress_checkins update" on public.progress_checkins;
create policy "own progress_checkins update" on public.progress_checkins
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
