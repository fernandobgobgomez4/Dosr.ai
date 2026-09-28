-- Store-update prompt — the switch behind components/UpdateNudge.tsx.
--   app_release ← one row per platform: the newest store version, and how hard
--                 to push anyone running an older one
--
-- WHY THIS EXISTS: an OTA only reaches the build it was made for. Once 1.0.3
-- ships, everything published from integration targets 1.0.3's runtime and
-- phones still on 1.0.2 stop receiving updates until their owner installs the
-- new build from the store. This row lets the app send them there.
--
-- HOW TO USE: only raise latest_version AFTER that version is live (approved
-- AND released) in that platform's store — otherwise the Update button opens a
-- store page that still serves the old build and the prompt reappears forever.
-- Apple and Google approve on different days, hence one row per platform.
--   mode 'off'   → nothing shown (default)
--   mode 'nudge' → dismissable sheet; "Not now" hides it for a day
--   mode 'block' → full screen, no way past it. For a broken old build only.
-- message is optional body copy; null uses the app's default wording.
--
--   update public.app_release set latest_version = '1.0.3', mode = 'nudge'
--   where platform = 'ios';
--
-- The client fails open: a missing table, a network error or an unparseable
-- version all mean "show nothing", so this can never lock anyone out by accident.
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

create table if not exists public.app_release (
  platform       text primary key check (platform in ('ios', 'android')),
  latest_version text not null,
  mode           text not null default 'off' check (mode in ('off', 'nudge', 'block')),
  message        text,
  updated_at     timestamptz not null default now()
);

alter table public.app_release enable row level security;

-- Read-only to every client, signed in or not: the prompt has to work on the
-- sign-in screen too, and nothing here is private. No write policy — changes
-- are made from the SQL editor / dashboard only.
drop policy if exists "app_release readable by all" on public.app_release;
create policy "app_release readable by all"
  on public.app_release for select
  to anon, authenticated
  using (true);

insert into public.app_release (platform, latest_version, mode)
values ('ios', '1.0.2', 'off'), ('android', '1.0.2', 'off')
on conflict (platform) do nothing;
