-- 0020: enforce unique usernames (case-insensitive).
-- profiles.username had NO uniqueness — two users could hold the same @handle
-- (the app upserts on `id`, and the sync push swallowed the error). This adds a
-- case-insensitive unique index so "Nando" and "nando" can't coexist.
--
-- `username` is nullable (pushProfile writes `username || null`, and users who
-- haven't set one yet are NULL), so the partial WHERE excludes NULLs — multiple
-- NULL usernames must not collide. Verified live: no existing unique constraint
-- and no existing duplicate usernames, so this applies cleanly.
--
-- Run this in the Supabase SQL editor. Idempotent (IF NOT EXISTS), safe to re-run.

create unique index if not exists profiles_username_lower_unique
  on public.profiles (lower(username))
  where username is not null;
