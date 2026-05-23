-- Phase 3j — Demographics sync (body stats shared across screens).
--   demographics ← local `demographics` ({ age, gender, heightCm, weightKg,
--                  activity?, goal? }), stored as ONE jsonb doc per user.
--
-- Deliberately a separate table from `profiles` so it can't disturb the
-- auth/profile flow. Single row per user (PK = user_id), upserted whole.
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

create table if not exists public.demographics (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb,
  updated_at timestamptz not null default now()
);

alter table public.demographics enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='demographics' and policyname='demographics_select_own') then
    create policy demographics_select_own on public.demographics for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='demographics' and policyname='demographics_insert_own') then
    create policy demographics_insert_own on public.demographics for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='demographics' and policyname='demographics_update_own') then
    create policy demographics_update_own on public.demographics for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
end $$;
