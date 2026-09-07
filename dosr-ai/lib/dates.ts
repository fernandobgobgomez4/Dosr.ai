// Calendar-day helpers — the single source of truth for turning a moment into a
// day-key, and a day-key back into a Date.
//
// WHY THIS FILE EXISTS
// Two JS built-ins silently use UTC where the app means "the user's calendar
// day", and both were live in this codebase:
//
//   1. new Date().toISOString().split('T')[0]
//      Serializes *now* to UTC. For users behind UTC the UTC date rolls over
//      first — at 7:00 PM local in US Central, this returns TOMORROW. Every
//      "is this dose/food/symptom from today?" check then stops matching.
//
//   2. new Date('2026-07-31')
//      A bare YYYY-MM-DD string parses as UTC midnight (per spec), so rendering
//      it with toLocaleDateString() converts back to local and lands on the
//      PREVIOUS day for everyone in the Americas.
//
// Use localDateStr() wherever a day-key is produced, and parseLocalDate()
// wherever a stored day-key is turned back into a Date for display or math.
// Never use toISOString() for a calendar day — it is only correct for instants
// (created_at/updated_at timestamps), which is a different thing.

/** Device-LOCAL calendar day as 'YYYY-MM-DD'. Never UTC. */
export function localDateStr(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Parse a stored 'YYYY-MM-DD' day-key as LOCAL midnight (not UTC midnight, which
 * is what `new Date(s)` would give you). Use this before toLocaleDateString() or
 * any day-difference math against a stored date.
 *
 * Tolerates a full ISO timestamp ('2026-07-31T12:34:56.789Z') by taking its
 * local calendar day — some records store an instant where others store a day.
 * Returns an Invalid Date for unparseable input, so callers can isNaN()-check.
 */
export function parseLocalDate(s: string): Date {
  if (!s) return new Date(NaN);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return new Date(NaN);
  // If there's a time component, let Date parse it normally (it's an instant),
  // then collapse to that instant's LOCAL calendar day.
  if (s.length > 10) {
    const dt = new Date(s);
    if (!isNaN(dt.getTime())) {
      return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
    }
  }
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** Local day-key N days from `from` (negative = past). */
export function shiftDays(n: number, from: Date = new Date()): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  d.setDate(d.getDate() + n);
  return localDateStr(d);
}

/**
 * Whole LOCAL calendar days between two day-keys/instants (b - a).
 * Math.round absorbs the ≤1h skew a DST boundary puts between local midnights.
 */
export function daysBetween(a: string | Date, b: string | Date): number {
  const da = typeof a === 'string' ? parseLocalDate(a) : a;
  const db = typeof b === 'string' ? parseLocalDate(b) : b;
  if (isNaN(da.getTime()) || isNaN(db.getTime())) return 0;
  const ma = new Date(da.getFullYear(), da.getMonth(), da.getDate()).getTime();
  const mb = new Date(db.getFullYear(), db.getMonth(), db.getDate()).getTime();
  return Math.round((mb - ma) / 86400000);
}

/** The device's IANA timezone (e.g. 'America/Chicago'), or null if unavailable. */
export function deviceTimeZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}
