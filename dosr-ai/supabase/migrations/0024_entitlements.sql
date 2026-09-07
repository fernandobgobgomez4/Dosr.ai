-- Edge Function hardening, step 4 — server-side Pro entitlement (P2-8 / P2-9).
--   entitlements            ← read-through CACHE of RevenueCat's entitlement state
--   revenuecat_events       ← webhook idempotency ledger (one row per event id)
--   ai_usage_lifetime       ← lifetime (never-resetting) per-user counters
--   apply_entitlement_event()      ← webhook writes, idempotent + order-guarded
--   refresh_entitlement_from_rest()← REST reconcile writes, order-guarded
--   bump_ai_usage_lifetime()       ← atomic check-and-increment, lifetime scope
--
-- WHY THIS EXISTS: "Pro" currently exists ONLY on the device. app/more/assistant.tsx
-- reads `isPaid` from the RevenueCat SDK and applies FREE_DAILY_LIMIT = 2 against an
-- AsyncStorage counter, so the paywall is advisory: reinstalling the app resets it,
-- and the server waves through anything under the flat COACH_DAILY_LIMIT = 30
-- regardless of tier. This migration gives the Edge Functions a server-side answer
-- to "is this user Pro?" that the client cannot forge.
--
-- SOURCE OF TRUTH: RevenueCat, NOT this table. RevenueCat is what actually talks to
-- Apple and Google; a local table claiming authority drifts the first time a webhook
-- is dropped, retried out of order, or lost during a deploy. `entitlements` is
-- therefore a CACHE, refreshed by webhook (fast path) and reconciled against the
-- RevenueCat REST API on miss / staleness / error (see _shared/entitlements.ts).
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

-- ── entitlements ─────────────────────────────────────────────────────────────
-- One row per user. Absence means FREE — never Pro. The alternative (absent ⇒ Pro)
-- would turn every failed INSERT and every delayed webhook into a free unlimited
-- tier, which is the wrong default for the thing being protected. The read path
-- covers the missing-row case by falling back to the RevenueCat REST API, so a
-- genuinely-paying user with no row gets one slow request, never a lockout.
--
-- `is_active` and `expires_at` are deliberately SEPARATE and the read predicate is
--     is_active and (expires_at is null or expires_at > now())
-- so time does the work, not the event stream. That is what makes CANCELLATION
-- correct: cancelling only turns auto-renew off, the user keeps access until the
-- period ends, so a CANCELLATION event writes is_active = TRUE with the existing
-- expiry and the row lapses on its own. Only EXPIRATION writes is_active = FALSE.
-- It also means a lapsed subscription stops granting Pro at the right moment even
-- if the EXPIRATION webhook never arrives at all.
--
-- expires_at NULL means "never expires" (lifetime / non-renewing purchase), not
-- "unknown" — RevenueCat sends a null expiration for exactly that case.
create table if not exists public.entitlements (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  entitlement_id text not null,
  is_active     boolean not null default false,
  expires_at    timestamptz,             -- null = never expires
  product_id    text,
  store         text,                    -- APP_STORE | PLAY_STORE | ...
  -- Ordering guard state. RevenueCat retries and can deliver out of order, so a
  -- delayed CANCELLATION must not overwrite a newer RENEWAL. Every write compares
  -- against last_event_ms and no-ops if it is older.
  last_event_id text,
  last_event_ms bigint,
  updated_at    timestamptz not null default now()
);

alter table public.entitlements enable row level security;

-- SELECT-only policy, exactly as ai_usage (0021) does it: a user may read their own
-- entitlement (useful later for showing subscription state without a RevenueCat
-- round trip). There is deliberately NO insert/update/delete policy — with RLS on
-- and no write policy, every write path for anon and authenticated is closed
-- regardless of table grants. Writes happen only inside the SECURITY DEFINER
-- functions below, which bypass RLS.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='entitlements' and policyname='entitlements_select_own') then
    create policy entitlements_select_own on public.entitlements for select using (auth.uid() = user_id);
  end if;
end $$;

-- Partial index for the reconcile sweep ("which rows are stale?"). The hot path is
-- a primary-key lookup on user_id and needs no index of its own.
create index if not exists entitlements_active_expiry_idx
  on public.entitlements (expires_at)
  where is_active;

