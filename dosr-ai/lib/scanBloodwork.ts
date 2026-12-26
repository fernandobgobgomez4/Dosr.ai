// Lab-photo OCR client. Sends a captured bloodwork photo to the `scan-bloodwork`
// Supabase Edge Function (which calls Claude vision) and maps the result back to
// our marker ids.
//
// DEFERRED-INFRA NOTE: this only does real work once the Edge Function is
// deployed with an ANTHROPIC_API_KEY (see supabase/functions/scan-bloodwork).
// Until then every call returns null and the UI falls back to photo-guided
// manual entry — so the feature degrades gracefully instead of erroring.
import { supabase } from './supabase';
import { aiAllowed } from './aiConsent';
import { ALL_MARKERS } from './bloodworkPanels';
import { parseNum } from './numericField';

/** One result as the sheet printed it (E10): its number, unit and the lab's own range, all in the printed unit. */
export type ScannedValue = { value: number; unit?: string; low?: number; high?: number };

export type ScanResult = {
  values: Record<string, ScannedValue>;
  // 'ocr' = extracted by the proxy; 'unavailable' = proxy not deployed/failed,
  // caller should fall back to manual entry.
  source: 'ocr' | 'unavailable';
};

// The marker spec we ask the model to look for — id + human name + unit so it
// can match the many ways labs print each marker.
const MARKER_SPEC = ALL_MARKERS.map((m) => ({
  id: m.id,
  name: m.name,
  unit: m.unit,
}));

const num = (v: unknown): number => (typeof v === 'number' ? v : typeof v === 'string' ? parseNum(v) : NaN);
const opt = (v: unknown): number | undefined => {
  const n = num(v);
  return isFinite(n) && n >= 0 ? n : undefined;
};

// Coerce the model's JSON into a clean map, keeping only ids we know and values that parse to a positive number.
// Two shapes: { markerId: { value, unit, low, high } } (E10 function) and { markerId: number } (the function as
// deployed before E10: no unit, so the number is taken as being in the marker's own unit, as it always was).
function coerce(raw: unknown): Record<string, ScannedValue> {
  const out: Record<string, ScannedValue> = {};
  if (!raw || typeof raw !== 'object') return out;
  const known = new Set(ALL_MARKERS.map((m) => m.id));
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!known.has(k)) continue;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const o = v as Record<string, unknown>;
      const n = num(o.value);
      if (isNaN(n) || n <= 0) continue;
      const unit = typeof o.unit === 'string' && o.unit.trim() ? o.unit.trim().slice(0, 24) : undefined;
      const low = opt(o.low);
      const high = opt(o.high);
      // A printed range is in the same unit as the value (none printed = both taken as the marker's unit), and
      // only counts if it's a real range.
      const range = (low != null || high != null) && !(low != null && high != null && high <= low) ? { ...(low != null ? { low } : {}), ...(high != null ? { high } : {}) } : {};
      out[k] = { value: n, ...(unit ? { unit } : {}), ...range };
      continue;
    }
    const n = num(v);
    if (!isNaN(n) && n > 0) out[k] = { value: n };
  }
  return out;
}

/**
 * Scan a bloodwork photo. `base64` is the raw image data (no data: prefix).
 * Returns { source:'ocr', values } on success, or { source:'unavailable' }
 * when the proxy isn't deployed / errors / finds nothing — caller falls back to
 * manual entry. Never throws. The one route to scan-bloodwork: without this account's yes nothing is sent.
 */
export async function scanBloodworkPhoto(
  uid: string,
  base64: string,
  mime: string = 'image/jpeg',
): Promise<ScanResult> {
  try {
    if (!(await aiAllowed('bloodworkScanConsent', uid))) return { source: 'unavailable', values: {} };
    const { data, error } = await supabase.functions.invoke('scan-bloodwork', {
      // shape 2 = return { value, unit, low, high } per result (E10). Apps without it (1.0.7/1.0.8 binaries) get
      // bare numbers, the shape their coerce reads.
      body: { image: base64, mime, markers: MARKER_SPEC, shape: 2 },
      timeout: 60_000, // a lab report read is the slowest call; past this it's a dead connection
    });
    if (error) {
      console.warn('[scanBloodwork] edge function error:', error.message);
      return { source: 'unavailable', values: {} };
    }
    // The function returns { values: { markerId: { value, unit, low, high } } } (or bare numbers before E10).
    const values = coerce((data as { values?: unknown })?.values);
    if (Object.keys(values).length === 0) return { source: 'unavailable', values: {} };
    return { source: 'ocr', values };
  } catch (e) {
    console.warn('[scanBloodwork] call failed:', e instanceof Error ? e.message : e);
    return { source: 'unavailable', values: {} };
  }
}
