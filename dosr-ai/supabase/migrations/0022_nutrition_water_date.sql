-- Water daily reset — adds the local day-key the `water` count belongs to.
--
-- `nutrition_prefs.water` is a single running counter with no date attached, so
-- it accumulated forever instead of resetting each day. `water_date` records the
-- user's LOCAL calendar day (YYYY-MM-DD) the count was last written on; the
-- client zeroes the counter whenever that day-key isn't today.
--
-- Deliberately NOT a per-day water history table — this is the minimum column
-- needed for the reset. Existing rows are left alone (no backfill): they get a
-- null water_date, which the client treats as "not today" and starts from 0.
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

alter table public.nutrition_prefs
  add column if not exists water_date text;
