-- 0037: weight_entries.source (D27, 12-10, Fernando's call C4). A weigh-in imported from Apple
-- Health / Health Connect carries its source app's name on the phone (lib/health.ts); the cloud had
-- no column for it, so a reinstall or a second phone brought Health weights back looking hand-typed,
-- and the AI coach (which never receives Health weights: privacy policy) would then have seen them.
--
--   weight_entries.source  <- WeightEntry.source: the Health source name; null = typed in DOSR-AI
--
-- Nullable, no default: every existing row reads as typed by hand, exactly as today. Older app
-- versions never name the column. Until this runs, the new app sends rows without it (it checks
-- first, like 0036), so nothing breaks; the tag then lives on the phone only.
--
-- RLS on weight_entries (0007) already scopes every row to its owner: nothing to add.
--
-- Run this in the Supabase SQL editor BEFORE the 1.1 build reaches users. Idempotent.

alter table public.weight_entries
  add column if not exists source text;

notify pgrst, 'reload schema';
