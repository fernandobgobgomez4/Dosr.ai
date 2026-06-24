-- 0019: user-images Storage bucket + per-user RLS policies.
-- Documents already-live state (the bucket + policies were created in the
-- Supabase dashboard during Part 1 of the image work). This file exists for
-- repo-reproducibility — like 0016 did for the profiles policies — so a fresh
-- project rebuild reproduces the bucket and its access rules from source.
--
-- Verified live: bucket `user-images` is PRIVATE (objects require a signed URL),
-- and every object is namespaced <uid>/<folder>/<file>. The first path segment
-- (the uid) gates all access: (storage.foldername(name))[1] = auth.uid()::text.
--
-- RLS on storage.objects is enabled by Supabase by default, so it is not
-- re-declared here. Idempotent: the bucket insert is on-conflict-do-nothing and
-- the policies are drop-if-exists then create, so re-running in the Supabase SQL
-- editor is a safe no-op.

-- Private bucket — public = false means objects are not readable without a
-- short-lived signed URL (minted by storageUploads.getSignedImageUrl).
insert into storage.buckets (id, name, public)
values ('user-images', 'user-images', false)
on conflict (id) do nothing;

-- Per-user folder isolation: a storage.objects row belongs to the caller only
-- when the first path segment equals their uid. Path shape is <uid>/<folder>/<file>,
-- so (storage.foldername(name))[1] is the uid. service_role bypasses RLS, so the
-- delete-account Edge Function can still clean up any user's folder.

drop policy if exists "Users can read own images" on storage.objects;
create policy "Users can read own images"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'user-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can upload own images" on storage.objects;
create policy "Users can upload own images"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'user-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can update own images" on storage.objects;
create policy "Users can update own images"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'user-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'user-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can delete own images" on storage.objects;
create policy "Users can delete own images"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'user-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
