// The K card's sheet (lab round 7): today's planned day from your split, Start Gym Mode, or log
// one quick lift with the lite logger as before. The plan can be edited right here, without
// starting the clock.
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Btn } from '../nutrition/kit';
import { Icon } from '../Icon';
import { LiteSheet } from '../home/LiteSheet';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, SIZE, TEXT_SCALE_CAP } from '../../lib/theme';
import { useAppData } from '../../lib/AppDataContext';
import { dayName, liftsFor, nextDay, splitName } from '../../lib/gymPlan';
import { LiftPickerList, PlanEditor } from './GymMode';
import { useGymActions } from './useGymActions';
import { SplitSetupSheet } from './SplitSetup';

export function GymStartSheet({ above, onClose, onLogOne }: { above?: React.ReactNode; onClose: () => void; onLogOne: () => void }) {
  const { colors } = useTheme();
  const { gymPlan } = useAppData();
  const { start, addLift } = useGymActions();
  const [adding, setAdding] = useState(false);
  // Edit mode lives here, not in PlanEditor: "Add a lift" swaps the editor out, and this keeps the
  // user in Edit when they come back (remount audit #1).
  const [editing, setEditing] = useState(false);
  const [split, setSplit] = useState(false);
  const day = nextDay(gymPlan);
  if (split) return <SplitSetupSheet onClose={() => setSplit(false)} />;
  if (!day) return null;
  const lifts = liftsFor(gymPlan, day);
  const sets = lifts.reduce((t, p) => t + p.sets, 0);
  return (
    <LiteSheet
      title={adding ? 'Add a lift' : `${dayName(gymPlan, day)} day`}
      sub={adding ? `Adds to your ${dayName(gymPlan, day)} day` : `Next in your ${splitName(gymPlan)} plan · ${sets} sets · about ${Math.max(10, Math.round(sets * 3.5))} min`}
      above={adding ? undefined : above}
      onClose={adding ? () => setAdding(false) : onClose}
      footer={
        adding ? (
          <Btn label="Done adding" size="xl" onPress={() => setAdding(false)} />
        ) : (
          <>
            <Btn kind="primary" size="xl" label="Start Gym Mode" style={{ height: 56 }} onPress={() => { onClose(); start(day); }} />
            <Btn label="Log one lift" size="md" onPress={onLogOne} left={<Icon name="plus" size={14} color={colors.white} strokeWidth={2.6} />} />
          </>
        )
      }
    >
      {adding ? (
        <LiftPickerList exclude={lifts.map((p) => p.exerciseId)} actionLabel="Add" onPick={(e) => addLift(e.id)} />
      ) : (
        <>
          <PlanEditor day={day} editing={editing} onEditing={setEditing} onAdd={() => setAdding(true)} onSplit={() => setSplit(true)} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi, textAlign: 'center' }}>
            Weights start from your last time · saved to your account
          </Text>
        </>
      )}
      <View />
    </LiteSheet>
  );
}
