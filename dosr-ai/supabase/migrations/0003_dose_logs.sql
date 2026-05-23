-- Phase 3b — Dose log sync.
-- The daily dose log (the local `doses` array) doesn't fit the `stacks` table:
-- a logged dose is a point-in-time event with a date, exact time and route, and
-- has no frequency / active flag. It gets its own table.
--
-- Columns mirror the local Dose shape ({ id, peptide, amount, unit, dose, date,
-- time, route, notes }). date/time are stored as text to preserve exactly what
-- the app wrote — no timezone/format drift on round-trip.
--
--   local_id  — the local Dose.id (Date.now()); the merge-on-pull keys off this
--               so a dose logged offline isn't lost when the cloud is read.
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

create table if not exists public.dose_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  local_id   bigint,
  peptide    text,
  amount     text,
  unit       text,
  dose       text,
  log_date   text,
  log_time   text,
  route      text,
  notes      text,
  created_at timestamptz not null default now()
);

alter table public.dose_logs enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'dose_logs' and policyname = 'dose_logs_select_own') then
    create policy dose_logs_select_own on public.dose_logs
      for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'dose_logs' and policyname = 'dose_logs_insert_own') then
    create policy dose_logs_insert_own on public.dose_logs
      for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'dose_logs' and policyname = 'dose_logs_update_own') then
    create policy dose_logs_update_own on public.dose_logs
      for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'dose_logs' and policyname = 'dose_logs_delete_own') then
    create policy dose_logs_delete_own on public.dose_logs
      for delete using (auth.uid() = user_id);
  end if;
end $$;

create index if not exists dose_logs_user_id_idx on public.dose_logs (user_id);
