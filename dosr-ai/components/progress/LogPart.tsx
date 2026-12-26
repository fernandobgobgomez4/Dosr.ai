// The real logger for one part, opened in place from Progress (an empty shelf's one tap).
import React from 'react';
import { LogModal } from '../LogModal';
import { LogLiftSheet } from '../lifts/LogLiftSheet';
import { QuickLogSheet } from '../nutrition/QuickLogSheet';
import { useWinFeedback } from '../winFeedback';
import { useGymSetup, useLiftSessions, usePrefs, useStack } from '../../lib/AppDataContext';
import { useFirstDosePaywall } from '../../lib/useFirstDosePaywall';
import { useRecordDose } from '../../lib/useRecordDose';
import { localDateStr } from '../../lib/dates';

/** Water has its own page, so its button goes there instead (`/more/water`). */
export type LogKind = 'dose' | 'lift' | 'food';
export function LogPart({ part, onClose }: { part: LogKind; onClose: () => void }) {
  const { customCompounds, protocols } = useStack();
  const { customExercises, setCustomExercises } = useGymSetup();
  const { unitSystem } = usePrefs();
  const { liftSessions } = useLiftSessions();
  const recordDose = useRecordDose();
  const showFirstDosePaywall = useFirstDosePaywall();
  const win = useWinFeedback();
  if (part === 'dose')
    return <LogModal customCompounds={customCompounds} protocols={protocols} onClose={onClose} onSave={(dose) => { recordDose(dose); win.small({ title: 'Dose logged', body: dose.date }); showFirstDosePaywall(); onClose(); }} />;
  if (part === 'lift')
    return (
      <LogLiftSheet unitSystem={unitSystem} customExercises={customExercises} addCustomExercise={(ex) => setCustomExercises((prev) => [...prev, ex])} sessions={liftSessions}
        onClose={onClose} onSave={(s) => { win.small({ title: 'Lift logged', body: s.date }); onClose(); }} />
    );
  return <QuickLogSheet date={localDateStr()} onClose={onClose} />;
}
