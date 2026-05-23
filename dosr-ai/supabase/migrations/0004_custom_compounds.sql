-- Phase 3c — Custom compounds sync.
-- The user's off-catalogue compounds (the local `customCompounds` array), added
-- via the Library "Add Compound" sheet and selectable in the dose log + stacks.
-- They get their own table, mirroring the local CustomCompound shape:
--   { id, name, cat, cls, hl, risk, unit, route, desc, custom:true }.
--
-- `custom` is always true on read (not stored). `local_id` is the local id
-- (1000 + Date.now()); the merge-on-pull keys off it so a compound added
-- offline isn't lost when the cloud is read. half_life (hl) is kept as a real
-- column because the dose / PK math uses it.
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

create table if not exists public.custom_compounds (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  local_id       bigint,
  name           text,
  category       text,
  compound_class text,
  half_life      text,
  risk           text,
  unit           text,
  route          text,
  description    text,
  created_at     timestamptz not null default now()
);

alter table public.custom_compounds enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'custom_compounds' and policyname = 'custom_compounds_select_own') then
    create policy custom_compounds_select_own on public.custom_compounds
      for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'custom_compounds' and policyname = 'custom_compounds_insert_own') then
    create policy custom_compounds_insert_own on public.custom_compounds
      for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'custom_compounds' and policyname = 'custom_compounds_update_own') then
    create policy custom_compounds_update_own on public.custom_compounds
      for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'custom_compounds' and policyname = 'custom_compounds_delete_own') then
    create policy custom_compounds_delete_own on public.custom_compounds
      for delete using (auth.uid() = user_id);
  end if;
end $$;

create index if not exists custom_compounds_user_id_idx on public.custom_compounds (user_id);
