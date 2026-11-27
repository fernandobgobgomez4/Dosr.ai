// Pharmacokinetics math — first-order single-compartment decay used by the
// Serum Levels chart. Ported verbatim from App.jsx:9171-9279.

import { cycleDay, type Dose } from './streak';
import type { Protocol, ProtocolItem } from './AppDataContext';
import { LIBRARY } from './compounds';
import { localDateStr, parseLocalDate } from './dates';
import { parseNum } from './numericField';

// ── Parsers ──────────────────────────────────────────────────────────────────
// Half-life strings: "~4h", "~30min", "~8d", "~13h", "~2wk" → hours.
export function parseHalfLife(str: string | undefined | null): number | null {
  if (!str) return null;
  const m = str.match(/(\d+(?:\.\d+)?)\s*(min|h|d|wk)/i);
  if (!m) return null;
  const n = parseNum(m[1]);
  const unit = m[2].toLowerCase();
  if (unit === 'min') return n / 60;
  if (unit === 'h') return n;
  if (unit === 'd') return n * 24;
  if (unit === 'wk') return n * 24 * 7;
  return null;
}

// Dose amount (e.g. "250", "mcg") → mg. IU uses a rough placeholder.
export function parseDoseToMg(amount: string | number, unit: string): number | null {
  const n = typeof amount === 'number' ? amount : parseNum(amount);
  if (isNaN(n)) return null;
  const u = (unit || 'mg').toLowerCase();
  if (u === 'mcg') return n / 1000;
  if (u === 'mg') return n;
  if (u === 'g') return n * 1000;
  if (u === 'iu') return n * 0.001; // approximation — depends on compound
  return n;
}

// Frequency text → doses per day.
export const FREQ_TO_PER_DAY: Record<string, number> = {
  Daily: 1,
  'AM daily': 1,
  'PM daily': 1,
  '1x daily': 1,
  '2x daily': 2,
  '3x daily': 3,
  '4x daily': 4,
  'Every other day': 0.5,
  EOD: 0.5,
  '2x weekly': 2 / 7,
  '3x weekly': 3 / 7,
  Weekly: 1 / 7,
  'Bi-weekly': 1 / 14,
  Monthly: 1 / 30,
  'As needed': 0,
};

/**
 * Doses a day for a stack item, read the way the scheduler reads it (lib/streak freqKey):
 * missing (an old item) = Daily; '' (not picked yet) or a frequency we can't read = 0, so it
 * isn't projected (it used to count as daily). Case and a trailing "(note)" don't matter.
 */
export function perDayOf(freq: ProtocolItem['freq'] | undefined | null): number {
  if (freq == null) return 1;
  if (typeof freq === 'object') {
    if (freq.type === 'interval' && freq.hoursBetween > 0) return 24 / freq.hoursBetween;
    if (freq.type === 'weekday' && Array.isArray(freq.days)) return freq.days.length / 7;
    return 0;
  }
  const k = String(freq).toLowerCase().trim().replace(/\s*\(.*\)$/, '');
  if (!k) return 0;
  // The templates' "PM" / "AM" / "Cycled (10 days)" are daily, as Home schedules them.
  if (k === 'pm' || k === 'am' || k === 'cycled') return 1;
  const hit = Object.keys(FREQ_TO_PER_DAY).find((key) => key.toLowerCase() === k || (k === 'biweekly' && key === 'Bi-weekly'));
  return hit ? FREQ_TO_PER_DAY[hit] : 0;
}

// ── Dose schedule + concentration math ───────────────────────────────────────
export type PKEvent = {
  compound: string;
  timeOffset: number; // hours from now (negative = past)
  doseMg: number;
  halfLife: number; // hours
  logged: boolean;
};

// Hours from `now` to local midnight starting day `key` (+ `addDays`), or null.
function hoursToDay(key: string | undefined, now: Date, addDays = 0): number | null {
  if (!key) return null;
  const d = parseLocalDate(key);
  if (isNaN(d.getTime())) return null;
  d.setDate(d.getDate() + addDays);
  return (d.getTime() - now.getTime()) / 3600000;
}

