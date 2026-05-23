-- Phase 3f — Progress sync (Progress screen, structured data).
--   weight_entries   ← local `weights_v2`      (body-weight log; keyed by date)
--   lift_sessions    ← local `liftSessions_v2` (strength sessions; sets jsonb)
--   custom_exercises ← local `customExercises` (user-defined exercises)
--
-- Progress PHOTOS (the local `progressPhotos`) are intentionally NOT synced
-- here — they're base64 dataURLs that belong in Supabase Storage, not a row.
--
-- weight_entries has no local id (one entry per date); the others key on a
-- text local_id. The sync is replace-all, so no unique constraints are needed.
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

create table if not exists public.weight_entries (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  entry_date text,
  weight_kg  numeric,
  created_at timestamptz not null default now()
);

create table if not exists public.lift_sessions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  local_id     text,
  session_date text,
  exercise_id  text,
  sets         jsonb not null default '[]'::jsonb,
  notes        text,
  created_at   timestamptz not null default now()
);

create table if not exists public.custom_exercises (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  local_id   text,
  label      text,
  category   text,
  muscle     text,
  equip      text,
  created_at timestamptz not null default now()
);

alter table public.weight_entries enable row level security;
alter table public.lift_sessions enable row level security;
alter table public.custom_exercises enable row level security;

do $$
begin
  -- weight_entries
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='weight_entries' and policyname='weight_entries_select_own') then
    create policy weight_entries_select_own on public.weight_entries for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='weight_entries' and policyname='weight_entries_insert_own') then
    create policy weight_entries_insert_own on public.weight_entries for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='weight_entries' and policyname='weight_entries_update_own') then
    create policy weight_entries_update_own on public.weight_entries for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='weight_entries' and policyname='weight_entries_delete_own') then
    create policy weight_entries_delete_own on public.weight_entries for delete using (auth.uid() = user_id);
  end if;
  -- lift_sessions
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='lift_sessions' and policyname='lift_sessions_select_own') then
    create policy lift_sessions_select_own on public.lift_sessions for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='lift_sessions' and policyname='lift_sessions_insert_own') then
    create policy lift_sessions_insert_own on public.lift_sessions for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='lift_sessions' and policyname='lift_sessions_update_own') then
    create policy lift_sessions_update_own on public.lift_sessions for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='lift_sessions' and policyname='lift_sessions_delete_own') then
    create policy lift_sessions_delete_own on public.lift_sessions for delete using (auth.uid() = user_id);
  end if;
  -- custom_exercises
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='custom_exercises' and policyname='custom_exercises_select_own') then
    create policy custom_exercises_select_own on public.custom_exercises for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='custom_exercises' and policyname='custom_exercises_insert_own') then
    create policy custom_exercises_insert_own on public.custom_exercises for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='custom_exercises' and policyname='custom_exercises_update_own') then
    create policy custom_exercises_update_own on public.custom_exercises for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='custom_exercises' and policyname='custom_exercises_delete_own') then
    create policy custom_exercises_delete_own on public.custom_exercises for delete using (auth.uid() = user_id);
  end if;
end $$;

create index if not exists weight_entries_user_id_idx on public.weight_entries (user_id);
create index if not exists lift_sessions_user_id_idx on public.lift_sessions (user_id);
create index if not exists custom_exercises_user_id_idx on public.custom_exercises (user_id);
