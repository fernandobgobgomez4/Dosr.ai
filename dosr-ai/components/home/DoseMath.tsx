// Vial math inside the Dose card (D5): the calculator's own card and sums, opened on this dose.
import React, { useState } from 'react';
import { View } from 'react-native';
import { QuadCard } from './QuadCard';
import { Btn } from '../nutrition/kit';
import { Pick, VialCard, useSyringe } from '../calc/VialCard';
import { usePersistentState } from '../../lib/storage';
import { scopedKey, useLocalUserId } from '../../lib/localUserId';
import { SPACE } from '../../lib/theme';
import { storageOf } from '../../lib/vials';
import { doseUnitFor, solveVial, type VialInputs } from '../../lib/vialMath';

// `bac` and `vialSize` are the names this was first saved under; a liquid vial keeps its own three beside them.
type VialOf = { form?: 'powder' | 'liquid'; vialSize?: string; vialUnit?: string; bac?: string; conc?: string; concUnit?: string; size?: string };

export function DoseMath({ compound, amount, unit, onBack, onUse }: {
  compound: string;
  amount: string;
  unit: string;
  onBack: () => void;
  onUse: (amount: string, unit: string) => void;
}) {
  const { userId } = useLocalUserId();
  // The vial is kept per compound and the dose is only ever this card's, so a draw is never
  // worked out from another compound's vial. The calculator page keeps its own last numbers.
  const [vials, setVials] = usePersistentState<Record<string, VialOf> | null>(scopedKey('doseMathVials', userId), null);
  const mine = vials?.[compound] ?? {};
  // Oils come ready mixed; everything else starts as a powder.
  const form = mine.form ?? (storageOf({ compound, form: 'liquid' }) === 'room' ? 'liquid' : 'powder');
  const syr = useSyringe(form === 'liquid' ? 'premixSyringe' : 'reconSyringe');
  const known = unit === 'mg' || unit === 'mcg' || unit === 'IU';
  const [dose, setDose] = useState(() => ({ dose: known ? amount : '', doseUnit: known ? unit : 'mcg' }));
  const typedUnit = form === 'liquid' ? mine.concUnit : mine.vialUnit;
  const amountUnit = typedUnit ?? (dose.doseUnit === 'IU' ? 'IU' : 'mg');
  const q: VialInputs = form === 'liquid'
    ? { form, amount: mine.conc ?? '', amountUnit, volume: mine.size ?? '', ...dose }
    : { form, amount: mine.vialSize ?? '', amountUnit, volume: mine.bac ?? '', ...dose };
  const keep = (p: VialOf) => setVials((all) => ({ ...all, [compound]: { ...all?.[compound], ...p } }));
  const patch = (p: Partial<VialInputs>) => {
    if (p.dose !== undefined || p.doseUnit !== undefined) setDose((d) => ({ dose: p.dose ?? d.dose, doseUnit: p.doseUnit ?? d.doseUnit }));
    const v: VialOf = {};
    if (p.amount !== undefined) v[form === 'liquid' ? 'conc' : 'vialSize'] = p.amount;
    if (p.amountUnit !== undefined) v[form === 'liquid' ? 'concUnit' : 'vialUnit'] = p.amountUnit;
    if (p.volume !== undefined) v[form === 'liquid' ? 'size' : 'bac'] = p.volume;
    if (Object.keys(v).length) keep(v);
  };
  const { code } = solveVial(q, syr.spec);
  const ready = code === 'ok' || code === 'between';
  return (
    <QuadCard card="dose" title="Vial math" view="math" onClose={onBack} footer={<Btn kind="primary" size="xl" lines={1} disabled={!ready} label={ready ? 'Use this dose' : code === 'missing' ? 'Fill in the boxes' : 'Check the boxes'} onPress={() => onUse(q.dose, q.doseUnit)} />}>
      <View style={{ gap: SPACE.md, paddingBottom: SPACE.xl }}>
        <Pick
          options={[{ id: 'powder', label: 'Powder' }, { id: 'liquid', label: 'Liquid' }]}
          value={form}
          onChange={(f) => {
            keep({ form: f });
            const u = f === 'liquid' ? mine.concUnit : mine.vialUnit;
            if (u) setDose((d) => ({ ...d, doseUnit: doseUnitFor(u, d.doseUnit) }));
          }}
        />
        <VialCard q={q} patch={patch} syr={syr} plain />
      </View>
    </QuadCard>
  );
}
