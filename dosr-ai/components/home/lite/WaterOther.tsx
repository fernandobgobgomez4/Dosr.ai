// "Other" on the J card, inside the card (E4): pick or type an amount. X goes back to the drop.
// Same amounts and limits as the Water page's Custom amount sheet (app/more/water.tsx), which also has
// earlier drinks, coffee and saving a button.
import React, { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Input } from '../../Input';
import { Pressable } from '../../Pressable';
import { QuadCard } from '../QuadCard';
import { A, BOLD, Btn, MONO, Seg, useKit } from '../../nutrition/kit';
import { haptic } from '../../../lib/haptics';
import { commaToDot, parseNum } from '../../../lib/numericField';
import { RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../../lib/theme';
import { fromUnit, toUnit, type WaterPlan } from '../../../lib/water';

const PICKS = { oz: [4, 8, 16, 20, 32], ml: [100, 250, 500, 600, 1000] } as const;
const MAX_CHARS = 6;

/** Digits and one point, as the sheet's keypad allows. */
const amount = (t: string) => {
  const [whole, ...rest] = commaToDot(t).replace(/[^0-9.]/g, '').split('.');
  return (rest.length ? `${whole || '0'}.${rest.join('')}` : whole).slice(0, MAX_CHARS);
};

export function WaterOther({ plan, onLog, onBack }: { plan: WaterPlan; onLog: (oz: number) => void; onBack: () => void }) {
  const k = useKit();
  const [units, setUnits] = useState(plan.units);
  const [text, setText] = useState(String(toUnit(plan.lastCustomOz ?? 16, plan.units)));
  const field = useRef<React.ComponentRef<typeof Input>>(null);
  // An amount the app filled in is replaced by the first key typed, never added to ('20' then 1, 2 is 12):
  // the field lets go and selects it all when tapped again, and `filled` covers a phone that didn't select it.
  const filled = useRef(true);
  const fill = (v: number) => {
    filled.current = true;
    field.current?.blur();
    setText(String(v));
  };
  const type = (t: string) => {
    const added = filled.current && t.length > text.length && t.startsWith(text);
    filled.current = false;
    setText(amount(added ? t.slice(text.length) : t));
  };
  const value = parseNum(text) || 0;
  // One decimal, like the log itself.
  const oz = Math.round(fromUnit(value, units) * 10) / 10;
  const logged = useRef(false);
  const log = () => {
    if (logged.current || !(oz > 0)) return; // a double tap logs once
    logged.current = true;
    haptic('success');
    onLog(oz);
  };
  return (
    <QuadCard card="water" title="Other amount" onClose={onBack} footer={<Btn label={oz > 0 ? `Log ${value} ${units}` : 'Type an amount'} onPress={log} kind="water" size="xl" disabled={!(oz > 0)} />}>
      <Input
        ref={field}
        kind="number"
        unit={units}
        value={text}
        onChangeText={type}
        selectTextOnFocus
        placeholder="0"
        accessibilityLabel={`Amount in ${units}`}
        inputStyle={{ fontSize: SIZE.display, color: A.water, letterSpacing: -2 }}
      />
      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
        {PICKS[units].map((p) => {
          const on = value === p;
          return (
            <Pressable
              key={p}
              onPress={() => {
                haptic('light');
                fill(p);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${p} ${units}`}
              accessibilityState={{ selected: on }}
              style={{ flex: 1, height: 48, borderRadius: RADIUS.md, backgroundColor: on ? A.white : k.tile, borderWidth: 1, borderColor: on ? A.white : k.line, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.md, ...MONO, color: on ? A.ink : k.white }}>{p}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.md }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.sm, ...BOLD, color: A.muted }}>
          = {units === 'oz' ? `${toUnit(oz, 'ml').toLocaleString()} ml` : `${toUnit(oz, 'oz')} oz`}
        </Text>
        <Seg
          options={[{ id: 'oz', label: 'oz' }, { id: 'ml', label: 'ml' }]}
          value={units}
          color="white"
          onChange={(v) => {
            if (v === units) return;
            fill(toUnit(fromUnit(value, units), v));
            setUnits(v);
          }}
        />
      </View>
    </QuadCard>
  );
}
