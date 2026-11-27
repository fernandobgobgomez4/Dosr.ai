// Supabase Edge Function: food-search
// -----------------------------------------------------------------------------
// USDA FoodData Central whole-food search, with the API key kept on the server.
//
// WHY: the app used to call USDA straight from the phone. With no key in the
// bundle every phone fell back to the public DEMO_KEY (~30 searches/hour per IP
// address, and phones on one cell network often share an address), so food
// search would quietly stop for whole groups of users as DOSR-AI grows. A real
// key in the bundle would be worse: anyone could copy it and burn its limit for
// everyone. Here the key never leaves the server.
//
// DEPLOY (from dosr-ai/; one time):
//   1. Get a free key: https://fdc.nal.usda.gov/api-key-signup (personal email)
//   2. supabase secrets set USDA_API_KEY=<the key> --project-ref jkyqoatqlfdmfvhnebfj
//   3. supabase functions deploy food-search --project-ref jkyqoatqlfdmfvhnebfj
// Tunable without a redeploy:
//   supabase secrets set FOOD_SEARCH_USER_HOURLY=120   # per signed-in user, 0 = kill switch
//
// Request  { query: string }            (signed-in users only)
// Response { foods: UsdaRow[] }          raw USDA rows; the app maps them (lib/foodSearch.ts)
//          { error, reason }             HTTP 200, reason 'auth' | 'limit' | 'bad_query' | 'upstream' | 'off'
//          (POST only; anything else is a 405)
// Results are cached in memory per query for 24 h, so popular searches
// ("chicken breast") cost one USDA call per warm instance, not one per user.
//
// CEILINGS: a free USDA key allows ~1,000 requests/hour across ALL users. The per-user
// cap lives in each warm instance's memory, so it's 120/h per instance, not a hard cap.
// When either runs out the app falls back to DEMO_KEY (today's behaviour, never worse).
// Before real growth: ask api.data.gov for a higher limit on the key (free, by email).

import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const USDA_API_KEY = Deno.env.get('USDA_API_KEY') ?? '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

function intEnv(name: string, fallback: number): number {
  const raw = Deno.env.get(name);
  if (raw == null || raw.trim() === '') return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}
const USER_HOURLY = intEnv('FOOD_SEARCH_USER_HOURLY', 120);

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

// ── In-memory cache + per-user meter (per warm instance; best effort) ────────
const CACHE_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX = 1000; // ~1-2 KB per query after slim() = a few MB at most
const cache = new Map<string, { at: number; foods: unknown[] }>();
const meter = new Map<string, { hour: number; n: number }>();

function cached(key: string): unknown[] | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > CACHE_MS) {
    cache.delete(key);
    return null;
  }
  return hit.foods;
}
function remember(key: string, foods: unknown[]) {
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string); // oldest first
  cache.set(key, { at: Date.now(), foods });
}
function overLimit(userId: string): boolean {
  const hour = Math.floor(Date.now() / 3_600_000);
  const m = meter.get(userId);
  if (!m || m.hour !== hour) {
    if (meter.size > 10_000) meter.clear();
    meter.set(userId, { hour, n: 1 });
    return false;
  }
  m.n += 1;
  return m.n > USER_HOURLY;
}

// Only what lib/foodSearch.ts toUsdaFood() reads: kcal 208, protein 203, carbs 205, fat 204,
// fiber 291, and the energy fallbacks 957/958 (Atwater kcal, how Foundation Foods report it) and
// 268 (kJ). A raw SR Legacy row carries 50-140 nutrients; keeping them all would make each
// cached query ~100 KB and let the cache outgrow the function's memory (verifier 11-25).
const KEEP = new Set(['208', '957', '958', '268', '203', '205', '204', '291']);
function slim(r: any) {
  return {
    fdcId: r?.fdcId,
    description: typeof r?.description === 'string' ? r.description.slice(0, 200) : '',
    foodCategory: typeof r?.foodCategory === 'string' ? r.foodCategory.slice(0, 80) : '',
    foodNutrients: Array.isArray(r?.foodNutrients)
      ? r.foodNutrients
          .filter((n: any) => KEEP.has(String(n?.nutrientNumber)))
          .map((n: any) => ({ nutrientNumber: String(n.nutrientNumber), value: n?.value }))
      : [],
  };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only', reason: 'bad_query' }, 405);
  if (!USDA_API_KEY || USER_HOURLY === 0) return json({ error: 'Food search is off', reason: 'off' });

  const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: userData, error: userErr } = await authClient.auth.getUser();
  if (userErr || !userData?.user) return json({ error: 'Sign in to search', reason: 'auth' });

  let query = '';
  try {
    const body = await req.json();
    query = typeof body?.query === 'string' ? body.query.trim().replace(/\s+/g, ' ').slice(0, 80) : '';
  } catch {
    // fall through to bad_query
  }
  if (query.length < 2) return json({ error: 'Type at least 2 letters', reason: 'bad_query' });

  const key = query.toLowerCase();
  const hit = cached(key);
  if (hit) return json({ foods: hit });

  if (overLimit(userData.user.id)) return json({ error: 'Too many searches, try again soon', reason: 'limit' });

  try {
    const res = await fetch(`https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(USDA_API_KEY)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, dataType: ['SR Legacy', 'Foundation'], pageSize: 15 }),
      signal: AbortSignal.timeout(5_000), // the phone still has its DEMO_KEY fallback after this
    });
    if (!res.ok) {
      console.error(`food-search: USDA ${res.status}`);
      return json({ error: 'Food search is busy', reason: 'upstream' });
    }
    const data = await res.json();
    const foods = (Array.isArray(data?.foods) ? data.foods : []).map(slim);
    remember(key, foods);
    return json({ foods });
  } catch (e) {
    console.error('food-search: fetch failed', String(e));
    return json({ error: 'Food search is busy', reason: 'upstream' });
  }
});
