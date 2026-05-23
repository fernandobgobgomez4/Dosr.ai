-- Phase 3k — App-settings sync.
--   user_settings ← unitSystem + mascotChatter (AppDataContext) + homeSections
--                   (AppDataContext) + accent/theme (ThemeContext).
--
-- A small per-user config bundle, stored as ONE row (PK = user_id) and
-- upserted whole. home_sections is jsonb (the reorderable Home layout).
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

create table if not exists public.user_settings (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  unit_system   text,
  mascot_chatter boolean,
  theme         text,
  accent        text,
  home_sections jsonb,
  updated_at    timestamptz not null default now()
);

alter table public.user_settings enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='user_settings' and policyname='user_settings_select_own') then
    create policy user_settings_select_own on public.user_settings for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='user_settings' and policyname='user_settings_insert_own') then
    create policy user_settings_insert_own on public.user_settings for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='user_settings' and policyname='user_settings_update_own') then
    create policy user_settings_update_own on public.user_settings for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
end $$;
