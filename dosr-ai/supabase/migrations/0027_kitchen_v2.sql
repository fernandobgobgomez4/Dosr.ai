-- Nutrition v2 Part 4 — pantry, recipes and the grocery list.
--
--   kitchen_v2  ← lib/kitchen.ts Kitchen { pantry, recipes, grocery, basket }
--
-- One jsonb doc on the existing per-user prefs row, next to plan_v2 / water_v2
-- (0026). Older app builds never read or write it. RLS from 0010 applies.
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

alter table public.nutrition_prefs
  add column if not exists kitchen_v2 jsonb;
