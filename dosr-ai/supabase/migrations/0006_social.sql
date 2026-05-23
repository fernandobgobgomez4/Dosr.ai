-- Phase 3e — Social sync (two coupled collections).
--   social_posts ← local `posts` array (SocialPost)
--   post_comments ← local `postComments` Record<postId, PostComment[]>
--
-- Both use TEXT local ids (the app generates string ids). The merge-on-pull
-- keys off local_id so a post/comment created offline isn't lost on read.
--
-- post_comments stores one row per comment; `post_local_id` is the SocialPost
-- id it belongs to (so pull can regroup rows back into the Record), and a
-- comment's `replies` (CommentReply[]) ride along as jsonb — they're always
-- loaded with their comment, so nesting them avoids a third table.
--
-- Single-author for now (authorId === "self"); author_id is stored so a future
-- multi-user feed can attribute posts without a migration.
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

create table if not exists public.social_posts (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  local_id       text,
  author_id      text,
  body           text,
  image          text,
  attached       text,
  likes          integer not null default 0,
  comments_count integer not null default 0,
  time           text,
  ts             bigint,
  created_at     timestamptz not null default now()
);

create table if not exists public.post_comments (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  local_id       text,
  post_local_id  text,
  body           text,
  time           text,
  ts             bigint,
  likes          integer not null default 0,
  liked          boolean not null default false,
  replies        jsonb not null default '[]'::jsonb,
  created_at     timestamptz not null default now()
);

alter table public.social_posts enable row level security;
alter table public.post_comments enable row level security;

do $$
begin
  -- social_posts policies
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='social_posts' and policyname='social_posts_select_own') then
    create policy social_posts_select_own on public.social_posts for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='social_posts' and policyname='social_posts_insert_own') then
    create policy social_posts_insert_own on public.social_posts for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='social_posts' and policyname='social_posts_update_own') then
    create policy social_posts_update_own on public.social_posts for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='social_posts' and policyname='social_posts_delete_own') then
    create policy social_posts_delete_own on public.social_posts for delete using (auth.uid() = user_id);
  end if;
  -- post_comments policies
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='post_comments' and policyname='post_comments_select_own') then
    create policy post_comments_select_own on public.post_comments for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='post_comments' and policyname='post_comments_insert_own') then
    create policy post_comments_insert_own on public.post_comments for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='post_comments' and policyname='post_comments_update_own') then
    create policy post_comments_update_own on public.post_comments for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='post_comments' and policyname='post_comments_delete_own') then
    create policy post_comments_delete_own on public.post_comments for delete using (auth.uid() = user_id);
  end if;
end $$;

create index if not exists social_posts_user_id_idx on public.social_posts (user_id);
create index if not exists post_comments_user_id_idx on public.post_comments (user_id);
create index if not exists post_comments_post_idx on public.post_comments (user_id, post_local_id);
