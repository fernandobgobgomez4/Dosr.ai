// A lesson's cover at any width, always 2:3. Until a lesson has its own art in lib/learn/covers.ts,
// it wears its home's deck art (assets/learn/deck-*.png, his artwork, 360×540 = the same 2:3) on
// the home's tint, as the Hand's deck cards on Learn do (E1 1.1.2: the drawn pip-in-a-ring
// placeholder was the "old cover" he still saw in Picked for you, TestFlight 51).
// Used by Moment cards (MomentCard: Picked for you, the loggers, the Log Dose save screen).
import React from 'react';
import { Image, View } from 'react-native';
import { useTheme } from '../../lib/ThemeContext';
import { partColors } from '../../lib/theme';
import { coverFor } from '../../lib/learn/covers';
import type { LearnFamily } from '../../lib/learn/types';
import { DECK_ART } from './LearnDecks';

/** The art's shape: width × 1.5. */
export const coverHeight = (w: number) => Math.round(w * 1.5);

/** A lesson's cover: its own art when it's in, else its home's deck art. */
export function LessonCover({ id, f, width }: { id: string; f: LearnFamily; width: number }) {
  const { colors, accentKey } = useTheme();
  const h = coverHeight(width);
  const art = coverFor(id);
  if (art) return <Image source={art} style={{ width, height: h }} resizeMode="cover" accessibilityIgnoresInvertColors />;
  return (
    <View style={{ width, height: h, backgroundColor: colors.card, overflow: 'hidden' }}>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: partColors(accentKey)[f.id], opacity: 0.18 }} />
      <Image source={DECK_ART[f.id]} style={{ width, height: h }} resizeMode="cover" accessibilityIgnoresInvertColors />
    </View>
  );
}
