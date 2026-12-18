// "How's today?" — the one-tap check-in after a GLP-1 dose, for the first 4
// weeks (his call 11-03). Picks save into the Symptoms log the app already has
// (lib/symptoms.ts), so the Safety page can show patterns later. Skip is always there.
import React, { useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { useTheme } from '../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TYPE } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { useBodyLogs } from '../lib/AppDataContext';
import { localDateStr } from '../lib/dates';
import { nowHHMM } from './TimePickerField';

const CHIPS: { l: string; id: string | null }[] = [
  { l: 'Nausea', id: 'nausea' },
  { l: 'Low appetite', id: 'appetite' },
  { l: 'Headache', id: 'headache' },
  { l: 'Tired', id: 'fatigue' },
  { l: 'Feeling fine', id: null },
];
// Steroid/SARM mode, coming off (11-04): a weekly mood check. Cravings has no
// symptom of its own, so it saves as Mood with a note.
const MOOD_CHIPS: { l: string; id: string | null; note?: string }[] = [
  { l: 'Low mood', id: 'mood', note: 'Low mood' },
  { l: 'Irritable', id: 'irritability' },
  { l: 'Low drive', id: 'libido', note: 'Low drive' },
  { l: 'Cravings', id: 'mood', note: 'Cravings' },
  { l: 'Poor sleep', id: 'sleep' },
  { l: 'Doing okay', id: null },
];
// One tap means "a bit": the middle-low of the 1-10 scale the Safety page uses.
const MILD = 3;

export function FeelSheet({
  compound,
  doseId,
  variant = 'dose',
  onClose,
  onSaved,
}: {
  compound: string;
  /** The dose this check-in follows (C8 #49): saved as linkedDoseId so patterns can use it. */
  doseId?: number;
  variant?: 'dose' | 'mood';
  onClose: () => void;
  onSaved?: (names: string[]) => void;
}) {
  const chips: { l: string; id: string | null; note?: string }[] = variant === 'mood' ? MOOD_CHIPS : CHIPS;
  const none = chips.find((c) => c.id === null)!.l;
  const { colors } = useTheme();
  const { addSymptomEntry } = useBodyLogs();
  const [picked, setPicked] = useState<string[]>([]);

  const done = () => {
    const chosen = chips.filter((c) => picked.includes(c.l) && c.id);
    chosen.forEach((c, i) =>
      addSymptomEntry({
        id: `sx_${Date.now()}_${i}`,
        date: localDateStr(),
        time: nowHHMM(),
        symptomId: c.id!,
        severity: MILD,
        notes: variant === 'mood' ? `Mood check · ${c.note ?? c.l}` : `After ${compound}`,
        linkedDoseId: variant === 'dose' && doseId != null ? doseId : null,
      }),
    );
    if (chosen.length) haptic('success');
    onSaved?.(chosen.map((c) => c.l));
    onClose();
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, { backgroundColor: colors.scrim }]} onPress={onClose} feel="none">
        <Pressable onPress={(e) => e.stopPropagation()} feel="none" style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[TYPE.sheetTitle, { color: colors.ink }]}>{variant === 'mood' ? "How's your mood?" : "How's today?"}</Text>
          <Text style={[styles.sub, { color: colors.mutedHi }]}>
            {variant === 'mood' ? 'One tap. It saves to Symptoms so you and your doctor can see the pattern.' : `${compound} logged. One tap, so you can see patterns later.`}
          </Text>
          <View style={styles.chips}>
            {chips.map((c) => {
              const on = picked.includes(c.l);
              return (
                <Pressable
                  key={c.l}
                  onPress={() => {
                    haptic('tick');
                    setPicked((p) => (c.id === null ? (on ? [] : [c.l]) : on ? p.filter((x) => x !== c.l) : [...p.filter((x) => x !== none), c.l]));
                  }}
                  style={[styles.chip, on ? { backgroundColor: colors.emDim, borderColor: colors.emLine } : { backgroundColor: colors.cardHi, borderColor: colors.borderHi }]}
                >
                  <Text style={{ color: on ? colors.emHi : colors.text, fontFamily: fonts.bold, fontSize: SIZE.sm }}>{c.l}</Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable onPress={done} style={[styles.btn, { backgroundColor: picked.length ? colors.em : colors.sub }]}>
            <Text style={{ color: picked.length ? '#000' : colors.text, fontFamily: fonts.extrabold, fontSize: SIZE.md }}>{picked.length ? 'Save' : 'Skip'}</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' }, // + colors.scrim where it renders (E9)
  sheet: { borderWidth: 1, borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet, padding: SPACE.lg, paddingBottom: 34 /* own geometry: bottom clears the home indicator */ },
  sub: { fontSize: SIZE.sm, fontFamily: fonts.regular, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm, marginTop: SPACE.lg },
  chip: { borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: 10 /* own geometry: chips keep their size */, paddingHorizontal: 13 /* own geometry: chips keep their size */ },
  btn: { marginTop: SPACE.lg, height: 48, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center' },
});
