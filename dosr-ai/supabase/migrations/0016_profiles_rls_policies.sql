-- 0016: Capture profiles RLS policies into the repo.
-- These policies predate the repo and existed only in the Supabase dashboard.
-- Verified live (2026-06-22): RLS enabled = true; 3 policies (INSERT/SELECT/UPDATE), no DELETE policy.
-- profiles.id IS the auth user id (not a separate user_id FK), so the key check is auth.uid() = id.
-- No DELETE policy by design: account deletion is handled server-side (Edge Function), not via user-initiated delete.
-- Idempotent: drop-if-exists then create, so this is a no-op on the current DB and reproduces on a fresh rebuild.

alter table public.profiles enable row level security;

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles
  for insert
  to public
  with check (auth.uid() = id);

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles
  for select
  to public
  using (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles
  for update
  to public
  using (auth.uid() = id);
