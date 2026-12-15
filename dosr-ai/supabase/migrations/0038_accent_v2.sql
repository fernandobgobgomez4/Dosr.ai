-- E21 (12-15) — the accent picked on 1.1+ builds.
--   user_settings.accent keeps a value older builds know (Emerald, or Violet), so a phone still on an
--   old build never reads an accent it can't draw. The real pick (Platinum, Steel, Violet, …) goes here.
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run. Until it runs, the app keeps
-- working: the new accent just stays on the phone it was picked on.

alter table public.user_settings add column if not exists accent_v2 text;
