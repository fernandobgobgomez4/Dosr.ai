-- Phase 3a — Stacks / Protocols sync.
-- The app's `stacks` table is row-per-compound, but a local Protocol is a
-- *named group* of compounds with a few protocol-level fields. These columns
-- let one Protocol round-trip losslessly into N stack rows and back:
--
--   stack_local_id  — the local Protocol.id (groups rows back into one stack;
--                     bigint because the app uses Date.now() ids)
--   stack_name      — the Protocol name (the existing table had no name column,
--                     so multiple stacks would otherwise collapse into one list)
--   weeks           — Protocol.weeks        (cycle length)
--   cycle_on        — Protocol.cycleOnWeeks
--   cycle_off       — Protocol.cycleOffWeeks
--   item_order      — preserves compound order within a stack
--   dose_raw        — the exact dose string the user typed (e.g. "250mcg").
--                     dose_amount/dose_unit stay as the parsed, queryable
--                     convenience; dose_raw is the source of truth on read so
--                     non-numeric or unusual doses never get mangled.
--
-- Run this in the Supabase SQL editor. Everything here is idempotent and safe
-- to re-run.

alter table public.stacks
  add column if not exists stack_local_id bigint,
  add column if not exists stack_name     text,
  add column if not exists weeks          integer,
  add column if not exists cycle_on       integer,
  add column if not exists cycle_off      integer,
  add column if not exists item_order     integer,
  add column if not exists dose_raw       text;

-- The sync inserts rows without supplying `id`, so Postgres must generate one.
alter table public.stacks
  alter column id set default gen_random_uuid();

-- Row-level security: a signed-in user may only touch their own rows. Enabling
-- RLS is a no-op if it's already on; the policies are created only if absent so
-- this never clobbers policies you may already have.
alter table public.stacks enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'stacks' and policyname = 'stacks_select_own') then
    create policy stacks_select_own on public.stacks
      for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'stacks' and policyname = 'stacks_insert_own') then
    create policy stacks_insert_own on public.stacks
      for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'stacks' and policyname = 'stacks_update_own') then
    create policy stacks_update_own on public.stacks
      for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'stacks' and policyname = 'stacks_delete_own') then
    create policy stacks_delete_own on public.stacks
      for delete using (auth.uid() = user_id);
  end if;
end $$;

create index if not exists stacks_user_id_idx on public.stacks (user_id);
