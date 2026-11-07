-- Reading the habit builder's proof signals (table: migrations/0029_habit_events.sql).
-- Paste one query at a time into the Supabase SQL editor. Read-only: nothing
-- here changes data. With few users, read these as direction, not statistics.
--
-- Set SHIP_DATE in query 6 to the day the habit builder reached users.

-- 1. Is it firing? Events per day, last 30 days.
select day, event, count(*) as users
from public.habit_events
where day >= current_date - 30
group by day, event
order by day desc, event;

-- 2. How do people seal the day? live = logged with Home open; false = from
--    the notification's Log it or another screen. Rising "false" share means
--    the one-tap notification habit is forming.
select (props->>'live')::boolean as live, count(*) as days_sealed
from public.habit_events
where event = 'day_sealed'
group by 1;

-- 3. Does the evening state save the day? Of evenings the card showed "still
--    open", how many got sealed that same day.
select
  count(*) as open_evenings,
  count(s.id) as saved,
  round(100.0 * count(s.id) / nullif(count(*), 0), 1) as saved_pct
from public.habit_events e
left join public.habit_events s
  on s.user_id = e.user_id and s.day = e.day and s.event = 'day_sealed'
where e.event = 'evening_open';

-- 4. Does welcome back bring people back? Shown, then any dose logged within
--    2 days.
select
  count(*) as shown,
  count(*) filter (where exists (
    select 1 from public.dose_logs d
    where d.user_id = w.user_id
      and d.log_date ~ '^\d{4}-\d{2}-\d{2}$'
      and d.log_date::date between w.day and w.day + 2
  )) as came_back
from public.habit_events w
where w.event = 'welcome_back';

-- 5. Do reminders tied to a moment help? Active dose days in the last 14 days,
--    people who set a moment vs people the habit card reached who didn't.
with reached as (
  select distinct user_id from public.habit_events
),
anchored as (
  select distinct user_id from public.habit_events where event = 'anchor_set'
),
active as (
  select user_id, count(distinct log_date) as active_days
  from public.dose_logs
  where log_date ~ '^\d{4}-\d{2}-\d{2}$' and log_date::date >= current_date - 14
  group by user_id
)
select
  case when a.user_id is not null then 'set a moment' else 'no moment' end as grp,
  count(*) as users,
  round(avg(coalesce(act.active_days, 0)), 1) as avg_active_days_of_14
from reached r
left join anchored a on a.user_id = r.user_id
left join active act on act.user_id = r.user_id
group by 1;

-- 6. The main one: day-7 and day-30 retention, before vs after the habit
--    builder. "Retained" = logged a dose on days 7-13 (or 30-36) after signup.
--    Only counts accounts old enough to be measured.
with params as (select date 'SHIP_DATE' as ship),
u as (
  select id, created_at::date as joined from auth.users
),
r as (
  select
    u.id,
    case when u.joined >= (select ship from params) then 'after' else 'before' end as cohort,
    u.joined,
    exists (select 1 from public.dose_logs d where d.user_id = u.id and d.log_date ~ '^\d{4}-\d{2}-\d{2}$'
            and d.log_date::date between u.joined + 7 and u.joined + 13) as d7,
    exists (select 1 from public.dose_logs d where d.user_id = u.id and d.log_date ~ '^\d{4}-\d{2}-\d{2}$'
            and d.log_date::date between u.joined + 30 and u.joined + 36) as d30
  from u
)
select
  cohort,
  count(*) filter (where joined <= current_date - 14) as d7_measurable,
  round(100.0 * count(*) filter (where d7 and joined <= current_date - 14)
        / nullif(count(*) filter (where joined <= current_date - 14), 0), 1) as d7_pct,
  count(*) filter (where joined <= current_date - 37) as d30_measurable,
  round(100.0 * count(*) filter (where d30 and joined <= current_date - 37)
        / nullif(count(*) filter (where joined <= current_date - 37), 0), 1) as d30_pct
from r
group by cohort
order by cohort desc;

-- 7. Who finished: people who reached 66 habit days.
select count(distinct user_id) as reached_66
from public.habit_events
where event = 'habit_day_66';
