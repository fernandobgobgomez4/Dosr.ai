-- Referrals (11-08): every friend who signs up with your code AND logs their
-- first dose = 2 weeks of Pro, up to 12 friends (24 weeks). Fernando's
-- call 11-08, over "3 friends = 1 month": most people refer 0-1 friends, so
-- the first one has to pay off. (Entitlement "Dosr.ai Pro", granted as a RevenueCat
-- promotional entitlement by the `referrals` Edge Function).
--
--   referral_codes      ← one short code per user, made on first ask
--   referrals           ← one row per referred account (who brought them in)
--   referral_rewards    ← one row per 2 weeks earned (one per friend); the grant ledger
--   referral_attach_on_signup()  ← auth.users trigger: reads the code the app
--                                  put in sign-up metadata and files the referral
--   referral_code_for()          ← get-or-create a user's code
--   referral_redeem()            ← a new account enters a friend's code in-app
--   referral_claim()             ← stamps qualified friends, books the 2 weeks each earns
--
-- NEVER TRUST THE CLIENT. The app never writes any of these tables (RLS on, no
-- write policies) and cannot call the functions (execute is service_role only).
-- The only client input is the friend's code: typed at sign-up (it lands in
-- auth.users.raw_user_meta_data and the trigger below files it), or entered in
-- the app later through the Edge Function, which calls referral_redeem(). A friend "qualifies" only when the server sees, for that account:
--   1. a confirmed email (auth.users.email_confirmed_at), and
--   2. at least one row in dose_logs.
-- Qualification is stamped once (qualified_at) and never taken back, so a friend
-- deleting their logs later does not take back 2 weeks already earned.
-- dose_logs is "replace-all" synced (lib/doseLogsSync.ts), so created_at on a
-- dose row means nothing; we only ask whether a row exists.
--
-- Abuse limits, deliberately simple: a code can only be entered in an account's
-- first 3 days (REDEEM_WINDOW, Fernando 11-08; an older account can't be
-- "referred"), only once, never your own, and rewards are capped at 12 friends (Fernando 11-08).
-- A friend who already logged a dose before entering the code counts at once.
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

-- ── referral_codes ──────────────────────────────────────────────────────────
-- 6 characters from an alphabet with no look-alikes (no 0/O, 1/I/L).
create table if not exists public.referral_codes (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  code       text not null unique,
  created_at timestamptz not null default now(),
  constraint referral_codes_shape check (code ~ '^[A-HJ-KM-NP-Z2-9]{6}$')
);
alter table public.referral_codes enable row level security;
drop policy if exists referral_codes_select_own on public.referral_codes;
create policy referral_codes_select_own
  on public.referral_codes for select
  to authenticated
  using (auth.uid() = user_id);

-- ── referrals ───────────────────────────────────────────────────────────────
-- Primary key on the referred account: each account has at most one referrer.
-- No client policies at all: the referrer must never read who their friends
-- are (the app shows counts only), and the friend has nothing to read.
create table if not exists public.referrals (
  referred_id  uuid primary key references auth.users (id) on delete cascade,
  referrer_id  uuid not null references auth.users (id) on delete cascade,
  code         text not null,
  created_at   timestamptz not null default now(),
  qualified_at timestamptz,
  constraint referrals_not_self check (referred_id <> referrer_id)
);
create index if not exists referrals_referrer_idx on public.referrals (referrer_id);
alter table public.referrals enable row level security;

-- ── referral_rewards ────────────────────────────────────────────────────────
-- reward_no N = the 2 weeks earned by the Nth counted friend.
-- The (referrer_id, reward_no) key makes a double booking impossible even if
-- two requests race. status 'pending' = booked here, not yet confirmed by
-- RevenueCat; the Edge Function retries pending rows on every call.
create table if not exists public.referral_rewards (
  referrer_id uuid not null references auth.users (id) on delete cascade,
  reward_no   int  not null check (reward_no between 1 and 12),
  status      text not null default 'pending' check (status in ('pending', 'granted')),
  ends_at     timestamptz not null,
  created_at  timestamptz not null default now(),
  granted_at  timestamptz,
  last_error  text,
  primary key (referrer_id, reward_no)
);
alter table public.referral_rewards enable row level security;
drop policy if exists referral_rewards_select_own on public.referral_rewards;
create policy referral_rewards_select_own
  on public.referral_rewards for select
  to authenticated
  using (auth.uid() = referrer_id);

