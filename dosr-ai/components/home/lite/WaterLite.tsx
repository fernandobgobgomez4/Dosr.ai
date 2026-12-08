// Water, lite: the Home J card's sheet. A1 "One tap" (water lab, Fernando's pick 12-08, D5): the day's
// total counting up with the pour and the pace said under it, a full-width cyan + Glass key, Cup /
// Bottle / Other beside it as numbers (no vessel drawings, no status pill, no bar), and an Undo
// line that rises under them for the last drink logged here. Each tap logs straight away.
// Water wears its part colour (Cyan; Violet for a Cyan-accent user).
import React, { useCallback } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from '../../Pressable';
import { BOLD, useKit } from '../../nutrition/kit';
import { useDrinkPress, type Pour } from '../../water/pour';
import { OneTapKeys, PourTotal, UndoLine, useDrinksHere } from '../../water/WaterJack';
import { LiteSheet } from '../LiteSheet';
import { FamilyLessonRow } from '../../learn/FamilyLessonRow';
import { haptic } from '../../../lib/haptics';
import { RADIUS, SIZE, SPACE } from '../../../lib/theme';
import { DEFAULT_BED, DEFAULT_WAKE, fmt, shapeFor, shortClock, useWater } from '../../../lib/water';

/** `pour` is Home's (the played J card above the sheet fills from the same level). */
export function WaterLite({ onClose, above, pour }: { onClose: () => void; above?: React.ReactNode; pour: Pour }) {
  const k = useKit();
  const router = useRouter();
  const w = useWater();
  const u = w.plan.units;
  const shape = shapeFor(w.plan, new Date());
  const here = useDrinksHere(w.log, w.remove, w.entries);
  const { add } = here;
  const drink = useCallback(
    (oz: number) => {
      haptic('medium');
      add(oz);
    },
    [add],
  );
  // M2 (12-03): the level leaves as the finger lands; the drink is saved on the tap.
  const pressFor = useDrinkPress(pour, drink);

  return (
    <LiteSheet
      look="kit"
      title="Water"
      sub={`Awake ${shortClock(shape.wake, DEFAULT_WAKE)} → ${shortClock(shape.bed, DEFAULT_BED)} · tap what you drank`}
      onClose={onClose}
      above={above}
      footer={
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          style={{ height: 54, borderRadius: RADIUS.lg, backgroundColor: k.accent, borderBottomWidth: 5, borderBottomColor: k.accentEdge, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.onAccent }}>
            {here.added.length ? `Done · +${fmt(here.added.reduce((s, e) => s + e.oz, 0), u)}` : 'Done'}
          </Text>
        </Pressable>
      }
    >
      <View style={{ gap: SPACE.lg }}>
        <PourTotal w={w} pour={pour} />
        <OneTapKeys
          plan={w.plan}
          press={pressFor}
          otherLabel="Another amount, coffee or an earlier drink: open Water"
          onOther={() => {
            onClose();
            setTimeout(() => router.push('/more/water' as never), 300);
          }}
        />
        <UndoLine
          added={here.added}
          units={u}
          onUndo={(t) => {
            haptic('light');
            here.undo(t);
          }}
        />
      </View>
      {/* The Water / Recover home's next lesson, last and quiet (Learn families B, 12-05) */}
      <FamilyLessonRow family="water" onLeave={onClose} />
    </LiteSheet>
  );
}
