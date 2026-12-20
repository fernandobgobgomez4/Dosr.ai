// Today asks, C196 (his call, 12-20): ONE quiet line under the Hand, "Today · 2 of 4 done".
// It counts the Hand's own live cards with the Hand's own rule (done, else n reaches its goal; a goal-0
// card, the Ace on a rest day, neither counts nor blocks), the same rule as the Royal hand banner, so
// "all 4 done" and the banner always agree. No columns, no subs, no footnotes: the Hand and Next up
// carry the rest. (Before 12-20 this was the "scoreline" row, lab G6E2evRHENbqe6hJxn4nLL, T2 pick 12-03.)
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import type { HandPart } from './TodayHand';

export function TodayPlan({ parts }: { parts: Pick<HandPart, 'n' | 'goal' | 'done'>[] }) {
  const { colors } = useTheme();
  const live = parts.filter((p) => p.goal > 0);
  // One card is its own answer ("all 1 done" reads oddly; the banner also needs two): no line.
  if (live.length < 2) return null;
  const done = live.filter((p) => p.done ?? p.n >= p.goal).length;
  const all = done === live.length;
  const count = all ? `all ${live.length} done` : `${done} of ${live.length} done`;
  return (
    <Text
      maxFontSizeMultiplier={TEXT_SCALE_CAP}
      accessibilityLabel={`Today: ${count}`}
      style={[styles.line, { color: colors.mutedHi }]}
    >
      Today · <Text style={{ color: all ? colors.ink : colors.text, fontFamily: fonts.semibold }}>{count}</Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  line: { ...TYPE.rowSub, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
