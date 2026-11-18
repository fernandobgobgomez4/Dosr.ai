-- 0033: Gym Mode plans (11-17). The plan (split, weekdays, lifts per day) is one small JSON value
-- per user, so it lives on the existing user_settings row. Safe to re-run.
alter table public.user_settings add column if not exists gym_plan jsonb;
