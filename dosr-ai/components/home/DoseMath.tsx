// Vial math inside the Dose card (D5): the powder calculator's own drawing and maths, opened on this dose.
import React, { useState } from 'react';
import { View } from 'react-native';
import { QuadCard } from './QuadCard';
import { Btn } from '../nutrition/kit';
import { RECON_DEFAULT, ReconAnswer, reconMath, type ReconInputs } from '../calc/ReconAnswer';
import { usePersistentState } from '../../lib/storage';
import { scopedKey, useLocalUserId } from '../../lib/localUserId';
import { SPACE } from '../../lib/theme';

export function DoseMath({ amount, unit, above, onBack, onLeave, onUse }: {
  amount: string;
  unit: string;
  above?: React.ReactNode;
  onBack: () => void;
  onLeave: () => void;
  onUse: (amount: string, unit: string) => void;
}) {
  const { userId } = useLocalUserId();
  // The vial, water and syringe are the calculator page's own last ones. The dose is only ever this
  // card's: the last one worked out may have been another compound's.
  const [stored, setStored] = usePersistentState<ReconInputs | null>(scopedKey('reconLast', userId), RECON_DEFAULT);
  const [syrId, setSyrId] = usePersistentState<string>(scopedKey('reconSyringe', userId), 'u100');
  const [dose, setDose] = useState(() => (unit === 'mg' || unit === 'mcg' ? { dose: amount, doseUnit: unit } : { dose: '', doseUnit: 'mcg' }));
  const r: ReconInputs = { ...RECON_DEFAULT, ...(stored ?? {}), ...dose };
  const set = (k: keyof ReconInputs, v: string) => {
    if (k === 'dose' || k === 'doseUnit') setDose((p) => ({ ...p, [k]: v }));
    setStored({ ...r, [k]: v });
  };
  const { valid } = reconMath(r, syrId);
  return (
    <QuadCard card="dose" title="Vial math" view="math" above={above} onClose={onBack} onLeave={onLeave} footer={<Btn kind="primary" size="xl" lines={1} disabled={!valid} label={valid ? 'Use this dose' : 'Set all three'} onPress={() => onUse(r.dose, r.doseUnit)} />}>
      <View style={{ alignItems: 'center', paddingBottom: SPACE.xl }}>
        <ReconAnswer r={r} syrId={syrId} set={set} setSyrId={setSyrId} />
      </View>
    </QuadCard>
  );
}
