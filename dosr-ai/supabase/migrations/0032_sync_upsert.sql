-- 0032: one row per (user_id, local_id) on the 10 synced list tables, so the app can
-- upload only what changed (upsert + delete removed ids) instead of deleting every row
-- and re-inserting the whole history after each tap (perf + data safety, 11-14).
-- Same pattern as 0018 (progress_photos). Safe to re-run: every step is guarded.
--
-- Per table: (1) give any row with no local_id a stable one, (2) drop exact duplicates
-- of a local_id (keeps one), (3) add the unique constraint.
-- Not included on purpose: stacks (one row per item, no per-row id; small, rare edits),
-- weight_entries (no local_id), social tables (social is off).

do $$
declare
  t text;
  is_text boolean;
begin
  foreach t in array array[
    'dose_logs', 'nutrition_logs', 'nutrition_custom_foods', 'bloodwork_draws', 'custom_compounds',
    'lift_sessions', 'custom_exercises', 'site_logs', 'symptom_entries', 'custom_symptoms'
  ] loop
    select data_type = 'text' into is_text
      from information_schema.columns
     where table_schema = 'public' and table_name = t and column_name = 'local_id';

    -- (1) Rows with no local_id get one derived from their own uuid, so they stay put.
    if is_text then
      execute format($q$update public.%I set local_id = 'legacy_' || id::text where local_id is null$q$, t);
    else
      execute format($q$update public.%I set local_id = -(('x' || substr(md5(id::text), 1, 15))::bit(60)::bigint) where local_id is null$q$, t);
    end if;

    -- (2) Duplicate (user_id, local_id) pairs: keep one.
    execute format($q$
      delete from public.%I a
       using public.%I b
       where a.user_id = b.user_id and a.local_id = b.local_id and a.ctid < b.ctid
    $q$, t, t);

    -- (3) The conflict target for upsert(..., { onConflict: 'user_id,local_id' }).
    if not exists (select 1 from pg_constraint where conname = t || '_user_local_unique') then
      execute format('alter table public.%I add constraint %I unique (user_id, local_id)', t, t || '_user_local_unique');
    end if;
  end loop;
end $$;

-- Check: should list 10 rows.
select conname from pg_constraint where conname like '%\_user\_local\_unique' and conname <> 'progress_photos_user_local_unique' order by 1;
