// Report a coach reply (Apple 1.2 / Google Play AI-generated content policy, sweep 11-29).
// Built from the app's kit: the shared Sheet frame, SheetTitle, OptionCard picks, the 38×22
// Toggle and the one primary Btn. What gets sent is the reply's id and the reason only, never
// the chat text (lib/analytics privacy rule), through the existing track().
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Btn, OptionCard, Sheet, SheetTitle, useKit, useSheetHandle, A, BOLD } from './nutrition/kit';
import { Toggle } from './Toggle';
import { SIZE, SPACE } from '../lib/theme';
import { track, type CoachReportReason } from '../lib/analytics';
import { haptic } from '../lib/haptics';

/** The reasons and the hide switch: in the chat page's sheet, or inside Kuma's card on Home. */
export function CoachReportFields({ reason, onReason, hide, onHide }: { reason: CoachReportReason | null; onReason: (r: CoachReportReason) => void; hide: boolean; onHide: () => void }) {
  const k = useKit();
  return (
    <>
      {REASONS.map((r) => (
        <OptionCard key={r.id} title={r.title} sub={r.sub} on={reason === r.id} onPress={() => onReason(r.id)} />
      ))}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingHorizontal: SPACE.xs }}>
        <Text style={{ flex: 1, fontSize: SIZE.md, ...BOLD, color: k.white }}>Hide this reply</Text>
        <Toggle on={hide} onToggle={onHide} label="Hide this reply" />
      </View>
      <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted, paddingHorizontal: SPACE.xs }}>
        Reports help us fix Kuma. If a reply is about your health, check it with a professional.
      </Text>
    </>
  );
}

const REASONS: { id: CoachReportReason; title: string; sub: string }[] = [
  { id: 'unsafe', title: 'Wrong or unsafe', sub: 'A mistake, or advice that could hurt someone' },
  { id: 'offensive', title: 'Offensive', sub: 'Rude, hateful or inappropriate' },
  { id: 'other', title: 'Something else', sub: 'Off-topic, confusing or not useful' },
];

export function CoachReportSheet({
  replyId,
  onClose,
  onSent,
}: {
  replyId: string;
  onClose: () => void;
  /** Called after the report is recorded; `hide` = the user asked to hide this reply. */
  onSent: (hide: boolean) => void;
}) {
  const sheetH = useSheetHandle(); // sending falls the sheet away, then the toast (E5 confirm moments)
  const [reason, setReason] = useState<CoachReportReason | null>(null);
  const [hide, setHide] = useState(true);

  const send = () => {
    if (!reason || sheetH.closing) return; // one report per tap, even while the sheet falls
    haptic('success');
    track('coach_report', { reply: replyId, reason });
    sheetH.drop(() => onSent(hide));
  };

  return (
    <Sheet
      onClose={onClose}
      handle={sheetH}
      footer={<Btn label={reason ? 'Send report' : 'Pick a reason'} onPress={send} kind="primary" size="xl" disabled={!reason} />}
    >
      <SheetTitle title="Report this reply" sub="We get the reason, never your chat." onClose={onClose} />
      <CoachReportFields reason={reason} onReason={setReason} hide={hide} onHide={() => setHide((h) => !h)} />
    </Sheet>
  );
}
