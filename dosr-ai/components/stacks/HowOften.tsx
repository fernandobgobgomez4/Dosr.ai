// "How often?" — the one schedule choice shown wherever a compound joins a stack without one
// (onboarding's compound step, Library's Add to stack, Home's "Set how often" button).
// The values are the Stacks editor's own frequency strings (app/more/stacks.tsx FREQ_OPTIONS), so
// lib/streak getScheduledOn, reminders, Next up and the Hand read them with no new code.
// Nothing is pre-selected: the user picks, or leaves it for later ('' = "No schedule set").
import React from 'react';
import { ScrollView } from 'react-native';
import { Btn, Chip, Chips, Sheet, SheetTitle, useSheetHandle } from '../nutrition/kit';
import type { Protocol } from '../../lib/AppDataContext';
import { SPACE } from '../../lib/theme';

export const HOW_OFTEN: { freq: string; label: string }[] = [
  { freq: 'Daily', label: 'Daily' },
  { freq: 'Every other day', label: 'Every other day' },
  { freq: '2x weekly', label: '2x a week' },
  { freq: 'Weekly', label: 'Weekly' },
];

/** The analytics label for a picked frequency (a fixed set, never free text). */
export const freqId = (freq: string) => HOW_OFTEN.find((o) => o.freq === freq)?.label ?? 'other';

/**
 * One row of choices. Tapping the picked one again clears it (back to "later").
 * `onCustom` adds a Custom chip (the full Stacks editor). `scroll` keeps it one line (onboarding rows).
 */
export function HowOftenRow({
  value,
  onPick,
  onCustom,
  scroll,
  height = 36,
}: {
  value: string;
  onPick: (freq: string) => void;
  onCustom?: () => void;
  scroll?: boolean;
  height?: number;
}) {
  const chips = (
    <>
      {HOW_OFTEN.map((o) => (
        <Chip
          key={o.freq}
          label={o.label}
          on={value === o.freq}
          height={height}
          onPress={() => onPick(value === o.freq ? '' : o.freq)}
        />
      ))}
      {onCustom ? <Chip key="custom" label="Custom" height={height} onPress={onCustom} /> : null}
    </>
  );
  if (!scroll) return <Chips>{chips}</Chips>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: SPACE.sm }}>
      {chips}
    </ScrollView>
  );
}

/** Home's ask: how often for one compound, with Custom (Stacks editor) and Later. */
export function HowOftenSheet({
  compound,
  onPick,
  onCustom,
  onClose,
}: {
  compound: string;
  onPick: (freq: string) => void;
  onCustom: () => void;
  onClose: () => void;
}) {
  const sheetH = useSheetHandle(); // Later falls the sheet away (E5 confirm moments)
  return (
    <Sheet onClose={onClose} handle={sheetH} footer={<Btn label="Later" onPress={() => sheetH.drop(onClose)} size="lg" />}>
      <SheetTitle title={compound} sub="How often do you take it?" onClose={onClose} />
      <HowOftenRow value="" onPick={(f) => f && onPick(f)} onCustom={onCustom} height={40} />
    </Sheet>
  );
}

/** The first stack item with no schedule yet ('' = not picked), for Home's button. */
export function firstUnscheduled(protocols: Protocol[] | null | undefined): { stackId: number; compound: string } | null {
  for (const p of protocols || []) {
    const it = (p.items || []).find((i) => i.freq === '');
    if (it) return { stackId: p.id, compound: it.compound };
  }
  return null;
}

/** The stack's items with this compound's schedule set (the unscheduled row only). */
export function withFreq(stack: Protocol, compound: string, freq: string): Protocol['items'] {
  return (stack.items || []).map((it) => (it.compound === compound && it.freq === '' ? { ...it, freq } : it));
}
