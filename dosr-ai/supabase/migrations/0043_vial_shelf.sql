-- 0043: My vials, saved to the account (12-26). Until now the shelf lived only on the phone, so a new
-- phone or a reinstall started it empty. One small JSON value per user on the existing user_settings row,
-- like gym_plan (0033): { vials, gone, mixes }. Its own rows, own-row rules and account deletion already
-- cover it. No new table, so 0041's pinned list of tables still matches.
-- Until this runs, the app's reads fail quietly and vials stay on the phone, as before.
-- It also teaches the anonymous-account cleanup (0041) that saved vials or mixes mean the account is in use.
-- Run 0041 first: this stops if it isn't there. Touches no rows. Safe to re-run.
set lock_timeout = '5s';
do $$
begin
  if to_regprocedure('public.anon_cleanup_candidates()') is null then
    raise exception 'run 0041 first';
  end if;
end $$;
alter table public.user_settings add column if not exists vial_shelf jsonb;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'user_settings_vial_shelf_small') then
    alter table public.user_settings add constraint user_settings_vial_shelf_small
      check (vial_shelf is null or (jsonb_typeof(vial_shelf) = 'object' and pg_column_size(vial_shelf) <= 262144));
  end if;
end $$;

-- 0041's list, word for word, plus the last rule. Its owner and grants stay as they are.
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
        and (pc.checkins <> '[]'::jsonb or pc.body_measures <> '{}'::jsonb))
    and not exists (
      select 1 from public.user_settings us
      where us.user_id = u.id
        and (coalesce(us.vial_shelf -> 'vials', '[]'::jsonb) not in ('[]'::jsonb, 'null'::jsonb)
          or coalesce(us.vial_shelf -> 'mixes', '[]'::jsonb) not in ('[]'::jsonb, 'null'::jsonb)));
$$;
