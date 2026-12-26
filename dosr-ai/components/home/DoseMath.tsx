// Vial math inside the Dose card (D5): the powder calculator's own drawing and maths, opened on this dose.
import React, { useState } from 'react';
import { View } from 'react-native';
import { QuadCard } from './QuadCard';
import { Btn } from '../nutrition/kit';
import { RECON_DEFAULT, ReconAnswer, reconMath, type ReconInputs } from '../calc/ReconAnswer';
import { usePersistentState } from '../../lib/storage';
import { scopedKey, useLocalUserId } from '../../lib/localUserId';
import { SPACE } from '../../lib/theme';

type VialOf = Pick<ReconInputs, 'vialSize' | 'vialUnit' | 'bac'>;

export function DoseMath({ compound, amount, unit, onBack, onUse }: {
  compound: string;
  amount: string;
  unit: string;
  onBack: () => void;
  onUse: (amount: string, unit: string) => void;
}) {
  const { userId } = useLocalUserId();
  // The vial and water are kept per compound and the dose is only ever this card's, so a draw is never
  // worked out from another compound's vial. The calculator page keeps its own last numbers.
  const [vials, setVials] = usePersistentState<Record<string, VialOf> | null>(scopedKey('doseMathVials', userId), null);
  const [syrId, setSyrId] = usePersistentState<string>(scopedKey('reconSyringe', userId), 'u100');
  const [dose, setDose] = useState(() => (unit === 'mg' || unit === 'mcg' ? { dose: amount, doseUnit: unit } : { dose: '', doseUnit: 'mcg' }));
  const r: ReconInputs = { ...RECON_DEFAULT, ...vials?.[compound], ...dose };
  const set = (k: keyof ReconInputs, v: string) => {
    if (k === 'dose' || k === 'doseUnit') setDose((p) => ({ ...p, [k]: v }));
    else setVials((p) => ({ ...p, [compound]: { vialSize: r.vialSize, vialUnit: r.vialUnit, bac: r.bac, [k]: v } }));
  };
  const { valid } = reconMath(r, syrId);
  return (
    <QuadCard card="dose" title="Vial math" view="math" onClose={onBack} footer={<Btn kind="primary" size="xl" lines={1} disabled={!valid} label={valid ? 'Use this dose' : 'Set all three'} onPress={() => onUse(r.dose, r.doseUnit)} />}>
      <View style={{ alignItems: 'center', paddingBottom: SPACE.xl }}>
        <ReconAnswer r={r} syrId={syrId} set={set} setSyrId={setSyrId} />
      </View>
    </QuadCard>
  );
}