// Combine the user's logged doses with their active protocols' projected
// doses, filtered to the visible window. Same skip rule as the web build —
// protocol-projected doses within 12h of a real logged dose for the same
// compound are dropped so users don't see double-counting.
//
// Projected doses are FUTURE only (C7 #26): the past half of the chart is what
// was logged. They run on from the compound's last logged dose (else from now),
// and only inside the item's / stack's start..end (start + weeks). Half-lives
// come from the Library, then from `customCompounds` (C7 #28).
export function buildDoseSchedule(
  loggedDoses: Dose[],
  protocols: Protocol[],
  daysBack = 7,
  daysForward = 7,
  customCompounds: { name: string; hl?: string }[] = [],
  now: Date = new Date(),
): PKEvent[] {
  const events: PKEvent[] = [];
  const halfLifeOf = (name: string) =>
    parseHalfLife(LIBRARY.find((c) => c.name === name)?.hl ?? customCompounds.find((c) => c.name === name)?.hl);

  // Real logged doses
  (loggedDoses || []).forEach((d) => {
    if (!d.peptide || !d.amount) return;
    const todayStr = localDateStr(now);
    const dt = new Date(`${d.date || todayStr}T${d.time || '08:00'}:00`);
    const ageHours = (now.getTime() - dt.getTime()) / 3600000;
    if (ageHours > daysBack * 24 || ageHours < -daysForward * 24) return;
    const halfLife = halfLifeOf(d.peptide);
    const doseMg = parseDoseToMg(d.amount, d.unit || 'mg');
    if (!halfLife || !doseMg) return;
    events.push({
      compound: d.peptide,
      timeOffset: -ageHours,
      doseMg,
      halfLife,
      logged: true,
    });
  });

  // Protocol-projected doses
  (protocols || []).forEach((p) => {
    (p.items || []).forEach((item: ProtocolItem) => {
      const halfLife = halfLifeOf(item.compound);
      if (!halfLife) return;
      const m =
        typeof item.dose === 'string'
          ? item.dose.match(/(\d+(?:\.\d+)?)\s*(mcg|mg|g|IU)/i)
          : null;
      if (!m) return;
      const doseMg = parseDoseToMg(m[1], m[2]);
      const perDay = perDayOf(item.freq);
      if (perDay === 0 || !doseMg) return;
      const intervalH = 24 / perDay;
      // Active range, the same one the streak and Home use: item start, else the
      // stack's; item end date (inclusive), else the stack's last week.
      const startKey = (item as { startDate?: string }).startDate ?? p.startDate;
      const endKey = (item as { endDate?: string }).endDate;
      const startH = hoursToDay(startKey, now) ?? -Infinity;
      const endH = endKey
        ? (hoursToDay(endKey, now, 1) ?? Infinity)
        : p.weeks && p.startDate
          ? (hoursToDay(p.startDate, now, p.weeks * 7) ?? Infinity)
          : Infinity;
      // Next dose after the last logged one (else now), never in the past.
      const lastLogged = events
        .filter((e) => e.compound === item.compound && e.logged && e.timeOffset <= 0)
        .reduce<number | null>((m, e) => (m == null || e.timeOffset > m ? e.timeOffset : m), null);
      let first = lastLogged == null ? 0 : lastLogged + intervalH;
      while (first < 0) first += intervalH;
      if (first < startH) first = startH;
      const last = Math.min(daysForward * 24, endH);
      for (let h = first; h <= last; h += intervalH) {
        const sameDayLogged = events.some(
          (e) =>
            e.compound === item.compound && e.logged && Math.abs(e.timeOffset - h) < 12,
        );
        if (sameDayLogged) continue;
        // An off week of an on/off cycle projects nothing (C8 #19).
        if (cycleDay(p, localDateStr(new Date(now.getTime() + h * 3600000)))?.rest) continue;
        events.push({
          compound: item.compound,
          timeOffset: h,
          doseMg,
          halfLife,
          logged: false,
        });
      }
    });
  });

  return events;
}

// Times to sample the curves at (C7 #27): an even grid of `n` across the window
// plus each dose time and a hair before it. A first-order bolus peaks at the
// dose, so short half-lives (GHRP-2 at 17 min) show their real peak instead of
// whatever grid point happened to land after a dose.
export function sampleTimes(events: PKEvent[], fromH: number, toH: number, n = 240): number[] {
  const ts: number[] = [];
  const step = (toH - fromH) / n;
  for (let i = 0; i <= n; i++) ts.push(fromH + i * step);
  for (const e of events) {
    if (e.timeOffset < fromH || e.timeOffset > toH) continue;
    ts.push(e.timeOffset);
    if (e.timeOffset - 1e-3 >= fromH) ts.push(e.timeOffset - 1e-3);
  }
  return [...new Set(ts)].sort((a, b) => a - b);
}

export type ConcentrationSample = {
  total: number;
  byCompound: Record<string, number>;
};

// First-order decay: C = (doseMg / weightKg) * exp(-ln2 * elapsed / halfLife).
// Doses with negative elapsed (haven't happened yet at time t) contribute 0.
export function concentrationAt(
  events: PKEvent[],
  t: number,
  weightKg = 80,
): ConcentrationSample {
  let total = 0;
  const byCompound: Record<string, number> = {};
  events.forEach((e) => {
    const elapsed = t - e.timeOffset;
    if (elapsed < 0) return;
    const k = Math.LN2 / e.halfLife;
    const c = (e.doseMg / weightKg) * Math.exp(-k * elapsed);
    total += c;
    byCompound[e.compound] = (byCompound[e.compound] || 0) + c;
  });
  return { total, byCompound };
}
