// One quiet lesson row at the end of a card's logger (Learn families, option B, his 12-05 pick):
// the next unread lesson on that card's home path. Gone once the path is finished. Same dashed
// row as the First Week's lesson (components/home/FirstWeekGuide.tsx GuideLesson).
import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from '../Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, partColors, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useLessons } from '../../lib/learn/content';
import { familyById, nextGuided } from '../../lib/learn/families';
import { useLearnProgress } from '../../lib/learn/progress';
import type { Family } from '../../lib/learn/types';

// The sheet's close animation, then the lesson (WaterLite's "Other" does the same).
const LEAVE_MS = 300;

/** `onLeave` closes the sheet it sits in before the lesson opens; leave it out on a full screen. `style` places it (margins). */
export function FamilyLessonRow({ family, onLeave, style }: { family: Family; onLeave?: () => void; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const router = useRouter();
  const lessons = useLessons();
  const { stateOf } = useLearnProgress();
  const home = familyById(family);
  const lesson = home ? nextGuided(lessons, home, stateOf) : undefined;
  if (!lesson) return null;
  // A read lesson still waiting on its action opens on its end screen, as on the path screen.
  const open = () => router.push({ pathname: '/learn/[id]', params: stateOf(lesson) === 'half' ? { id: lesson.id, at: 'end' } : { id: lesson.id } });
  return (
    <Pressable
      feel="dim"
      onPress={() => {
        haptic('light');
        if (onLeave) {
          onLeave();
          setTimeout(open, LEAVE_MS);
        } else open();
      }}
      style={[styles.row, { borderColor: colors.borderHi }, style]}
      accessibilityRole="button"
      accessibilityLabel={`Lesson: ${lesson.title}, ${lesson.minutes} min`}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.title, { color: colors.ink }]} numberOfLines={2}>{lesson.title}</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.sub, { color: colors.mutedHi }]}>{lesson.minutes} min</Text>
      </View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.go, { color: partColors()[family] }]}>Open ›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 44, padding: SPACE.md, borderRadius: RADIUS.md, borderWidth: 1, borderStyle: 'dashed' },
  title: { fontSize: SIZE.sm, fontFamily: fonts.bold },
  sub: { fontSize: SIZE.xs, fontFamily: fonts.mono, marginTop: 2 },
  go: { fontSize: SIZE.sm, fontFamily: fonts.extrabold },
});
