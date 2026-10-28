-- Nutrition v2 sync — the Plate Planner's plan and the new water tracker.
--
-- Both used to live only on the phone, so a reinstall or a second device
-- started from defaults. Two jsonb docs on the existing per-user prefs row:
--
--   plan_v2   ← lib/nutritionPlan.ts NutritionPlan (phase, goal weight, meals,
--               training days)
--   water_v2  ← lib/water.ts { plan, day, history } (settings, today's drinks,
--               the last 14 days' totals)
--
-- Older app builds never read or write these columns, so they're unaffected.
-- RLS on nutrition_prefs (0010) already scopes the row to its owner.
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

alter table public.nutrition_prefs
  add column if not exists plan_v2 jsonb,
  add column if not exists water_v2 jsonb;
