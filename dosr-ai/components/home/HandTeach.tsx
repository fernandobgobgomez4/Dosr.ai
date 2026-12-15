// C52 (12-15): the first time the Hand shows on Home, one line under it says what the cards mean.
// The card words stay; this only teaches them. "Got it" hides it for good (per account).
import { Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { A, BOLD, useKit } from '../nutrition/kit';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { usePersistentState } from '../../lib/storage';
import { scopedKey, useLocalUserId } from '../../lib/localUserId';
import type { HandKey } from './TodayHand';

const PAIRS: [HandKey, string][] = [['dose', 'Ace = doses'], ['lift', 'King = lifts'], ['food', 'Queen = food'], ['water', 'Jack = water']];

export function HandTeach({ keys }: { keys: HandKey[] }) {
  const k = useKit();
  const { userId } = useLocalUserId();
  const [done, setDone, hydrated] = usePersistentState<boolean>(scopedKey('handTaught', userId), false);
  const pairs = PAIRS.filter(([key]) => keys.includes(key)).map(([, l]) => l);
  if (!hydrated || done || pairs.length === 0) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderWidth: 1, borderColor: k.line, backgroundColor: k.card, borderRadius: RADIUS.lg, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.sm, lineHeight: 18, fontFamily: fonts.regular, color: A.muted }}>
        <Text style={{ color: k.white, ...BOLD }}>Each card is one thing you log. </Text>
        {pairs.join(', ')}.
      </Text>
      <Pressable
        onPress={() => { haptic('tick'); setDone(true); }}
        feel="dim"
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel="Got it, hide this tip"
      >
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: k.accent, ...BOLD }}>Got it</Text>
      </Pressable>
    </View>
  );
}
