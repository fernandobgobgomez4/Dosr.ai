-- 0042: a stack can hold a compound the user made, which has no library id. The app sent null there and the
-- table refused it (23502), so the whole stack never backed up. Nothing reads this column back.
-- Touches no rows. Safe to re-run.
set lock_timeout = '5s';
alter table public.stacks alter column compound_id drop not null;