-- ── referral_code_for(user) ─────────────────────────────────────────────────
create or replace function public.referral_code_for(p_user uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code  text;
  v_abc   constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_try   int := 0;
begin
  select code into v_code from public.referral_codes where user_id = p_user;
  if v_code is not null then
    return v_code;
  end if;
  loop
    v_try := v_try + 1;
    select string_agg(substr(v_abc, 1 + floor(random() * length(v_abc))::int, 1), '')
      into v_code
      from generate_series(1, 6);
    begin
      insert into public.referral_codes (user_id, code) values (p_user, v_code);
      return v_code;
    exception when unique_violation then
      -- Either this user got a code in a parallel call, or the code is taken.
      select code into v_code from public.referral_codes where user_id = p_user;
      if v_code is not null then
        return v_code;
      end if;
      if v_try >= 20 then
        raise exception 'referral_code_for: no free code after % tries', v_try;
      end if;
    end;
  end loop;
end;
$$;

-- ── referral_attach_on_signup() — trigger on auth.users ─────────────────────
-- The app passes the code as signUp({ options: { data: { referral_code } } }).
-- This runs inside the sign-up transaction, so it must NEVER raise: any problem
-- (bad code, unknown code, own code) just means no referral is filed.
create or replace function public.referral_attach_on_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code     text;
  v_referrer uuid;
begin
  begin
    v_code := upper(regexp_replace(coalesce(new.raw_user_meta_data ->> 'referral_code', ''), '[^A-Za-z0-9]', '', 'g'));
    if length(v_code) = 6 then
      select user_id into v_referrer from public.referral_codes where code = v_code;
      if v_referrer is not null and v_referrer <> new.id then
        insert into public.referrals (referred_id, referrer_id, code)
        values (new.id, v_referrer, v_code)
        on conflict (referred_id) do nothing;
      end if;
    end if;
  exception when others then
    raise warning 'referral_attach_on_signup skipped for %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;

drop trigger if exists referral_attach_on_signup on auth.users;
create trigger referral_attach_on_signup
  after insert on auth.users
  for each row execute function public.referral_attach_on_signup();

-- ── referral_claim(referrer) ────────────────────────────────────────────────
-- 1. Stamps qualified_at on this referrer's friends who now have a confirmed
--    email and at least one dose log.
-- 2. Books 2 weeks for each qualified friend (max 12) that has no row yet.
--    Each new 2 weeks starts where the last one ends, or now if that's past.
-- Serialized per referrer with an advisory lock so parallel calls can't both
-- book reward N. Returns the number of qualified friends.
create or replace function public.referral_claim(p_referrer uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_qualified int;
  v_earned    int;
  v_have      int;
  v_last_end  timestamptz;
  v_start     timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext('referral_claim:' || p_referrer::text));

  update public.referrals r
     set qualified_at = now()
   where r.referrer_id = p_referrer
     and r.qualified_at is null
     and exists (select 1 from auth.users u where u.id = r.referred_id and u.email_confirmed_at is not null)
     and exists (select 1 from public.dose_logs d where d.user_id = r.referred_id);

  select count(*) into v_qualified
    from public.referrals
   where referrer_id = p_referrer and qualified_at is not null;

  v_earned := least(v_qualified, 12);
  select count(*), max(ends_at) into v_have, v_last_end
    from public.referral_rewards
   where referrer_id = p_referrer;

  while v_have < v_earned loop
    v_have := v_have + 1;
    v_start := greatest(now(), coalesce(v_last_end, now()));
    v_last_end := v_start + interval '14 days';
    insert into public.referral_rewards (referrer_id, reward_no, ends_at)
    values (p_referrer, v_have, v_last_end)
    on conflict (referrer_id, reward_no) do nothing;
  end loop;

  return v_qualified;
end;
$$;

-- ── referral_redeem(user, code) ─────────────────────────────────────────────
-- A new account enters a friend's code in the app. Returns one word:
--   ok | bad_code | own_code | already | too_late
-- too_late = the account is more than 3 days old (REDEEM_WINDOW).
create or replace function public.referral_redeem(p_user uuid, p_code text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code     text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_created  timestamptz;
  v_referrer uuid;
begin
  select created_at into v_created from auth.users where id = p_user;
  if v_created is null or v_created < now() - interval '3 days' then
    return 'too_late';
  end if;
  if exists (select 1 from public.referrals where referred_id = p_user) then
    return 'already';
  end if;
  select user_id into v_referrer from public.referral_codes where code = v_code;
  if v_referrer is null then
    return 'bad_code';
  end if;
  if v_referrer = p_user then
    return 'own_code';
  end if;
  insert into public.referrals (referred_id, referrer_id, code)
  values (p_user, v_referrer, v_code)
  on conflict (referred_id) do nothing;
  return 'ok';
end;
$$;

-- Only the Edge Function (service_role) may call these.
revoke all on function public.referral_code_for(uuid)       from public, anon, authenticated;
revoke all on function public.referral_claim(uuid)          from public, anon, authenticated;
revoke all on function public.referral_redeem(uuid, text)   from public, anon, authenticated;
revoke all on function public.referral_attach_on_signup()   from public, anon, authenticated;
grant execute on function public.referral_code_for(uuid) to service_role;
grant execute on function public.referral_claim(uuid)    to service_role;
grant execute on function public.referral_redeem(uuid, text) to service_role;
