// The J card, opened: the drop filling with the day, the total under it, and a full-width + Glass key with
// Cup / Bottle / Other beside it. Each tap logs straight away; Undo rises for the last drink logged here.
// Other opens inside the card (WaterOther.tsx). The pace shows only when you're behind. Water wears its part colour (Cyan; Violet for a Cyan-accent user).
import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { PourCount, useDrinkPress, type Pour } from '../../water/pour';
import { OneTapKeys, UndoLine, paceOf, useDrinksHere } from '../../water/WaterJack';
import { QuadCard, QuadStay } from '../QuadCard';
import { DropFaceLive } from '../HandFaces';
import { WaterOther } from './WaterOther';
import { A } from '../../nutrition/kit';
import { haptic } from '../../../lib/haptics';
import { useLogOpened } from '../../../lib/analytics';
import { fonts, SIZE, SPACE, TEXT_SCALE_CAP } from '../../../lib/theme';
import { toUnit, useWater } from '../../../lib/water';

/** `pour` is Home's (the played J card above the sheet fills from the same level). */
export function WaterLite({ onClose, above, pour }: { onClose: () => void; above?: React.ReactNode; pour: Pour }) {
  useLogOpened('water');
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

  const [other, setOther] = useState(false);
  // Back from Other: the total before that drink, so the number counts up from it; null = nothing was logged there.
  const [from, setFrom] = useState<number | null>(null);
  const [seen, setSeen] = useState<number | null>(null); // the Undo line already on screen when Other opened
  const goBack = (was: number | null) => {
    setFrom(was);
    setSeen(was === null ? (here.added[here.added.length - 1]?.t ?? null) : null);
    setOther(false);
  };
  const [dropH, setDropH] = useState(0);
  const pace = paceOf(w);
  // The drop, the number, the keys. Pace shows only when you're behind, and never before the first drink you ever log.
  const everDrank = w.totalOz > 0 || Object.keys(w.history).length > 0;
  const d = Math.max(0, Math.min(230, dropH));
  const inside = other ? (
    <WaterOther
      plan={w.plan}
      onBack={() => goBack(null)}
      onLog={(oz) => {
        add(oz);
        w.setPlan((p) => ({ ...p, lastCustomOz: oz }));
        goBack(w.totalOz);
      }}
    />
  ) : (
    <QuadCard card="water" title="Water" onClose={onClose} footer={<OneTapKeys plan={w.plan} press={pressFor} otherLabel="Other amount" onOther={() => setOther(true)} />}>
      <View style={{ flex: 1, minHeight: 56 /* own geometry: gives way to Undo on a 320 phone */, alignItems: 'center', justifyContent: 'center' }} onLayout={(e) => setDropH(e.nativeEvent.layout.height)}>
        {d > 0 && <View style={{ position: 'absolute' }}><DropFaceLive width={d} height={d} level={pour.level} amp={pour.amp} goalOz={w.goalOz} color={A.water} /></View>}
      </View>
      <View style={{ alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.xs }}>
          <PourCount level={pour.level} initialOz={from ?? w.totalOz} units={u} style={{ fontSize: SIZE.display, fontFamily: fonts.mono, color: A.water, letterSpacing: -2, lineHeight: 46 }} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontFamily: fonts.mono, color: A.muted }}>/{toUnit(w.goalOz, u).toLocaleString()} {u}</Text>
        </View>
        {pace.behind && everDrank ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: A.amber }}>{pace.lead}</Text> : null}
      </View>
      {here.added.length ? <UndoLine still={here.added[here.added.length - 1].t === seen} added={here.added} units={u} onUndo={(t) => { haptic('light'); here.undo(t); }} /> : null}
    </QuadCard>
  );
  return <QuadStay card="water" above={above} onClose={onClose}>{inside}</QuadStay>;
}
