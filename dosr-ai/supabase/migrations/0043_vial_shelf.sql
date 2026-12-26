-- 0043: My vials, saved to the account (12-26). Until now the shelf lived only on the phone, so a new
-- phone or a reinstall started it empty. One small JSON value per user on the existing user_settings row,
-- like gym_plan (0033): { vials, gone, mixes }. Its own rows, own-row rules and account deletion already
-- cover it. No new table, so 0041's pinned list of tables still matches.
-- Until this runs, the app's reads fail quietly and vials stay on the phone, as before.
-- Touches no rows. Safe to re-run.
set lock_timeout = '5s';
alter table public.user_settings add column if not exists vial_shelf jsonb;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'user_settings_vial_shelf_small') then
    alter table public.user_settings add constraint user_settings_vial_shelf_small
      check (vial_shelf is null or (jsonb_typeof(vial_shelf) = 'object' and pg_column_size(vial_shelf) <= 262144));
  end if;
end $$;
