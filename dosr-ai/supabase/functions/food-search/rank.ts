// Food search v2: ranking + dedupe (pure; no Deno or network, so scripts/food-rank-check.mjs can run it).
// -----------------------------------------------------------------------------
// Every source hands back Items. rank() scores them against the query and merges the lists:
//   · words matched: the share of the query's words found in the name + brand (0-10)
//   · brand named:   a query word that is a BRAND word and is in the item's brand (+6), so
//                    "fairlife 2% milk" puts Fairlife's milk above generic milk and other brands'.
//                    A food word is never a brand word, even when a brand contains it: "chicken"
//                    is in a USDA whole-food name and in several brands' product names, so
//                    "Chicken of the Sea" gets no bonus on "chicken breast" (verifier 12-07).
//   · generic:       a USDA whole food (+2) when the query names no brand, so "chicken breast"
//                    still opens on the plain reference row, not a frozen-meal brand
//   · source weight: each source's own small nudge (sources.ts), the tie-breaker
// Duplicates (same barcode from two sources, or same brand + name) keep the higher score.

export type SourceId = 'usda' | 'off';

/** One food row from one source, raw enough that the app maps it with its existing code. */
export type Item = {
  source: SourceId;
  /** USDA SR Legacy / Foundation (a whole-food reference row), not a packaged product. */
  generic: boolean;
  name: string;
  brand: string;
  /** Barcode, digits only, when the source knows it. */
  code?: string;
  /** The source's own row (slimmed), mapped on the phone by lib/foodSearch.ts. */
  row: Record<string, unknown>;
};

export type Ranked = Item & { score: number };

const STOP = new Set(['the', 'and', 'with', 'of', 'a', 'an', 'in', 'for', 'oz', 'g']);

/** Lowercase, apostrophes dropped (dave's = daves), punctuation to spaces, % kept (2% milk). */
export const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9% ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const words = (q: string) => norm(q).split(' ').filter((w) => w.length > 1 && !STOP.has(w));

/** Barcodes compare without leading zeros: USDA pads to 14 digits, scanners read 12 (UPC-A) or 13 (EAN). */
export const barcodeKey = (code: string) => code.replace(/\D/g, '').replace(/^0+/, '');

/**
 * The query words that name a brand: in some packaged item's brand, and not a food word. A food
 * word is in a USDA whole-food name, or in the product names of 2+ brands that don't carry it.
 */
export function brandWords(items: Item[], qWords: string[]): string[] {
  const has = (hay: string, w: string) => ` ${norm(hay)} `.includes(` ${w}`);
  return qWords.filter((w) => {
    if (w.length < 3 || !items.some((i) => !i.generic && has(i.brand, w))) return false;
    if (items.some((i) => i.generic && has(i.name, w))) return false;
    const others = new Set(items.filter((i) => !i.generic && !has(i.brand, w) && has(i.name, w)).map((i) => norm(i.brand)));
    return others.size < 2;
  });
}

export function score(item: Item, qWords: string[], weight: number, brandQ: string[] = []): number {
  if (!qWords.length) return weight;
  const name = ` ${norm(item.name)} `;
  const brand = ` ${norm(item.brand)} `;
  const hay = `${name}${brand}`;
  // Whole-word hits count fully; a prefix ("chobani" in "chobanis") counts half.
  let hit = 0;
  for (const w of qWords) {
    if (hay.includes(` ${w} `)) hit += 1;
    else if (hay.includes(` ${w}`)) hit += 0.5;
  }
  const brandNamed = !item.generic && brandQ.some((w) => brand.includes(` ${w}`));
  // Tie-breaker: a name that says more than the query ("2% chocolate milk" for "2% milk") sits
  // just under one that says only what was asked.
  const extra = norm(item.name).split(' ').filter((w) => w && !qWords.includes(w)).length;
  return (hit / qWords.length) * 10 + (brandNamed ? 6 : 0) + weight - Math.min(1.5, extra * 0.15);
}

/**
 * Score, merge, dedupe, sort. `weights` = each source's tie-breaker. A query that names a brand
 * (some packaged result's brand matches a query word) turns the generic bonus off.
 */
export function rank(lists: Item[][], query: string, weights: Record<SourceId, number>, limit = 25): Ranked[] {
  const qWords = words(query);
  const all = lists.flat();
  const brandQ = brandWords(all, qWords);
  const scored = all.map((i) => ({ ...i, score: score(i, qWords, weights[i.source] ?? 0, brandQ) + (i.generic && !brandQ.length ? 2 : 0) }));
  scored.sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const out: Ranked[] = [];
  for (const i of scored) {
    const keys = [i.code ? `bc:${barcodeKey(i.code)}` : '', `nb:${norm(i.brand)}|${norm(i.name)}`].filter(Boolean);
    if (keys.some((k) => seen.has(k))) continue;
    keys.forEach((k) => seen.add(k));
    out.push(i);
    if (out.length >= limit) break;
  }
  return out;
}
