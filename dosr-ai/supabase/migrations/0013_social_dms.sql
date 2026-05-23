-- Phase 3l — Social friends + DM threads (last "go further" data item).
--   social_friends ← local `socialFriends` (a Set<string> of friend ids,
--                    stored as ONE jsonb array row per user, upserted)
--   dm_messages    ← local `socialThreads` (Record<threadId, ChatMessage[]>),
--                    one row per message tagged with thread_id; regrouped on
--                    pull, replace-all on push.
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

create table if not exists public.social_friends (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  friends    jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.dm_messages (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  local_id   text,
  thread_id  text,
  ts         bigint,
  from_self  boolean,
  body       text,
  image      text,
  reactions  jsonb not null default '[]'::jsonb,
  reply_to   jsonb,
  created_at timestamptz not null default now()
);

alter table public.social_friends enable row level security;
alter table public.dm_messages enable row level security;

do $$
begin
  -- social_friends (upsert: needs select/insert/update)
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='social_friends' and policyname='social_friends_select_own') then
    create policy social_friends_select_own on public.social_friends for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='social_friends' and policyname='social_friends_insert_own') then
    create policy social_friends_insert_own on public.social_friends for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='social_friends' and policyname='social_friends_update_own') then
    create policy social_friends_update_own on public.social_friends for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  -- dm_messages (replace-all: needs select/insert/update/delete)
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='dm_messages' and policyname='dm_messages_select_own') then
    create policy dm_messages_select_own on public.dm_messages for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='dm_messages' and policyname='dm_messages_insert_own') then
    create policy dm_messages_insert_own on public.dm_messages for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='dm_messages' and policyname='dm_messages_update_own') then
    create policy dm_messages_update_own on public.dm_messages for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='dm_messages' and policyname='dm_messages_delete_own') then
    create policy dm_messages_delete_own on public.dm_messages for delete using (auth.uid() = user_id);
  end if;
end $$;

create index if not exists dm_messages_user_id_idx on public.dm_messages (user_id);
create index if not exists dm_messages_thread_idx on public.dm_messages (user_id, thread_id);
