-- Creator codes (D1, 12-17). Alex hands each creator a code (ALEX, LIFTWITHSAM…). A new user
-- types it once on the onboarding welcome screen; it is filed on their account, and
-- creator_stats counts, per creator: accounts, first logs, trials, paid users and revenue.
-- Design from the vault's WIKI/Dosr-AI/Creator-Codes-Research.md (option A, "simplest"):
--   • a "support a creator" code. It never changes the price and never unlocks Pro by itself
--     (Apple 3.1.1: any unlock goes through the store's own offer codes, a v2 decision).
--   • one code per account, the first one filed wins, and it never moves.
--   • only payments made AFTER the code was filed count toward a creator, and only for accounts
--     that never paid or trialed before it (research: "new Pro users only").
--   • a code can only be filed in an account's first 3 days (same window as friend codes, 0030),
--     so signing in to an old account with a code waiting on the phone files nothing.
--   • sandbox / TestFlight purchases never count.
--
--   creators              ← one row per creator code (made with creator_add, see below)
--   creator_redemptions   ← one row per account that filed a code
--   creator_lookup(code)  ← app: "is this a live code, and whose?" (works before sign-up)
--   creator_redeem(code)  ← app: files the code on the signed-in account
--   creator_mine()        ← app: the signed-in account's creator, if any
--   creator_attach_on_signup()  ← auth.users trigger: files a code that rode in sign-up metadata
--   creator_add(code, handle, name)  ← SQL editor only: make a new code
--   creator_stats (view)  ← SQL editor only: the per-creator report
--   revenuecat_events gains period_type / product_id / price_usd (the revenuecat-webhook
--   function fills them from this migration on), so trials and paid renewals can be told apart.
--
-- NEVER TRUST THE CLIENT. The app writes nothing here directly (RLS on, no policies). The only
-- client input is the typed code; the account is always auth.uid(), never a parameter.
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

-- ── creators ─────────────────────────────────────────────────────────────────
-- code: 3–20 capital letters and digits. rate_pct is the creator's share of net (research §4:
-- 20%, tiers later); it is a record for the monthly payout, the app never reads it.
create table if not exists public.creators (
  code       text primary key,
  handle     text not null,
  name       text,
  rate_pct   numeric(5, 2) not null default 20,
  active     boolean not null default true,
  notes      text,
  created_at timestamptz not null default now(),
  constraint creators_code_shape check (code ~ '^[A-Z0-9]{3,20}$')
);
alter table public.creators enable row level security;
-- No policies: the app asks through creator_lookup / creator_mine, which return the handle only.

-- ── creator_redemptions ──────────────────────────────────────────────────────
-- Primary key on the account: one creator per account, forever.
create table if not exists public.creator_redemptions (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  code       text not null references public.creators (code) on update cascade,
  source     text not null default 'app' check (source in ('signup', 'app')),
  created_at timestamptz not null default now()
);
create index if not exists creator_redemptions_code_idx on public.creator_redemptions (code);
alter table public.creator_redemptions enable row level security;
-- No policies: the account reads its own creator through creator_mine().

-- ── revenuecat_events: what kind of payment each event was ──────────────────
-- INITIAL_PURCHASE is both "trial started" and "paid straight away"; period_type tells them
-- apart (TRIAL / NORMAL / INTRO). Null on events from before this migration.
alter table public.revenuecat_events add column if not exists period_type text;
alter table public.revenuecat_events add column if not exists product_id  text;
alter table public.revenuecat_events add column if not exists price_usd   numeric(10, 2);
alter table public.revenuecat_events add column if not exists environment text; -- PRODUCTION | SANDBOX

-- ── helpers ──────────────────────────────────────────────────────────────────
create or replace function public.creator_norm(p_code text)
returns text
language sql
immutable
as $$
  select upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

