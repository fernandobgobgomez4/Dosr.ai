-- Phase 3h — Injection-sites sync (Sites screen).
--   site_logs         ← local `siteLogs`        (one row per logged injection)
--   site_rest_periods ← local `siteRestPeriods` (per-site config map)
--
-- site_logs uses a text local_id (the app's string ids). site_rest_periods is
-- a small Record<siteId, number>, so it's stored as ONE jsonb row per user
-- (primary key = user_id) and upserted whole — no need for a row per site.
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

create table if not exists public.site_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  local_id   text,
  site_id    text,
  compound   text,
  dose       text,
  log_date   text,
  route      text,
  created_at timestamptz not null default now()
);

create table if not exists public.site_rest_periods (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  periods    jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.site_logs enable row level security;
alter table public.site_rest_periods enable row level security;

do $$
begin
  -- site_logs
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='site_logs' and policyname='site_logs_select_own') then
    create policy site_logs_select_own on public.site_logs for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='site_logs' and policyname='site_logs_insert_own') then
    create policy site_logs_insert_own on public.site_logs for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='site_logs' and policyname='site_logs_update_own') then
    create policy site_logs_update_own on public.site_logs for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='site_logs' and policyname='site_logs_delete_own') then
    create policy site_logs_delete_own on public.site_logs for delete using (auth.uid() = user_id);
  end if;
  -- site_rest_periods
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='site_rest_periods' and policyname='site_rest_periods_select_own') then
    create policy site_rest_periods_select_own on public.site_rest_periods for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='site_rest_periods' and policyname='site_rest_periods_insert_own') then
    create policy site_rest_periods_insert_own on public.site_rest_periods for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='site_rest_periods' and policyname='site_rest_periods_update_own') then
    create policy site_rest_periods_update_own on public.site_rest_periods for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
end $$;

create index if not exists site_logs_user_id_idx on public.site_logs (user_id);
