// A Moment card (D6, his pick "A", 12-18): one lesson, cover first, in its home's colour. The
// line above the title says why it's here now ("You logged a shot"); without one it names the
// home. Used on the Log Dose save screen, at the end of each logger (FamilyLessonRow) and in
// Learn's "Picked for you", so a lesson looks like the same object everywhere: a book, not a row.
import React from 'react';
import { Text, View } from 'react-native';
import { Icon } from '../Icon';
import { Pressable } from '../Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { CARD_DEPTH } from '../../lib/depth';
import { fonts, partColors, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { familyById, familyOf } from '../../lib/learn/families';
import type { Lesson } from '../../lib/learn/types';
import { LessonCover } from './LessonCover';

export function MomentCard({ lesson, why, onPress, cover = 48 }: { lesson: Lesson; why?: string; onPress: () => void; cover?: number }) {
  const { colors, accentKey } = useTheme();
  const fam = familyOf(lesson);
  const home = familyById(fam);
  const tint = partColors(accentKey)[fam];
  if (!home) return null;
  return (
    <Pressable
      feel="dim"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${why ? `${why}. ` : ''}Lesson: ${lesson.title}, ${lesson.minutes} min`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.md,
        padding: SPACE.sm,
        paddingRight: SPACE.md,
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: `${tint}47`,
        borderRadius: RADIUS.md,
      }}
    >
      <View style={{ borderRadius: RADIUS.sm, overflow: 'hidden', borderWidth: 1, borderColor: colors.border }}>
        <LessonCover id={lesson.id} f={home} width={cover} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: SPACE.xs }}>
        {why ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs }}>
            <Icon name="spark" size={11} color={tint} strokeWidth={2.2} />
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ ...TYPE.caption, color: tint, flexShrink: 1 }}>{why}</Text>
          </View>
        ) : null}
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={2} style={{ ...TYPE.rowTitle, fontSize: SIZE.sm, color: colors.ink }}>
          {lesson.title}
        </Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: colors.mutedHi }}>
          {home.title.toUpperCase()} · {lesson.minutes} MIN
        </Text>
      </View>
      <Icon name="chevR" size={14} color={tint} strokeWidth={2.2} />
    </Pressable>
  );
}