-- ── revenuecat_events ────────────────────────────────────────────────────────
-- Idempotency ledger. RevenueCat retries on any non-2xx (and sometimes on 2xx), so
-- the same event id can arrive several times. The PK turns replay into a no-op:
-- apply_entitlement_event() inserts here FIRST and returns 'duplicate' when the
-- insert conflicts, before touching entitlements at all.
--
-- Also an audit trail: when an entitlement looks wrong, this is the record of what
-- RevenueCat actually said and when.
create table if not exists public.revenuecat_events (
  event_id    text primary key,
  event_type  text,
  app_user_id text,
  event_ms    bigint,
  received_at timestamptz not null default now()
);

alter table public.revenuecat_events enable row level security;
-- No policies at all, by design: this table has no per-user read story and nothing
-- outside the webhook should see it. RLS on + zero policies = closed to anon and
-- authenticated; service_role bypasses RLS.

create index if not exists revenuecat_events_received_idx
  on public.revenuecat_events (received_at desc);

-- ── ai_usage_lifetime ────────────────────────────────────────────────────────
-- Per-user counters that NEVER reset. ai_usage (0021) is keyed on (user_id, day,
-- kind) so it rolls over at UTC midnight; the free bloodwork-scan allowance is a
-- LIFETIME allowance and needs a key with no day in it.
--
-- WHY A SEPARATE TABLE rather than the two alternatives:
--   · NOT a column on `entitlements` — that table is a cache that gets overwritten
--     wholesale by webhook and REST reconcile writes. Usage counters living there
--     would be clobbered the moment a subscription event landed, handing the user
--     a fresh set of free scans every time RevenueCat spoke to us.
--   · NOT derived by counting bloodwork_draws — that counts the wrong thing twice
--     over. A draw can be created by manual entry (no scan spent), a scan that
--     falls back to manual may produce a draw it never paid for, and draws are
--     user-deletable, so deleting one would refund a scan. A quota must not be
--     recoverable by deleting your own data.
-- A dedicated table keyed (user_id, kind) is the only option where the number
-- means what it says.
create table if not exists public.ai_usage_lifetime (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind    text not null,                     -- 'bloodwork_scan'
  count   int  not null default 0,
  first_at timestamptz not null default now(),
  last_at  timestamptz not null default now(),
  primary key (user_id, kind)
);

alter table public.ai_usage_lifetime enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='ai_usage_lifetime' and policyname='ai_usage_lifetime_select_own') then
    create policy ai_usage_lifetime_select_own on public.ai_usage_lifetime for select using (auth.uid() = user_id);
  end if;
end $$;

