// The four scored areas (Strength, Body, Fuel, Stack): each one's score, colour, status and change, from the
// engine (score.ts). The part pages (/more/blade) and Share my week read them.
import { useMemo } from 'react';
import { useTheme } from '../ThemeContext';
import { partColors } from '../theme';
import { localDateStr, parseLocalDate } from '../dates';
import { useProgress } from './useProgress';
import { dosesOnSchedule, statusWord, type BladeId, type BladeResult } from './score';

export type Area = 'strength' | 'body' | 'fuel' | 'stack';
export const NAME: Record<Area, string> = { strength: 'Strength', body: 'Body', fuel: 'Fuel', stack: 'Stack' };
const dayMinus = (date: string, n: number) => { const d = parseLocalDate(date); d.setDate(d.getDate() - n); return localDateStr(d); };
const pct = (v: number | null) => (v == null ? null : Math.round(v * 100));
/** "▲ 3 this week" / "Even this week": the change line. */
export const arrow = (d: number | null, unit = '') => (d == null || d === 0 ? 'Even this week' : `${d > 0 ? '▲' : '▼'} ${Math.abs(d)}${unit} this week`);

export type CardData = {
  id: Area;
  color: string;
  score: number | null;
  /** '/100' for a scored area; Stack reads as a share of doses on time. */
  pctScore: boolean;
  delta: number | null;
  status: string | null;
  blade: BladeResult | null;
};

/** The four areas' numbers, read by the part pages and Share my week (E12). */
export function useDeck() {
  const P = useProgress();
  const { accentKey } = useTheme();
  const today = P.input.today || localDateStr();
  const pc = partColors(accentKey);
  const blade = (id: BladeId) => P.now.blades.find((b) => b.id === id) ?? null;
  const sched = useMemo(() => pct(dosesOnSchedule(P.input.doses, P.input.protocols, today)), [P.input.doses, P.input.protocols, today]);
  const weekAgo = dayMinus(today, 7);
  const schedBefore = useMemo(
    () => pct(dosesOnSchedule(P.input.doses.filter((d) => (d.date || '').slice(0, 10) <= weekAgo), P.input.protocols, weekAgo)),
    [P.input.doses, P.input.protocols, weekAgo],
  );
  const scored = (id: 'strength' | 'body' | 'fuel', part: 'lift' | 'water' | 'food'): CardData => {
    const b = blade(id);
    const s = b?.score ?? null;
    return { id, color: pc[part], score: s == null ? null : Math.round(s), pctScore: false, delta: P.blades[id], status: s == null ? null : b?.state === 'stale' ? 'Out of date' : statusWord(s), blade: b };
  };
  const cards: CardData[] = [
    scored('strength', 'lift'),
    scored('body', 'water'),
    scored('fuel', 'food'),
    {
      id: 'stack', color: pc.dose, score: sched, pctScore: true,
      delta: sched != null && schedBefore != null ? sched - schedBefore : null,
      status: sched == null ? null : sched >= 90 ? 'On schedule' : sched >= 70 ? 'Mostly' : 'Slipping',
      blade: blade('consistency'),
    },
  ];
  return { P, today, cards };
}
