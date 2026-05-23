-- Phase 3d — Symptoms sync (two coupled collections).
--   symptom_entries  ← local `symptomEntries` (logged symptom events)
--   custom_symptoms  ← local `customSymptoms`  (user-defined symptom types)
--
-- Both use a TEXT local_id: the app generates *string* ids for symptoms (unlike
-- the numeric-id domains like doses/stacks). The merge-on-pull keys off local_id
-- so a symptom logged offline isn't lost when the cloud is read. `custom` is
-- always true on read for custom_symptoms (a constant, not stored).
--
-- linked_dose_id is the local Dose.id (numeric) a symptom is tied to, or null.
-- related is the custom symptom's array of associated compound names (jsonb).
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

create table if not exists public.symptom_entries (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  local_id       text,
  symptom_id     text,
  entry_date     text,
  entry_time     text,
  severity       integer,
  notes          text,
  linked_dose_id bigint,
  created_at     timestamptz not null default now()
);

create table if not exists public.custom_symptoms (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  local_id   text,
  name       text,
  system     text,
  ic         text,
  related    jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.symptom_entries enable row level security;
alter table public.custom_symptoms enable row level security;

do $$
begin
  -- symptom_entries policies
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='symptom_entries' and policyname='symptom_entries_select_own') then
    create policy symptom_entries_select_own on public.symptom_entries for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='symptom_entries' and policyname='symptom_entries_insert_own') then
    create policy symptom_entries_insert_own on public.symptom_entries for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='symptom_entries' and policyname='symptom_entries_update_own') then
    create policy symptom_entries_update_own on public.symptom_entries for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='symptom_entries' and policyname='symptom_entries_delete_own') then
    create policy symptom_entries_delete_own on public.symptom_entries for delete using (auth.uid() = user_id);
  end if;
  -- custom_symptoms policies
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='custom_symptoms' and policyname='custom_symptoms_select_own') then
    create policy custom_symptoms_select_own on public.custom_symptoms for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='custom_symptoms' and policyname='custom_symptoms_insert_own') then
    create policy custom_symptoms_insert_own on public.custom_symptoms for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='custom_symptoms' and policyname='custom_symptoms_update_own') then
    create policy custom_symptoms_update_own on public.custom_symptoms for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='custom_symptoms' and policyname='custom_symptoms_delete_own') then
    create policy custom_symptoms_delete_own on public.custom_symptoms for delete using (auth.uid() = user_id);
  end if;
end $$;

create index if not exists symptom_entries_user_id_idx on public.symptom_entries (user_id);
create index if not exists custom_symptoms_user_id_idx on public.custom_symptoms (user_id);
