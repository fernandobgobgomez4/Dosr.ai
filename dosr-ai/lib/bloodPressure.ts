// Blood pressure log (his call 11-03: on Home in TRT mode, a weekly reminder
// anyone can switch on). Stored on the phone per account; not synced yet
// (needs a table + migration, like every other synced log).
import { useCallback } from 'react';
import { usePersistentState } from './storage';
import { scopedKey, useLocalUserId } from './localUserId';

export type BPEntry = { id: string; date: string; time: string; sys: number; dia: number };

/**
 * The American Heart Association's adult categories (2017). Shown as "which
 * range this reading falls in", never as a diagnosis. Crisis = get care now.
 */
export function bpCategory(sys: number, dia: number): { label: string; tone: 'ok' | 'warn' | 'high' | 'crisis' } {
  if (sys > 180 || dia > 120) return { label: 'Crisis range: get care now', tone: 'crisis' };
  if (sys >= 140 || dia >= 90) return { label: 'Stage 2 range', tone: 'high' };
  if (sys >= 130 || dia >= 80) return { label: 'Stage 1 range', tone: 'warn' };
  if (sys >= 120) return { label: 'Elevated range', tone: 'warn' };
  return { label: 'Normal range', tone: 'ok' };
}

export const BP_TONE: Record<ReturnType<typeof bpCategory>['tone'], string> = {
  ok: '#10b981',
  warn: '#f59e0b',
  high: '#ef4444',
  crisis: '#ef4444',
};

export function useBloodPressure() {
  const { userId } = useLocalUserId();
  const [entries, setEntries] = usePersistentState<BPEntry[]>(scopedKey('bpEntries', userId), []);
  const add = useCallback(
    (e: Omit<BPEntry, 'id'>) => setEntries((p) => [{ ...e, id: `bp_${Date.now()}` }, ...p].slice(0, 500)),
    [setEntries],
  );
  const remove = useCallback((id: string) => setEntries((p) => p.filter((x) => x.id !== id)), [setEntries]);
  return { entries, add, remove, latest: entries[0] ?? null };
}
