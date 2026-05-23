-- Phase 3i — Nutrition sync (Food screen). The last local domain.
--   nutrition_logs        ← local `nutritionLogs`        (row per food-log entry)
--   nutrition_custom_foods← local `nutritionCustomFoods` (row per custom food)
--   nutrition_prefs       ← local `nutritionGoals` + `water` + `foodFavorites`
--                           (small config/state → ONE jsonb doc per user)
--
-- Logs + custom foods use a text local_id (string ids). nutrition_prefs is a
-- single row per user (PK = user_id), upserted whole.
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

create table if not exists public.nutrition_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  local_id   text,
  log_date   text,
  meal       text,
  food_id    text,
  servings   numeric,
  created_at timestamptz not null default now()
);

create table if not exists public.nutrition_custom_foods (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  local_id   text,
  name       text,
  brand      text,
  serv       text,
  cal        numeric,
  p          numeric,
  c          numeric,
  f          numeric,
  fib        numeric,
  cat        text,
  photo      text,
  created_at timestamptz not null default now()
);

create table if not exists public.nutrition_prefs (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  goals      jsonb,
  water      integer,
  favorites  jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.nutrition_logs enable row level security;
alter table public.nutrition_custom_foods enable row level security;
alter table public.nutrition_prefs enable row level security;

do $$
begin
  -- nutrition_logs
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='nutrition_logs' and policyname='nutrition_logs_select_own') then
    create policy nutrition_logs_select_own on public.nutrition_logs for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='nutrition_logs' and policyname='nutrition_logs_insert_own') then
    create policy nutrition_logs_insert_own on public.nutrition_logs for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='nutrition_logs' and policyname='nutrition_logs_update_own') then
    create policy nutrition_logs_update_own on public.nutrition_logs for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='nutrition_logs' and policyname='nutrition_logs_delete_own') then
    create policy nutrition_logs_delete_own on public.nutrition_logs for delete using (auth.uid() = user_id);
  end if;
  -- nutrition_custom_foods
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='nutrition_custom_foods' and policyname='nutrition_custom_foods_select_own') then
    create policy nutrition_custom_foods_select_own on public.nutrition_custom_foods for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='nutrition_custom_foods' and policyname='nutrition_custom_foods_insert_own') then
    create policy nutrition_custom_foods_insert_own on public.nutrition_custom_foods for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='nutrition_custom_foods' and policyname='nutrition_custom_foods_update_own') then
    create policy nutrition_custom_foods_update_own on public.nutrition_custom_foods for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='nutrition_custom_foods' and policyname='nutrition_custom_foods_delete_own') then
    create policy nutrition_custom_foods_delete_own on public.nutrition_custom_foods for delete using (auth.uid() = user_id);
  end if;
  -- nutrition_prefs
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='nutrition_prefs' and policyname='nutrition_prefs_select_own') then
    create policy nutrition_prefs_select_own on public.nutrition_prefs for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='nutrition_prefs' and policyname='nutrition_prefs_insert_own') then
    create policy nutrition_prefs_insert_own on public.nutrition_prefs for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='nutrition_prefs' and policyname='nutrition_prefs_update_own') then
    create policy nutrition_prefs_update_own on public.nutrition_prefs for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
end $$;

create index if not exists nutrition_logs_user_id_idx on public.nutrition_logs (user_id);
create index if not exists nutrition_custom_foods_user_id_idx on public.nutrition_custom_foods (user_id);
