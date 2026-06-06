-- Phase 4 — multi-image posts.
--
-- Adds `images text[]` to social_posts. The legacy `image text` column stays
-- for read-fallback compatibility with rows written before this migration;
-- new writes populate `images` and ALSO mirror the first element to `image`
-- so any older reader still surfaces the lead photo.
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

alter table public.social_posts add column if not exists images text[];
