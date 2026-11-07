-- Habit events — five small, private signals from the habit builder (weeks
-- 2-9 card, reminders, welcome back), so we can see whether it actually keeps
-- people logging. Read with supabase/queries/habit_events.sql.
--
--   habit_events ← at most ONE row per user, per event, per local day
--
-- WHAT IS RECORDED (and what never is):
--   day_sealed     first log of the day reached the habit card
--                  props: streak, habit_days, live (true = logged with Home up,
--                  false = logged elsewhere, e.g. the notification's Log it)
--   anchor_set     a reminder was tied to a daily moment
--                  props: anchor ('wake' | 'breakfast' | 'training' | 'dinner' | 'bed')
--   evening_open   after 8 PM, nothing logged yet, the card showed it
--                  props: streak, habit_days
--   welcome_back   the welcome back sheet showed after 4+ days away
--                  props: away (days), best (longest run)
--   habit_day_66   reached 66 habit days
-- Never any compound name, dose, note, health value or free text: props are
-- numbers, booleans and the anchor key only, capped at 1 KB.
--
-- WHO CAN DO WHAT: a signed-in user can insert rows for themselves only. No
-- client can read, change or delete any row (no select/update/delete policy),
-- so the data is only visible from the SQL editor. Rows go when the account
-- goes (on delete cascade).
--
-- The app writes with "insert, ignore duplicates", so repeats on the same day
-- are dropped by the unique index and the table stays small. Until this
-- migration runs, the app's inserts just fail quietly: nothing breaks.
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

create table if not exists public.habit_events (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  event       text not null,
  day         date not null,
  props       jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  constraint habit_events_event check (event in ('day_sealed', 'anchor_set', 'evening_open', 'welcome_back', 'habit_day_66')),
  constraint habit_events_props_small check (pg_column_size(props) <= 1024),
  constraint habit_events_props_object check (jsonb_typeof(props) = 'object')
);

create unique index if not exists habit_events_one_per_day
  on public.habit_events (user_id, event, day);
create index if not exists habit_events_event_day
  on public.habit_events (event, day);

alter table public.habit_events enable row level security;

-- Insert-only, own rows only. Deliberately no select/update/delete policy.
drop policy if exists habit_events_insert_own on public.habit_events;
create policy habit_events_insert_own
  on public.habit_events for insert
  to authenticated
  with check (auth.uid() = user_id);
