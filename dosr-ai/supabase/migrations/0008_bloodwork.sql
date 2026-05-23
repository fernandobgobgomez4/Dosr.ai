-- Phase 3g — Bloodwork sync (Labs screen).
--   bloodwork_draws ← local `bloodworkDraws` (BloodworkDraw[])
--
-- Each draw is one blood test event: a date, a label, and a `values` map of
-- marker id → numeric result (stored as jsonb). `local_id` is the local id
-- (Date.now()); merge-on-pull keys off it so a draw added offline isn't lost.
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

create table if not exists public.bloodwork_draws (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  local_id   bigint,
  draw_date  text,
  label      text,
  values     jsonb not null default '{}'::jsonb,
  source     text,
  created_at timestamptz not null default now()
);

alter table public.bloodwork_draws enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='bloodwork_draws' and policyname='bloodwork_draws_select_own') then
    create policy bloodwork_draws_select_own on public.bloodwork_draws for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='bloodwork_draws' and policyname='bloodwork_draws_insert_own') then
    create policy bloodwork_draws_insert_own on public.bloodwork_draws for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='bloodwork_draws' and policyname='bloodwork_draws_update_own') then
    create policy bloodwork_draws_update_own on public.bloodwork_draws for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='bloodwork_draws' and policyname='bloodwork_draws_delete_own') then
    create policy bloodwork_draws_delete_own on public.bloodwork_draws for delete using (auth.uid() = user_id);
  end if;
end $$;

create index if not exists bloodwork_draws_user_id_idx on public.bloodwork_draws (user_id);
