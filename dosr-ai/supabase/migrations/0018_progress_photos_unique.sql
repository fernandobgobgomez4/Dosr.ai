-- 0018: progress_photos unique (user_id, local_id) — enables upsert-based photo sync.
-- The push path mirrors the app's local photos to the cloud and must be able to
-- upsert keyed on the app-side identity: one row per user per local_id (the
-- `p_<ts>` id minted on-device). This composite UNIQUE gives that pair a conflict
-- target so `upsert(..., { onConflict: 'user_id,local_id' })` replaces in place
-- instead of inserting duplicates on every sync — and avoids the orphan-prone
-- delete-then-insert replace-all used by the text-only progress tables.
-- Idempotent: guarded so re-running in the Supabase SQL editor is a no-op.

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'progress_photos_user_local_unique'
  ) then
    alter table public.progress_photos
      add constraint progress_photos_user_local_unique unique (user_id, local_id);
  end if;
end $$;
