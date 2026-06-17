// Streak + schedule helpers — pure functions, no React. Ported from the web
// build (App.jsx.txt:3523+, 3871+).
import type { Protocol } from './AppDataContext';

export type Dose = {
  id: number;
  peptide: string;
  amount?: string;
  unit?: string;
  dose?: string;
  date: string;
  time?: string;
  route?: string;
  notes?: string;
  site?: string; // injection-site id (when logged with a site); synced via 0014
};

export type StreakTier = {
  min: number;
  max: number;
  label: string;
  next: number | null;
};

// Milestone tiers: 1d / 7d / 1mo / 3mo / 6mo / 1yr.
export const STREAK_TIERS: StreakTier[] = [
  { min: 0, max: 0, label: 'Ember', next: 1 },
  { min: 1, max: 6, label: 'Spark', next: 7 },
  { min: 7, max: 29, label: 'Burning', next: 30 },
  { min: 30, max: 89, label: 'Blazing', next: 90 },
  { min: 90, max: 179, label: 'Inferno', next: 180 },
  { min: 180, max: 364, label: 'White hot', next: 365 },
  { min: 365, max: Infinity, label: 'Plasma', next: null },
];

export const streakTier = (n: number): StreakTier =>
  STREAK_TIERS.find((t) => n >= t.min && n <= t.max) || STREAK_TIERS[0];

// Day-based streak: consecutive days (ending today, or yesterday if no dose
// today yet) with at least one dose logged. Returns 0 if the last logged day
// is older than yesterday.
export function computeStreak(doses: Dose[]): number {
  if (!doses || doses.length === 0) return 0;
  const dateSet = new Set(doses.map((d) => d.date).filter(Boolean));
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  // LOCAL date key (YYYY-MM-DD). Using toISOString here would shift to the
  // previous/next calendar day in some timezones and miscount whether "today"
  // has a dose — which broke the streak from counting at all in those zones.
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const cursor = new Date(today);
  if (!dateSet.has(fmt(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!dateSet.has(fmt(cursor))) return 0;
  }
  let count = 0;
  while (dateSet.has(fmt(cursor))) {
    count++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}

export type ScheduledItem = {
  compound: string;
  dose: string;
  freq: string;
  slot: string;
  slots?: string[];
  stackName: string;
};

// Derive the compounds scheduled today from active stacks, deduped.
export function getScheduledToday(protocols: Protocol[]): ScheduledItem[] {
  if (!protocols || protocols.length === 0) return [];
  const today = new Date();
  const todayDow = today.getDay();
  const out = new Map<string, ScheduledItem>();

  protocols.forEach((stack) => {
    const startDate = stack.startDate ? new Date(stack.startDate) : today;
    const daysSinceStart = Math.max(
      0,
      Math.floor((today.getTime() - startDate.getTime()) / 86400000),
    );

    (stack.items || []).forEach((item: any) => {
      // Structured freq object: { type:"interval" } or { type:"weekday" }.
      if (item.freq && typeof item.freq === 'object') {
        if (item.freq.type === 'interval') {
          const dosesPerDay = Math.max(1, Math.floor(24 / item.freq.hoursBetween));
          const slots: string[] = [];
          for (let d = 0; d < dosesPerDay; d++) {
            const h = (item.freq.startHour || 8) + d * item.freq.hoursBetween;
            slots.push(`${String(h % 24).padStart(2, '0')}:00`);
          }
          if (!out.has(item.compound)) {
            out.set(item.compound, {
              compound: item.compound,
              dose: item.dose,
              freq: `Every ${item.freq.hoursBetween}h`,
              slot: dosesPerDay > 1 ? `${dosesPerDay}×/day` : 'anytime',
              slots,
              stackName: stack.name,
            });
          }
          return;
        }
        if (item.freq.type === 'weekday') {
          const todayKey = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][todayDow];
          if (item.freq.days?.includes(todayKey) && !out.has(item.compound)) {
            out.set(item.compound, {
              compound: item.compound,
              dose: item.dose,
              freq: `${item.freq.days.length}× weekly`,
              slot: 'anytime',
              stackName: stack.name,
            });
          }
          return;
        }
      }

      // Legacy string-based frequencies.
      const f = (item.freq || 'Daily').toLowerCase();
      let scheduled = false;
      let slot = 'anytime';
      if (f === 'daily' || f === '1x daily') scheduled = true;
      else if (f === 'am daily') {
        scheduled = true;
        slot = 'AM';
      } else if (f === 'pm daily') {
        scheduled = true;
        slot = 'PM';
      } else if (f === '2x daily') {
        scheduled = true;
        slot = 'AM/PM';
      } else if (f === '3x daily') {
        scheduled = true;
        slot = '3x';
      } else if (f === 'every other day' || f === 'eod') {
        scheduled = daysSinceStart % 2 === 0;
      } else if (f === '2x weekly') {
        scheduled = todayDow === 1 || todayDow === 4;
      } else if (f === '3x weekly') {
        scheduled = todayDow === 1 || todayDow === 3 || todayDow === 5;
      } else if (f === 'weekly') {
        scheduled = todayDow === 1;
      } else if (f === 'as needed') {
        scheduled = false;
      } else {
        scheduled = true;
      }

      if (scheduled && !out.has(item.compound)) {
        out.set(item.compound, {
          compound: item.compound,
          dose: item.dose,
          freq: item.freq,
          slot,
          stackName: stack.name,
        });
      }
    });
  });
  return [...out.values()];
}
