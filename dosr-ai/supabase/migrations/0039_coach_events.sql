-- E1 (12-17) — Kuma's observer: one row per coach-reply call.
--   coach_events ← written by the coach-reply Edge Function (service role) only.
--
-- WHY: until now a Kuma reply left no trace. An outage (dead key, Anthropic down) silently fell
-- back to the offline coach, and nobody could see cost, speed or how often the dose check fired.
--
-- What a row holds, always: outcome, model, prompt version, tokens in/out, latency, how many dose
-- amounts the dose check cut (count + reasons only, never the compound), and the size of what
-- was sent. These are service metrics, like ai_usage.
--
-- What a row holds ONLY when the secret COACH_LOG_CONTENT=true: the user's message, Kuma's reply
-- and the data summary Kuma saw. The privacy policy (12-10) doesn't yet say chats are kept on our
-- server for quality review, so that secret stays OFF until the policy says so. Until then the
-- three text columns stay null.
--
-- Rows go with the account: user_id cascades on auth delete (delete-account's step 3).
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run. Until it runs, coach-reply
-- keeps answering: a failed insert is logged and skipped, never shown to the user.

create table if not exists public.coach_events (
  id             bigint generated always as identity primary key,
  created_at     timestamptz not null default now(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  -- reply · guarded (the dose check cut something) · anthropic_error · empty · parse_error · global_cap
  outcome        text not null,
  model          text,
  prompt_version text,
  tier           text,                  -- free | pro, as the server resolved it
  input_tokens   int,
  output_tokens  int,
  latency_ms     int,                   -- time spent waiting on Anthropic
  context_chars  int,                   -- size of the data summary sent
  history_turns  int,
  guard_hits     int not null default 0,
  guard_reasons  text[],                -- out_of_range | no_study_data | no_compound
  error          text,
  -- Content: null unless COACH_LOG_CONTENT=true (see above).
  message        text,
  reply          text,
  context        text
);

create index if not exists coach_events_created_at_idx on public.coach_events (created_at desc);
create index if not exists coach_events_user_idx on public.coach_events (user_id, created_at desc);

-- RLS on, no policies: no app user can read or write this table. Only the service role
-- (the Edge Function, and Fernando in the dashboard) can.
alter table public.coach_events enable row level security;

-- Reading it: last 7 days at a glance.
--   select date_trunc('day', created_at) as day, outcome, count(*),
--          round(avg(latency_ms)) as avg_ms, sum(input_tokens) as tok_in, sum(output_tokens) as tok_out,
--          sum(guard_hits) as dose_cuts
--   from public.coach_events where created_at > now() - interval '7 days'
--   group by 1, 2 order by 1 desc, 2;
