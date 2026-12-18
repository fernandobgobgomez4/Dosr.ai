// D6 (12-17): one quiet note, once, for people whose calorie target moved when the plan's pace started
// scaling with body weight (D5 item 5). Never for new users: useNutrition().paceChanged is only true
// when their saved number is the old flat pace's answer. "Got it" takes the new number into their synced
// goals (the coach sees it too) and the note never comes back.
import React from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from '../Pressable';
import { IconBtn, useKit } from './kit';
import type { Phase } from '../../lib/nutritionPlan';
import { usePersistentState } from '../../lib/storage';
import { scopedKey, useLocalUserId } from '../../lib/localUserId';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';

const SEEN_KEY = 'pace_note_v1';
const PACE_WORDS: Partial<Record<Phase, string>> = { cut: 'about 0.5% a week', leanbulk: 'about 0.25% a week', bulk: 'about 0.5% a week' };

type Props = { color: string; changed: boolean; oldCal: number | null; newCal: number; phase: Phase; onAccept: () => void };

/** Props come from the screen's own useNutrition() (paceChanged, oldCal, targets.cal, plan.phase, acceptPace). */
export function PaceUpdateNote({ color, changed, oldCal, newCal, phase, onAccept }: Props) {
  const router = useRouter();
  const k = useKit();
  const { colors } = useTheme();
  const { userId } = useLocalUserId();
  const [seen, setSeen, seenReady] = usePersistentState<boolean>(scopedKey(SEEN_KEY, userId), false);
  if (!seenReady || seen || !changed || oldCal == null) return null;

  const pace = PACE_WORDS[phase] ?? 'a steady share of your weight';
  const done = () => {
    onAccept();
    setSeen(true);
  };
  return (
    <View
      accessibilityRole="summary"
      style={{ flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.sm, padding: SPACE.lg, paddingRight: SPACE.sm, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 1, borderColor: k.line }}
    >
      <View style={{ flex: 1, gap: SPACE.xs }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.semibold, color: colors.ink }}>
          Your plan was updated
        </Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 19, fontFamily: fonts.regular, color: colors.text }}>
          Your pace now scales with your body weight, {pace}. Your day went from {oldCal.toLocaleString()} to {newCal.toLocaleString()} cal.
        </Text>
        <Pressable
          onPress={() => router.push({ pathname: '/learn/[id]', params: { id: 'your-calorie-number' } })}
          accessibilityRole="link"
          accessibilityLabel="Learn more about your calorie number"
          style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}
        >
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color }}>Learn more</Text>
        </Pressable>
      </View>
      <IconBtn name="x" label="Got it. Hide this note" size={44} iconSize={11} onPress={done} />
    </View>
  );
}
