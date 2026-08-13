-- Edge Function hardening, step 3 — GLOBAL (org-wide) daily AI ceiling.
--   ai_usage_global        ← one row per (UTC day, feature), holding a call count
--   bump_ai_usage_global() ← atomic check-and-increment the Edge Functions call
--
-- WHY THIS EXISTS: 0021 bounds each USER (30 coach / 10 bloodwork per day) but
-- not the aggregate. Total exposure on the Anthropic key is
-- (30 + 10) × N signups × day, which grows without bound as the app acquires
-- users — a per-user cap is a fairness control, not a cost control. Android is
-- live, so this is a real bill, not a theoretical one. This migration adds a
-- second counter that is NOT keyed by user and therefore bounds what the whole
-- org can spend in a day.
--
-- PURELY ADDITIVE: 0021's public.ai_usage and public.bump_ai_usage() are not
-- touched. The Edge Functions call BOTH — per-user first, then global — and a
-- refusal from either one skips Anthropic entirely.
--
-- Daily reset is automatic and UTC, exactly as in 0021: the row is keyed on
-- current_date, so the first call after UTC midnight lands on a fresh key with
-- count 1. No cron, nothing to clean up.
--
-- Deliberately NOT included: per-minute/burst limiting, and any spend-based
-- (token or dollar) accounting. This counts CALLS, which is the cheap, atomic
-- proxy for cost. Sizing the call limits against a dollar budget is an operator
-- decision made via the env vars in the Edge Functions, not here.
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

-- ── Table ────────────────────────────────────────────────────────────────────
-- No user_id column BY DESIGN — this is the org-wide tally, and adding a user
-- dimension here would recreate the per-user cap that 0021 already provides.
create table if not exists public.ai_usage_global (
  day   date not null default current_date,
  kind  text not null,                     -- 'coach' | 'bloodwork'
  count int  not null default 0,
  primary key (day, kind)
);

alter table public.ai_usage_global enable row level security;

-- NO policies at all — deliberately stricter than 0021's ai_usage, which grants
-- users SELECT on their own row. This table is operator-only telemetry: it says
-- nothing about any individual user, and a client that could read it would learn
-- the org's remaining AI budget (useful only for timing an abuse burst). With
-- RLS enabled and zero policies, every path for anon and authenticated is closed
-- regardless of table grants. Writes happen only inside bump_ai_usage_global(),
-- which is SECURITY DEFINER and therefore bypasses RLS. Read it yourself from
-- the SQL editor / service_role:
--   select * from public.ai_usage_global order by day desc, kind;

-- No extra index: the primary key (day, kind) is a btree that covers both the
-- function's exact-key upsert and any operator query by day.

-- ── Atomic check-and-increment ───────────────────────────────────────────────
-- Same contract and shape as bump_ai_usage(), minus the user dimension: returns
-- TRUE when the call is allowed (post-increment count is at or under p_limit),
-- FALSE when the org is over its ceiling. The counter increments either way, so
-- a refused call still costs a tick — intentional, and the reason the Edge
-- Functions call this LAST (see below).
--
-- ATOMICITY: one statement. INSERT .. ON CONFLICT DO UPDATE resolves under a row
-- lock held by that statement, and RETURNING reports the post-update value, so
-- concurrent calls serialize on the row rather than interleaving a read and a
-- write. The update reads ai_usage_global.count (the table's CURRENT value), not
-- excluded.count (the value this statement proposed) — excluded.count would make
-- every concurrent call write 1 and the counter would never pass 1.
--
-- ⚠️ CONTENTION: unlike ai_usage, which spreads writes across one row per user,
-- EVERY call in the org contends on a single (day, kind) row. Each waiter blocks
-- only for the sub-millisecond the holder needs to commit its one-statement
-- transaction, so this is fine into the low hundreds of calls/second — far above
-- anything these daily ceilings permit. If throughput ever has to exceed that,
-- the fix is sharding the counter across N rows and summing, not removing the
-- cap.
create or replace function public.bump_ai_usage_global(p_kind text, p_limit int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  insert into public.ai_usage_global (day, kind, count)
  values (current_date, p_kind, 1)
  on conflict (day, kind)
    do update set count = ai_usage_global.count + 1
  returning ai_usage_global.count into v_count;

  return v_count <= p_limit;
end;
$$;

-- ── Grants ───────────────────────────────────────────────────────────────────
-- Postgres grants EXECUTE to PUBLIC on every new function by default, so these
-- revokes are load-bearing. This function is SECURITY DEFINER and takes p_limit
-- as an argument — any caller who could execute it could pass
-- p_limit => 2147483647 and self-approve past the org ceiling, or call it in a
-- loop to burn the day's budget and deny the feature to everyone. Only
-- service_role (the Edge Functions) may call it.
revoke all on function public.bump_ai_usage_global(text, int) from public;
revoke all on function public.bump_ai_usage_global(text, int) from anon, authenticated;
grant execute on function public.bump_ai_usage_global(text, int) to service_role;
