-- Empty anonymous account cleanup (migration 0041, D4): anonymous accounts empty and unused for 30 days. Fernando's steps, in the Supabase SQL editor,
-- one block at a time, AFTER 0041 has been run.

-- 1. Dry run: counts who would go today and logs it. Deletes nothing.
select public.anon_cleanup_run(true);
select * from public.anon_cleanup_runs order by ran_at desc limit 5;

-- 2. Turn on pg_cron once (Dashboard → Integrations → Cron → Enable does the same).
create extension if not exists pg_cron with schema pg_catalog;

-- 3. The daily run, 09:15 UTC (4:15 AM Eastern). Re-running this replaces the job of the same name.
select cron.schedule('anon-cleanup-daily', '15 9 * * *', $$select public.anon_cleanup_run(false)$$);

-- Check it later: each run adds one row (status ok | schema_changed | over_cap).
select * from public.anon_cleanup_runs order by ran_at desc limit 14;

-- Stop it:
-- select cron.unschedule('anon-cleanup-daily');
