-- 0036: full nutrient data on food logs and custom foods (1.0.9, Fernando: "as specific as
-- possible from the database"). Keys and units: lib/foodNutrients.ts (sodium mg, sugars g,
-- vitamin D mcg, ...). A nutrient the source didn't report is absent from the object, never 0.
--
--   nutrition_logs.nutrients          <- FoodLog.nut: the food's nutrients when it was logged,
--                                        per ONE base serving (the app multiplies by servings)
--   nutrition_custom_foods.nutrients  <- Food.nut: per one `serv` of the row
--   nutrition_custom_foods.fdc_id     <- Food.fdcId: the USDA FoodData Central id it came from
--   nutrition_custom_foods.source     <- Food.source: 'usda' | 'off' | 'custom'
--
-- All new columns are nullable with no default: existing rows stay exactly as they are and read
-- as "not known". Older app versions never name these columns, so their upserts leave them
-- alone. Until this runs, the new app sends rows without them (it checks first), so nothing
-- breaks; nutrients then live on the phone only and go up on the first launch after this runs.
--
-- RLS on both tables (0010) already scopes every row to its owner: nothing to add.
--
-- Run this in the Supabase SQL editor. Idempotent and safe to re-run.

alter table public.nutrition_logs
  add column if not exists nutrients jsonb;

alter table public.nutrition_custom_foods
  add column if not exists nutrients jsonb,
  add column if not exists fdc_id bigint,
  add column if not exists source text;

-- An object of numbers, small (about 33 keys at most: ~1 KB). The cap stops a bad client from
-- parking megabytes in a row.
alter table public.nutrition_logs drop constraint if exists nutrition_logs_nutrients_obj;
alter table public.nutrition_logs add constraint nutrition_logs_nutrients_obj
  check (nutrients is null or (jsonb_typeof(nutrients) = 'object' and pg_column_size(nutrients) <= 4096));

alter table public.nutrition_custom_foods drop constraint if exists nutrition_custom_foods_nutrients_obj;
alter table public.nutrition_custom_foods add constraint nutrition_custom_foods_nutrients_obj
  check (nutrients is null or (jsonb_typeof(nutrients) = 'object' and pg_column_size(nutrients) <= 4096));

alter table public.nutrition_custom_foods drop constraint if exists nutrition_custom_foods_source_ok;
alter table public.nutrition_custom_foods add constraint nutrition_custom_foods_source_ok
  check (source is null or source in ('usda', 'off', 'custom'));

-- Let the API see the new columns now, not at its next schema reload.
notify pgrst, 'reload schema';
