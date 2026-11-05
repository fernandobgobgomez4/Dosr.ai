// "How's today?" — the one-tap check-in after a GLP-1 dose, for the first 4
// weeks (his call 11-03). Picks save into the Symptoms log the app already has
// (lib/symptoms.ts), so the Safety page can show patterns later. Skip is always there.
import React, { useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { useTheme } from '../lib/ThemeContext';
import { fonts, TYPE } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { useAppData } from '../lib/AppDataContext';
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
  variant = 'dose',
  onClose,
  onSaved,
}: {
  compound: string;
  variant?: 'dose' | 'mood';
  onClose: () => void;
  onSaved?: (names: string[]) => void;
}) {
  const chips: { l: string; id: string | null; note?: string }[] = variant === 'mood' ? MOOD_CHIPS : CHIPS;
  const none = chips.find((c) => c.id === null)!.l;
  const { colors } = useTheme();
  const { addSymptomEntry } = useAppData();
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
        linkedDoseId: null,
      }),
    );
    if (chosen.length) haptic('success');
    onSaved?.(chosen.map((c) => c.l));
    onClose();
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} feel="none">
        <Pressable onPress={(e) => e.stopPropagation()} feel="none" style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[TYPE.sheetTitle, { color: colors.white }]}>{variant === 'mood' ? "How's your mood?" : "How's today?"}</Text>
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
                  <Text style={{ color: on ? colors.emHi : colors.text, fontFamily: fonts.bold, fontWeight: '700', fontSize: 13 }}>{c.l}</Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable onPress={done} style={[styles.btn, { backgroundColor: picked.length ? colors.em : colors.sub }]}>
            <Text style={{ color: picked.length ? '#000' : colors.text, fontFamily: fonts.extrabold, fontWeight: '800', fontSize: 15 }}>{picked.length ? 'Save' : 'Skip'}</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet: { borderWidth: 1, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18, paddingBottom: 34 },
  sub: { fontSize: 12.5, fontFamily: 'Geist-Regular', marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  chip: { borderWidth: 1, borderRadius: 11, paddingVertical: 10, paddingHorizontal: 13 },
  btn: { marginTop: 16, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
