// Supabase Edge Function: food-search
// -----------------------------------------------------------------------------
// Food search with the API keys kept on the server. Two request shapes:
//
// v1 (every app up to 1.0.8; UNCHANGED, live phones depend on it):
//   Request  { query: string }
//   Response { foods: UsdaRow[] }   raw USDA whole-food rows (SR Legacy + Foundation); the app maps them
//            { error, reason }      HTTP 200, reason 'auth' | 'limit' | 'bad_query' | 'upstream' | 'off'
//
// v2 (food search v2, 12-07: brand foods + barcodes, honest failures):
//   Request  { v: 2, query: string }  or  { v: 2, barcode: string }
//   Response { v: 2, results: Ranked[], sources: { usda, off } }   (search)
//            { v: 2, result: Item | null, sources: { usda, off } }  (barcode)
//            { error, reason }  as v1
//   results = USDA (whole + Branded) and Open Food Facts, merged, deduped and ranked brand-first
//   (rank.ts). Each source is a plug-in (sources.ts). sources[x] = 'ok' | 'busy' | 'blocked':
//   the app says which one is down instead of showing an empty list.
//
// WHY on the server: a USDA key in the bundle is public, and Open Food Facts limits name search
// per IP. Here keys stay secret and a 24 h cache means "chicken breast" costs one call per warm
// instance, not one per user.
//
// DEPLOY (from dosr-ai/):
//   supabase functions deploy food-search --project-ref jkyqoatqlfdmfvhnebfj
// Secrets: USDA_API_KEY (required for USDA), FOOD_SEARCH_USER_HOURLY=120 (per user, 0 = kill
// switch), SENTRY_DSN (optional; defaults to the app's public DSN, alert.ts).
//
// CEILINGS: a USDA key allows ~1,000 requests/hour across ALL users; past that USDA blocks it for
// an hour (HTTP 429). Then this function stops asking USDA until the hour is over, serves the
// cache + Open Food Facts, says sources.usda = 'blocked', and tells Sentry (once an hour). It also
// warns Sentry when X-RateLimit-Remaining drops under 100. A v2 search spends 2 USDA calls (whole
// + Branded), a barcode 0-1. Before real growth: ask api.data.gov for a higher limit (free, by
// email), or mirror the Branded bulk file into the database.

// Deno.serve (built in) instead of std's serve: the bundler fetching the std library got HTTP 429
// on deploy (12-07). Deno.serve is the built-in std deprecated its serve in favour of; same handler.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';
import { rank, type Item } from './rank.ts';
import { makeSources, slimUsda, type BarcodeResult, type Health, type SearchResult } from './sources.ts';
import { alertOncePerHour } from './alert.ts';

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
// Sizes are estimates. 1.0.9 rows carry ~35 more nutrient numbers each (whole foods list most of
// them, Branded / Open Food Facts rows far fewer): ~5-15 KB per v1 query, ~40-60 KB per v2 query.
const CACHE_MAX = 1000; // v1 cap unchanged (only v2's below dropped 600 -> 400); ~15 MB at most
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

// ── USDA key health (per warm instance) ──────────────────────────────────────
// Blocked = USDA answered 429; it lifts the block an hour later, so we don't ask before then.
let usdaBlockedUntil = 0;
const usdaBlocked = () => Date.now() < usdaBlockedUntil;
function noteUsda(health: Health) {
  if (health !== 'blocked') return;
  usdaBlockedUntil = Date.now() + 3_600_000;
  alertOncePerHour('usda_blocked', 'USDA FoodData Central key is rate-limited (429): food search is serving cache + Open Food Facts for up to an hour.');
}
const sources = makeSources({
  usdaKey: USDA_API_KEY,
  onUsdaHeaders(remaining) {
    if (remaining != null && Number.isFinite(remaining) && remaining < 100) {
      alertOncePerHour('usda_low', `USDA FoodData Central key has ${remaining} requests left this hour.`, { remaining });
    }
  },
});
const weights = Object.fromEntries(sources.map((x) => [x.id, x.weight])) as Record<Item['source'], number>;
// v2's own cache: separate from v1's (no key can cross between the two shapes, and v2's bigger
// entries never push v1 rows out). A complete answer lives 24 h; a partial one (a source was
// down) 60 s, and "Try again" (fresh: true) skips a partial one, so the button really retries.
const PARTIAL_MS = 60 * 1000;
const CACHE_V2_MAX = 400; // ~40-60 KB each = ~25 MB at most (was 600 before the full nutrients)
const cacheV2 = new Map<string, { at: number; value: unknown[]; complete: boolean }>();
function rememberV2(key: string, value: unknown[], complete: boolean) {
  cacheV2.delete(key);
  if (cacheV2.size >= CACHE_V2_MAX) cacheV2.delete(cacheV2.keys().next().value as string); // oldest first
  cacheV2.set(key, { at: Date.now(), value, complete });
}
function cachedV2(key: string, fresh: boolean): unknown[] | null {
  const hit = cacheV2.get(key);
  if (!hit) return null;
  const age = Date.now() - hit.at;
  if (age > (hit.complete ? CACHE_MS : PARTIAL_MS) || (fresh && !hit.complete)) {
    cacheV2.delete(key);
    return null;
  }
  return hit.value;
}

