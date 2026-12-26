// The real logger for one part, opened in place from Progress (an empty shelf's one tap).
import React from 'react';
import { LogModal } from '../LogModal';
import { LiftLogSheet } from '../home/HandSheets';
import { QuickLogSheet } from '../nutrition/QuickLogSheet';
import { useWinFeedback } from '../winFeedback';
import { useStack } from '../../lib/AppDataContext';
import { useFirstDosePaywall } from '../../lib/useFirstDosePaywall';
import { useRecordDose } from '../../lib/useRecordDose';
import { localDateStr } from '../../lib/dates';

/** Water has its own page, so its button goes there instead (`/more/water`). */
export type LogKind = 'dose' | 'lift' | 'food';
export function LogPart({ part, onClose }: { part: LogKind; onClose: () => void }) {
  const { customCompounds, protocols } = useStack();
  const recordDose = useRecordDose();
  const showFirstDosePaywall = useFirstDosePaywall();
  const win = useWinFeedback();
  if (part === 'dose')
    return <LogModal customCompounds={customCompounds} protocols={protocols} onClose={onClose} onSave={(dose) => { recordDose(dose); win.small({ title: 'Dose logged', body: dose.date }); showFirstDosePaywall(); onClose(); }} />;
  if (part === 'lift')
    return <LiftLogSheet compact onClose={onClose} />; // the lift card, as Home opens it
  return <QuickLogSheet date={localDateStr()} onClose={onClose} />;
}
