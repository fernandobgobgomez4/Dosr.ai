// "New here? · 3-min guide" (C172, his yes 12-20): one quiet line under a page's title that opens the
// Learn lesson made for that page. Lessons find you where you are; the tour lives in the app. It goes
// for good once they open it, once they have read that lesson anywhere, or once they log on the page.
//
// Only pages with a matching lesson carry it (NEW_HERE below); the rest wait for their lesson.
import React from 'react';
import { Text } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from './Pressable';
import { useTheme } from '../lib/ThemeContext';
import { fonts, SIZE, SPACE, TEXT_SCALE_CAP } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { useLearnProgress } from '../lib/learn/progress';
import { BUNDLED_LESSONS } from '../lib/learn/content';

/** Page → its lesson. Compounds and History have none yet (C172: listed for later). */
export const NEW_HERE = {
  bloodwork: 'anabolics-blood-work', // Blood work 101: when to test, what to check, reading your results
  lifts: 'sets-reps-rest', // the first lesson of the Lift path
} as const;
export type NewHerePage = keyof typeof NEW_HERE;

/** `logged`: the page already holds their own entries (a draw, a session), so they aren't new here. */
export function NewHere({ page, logged }: { page: NewHerePage; logged: boolean }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { userId } = useLocalUserId();
  const [opened, setOpened, hydrated] = usePersistentState<boolean>(scopedKey(`newHere:${page}`, userId), false);
  const { progress } = useLearnProgress();
  const lesson = BUNDLED_LESSONS.find((l) => l.id === NEW_HERE[page]);
  // Wait for the saved flag, so a returning user never sees it flash in and out.
  if (!lesson || !hydrated || opened || logged || progress.read[lesson.id]) return null;
  return (
    <Pressable
      feel="dim"
      onPress={() => {
        haptic('light');
        setOpened(true);
        router.push({ pathname: '/learn/[id]', params: { id: lesson.id } });
      }}
      hitSlop={SPACE.sm}
      accessibilityRole="link"
      accessibilityLabel={`New here? Open the ${lesson.minutes}-minute guide, ${lesson.title}`}
      style={{ alignSelf: 'center', paddingVertical: SPACE.xs }}
    >
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.medium, color: colors.mutedHi }}>
        New here? <Text style={{ fontFamily: fonts.semibold, color: colors.em }}>· {lesson.minutes}-min guide</Text>
      </Text>
    </Pressable>
  );
}