async function searchV2(query: string) {
  const runs = await Promise.all(
    sources.map(async (src): Promise<[string, SearchResult]> => {
      if (src.id === 'usda' && (usdaBlocked() || !USDA_API_KEY)) return [src.id, { items: [], health: usdaBlocked() ? 'blocked' : 'busy' }];
      const r = await src.search(query);
      if (src.id === 'usda') noteUsda(r.health);
      return [src.id, r];
    }),
  );
  const health = Object.fromEntries(runs.map(([id, r]) => [id, r.health])) as Record<string, Health>;
  return { results: rank(runs.map(([, r]) => r.items), query, weights), health };
}

async function barcodeV2(code: string) {
  const health: Record<string, Health> = {};
  for (const src of sources) {
    if (!src.barcode) continue;
    if (src.id === 'usda' && (usdaBlocked() || !USDA_API_KEY)) {
      health[src.id] = usdaBlocked() ? 'blocked' : 'busy';
      continue;
    }
    const r: BarcodeResult = await src.barcode(code);
    if (src.id === 'usda') noteUsda(r.health);
    health[src.id] = r.health;
    if (r.item) return { result: r.item, health };
  }
  return { result: null, health };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only', reason: 'bad_query' }, 405);
  if (USER_HOURLY === 0) return json({ error: 'Food search is off', reason: 'off' });

  let body: any = null;
  try {
    body = await req.json();
  } catch {
    // fall through to bad_query
  }
  const v2 = body?.v === 2;
  const fresh = v2 && body?.fresh === true;
  // v1 with no USDA key: exactly as before (the phone then uses its DEMO_KEY fallback).
  if (!v2 && !USDA_API_KEY) return json({ error: 'Food search is off', reason: 'off' });

  const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: userData, error: userErr } = await authClient.auth.getUser();
  if (userErr || !userData?.user) return json({ error: 'Sign in to search', reason: 'auth' });
  const userId = userData.user.id;

  // ── v2 barcode ──
  if (v2 && typeof body?.barcode === 'string') {
    const code = body.barcode.replace(/\D/g, '');
    if (code.length < 8 || code.length > 14) return json({ error: 'Barcodes are 8 to 14 digits', reason: 'bad_query' });
    const key = `v2bc:${code}`;
    const hit = cachedV2(key, fresh);
    if (hit) return json({ v: 2, result: hit[0] ?? null, sources: hit[1] ?? {} });
    if (overLimit(userId)) return json({ error: 'Too many searches, try again soon', reason: 'limit' });
    const { result, health } = await barcodeV2(code);
    const complete = !!result || Object.values(health).every((h) => h === 'ok');
    rememberV2(key, [result, health], complete);
    return json({ v: 2, result, sources: health });
  }

  const query = typeof body?.query === 'string' ? body.query.trim().replace(/\s+/g, ' ').slice(0, 80) : '';
  if (query.length < 2) return json({ error: 'Type at least 2 letters', reason: 'bad_query' });

  // ── v2 search ──
  if (v2) {
    const key = `v2:${query.toLowerCase()}`;
    const hit = cachedV2(key, fresh);
    if (hit) return json({ v: 2, results: hit[0], sources: hit[1] });
    if (overLimit(userId)) return json({ error: 'Too many searches, try again soon', reason: 'limit' });
    const { results, health } = await searchV2(query);
    rememberV2(key, [results, health], Object.values(health).every((h) => h === 'ok'));
    return json({ v: 2, results, sources: health });
  }

  // ── v1 (unchanged for live phones: USDA whole foods, raw rows) ──
  const key = query.toLowerCase();
  const hit = cached(key);
  if (hit) return json({ foods: hit });

  if (overLimit(userId)) return json({ error: 'Too many searches, try again soon', reason: 'limit' });
  // While USDA has the key blocked, don't spend another call: the phone falls back to DEMO_KEY.
  if (usdaBlocked()) return json({ error: 'Food search is busy', reason: 'upstream' });

  try {
    const res = await fetch(`https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(USDA_API_KEY)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, dataType: ['SR Legacy', 'Foundation'], pageSize: 15 }),
      signal: AbortSignal.timeout(5_000), // the phone still has its DEMO_KEY fallback after this
    });
    const left = res.headers.get('x-ratelimit-remaining');
    if (left != null && left.trim() !== '' && Number.isFinite(Number(left)) && Number(left) < 100) alertOncePerHour('usda_low', `USDA FoodData Central key has ${left} requests left this hour.`, { remaining: Number(left) });
    if (res.status === 429) noteUsda('blocked');
    if (!res.ok) {
      console.error(`food-search: USDA ${res.status}`);
      return json({ error: 'Food search is busy', reason: 'upstream' });
    }
    const data = await res.json();
    const foods = (Array.isArray(data?.foods) ? data.foods : []).map(slimUsda);
    remember(key, foods);
    return json({ foods });
  } catch (e) {
    console.error('food-search: fetch failed', String(e));
    return json({ error: 'Food search is busy', reason: 'upstream' });
  }
});
