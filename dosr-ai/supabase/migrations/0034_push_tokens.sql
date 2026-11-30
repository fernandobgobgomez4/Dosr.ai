-- 0034: Push tokens (11-30). Groundwork for a hand-sent "DOSR-AI has a new build" reminder.
--
-- One row per phone: the Expo push token is the phone's address, so it is the primary key.
-- The app (lib/pushToken.ts) writes its row only when the person is signed in AND has already
-- granted notification permission (it never asks), at most once a day on foreground, which also
-- stamps last_active_at so a sender can pick people who haven't opened the app in a while.
-- The sender is the send-update-nudge Edge Function (service role, never the app).
--
-- How the app writes: through register_push_token() below, not a direct upsert. A phone can sign
-- out of one account and into another; the token then has to move to the new account, and plain
-- RLS can't let user B update a row user A owns. The function only ever writes auth.uid() as the
-- owner and only touches the one token the phone handed it.
--
-- RLS: a signed-in user can insert, update, delete and read their OWN rows only. Nobody can read
-- anyone else's. Deleting an account deletes its rows (on delete cascade).
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

create table if not exists public.push_tokens (
  token          text primary key,
  user_id        uuid not null references auth.users (id) on delete cascade,
  platform       text not null,
  app_version    text,
  last_active_at timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint push_tokens_platform check (platform in ('ios', 'android')),
  constraint push_tokens_token_shape check (char_length(token) between 10 and 200),
  constraint push_tokens_version_shape check (app_version is null or char_length(app_version) <= 32)
);
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);
create index if not exists push_tokens_active_idx on public.push_tokens (last_active_at);

alter table public.push_tokens enable row level security;

drop policy if exists push_tokens_select_own on public.push_tokens;
create policy push_tokens_select_own
  on public.push_tokens for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists push_tokens_insert_own on public.push_tokens;
create policy push_tokens_insert_own
  on public.push_tokens for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists push_tokens_update_own on public.push_tokens;
create policy push_tokens_update_own
  on public.push_tokens for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists push_tokens_delete_own on public.push_tokens;
create policy push_tokens_delete_own
  on public.push_tokens for delete
  to authenticated
  using (auth.uid() = user_id);

-- ── register_push_token ─────────────────────────────────────────────────────
-- Upserts this phone's row for the CALLER (auth.uid(), never a client-supplied id) and stamps
-- last_active_at. Moves the token to the caller if another account owned it on this phone before.
create or replace function public.register_push_token(p_token text, p_platform text, p_app_version text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_token is null or p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,160}\]$' then
    raise exception 'bad token' using errcode = '22023';
  end if;
  if p_platform not in ('ios', 'android') then
    raise exception 'bad platform' using errcode = '22023';
  end if;
  insert into public.push_tokens (token, user_id, platform, app_version, last_active_at, updated_at)
  values (p_token, uid, p_platform, left(p_app_version, 32), now(), now())
  on conflict (token) do update
    set user_id        = excluded.user_id,
        platform       = excluded.platform,
        app_version    = excluded.app_version,
        last_active_at = excluded.last_active_at,
        updated_at     = excluded.updated_at;
end;
$$;

revoke all on function public.register_push_token(text, text, text) from public, anon;
grant execute on function public.register_push_token(text, text, text) to authenticated;
