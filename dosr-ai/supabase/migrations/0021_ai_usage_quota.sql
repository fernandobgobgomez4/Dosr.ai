-- Edge Function hardening, step 1 — per-user server-side AI quota.
--   ai_usage        ← one row per (user, UTC day, feature), holding a call count
--   bump_ai_usage() ← atomic check-and-increment the Edge Functions call
--
-- WHY THIS EXISTS: the free-tier cap (2 coach messages/day) currently lives only
-- in the client (app/more/assistant.tsx), where it is device-local and resets on
-- reinstall; scan-bloodwork has no cap at all. Both AI Edge Functions call
-- bump_ai_usage() in step 2 so the limit is enforced where the user can't reach
-- it. This is a cost bound on the Anthropic key, not a UX nicety.
--
-- Daily reset is automatic: the row is keyed on current_date, so the first call
-- after UTC midnight lands on a fresh key with count 1. Nothing to clean up, no
-- cron. (Postgres/Supabase run UTC by default — the reset is UTC midnight, not
-- the user's local midnight. The client's own cap uses LOCAL date, so the two
-- can disagree by a few hours near midnight. That's acceptable: the server cap
-- is the hard ceiling, the client cap is the friendly one.)
--
-- Deliberately NOT included: burst / per-minute limiting. The daily cap is the
-- cost bound for launch.
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

-- ── Table ────────────────────────────────────────────────────────────────────
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null default current_date,
  kind    text not null,                     -- 'coach' | 'bloodwork'
  count   int  not null default 0,
  primary key (user_id, day, kind)
);

alter table public.ai_usage enable row level security;

-- SELECT-only policy: a user may read their own usage (so the app can show
-- "1 of 2 messages left" later). There is deliberately NO insert/update/delete
-- policy — with RLS enabled and no write policy, every write path for anon and
-- authenticated is closed regardless of table grants. Writes happen only inside
-- bump_ai_usage(), which is SECURITY DEFINER and therefore bypasses RLS.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='ai_usage' and policyname='ai_usage_select_own') then
    create policy ai_usage_select_own on public.ai_usage for select using (auth.uid() = user_id);
  end if;
end $$;

-- No separate user_id index: the primary key (user_id, day, kind) is a btree
-- with user_id leading, so both the function's exact-key upsert and any
-- per-user read are already covered.

-- ── Atomic check-and-increment ───────────────────────────────────────────────
-- Returns TRUE when the call is allowed (the new count is at or under p_limit),
-- FALSE when the user is over quota. The counter increments either way, so a
-- refused call still costs the caller a tick — that is intentional: it makes a
-- hammering client hit a wall instead of retrying for free.
--
-- ATOMICITY: the whole check-and-increment is ONE statement. INSERT .. ON
-- CONFLICT DO UPDATE resolves the conflict under a row lock held by that
-- statement, and the RETURNING clause reports the post-update value. Two
-- concurrent calls therefore serialize on the row: the second blocks until the
-- first commits, then increments from the value the first wrote. There is no
-- read-then-write window for them to interleave in. Note the update reads
-- ai_usage.count (the table's CURRENT value), not excluded.count (the value
-- this statement proposed) — using excluded.count would make every concurrent
-- call write 1 and the counter would never advance past 1.
create or replace function public.bump_ai_usage(p_user uuid, p_kind text, p_limit int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  insert into public.ai_usage (user_id, day, kind, count)
  values (p_user, current_date, p_kind, 1)
  on conflict (user_id, day, kind)
    do update set count = ai_usage.count + 1
  returning ai_usage.count into v_count;

  return v_count <= p_limit;
end;
$$;

-- ── Grants ───────────────────────────────────────────────────────────────────
-- Postgres grants EXECUTE to PUBLIC on every new function by default, so the
-- revokes below are load-bearing, not decoration. This function is SECURITY
-- DEFINER and takes p_user and p_limit as arguments — any caller who could
-- execute it could bump someone else's counter, or pass p_limit => 2147483647
-- and self-approve unlimited calls. Only service_role (the Edge Functions) may
-- call it; the caller's real uid is resolved from the verified JWT inside the
-- function, never from the request body.
revoke all on function public.bump_ai_usage(uuid, text, int) from public;
revoke all on function public.bump_ai_usage(uuid, text, int) from anon, authenticated;
grant execute on function public.bump_ai_usage(uuid, text, int) to service_role;
