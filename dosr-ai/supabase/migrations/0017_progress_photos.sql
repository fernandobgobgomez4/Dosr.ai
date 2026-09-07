-- 0017: progress_photos — cloud sync for progress photos (previously local-only).
-- Modeled on custom_exercises (local_id-keyed, user_id-owned, many rows per user).
-- A progress photo stands alone: no FK to any measurement (none exists). date + weight_kg are denormalized snapshots.
-- photo_path holds the Supabase Storage path (from uploadImage); image bytes live in the user-images bucket, not here.

create table if not exists public.progress_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  local_id text not null,
  photo_path text not null,
  date text,
  weight_kg numeric,
  created_at timestamptz not null default now()
);

create index if not exists progress_photos_user_id_idx on public.progress_photos (user_id);

alter table public.progress_photos enable row level security;

drop policy if exists "Users can insert own progress_photos" on public.progress_photos;
create policy "Users can insert own progress_photos"
  on public.progress_photos for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can view own progress_photos" on public.progress_photos;
create policy "Users can view own progress_photos"
  on public.progress_photos for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can update own progress_photos" on public.progress_photos;
create policy "Users can update own progress_photos"
  on public.progress_photos for update to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can delete own progress_photos" on public.progress_photos;
create policy "Users can delete own progress_photos"
  on public.progress_photos for delete to authenticated
  using (auth.uid() = user_id);
