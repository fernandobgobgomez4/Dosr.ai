// Lab-photo OCR client. Sends a captured bloodwork photo to the `scan-bloodwork`
// Supabase Edge Function (which calls Claude vision) and maps the result back to
// our marker ids.
//
// DEFERRED-INFRA NOTE: this only does real work once the Edge Function is
// deployed with an ANTHROPIC_API_KEY (see supabase/functions/scan-bloodwork).
// Until then every call returns null and the UI falls back to photo-guided
// manual entry — so the feature degrades gracefully instead of erroring.
import { supabase } from './supabase';
import { ALL_MARKERS } from './bloodworkPanels';
import { parseNum } from './numericField';

export type ScanResult = {
  values: Record<string, number>;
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

// Coerce the model's JSON ({ markerId: value }) into a clean numeric map,
// keeping only ids we know and values that parse to a positive number.
function coerce(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  const known = new Set(ALL_MARKERS.map((m) => m.id));
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!known.has(k)) continue;
    const n = typeof v === 'number' ? v : parseNum(String(v));
    if (!isNaN(n) && n > 0) out[k] = n;
  }
  return out;
}

/**
 * Scan a bloodwork photo. `base64` is the raw image data (no data: prefix).
 * Returns { source:'ocr', values } on success, or { source:'unavailable' }
 * when the proxy isn't deployed / errors / finds nothing — caller falls back to
 * manual entry. Never throws.
 */
export async function scanBloodworkPhoto(
  base64: string,
  mime: string = 'image/jpeg',
): Promise<ScanResult> {
  try {
    const { data, error } = await supabase.functions.invoke('scan-bloodwork', {
      body: { image: base64, mime, markers: MARKER_SPEC },
      timeout: 60_000, // a lab report read is the slowest call; past this it's a dead connection
    });
    if (error) {
      console.warn('[scanBloodwork] edge function error:', error.message);
      return { source: 'unavailable', values: {} };
    }
    // The function returns { values: { markerId: number } }.
    const values = coerce((data as { values?: unknown })?.values);
    if (Object.keys(values).length === 0) return { source: 'unavailable', values: {} };
    return { source: 'ocr', values };
  } catch (e) {
    console.warn('[scanBloodwork] call failed:', e instanceof Error ? e.message : e);
    return { source: 'unavailable', values: {} };
  }
}
