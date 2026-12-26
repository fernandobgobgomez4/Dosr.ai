// The J card, opened: the drop filling with the day, the total under it, and a full-width + Glass key with
// Cup / Bottle / Other beside it. Each tap logs straight away; Undo rises for the last drink logged here.
// The pace shows only when you're behind. Water wears its part colour (Cyan; Violet for a Cyan-accent user).
import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { PourCount, useDrinkPress, type Pour } from '../../water/pour';
import { OneTapKeys, UndoLine, paceOf, useDrinksHere } from '../../water/WaterJack';
import { QuadCard } from '../QuadCard';
import { DropFaceLive } from '../HandFaces';
import { A } from '../../nutrition/kit';
import { haptic } from '../../../lib/haptics';
import { fonts, SIZE, SPACE, TEXT_SCALE_CAP } from '../../../lib/theme';
import { toUnit, useWater } from '../../../lib/water';

/** `pour` is Home's (the played J card above the sheet fills from the same level). */
export function WaterLite({ onClose, above, pour }: { onClose: () => void; above?: React.ReactNode; pour: Pour }) {
  const router = useRouter();
  const w = useWater();
  const u = w.plan.units;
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

  const [dropH, setDropH] = useState(0);
  const pace = paceOf(w);
  // The drop, the number, the keys. Pace shows only when you're behind, and never before the first drink you ever log.
  const everDrank = w.totalOz > 0 || Object.keys(w.history).length > 0;
  const d = Math.max(0, Math.min(230, dropH));
  return (
    <QuadCard card="water" title="Water" onClose={onClose} above={above} footer={<OneTapKeys plan={w.plan} press={pressFor} otherLabel="Other amount" onOther={() => { onClose(); setTimeout(() => router.push('/more/water' as never), 300); }} />}>
      <View style={{ flex: 1, minHeight: 100, alignItems: 'center', justifyContent: 'center' }} onLayout={(e) => setDropH(e.nativeEvent.layout.height)}>
        {d > 0 && <View style={{ position: 'absolute' }}><DropFaceLive width={d} height={d} level={pour.level} amp={pour.amp} goalOz={w.goalOz} color={A.water} /></View>}
      </View>
      <View style={{ alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.xs }}>
          <PourCount level={pour.level} initialOz={w.totalOz} units={u} style={{ fontSize: SIZE.display, fontFamily: fonts.mono, color: A.water, letterSpacing: -2, lineHeight: 46 }} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontFamily: fonts.mono, color: A.muted }}>/{toUnit(w.goalOz, u).toLocaleString()} {u}</Text>
        </View>
        {pace.behind && everDrank ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: A.amber }}>{pace.lead}</Text> : null}
      </View>
      {here.added.length ? <UndoLine added={here.added} units={u} onUndo={(t) => { haptic('light'); here.undo(t); }} /> : null}
    </QuadCard>
  );
}