-- ── apply_entitlement_event() ────────────────────────────────────────────────
-- The webhook's only write path. Returns one of:
--   'duplicate' — this event id was already processed (replay); nothing changed
--   'stale'     — an event OLDER than the one already applied; nothing changed
--   'applied'   — the entitlement row now reflects this event
--
-- Both guards matter and they are NOT the same guard. 'duplicate' catches the same
-- event delivered twice. 'stale' catches DIFFERENT events delivered out of order —
-- the case where a retried CANCELLATION from 10:00 arrives after the RENEWAL from
-- 10:05 and would otherwise revoke a subscription that is currently valid.
create or replace function public.apply_entitlement_event(
  p_user          uuid,
  p_entitlement   text,
  p_is_active     boolean,
  p_expires_at    timestamptz,
  p_product_id    text,
  p_store         text,
  p_event_id      text,
  p_event_type    text,
  p_event_ms      bigint,
  p_app_user_id   text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inserted int;
begin
  -- Idempotency FIRST: if this event id is already on file, stop before touching
  -- anything. ON CONFLICT DO NOTHING makes this atomic under concurrent retries.
  insert into public.revenuecat_events (event_id, event_type, app_user_id, event_ms)
  values (p_event_id, p_event_type, p_app_user_id, p_event_ms)
  on conflict (event_id) do nothing;

  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return 'duplicate';
  end if;

  -- Ordering guard. `>=` rather than `>` so two events sharing a millisecond both
  -- apply (last writer wins) instead of the second being silently dropped; true
  -- replays are already handled above by event id.
  insert into public.entitlements as e (
    user_id, entitlement_id, is_active, expires_at,
    product_id, store, last_event_id, last_event_ms, updated_at
  )
  values (
    p_user, p_entitlement, p_is_active, p_expires_at,
    p_product_id, p_store, p_event_id, p_event_ms, now()
  )
  on conflict (user_id) do update
    set entitlement_id = excluded.entitlement_id,
        is_active      = excluded.is_active,
        expires_at     = excluded.expires_at,
        product_id     = coalesce(excluded.product_id, e.product_id),
        store          = coalesce(excluded.store, e.store),
        last_event_id  = excluded.last_event_id,
        last_event_ms  = excluded.last_event_ms,
        updated_at     = now()
    where p_event_ms >= coalesce(e.last_event_ms, 0);

  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return 'stale';
  end if;

  return 'applied';
end;
$$;

-- ── refresh_entitlement_from_rest() ──────────────────────────────────────────
-- Write path for the REST reconcile (cache miss, stale row, or an expiry that
-- passed without an EXPIRATION webhook). Deliberately does NOT set last_event_id:
-- a REST snapshot is not an event, and overwriting the event id would corrupt the
-- ordering guard above.
--
-- p_fetched_ms is when the REST read was ISSUED, and it is compared against
-- last_event_ms for the same reason apply_entitlement_event() compares event
-- timestamps: if a webhook landed while the HTTP request was in flight, the
-- webhook is newer and the REST snapshot must not overwrite it.
create or replace function public.refresh_entitlement_from_rest(
  p_user        uuid,
  p_entitlement text,
  p_is_active   boolean,
  p_expires_at  timestamptz,
  p_product_id  text,
  p_fetched_ms  bigint
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rows int;
begin
  insert into public.entitlements as e (
    user_id, entitlement_id, is_active, expires_at,
    product_id, last_event_ms, updated_at
  )
  values (
    p_user, p_entitlement, p_is_active, p_expires_at,
    p_product_id, null, now()
  )
  on conflict (user_id) do update
    set entitlement_id = excluded.entitlement_id,
        is_active      = excluded.is_active,
        expires_at     = excluded.expires_at,
        product_id     = coalesce(excluded.product_id, e.product_id),
        updated_at     = now()
    where p_fetched_ms >= coalesce(e.last_event_ms, 0);

  get diagnostics v_rows = row_count;
  return v_rows > 0;
end;
$$;

-- ── bump_ai_usage_lifetime() ─────────────────────────────────────────────────
-- Atomic check-and-increment with no day in the key. Same contract and the same
-- one-statement atomicity argument as bump_ai_usage() in 0021: INSERT .. ON
-- CONFLICT DO UPDATE resolves under a row lock and RETURNING reports the
-- post-update value, so concurrent callers serialize on the row rather than
-- interleaving a read-then-write. Note the update reads ai_usage_lifetime.count
-- (the table's CURRENT value), not excluded.count.
--
-- The counter increments even when the call is refused, exactly as 0021 does — a
-- hammering client hits a wall instead of retrying for free. For the free
-- bloodwork allowance this also means a SCAN THAT FAILS DOWNSTREAM still spends
-- one, which is precisely why the free allowance is 2 and not 1 (backlog P6: the
-- first scan occasionally falls back to manual entry and succeeds on retry).
create or replace function public.bump_ai_usage_lifetime(p_user uuid, p_kind text, p_limit int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  insert into public.ai_usage_lifetime (user_id, kind, count)
  values (p_user, p_kind, 1)
  on conflict (user_id, kind)
    do update set count = ai_usage_lifetime.count + 1,
                  last_at = now()
  returning ai_usage_lifetime.count into v_count;

  return v_count <= p_limit;
end;
$$;

-- ── Grants ───────────────────────────────────────────────────────────────────
-- Postgres grants EXECUTE to PUBLIC on every new function by default, so these
-- revokes are load-bearing, not decoration. Every function here is SECURITY
-- DEFINER and takes the target user and/or the limit as arguments — any caller
-- who could execute them could grant themselves Pro outright, or pass
-- p_limit => 2147483647 and self-approve unlimited scans. Only service_role (the
-- Edge Functions) may call them; the caller's real uid is resolved from the
-- verified JWT inside the function, never from the request body.
revoke all on function public.apply_entitlement_event(uuid, text, boolean, timestamptz, text, text, text, text, bigint, text) from public;
revoke all on function public.apply_entitlement_event(uuid, text, boolean, timestamptz, text, text, text, text, bigint, text) from anon, authenticated;
grant execute on function public.apply_entitlement_event(uuid, text, boolean, timestamptz, text, text, text, text, bigint, text) to service_role;

revoke all on function public.refresh_entitlement_from_rest(uuid, text, boolean, timestamptz, text, bigint) from public;
revoke all on function public.refresh_entitlement_from_rest(uuid, text, boolean, timestamptz, text, bigint) from anon, authenticated;
grant execute on function public.refresh_entitlement_from_rest(uuid, text, boolean, timestamptz, text, bigint) to service_role;

revoke all on function public.bump_ai_usage_lifetime(uuid, text, int) from public;
revoke all on function public.bump_ai_usage_lifetime(uuid, text, int) from anon, authenticated;
grant execute on function public.bump_ai_usage_lifetime(uuid, text, int) to service_role;