-- ── creator_lookup(code) → handle or null ───────────────────────────────────
-- Callable before sign-up (anon), so the welcome screen can say "Supporting @alex". It reveals
-- only the public handle of an active code.
create or replace function public.creator_lookup(p_code text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select handle from public.creators
   where code = public.creator_norm(left(p_code, 40)) and active;
$$;

-- ── creator_redeem(code) → ok | bad_code | already | too_late | signed_out ──
-- 'ok' also when the same code was already filed (a retry after a lost answer).
-- too_late = the account is more than 3 days old (an existing user, not one the creator brought).
create or replace function public.creator_redeem(p_code text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_code text := public.creator_norm(left(p_code, 40));
  v_have text;
  v_created timestamptz;
begin
  if v_user is null then
    return 'signed_out';
  end if;
  select created_at into v_created from auth.users where id = v_user;
  select code into v_have from public.creator_redemptions where user_id = v_user;
  if v_have is not null then
    return case when v_have = v_code then 'ok' else 'already' end;
  end if;
  if v_created is null or v_created < now() - interval '3 days' then
    return 'too_late';
  end if;
  if not exists (select 1 from public.creators where code = v_code and active) then
    return 'bad_code';
  end if;
  insert into public.creator_redemptions (user_id, code, source)
  values (v_user, v_code, 'app')
  on conflict (user_id) do nothing;
  return 'ok';
end;
$$;

-- ── creator_mine() → the signed-in account's code + handle ──────────────────
create or replace function public.creator_mine()
returns table (code text, handle text)
language sql
stable
security definer
set search_path = public
as $$
  select r.code, c.handle
    from public.creator_redemptions r
    join public.creators c on c.code = r.code
   where r.user_id = auth.uid();
$$;

-- ── creator_attach_on_signup() — trigger on auth.users ──────────────────────
-- Email sign-up sends signUp({ options: { data: { creator_code } } }). Runs inside the sign-up
-- transaction, so it must NEVER raise: a bad or unknown code just files nothing.
create or replace function public.creator_attach_on_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
begin
  begin
    v_code := public.creator_norm(left(new.raw_user_meta_data ->> 'creator_code', 40));
    if v_code <> '' and exists (select 1 from public.creators where code = v_code and active) then
      insert into public.creator_redemptions (user_id, code, source)
      values (new.id, v_code, 'signup')
      on conflict (user_id) do nothing;
    end if;
  exception when others then
    raise warning 'creator_attach_on_signup skipped for %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;

drop trigger if exists creator_attach_on_signup on auth.users;
create trigger creator_attach_on_signup
  after insert on auth.users
  for each row execute function public.creator_attach_on_signup();

-- ── creator_add(code, handle, name) — the SQL editor's way to make a code ───
-- select public.creator_add('ALEX', '@alex', 'Alex');
-- Refuses a code that is also someone's friend invite code (0030), so a typed code can only
-- ever mean one thing. Re-running with the same code updates the handle/name and re-activates it.
create or replace function public.creator_add(p_code text, p_handle text, p_name text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := public.creator_norm(p_code);
begin
  if v_code !~ '^[A-Z0-9]{3,20}$' then
    raise exception 'creator_add: code must be 3-20 letters and digits, got %', p_code;
  end if;
  if exists (select 1 from public.referral_codes where code = v_code) then
    raise exception 'creator_add: % is already a friend invite code, pick another', v_code;
  end if;
  insert into public.creators (code, handle, name)
  values (v_code, trim(p_handle), nullif(trim(coalesce(p_name, '')), ''))
  on conflict (code) do update
    set handle = excluded.handle, name = coalesce(excluded.name, public.creators.name), active = true;
  return v_code;
end;
$$;

-- ── creator_stats — the per-creator report ──────────────────────────────────
-- select * from public.creator_stats;
--   accounts    = accounts that filed the code
--   logged      = of those, accounts with at least one dose, lift or food log in the cloud
--   trials      = of those, accounts that started a free trial after filing the code
--   paid        = of those, accounts with at least one real payment after filing the code
--   pro_now     = of those, accounts whose Pro is active right now from a store purchase
--   revenue_usd = gross price of those payments (before the store's cut; refunds not taken off)
-- Payments are counted from revenuecat_events, so they only appear once the revenuecat-webhook
-- function with period_type/price is deployed; earlier events have no period_type and are
-- counted as paid only when they are a RENEWAL. Sandbox events never count. An account with any
-- RevenueCat event from before it filed the code (an old trial or subscription) counts toward
-- accounts and logged, never toward trials, paid or revenue.
create or replace view public.creator_stats
with (security_invoker = true)
as
with r as (
  select rd.user_id, rd.code, rd.created_at as filed_at from public.creator_redemptions rd
),
fresh as (
  select r.* from r
   where not exists (
     select 1 from public.revenuecat_events e
      where e.app_user_id = r.user_id::text
        and to_timestamp(e.event_ms / 1000.0) < r.filed_at
        and coalesce(e.environment, 'PRODUCTION') <> 'SANDBOX')
),
pay as (
  select f.code, f.user_id, e.event_type, e.period_type, e.price_usd
    from fresh f
    join public.revenuecat_events e
      on e.app_user_id = f.user_id::text
     and to_timestamp(e.event_ms / 1000.0) >= f.filed_at
     and coalesce(e.environment, 'PRODUCTION') <> 'SANDBOX'
)
select
  c.code,
  c.handle,
  c.active,
  c.rate_pct,
  (select count(*) from r where r.code = c.code) as accounts,
  (select count(*) from r where r.code = c.code and (
      exists (select 1 from public.dose_logs d where d.user_id = r.user_id)
   or exists (select 1 from public.lift_sessions l where l.user_id = r.user_id)
   or exists (select 1 from public.nutrition_logs n where n.user_id = r.user_id))) as logged,
  (select count(distinct p.user_id) from pay p
    where p.code = c.code and p.event_type = 'INITIAL_PURCHASE' and p.period_type = 'TRIAL') as trials,
  (select count(distinct p.user_id) from pay p
    where p.code = c.code
      and (p.event_type = 'RENEWAL'
        or (p.event_type in ('INITIAL_PURCHASE', 'NON_RENEWING_PURCHASE') and coalesce(p.period_type, '') <> 'TRIAL'
            and p.period_type is not null))) as paid,
  (select count(*) from fresh f join public.entitlements en on en.user_id = f.user_id
    where f.code = c.code and en.is_active
      and (en.expires_at is null or en.expires_at > now())
      and coalesce(en.product_id, '') <> 'referral_promo') as pro_now,
  coalesce((select sum(p.price_usd) from pay p
    where p.code = c.code and p.price_usd > 0
      and p.event_type in ('INITIAL_PURCHASE', 'RENEWAL', 'NON_RENEWING_PURCHASE')
      and coalesce(p.period_type, '') <> 'TRIAL'), 0) as revenue_usd,
  c.created_at
from public.creators c
order by accounts desc, c.created_at;

-- ── grants ───────────────────────────────────────────────────────────────────
revoke all on public.creator_stats from public, anon, authenticated;
revoke all on function public.creator_lookup(text)   from public;
revoke all on function public.creator_redeem(text)   from public, anon;
revoke all on function public.creator_mine()         from public, anon;
revoke all on function public.creator_add(text, text, text) from public, anon, authenticated;
revoke all on function public.creator_attach_on_signup() from public, anon, authenticated;
grant execute on function public.creator_lookup(text) to anon, authenticated;
grant execute on function public.creator_redeem(text) to authenticated;
grant execute on function public.creator_mine()       to authenticated;
