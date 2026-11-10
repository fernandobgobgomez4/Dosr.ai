// Pharmacokinetics math — first-order single-compartment decay used by the
// Serum Levels chart. Ported verbatim from App.jsx:9171-9279.

import type { Dose } from './streak';
import type { Protocol, ProtocolItem } from './AppDataContext';
import { LIBRARY } from './compounds';
import { localDateStr } from './dates';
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

// ── Dose schedule + concentration math ───────────────────────────────────────
export type PKEvent = {
  compound: string;
  timeOffset: number; // hours from now (negative = past)
  doseMg: number;
  halfLife: number; // hours
  logged: boolean;
};

// Combine the user's logged doses with their active protocols' projected
// doses, filtered to the visible window. Same skip rule as the web build —
// protocol-projected doses within 12h of a real logged dose for the same
// compound are dropped so users don't see double-counting.
export function buildDoseSchedule(
  loggedDoses: Dose[],
  protocols: Protocol[],
  daysBack = 7,
  daysForward = 7,
): PKEvent[] {
  const now = new Date();
  const events: PKEvent[] = [];

  // Real logged doses
  (loggedDoses || []).forEach((d) => {
    if (!d.peptide || !d.amount) return;
    const todayStr = localDateStr(now);
    const dt = new Date(`${d.date || todayStr}T${d.time || '08:00'}:00`);
    const ageHours = (now.getTime() - dt.getTime()) / 3600000;
    if (ageHours > daysBack * 24 || ageHours < -daysForward * 24) return;
    const cmp = LIBRARY.find((c) => c.name === d.peptide);
    const halfLife = parseHalfLife(cmp?.hl);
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
      const cmp = LIBRARY.find((c) => c.name === item.compound);
      const halfLife = parseHalfLife(cmp?.hl);
      if (!halfLife) return;
      const m =
        typeof item.dose === 'string'
          ? item.dose.match(/(\d+(?:\.\d+)?)\s*(mcg|mg|g|IU)/i)
          : null;
      if (!m) return;
      const doseMg = parseDoseToMg(m[1], m[2]);
      const freqKey = typeof item.freq === 'string' ? item.freq : '';
      const perDay = FREQ_TO_PER_DAY[freqKey] ?? 1;
      if (perDay === 0 || !doseMg) return;
      const intervalH = 24 / perDay;
      for (let h = -daysBack * 24; h <= daysForward * 24; h += intervalH) {
        const sameDayLogged = events.some(
          (e) =>
            e.compound === item.compound && e.logged && Math.abs(e.timeOffset - h) < 12,
        );
        if (sameDayLogged) continue;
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
