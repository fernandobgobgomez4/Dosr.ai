-- 0044 (D10, 12-27). Two things the backup was missing. Touches no existing rows. Safe to re-run.
-- NOT RUN YET. Needs nothing from 0041 or 0043, and changes nothing they made.
--
-- 1. A compound's own start date, end date and dose steps inside a stack. They lived only on the phone, so a
--    new phone lost them. Text, not date: '' means "cleared on purpose", null means "never set, or written by
--    an older app", and the app keeps the phone's own value when it reads a null.
-- 2. user_settings.deleted_ids: which rows were deleted, by id, so a second phone removes exactly those and
--    never guesses. { "doses": { "<id>": <when, epoch seconds> }, ... }. Ids only, nothing about the row.
--    On the existing user_settings row (like gym_plan and vial_shelf): its own-row rules and account deletion
--    (on delete cascade) already cover it, and 0041's pinned list of tables still matches. Older apps never
--    name the column, so their saves leave it alone.
--
-- Until this runs: the app sends stacks without the new columns, and deletes work as they do today.
set lock_timeout = '5s';

alter table public.stacks
  add column if not exists item_start text,
  add column if not exists item_end   text,
  add column if not exists dose_steps text;

alter table public.user_settings add column if not exists deleted_ids jsonb;

-- Adds and removes ids for one list, for the signed-in user only. The row is locked while it merges, so two
-- phones saving at once both land. False = no settings row yet, nothing recorded. Keeps the newest 1,000 per list; a dropped one only means that a row
-- another phone still holds comes back.
create or replace function public.note_deletes(p_list text, p_add text[], p_clear text[])
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  cur jsonb;
  ids jsonb;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if p_list is null or p_list !~ '^[A-Za-z]{1,40}$' then raise exception 'bad list'; end if;
  if coalesce(cardinality(p_add), 0) > 1000 or coalesce(cardinality(p_clear), 0) > 1000 then raise exception 'too many ids'; end if;

  select us.deleted_ids into cur from public.user_settings us where us.user_id = uid for update;
  -- No settings row yet: nothing to hold it. (Making one here would read as "settings saved, all empty".)
  if not found then return false; end if;

  if jsonb_typeof(cur) is distinct from 'object' then cur := '{}'::jsonb; end if;
  ids := case when jsonb_typeof(cur -> p_list) = 'object' then cur -> p_list else '{}'::jsonb end;

  select coalesce(jsonb_object_agg(z.k, z.at), '{}'::jsonb) into ids
  from (
    select q.k, max(q.at) as at
    from (
      select e.key as k, case when jsonb_typeof(e.value) = 'number' then (e.value #>> '{}')::numeric else 0 end as at
      from jsonb_each(ids) e
      union all
      select a, floor(extract(epoch from now())) from unnest(p_add) a where a is not null and length(a) between 1 and 200
    ) q
    where not (q.k = any (coalesce(p_clear, '{}'::text[])))
    group by q.k
    order by 2 desc, 1 desc
    limit 1000
  ) z;

  update public.user_settings set deleted_ids = jsonb_set(cur, array[p_list], ids, true) where user_id = uid;
  return true;
end;
$$;

revoke all on function public.note_deletes(text, text[], text[]) from public, anon;
grant execute on function public.note_deletes(text, text[], text[]) to authenticated;

notify pgrst, 'reload schema';
