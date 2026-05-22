-- Phase 2 — profile sync.
-- Adds the three profile fields the app stores locally but that don't yet
-- exist on the `profiles` table:
--   nickname               — how the app addresses the user
--   bio                    — profile bio text
--   username_last_changed  — epoch-ms timestamp of the last @handle change
--                            (the app enforces a 14-day cooldown off this)
--
-- Run this in the Supabase SQL editor. `add column if not exists` makes it
-- safe to re-run. Existing row-level-security policies on `profiles` already
-- cover these new columns, so no policy changes are needed.

alter table public.profiles
  add column if not exists nickname text,
  add column if not exists bio text,
  add column if not exists username_last_changed bigint;
