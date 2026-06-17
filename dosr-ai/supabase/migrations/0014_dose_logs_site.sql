-- 0014: add an optional injection-site column to dose_logs.
--
-- When a dose is logged with an injection site (Home → Log Dose, SubQ/IM), the
-- site id is now stored on the dose itself so it appears in the dose's own
-- History row — not just on the linked Sites log. Nullable: existing rows and
-- doses logged without a site stay null. RLS on dose_logs already scopes rows
-- by user_id, so this column inherits it (no new policy needed).
alter table public.dose_logs add column if not exists site text;
