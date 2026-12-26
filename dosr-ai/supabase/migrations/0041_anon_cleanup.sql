-- If this is run again after 0043, run 0043 again too: it adds the vials rule to anon_cleanup_candidates.
-- Empty anonymous accounts are deleted after 30 days (D4, his calls C18 + C20 = 30 days, 12-22).
--
-- "Not now" on Save your plan makes an anonymous account (lib/anonAuth.ts, 12-17). Most people who
-- skip and leave never come back, and the server keeps their account forever. This removes only the
-- ones that are provably EMPTY and ABANDONED. "Not now" itself is unchanged.
--
-- An anonymous account goes only if ALL of these hold (public.anon_cleanup_candidates):
--   1. auth.users.is_anonymous, created more than 30 days ago, last sign-in more than 30 days ago.
--   2. No way back in and no save in progress: no email, no phone, no pending email/phone change
--      (someone who asked to save it with an email keeps it), no auth.identities row at all
--      (Apple / Google linked), not SSO.
--   3. Not in use: no auth session created, updated or refreshed in the last 30 days and no refresh
--      token used in the last 30 days. last_sign_in_at alone is NOT enough: an anonymous session is
--      kept alive by token refresh and never "signs in" again, so an active user's last_sign_in_at
--      stays at their first day.
--   4. Nothing logged or made: zero rows in every content table (doses, sites, stacks, cycles,
--      food, lifts, bloodwork, weight, photos, symptoms, custom items, habit events, coach/AI use,
--      social, referrals, creator codes, entitlements) and no RevenueCat event and no storage
--      object owned by it.
--   5. The setup rows that onboarding writes for everyone may exist, but only while they hold
--      nothing logged: profiles (made by the signup trigger; may hold the nickname/name typed in
--      onboarding, which is setup, not a log), demographics (About you), user_settings (theme,
--      accent, Home layout, the gym plan: generated at onboarding, user-editable in SplitSetup,
--      still setup, not a log), nutrition_prefs only with no water ever counted, no water history,
--      no pantry/recipe/grocery items and no favourite foods (water_date alone is NOT a log: the
--      app stamps it on every open); learn_progress only with no lesson read/done/known; progress_checkins
--      only with no check-in and no body measure; push_tokens (a device token, nothing typed).
--
-- KNOWN RISK, accepted by Fernando (C20, 12-22: 30 days, not 7): some data lives ONLY on the phone
-- and never syncs, so the server can't see it: blood pressure entries (lib/bloodPressure.ts), vials
-- (lib/useVials.ts), AAS phase history (lib/aasMode.ts), calc presets, site rotation, Kuma's closet,
-- sealed royal days, and any log whose sync kept failing. An anonymous user with only that looks empty
-- here. If they come back after the account is deleted, the token refresh fails, the app signs them
-- out, and the phone data (still stored under the old id) can't be reached. The 30-day window keeps
-- this to people gone a month. Once those sync, add their tables to rule 4.
--
-- Safety rails in public.anon_cleanup_run:
--   • The list of tables that reference auth.users is pinned below. If a migration adds a new one
--     (a new kind of user data this file doesn't know about yet), the run deletes NOTHING and logs
--     'schema_changed' until this file is updated. A new data table can never be silently ignored.
--   • At most 500 accounts per run; more candidates than that means the rule is wrong, so the run
--     deletes nothing and logs 'over_cap'.
--   • Deletes go through auth.users, so every ON DELETE CASCADE fires. Every table that references
--     auth.users cascades and is keyed by the user's own id; the only rows that touch another user
--     (referrals, referral_rewards, social_friends, dm_messages, post_comments) block deletion in
--     rule 4, so a cascade can only ever remove the deleted account's own setup rows.
--   • Each run writes one aggregate row to public.anon_cleanup_runs (when, how many, dry run or
--     not, a status). No user ids are stored anywhere.
--
-- NOT scheduled here. Fernando turns the schedule on himself (supabase/queries/anon-cleanup.sql:
-- dry run first, then pg_cron daily). Run this in the Supabase SQL editor. Idempotent and safe to
-- re-run.

-- ── the run log (aggregates only) ──────────────────────────────────────────────
create table if not exists public.anon_cleanup_runs (
  id       bigserial primary key,
  ran_at   timestamptz not null default now(),
  dry_run  boolean not null,
  deleted  integer not null,            -- accounts deleted (dry run: accounts that would be)
  status   text not null                -- ok | schema_changed | over_cap
);
alter table public.anon_cleanup_runs enable row level security;
-- No policies: closed to anon and authenticated. Read it from the SQL editor.

-- ── who would go ───────────────────────────────────────────────────────────────
create or replace function public.anon_cleanup_candidates()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id
  from auth.users u
  where u.is_anonymous is true
    and u.deleted_at is null
    and coalesce(u.is_sso_user, false) = false
    -- 1. old and not signed in lately
    and u.created_at < now() - interval '30 days'
    and coalesce(u.last_sign_in_at, u.created_at) < now() - interval '30 days'
    -- 2. no way back in, no save in progress
    and coalesce(u.email, '') = ''
    and coalesce(u.phone, '') = ''
    and coalesce(u.email_change, '') = ''
    and coalesce(u.phone_change, '') = ''
    and not exists (select 1 from auth.identities i where i.user_id = u.id)
    -- 3. not in use (refreshed_at is a timestamp without time zone, stored in UTC)
    and not exists (
      select 1 from auth.sessions s
      where s.user_id = u.id
        and (s.created_at > now() - interval '30 days'
          or s.updated_at > now() - interval '30 days'
          or s.refreshed_at > (now() at time zone 'utc') - interval '30 days'))
    and not exists (
      select 1 from auth.refresh_tokens r
      where r.user_id = u.id::text and r.updated_at > now() - interval '30 days')
    -- 4. nothing logged or made
    and not exists (select 1 from public.dose_logs x where x.user_id = u.id)
    and not exists (select 1 from public.injection_logs x where x.user_id = u.id)
    and not exists (select 1 from public.site_logs x where x.user_id = u.id)
    and not exists (select 1 from public.site_rest_periods x where x.user_id = u.id)
    and not exists (select 1 from public.stacks x where x.user_id = u.id)
    and not exists (select 1 from public.cycles x where x.user_id = u.id)
    and not exists (select 1 from public.custom_compounds x where x.user_id = u.id)
    and not exists (select 1 from public.side_effects x where x.user_id = u.id)
    and not exists (select 1 from public.symptom_entries x where x.user_id = u.id)
    and not exists (select 1 from public.custom_symptoms x where x.user_id = u.id)
    and not exists (select 1 from public.nutrition_logs x where x.user_id = u.id)
    and not exists (select 1 from public.nutrition_custom_foods x where x.user_id = u.id)
    and not exists (select 1 from public.lift_sessions x where x.user_id = u.id)
    and not exists (select 1 from public.custom_exercises x where x.user_id = u.id)
    and not exists (select 1 from public.bloodwork_draws x where x.user_id = u.id)
    and not exists (select 1 from public.weight_entries x where x.user_id = u.id)
    and not exists (select 1 from public.progress_photos x where x.user_id = u.id)
    and not exists (select 1 from public.progress_measurements x where x.user_id = u.id)
    and not exists (select 1 from public.habit_events x where x.user_id = u.id)
    and not exists (select 1 from public.coach_events x where x.user_id = u.id)
    and not exists (select 1 from public.ai_usage x where x.user_id = u.id)
    and not exists (select 1 from public.ai_usage_lifetime x where x.user_id = u.id)
    and not exists (select 1 from public.social_posts x where x.user_id = u.id)
    and not exists (select 1 from public.post_comments x where x.user_id = u.id)
    and not exists (select 1 from public.social_friends x where x.user_id = u.id)
    and not exists (select 1 from public.dm_messages x where x.user_id = u.id)
    and not exists (select 1 from public.referral_codes x where x.user_id = u.id)
    and not exists (select 1 from public.referrals x where x.referrer_id = u.id or x.referred_id = u.id)
    and not exists (select 1 from public.referral_rewards x where x.referrer_id = u.id)
    and not exists (select 1 from public.creator_redemptions x where x.user_id = u.id)
    and not exists (select 1 from public.entitlements x where x.user_id = u.id)
    and not exists (select 1 from public.revenuecat_events x where x.app_user_id = u.id::text)
    and not exists (select 1 from storage.objects o where o.owner = u.id or o.owner_id = u.id::text)
    -- 5. setup rows only while they hold nothing logged
    and not exists (
      select 1 from public.nutrition_prefs n
      where n.user_id = u.id
        and (coalesce(n.water, 0) <> 0
          or (jsonb_typeof(n.water_v2 -> 'history') = 'object' and n.water_v2 -> 'history' <> '{}'::jsonb)
          or (jsonb_typeof(n.water_v2 -> 'history') = 'array' and n.water_v2 -> 'history' <> '[]'::jsonb)
          or (jsonb_typeof(n.water_v2 -> 'day' -> 'entries') = 'array' and n.water_v2 -> 'day' -> 'entries' <> '[]'::jsonb)
          or (n.favorites is not null and n.favorites not in ('[]'::jsonb, '{}'::jsonb, 'null'::jsonb))
          or exists (
            select 1 from jsonb_each(case when jsonb_typeof(n.kitchen_v2) = 'object' then n.kitchen_v2 else '{}'::jsonb end) k
            where jsonb_typeof(k.value) in ('array', 'object') and k.value not in ('[]'::jsonb, '{}'::jsonb))
          or (n.kitchen_v2 is not null and jsonb_typeof(n.kitchen_v2) not in ('object', 'null'))))
    and not exists (
      select 1 from public.learn_progress lp
      where lp.user_id = u.id
        and (coalesce(lp.progress -> 'read', '{}'::jsonb) not in ('{}'::jsonb, 'null'::jsonb)
          or coalesce(lp.progress -> 'did', '{}'::jsonb) not in ('{}'::jsonb, 'null'::jsonb)
          or coalesce(lp.progress -> 'known', '{}'::jsonb) not in ('{}'::jsonb, '[]'::jsonb, 'null'::jsonb)))
    and not exists (
      select 1 from public.progress_checkins pc
      where pc.user_id = u.id
        and (pc.checkins <> '[]'::jsonb or pc.body_measures <> '{}'::jsonb));
$$;

-- ── the run ────────────────────────────────────────────────────────────────────
-- p_dry_run = true counts and logs, deletes nothing.
create or replace function public.anon_cleanup_run(p_dry_run boolean default false)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Every table outside auth that references auth.users, with the column. Keep in step with
  -- anon_cleanup_candidates: a table here must be checked there (rule 4 or 5).
  known constant text[] := array[
    'public.ai_usage.user_id', 'public.ai_usage_lifetime.user_id', 'public.bloodwork_draws.user_id', 'public.coach_events.user_id',
    'public.creator_redemptions.user_id', 'public.custom_compounds.user_id', 'public.custom_exercises.user_id',
    'public.custom_symptoms.user_id', 'public.cycles.user_id', 'public.demographics.user_id', 'public.dm_messages.user_id',
    'public.dose_logs.user_id', 'public.entitlements.user_id', 'public.habit_events.user_id', 'public.injection_logs.user_id',
    'public.learn_progress.user_id', 'public.lift_sessions.user_id', 'public.nutrition_custom_foods.user_id',
    'public.nutrition_logs.user_id', 'public.nutrition_prefs.user_id', 'public.post_comments.user_id', 'public.profiles.id',
    'public.progress_checkins.user_id', 'public.progress_measurements.user_id', 'public.progress_photos.user_id',
    'public.push_tokens.user_id', 'public.referral_codes.user_id', 'public.referral_rewards.referrer_id',
    'public.referrals.referred_id', 'public.referrals.referrer_id', 'public.side_effects.user_id', 'public.site_logs.user_id',
    'public.site_rest_periods.user_id', 'public.social_friends.user_id', 'public.social_posts.user_id', 'public.stacks.user_id',
    'public.symptom_entries.user_id', 'public.user_settings.user_id', 'public.weight_entries.user_id'];
  actual text[];
  n integer;
begin
  -- collate "C" on both sides: catalog names sort in C, the literals in the database collation.
  select coalesce(array_agg(t collate "C" order by t collate "C"), '{}') into actual
  from (
    select ns.nspname || '.' || cl.relname || '.' || a.attname as t
    from pg_constraint c
    join pg_class cl on cl.oid = c.conrelid
    join pg_namespace ns on ns.oid = cl.relnamespace
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.contype = 'f'
      and c.confrelid = 'auth.users'::regclass
      and c.connamespace <> 'auth'::regnamespace
  ) fk;

  if actual is distinct from (select array_agg(k collate "C" order by k collate "C") from unnest(known) k) then
    insert into public.anon_cleanup_runs (dry_run, deleted, status) values (p_dry_run, 0, 'schema_changed');
    return 0;
  end if;

  select count(*) into n from public.anon_cleanup_candidates();
  if n > 500 then
    insert into public.anon_cleanup_runs (dry_run, deleted, status) values (p_dry_run, 0, 'over_cap');
    return 0;
  end if;

  if not p_dry_run and n > 0 then
    with gone as (
      delete from auth.users where id in (select public.anon_cleanup_candidates()) returning 1
    )
    select count(*) into n from gone;
  end if;

  insert into public.anon_cleanup_runs (dry_run, deleted, status) values (p_dry_run, n, 'ok');
  return n;
end;
$$;

-- Server only: never callable from the app.
revoke all on function public.anon_cleanup_candidates() from public, anon, authenticated;
revoke all on function public.anon_cleanup_run(boolean) from public, anon, authenticated;
grant execute on function public.anon_cleanup_candidates() to service_role;
grant execute on function public.anon_cleanup_run(boolean) to service_role;
