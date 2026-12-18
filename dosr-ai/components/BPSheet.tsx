// Blood pressure sheet: systolic / diastolic, the AHA range it falls in
// ("not a diagnosis"), recent readings. From Home's TRT focus card and from
// the weekly blood-pressure reminder (lib/bloodPressure.ts).
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Pressable } from './Pressable';
import { useTheme } from '../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TYPE } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { localDateStr, parseLocalDate } from '../lib/dates';
import { BP_TONE, bpCategory, useBloodPressure } from '../lib/bloodPressure';
import { nowHHMM } from './TimePickerField';

import { AppTextInput, FocusBox } from './Input';
export function BPSheet({ onClose, onSaved }: { onClose: () => void; onSaved?: (sys: number, dia: number) => void }) {
  const { colors } = useTheme();
  const { entries, add } = useBloodPressure();
  const [sys, setSys] = useState('');
  const [dia, setDia] = useState('');
  const s = parseInt(sys, 10);
  const d = parseInt(dia, 10);
  const ok = s >= 60 && s <= 260 && d >= 30 && d <= 180;
  const cat = ok ? bpCategory(s, d) : null;
  const diaRef = React.useRef<TextInput>(null);

  const save = () => {
    if (!ok) return;
    haptic('success');
    add({ date: localDateStr(), time: nowHHMM(), sys: s, dia: d });
    onSaved?.(s, d);
    onClose();
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={[styles.backdrop, { backgroundColor: colors.scrim }]} onPress={onClose} feel="none">
          <Pressable onPress={(e) => e.stopPropagation()} feel="none" style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[TYPE.sheetTitle, { color: colors.ink }]}>Blood pressure</Text>
            <Text style={[styles.sub, { color: colors.mutedHi }]}>Seated, after 5 quiet minutes, arm at heart level</Text>
            <View style={styles.row}>
              <FocusBox style={[styles.box, { borderColor: colors.borderHi }]}>
                <AppTextInput
                  value={sys}
                  onChangeText={(v) => {
                    const n = v.replace(/\D/g, '').slice(0, 3);
                    setSys(n);
                    if (n.length === 3) diaRef.current?.focus();
                  }}
                  keyboardType="number-pad"
                  maxLength={3}
                  placeholder="120"
                  placeholderTextColor={colors.muted}
                  autoFocus
                  style={[styles.num, { color: colors.ink }]}
                />
                <Text style={[styles.cap, { color: colors.mutedHi }]}>SYSTOLIC</Text>
              </FocusBox>
              <Text style={[styles.slash, { color: colors.mutedHi }]}>/</Text>
              <FocusBox style={[styles.box, { borderColor: colors.borderHi }]}>
                <AppTextInput
                  ref={diaRef}
                  value={dia}
                  onChangeText={(v) => setDia(v.replace(/\D/g, '').slice(0, 3))}
                  keyboardType="number-pad"
                  maxLength={3}
                  placeholder="80"
                  placeholderTextColor={colors.muted}
                  style={[styles.num, { color: colors.ink }]}
                />
                <Text style={[styles.cap, { color: colors.mutedHi }]}>DIASTOLIC</Text>
              </FocusBox>
            </View>
            {cat && (
              <View style={[styles.cat, { borderColor: `${BP_TONE[cat.tone]}55`, backgroundColor: `${BP_TONE[cat.tone]}14` }]}>
                <Text style={{ color: BP_TONE[cat.tone], fontFamily: fonts.bold, fontSize: SIZE.sm }}>
                  {cat.label} <Text style={{ color: colors.mutedHi, fontFamily: fonts.regular, fontSize: SIZE.xs }}>· AHA categories, not a diagnosis</Text>
                </Text>
              </View>
            )}
            <Pressable onPress={save} disabled={!ok} style={[styles.save, { backgroundColor: ok ? colors.em : colors.sub }]}>
              <Text style={{ color: ok ? '#000' : colors.muted, fontFamily: fonts.extrabold, fontSize: SIZE.md }}>Save</Text>
            </Pressable>
            {entries.length > 0 && (
              <>
                <Text style={[TYPE.kicker, { color: colors.mutedHi, marginTop: SPACE.lg }]}>Recent</Text>
                {/* own geometry: gap 6 is the reading rhythm of the history list */}
                <View style={{ gap: SPACE.sm, marginTop: SPACE.sm }}>
                  {entries.slice(0, 5).map((e) => (
                    <View key={e.id} style={[styles.hist, { borderColor: colors.border }]}>
                      <Text style={[styles.histT, { color: colors.text, flexShrink: 1 }]}>
                        {parseLocalDate(e.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                      </Text>
                      <Text style={[styles.histT, { color: BP_TONE[bpCategory(e.sys, e.dia).tone] }]}>
                        {e.sys}/{e.dia}
                      </Text>
                    </View>
                  ))}
                </View>
              </>
            )}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' }, // + colors.scrim where it renders (E9)
  sheet: { borderWidth: 1, borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet, padding: SPACE.lg, paddingBottom: 34 /* own geometry: bottom clears the home indicator */ },
  sub: { fontSize: SIZE.sm, fontFamily: fonts.regular, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginTop: SPACE.lg },
  box: { flex: 1, borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, alignItems: 'center' },
  num: { fontSize: 30, fontFamily: fonts.mono, textAlign: 'center', minWidth: 80 }, // own geometry: the BP numbers never shrink, and 40 would crowd the two-up boxes
  cap: { fontSize: SIZE.xs, fontFamily: fonts.mono, letterSpacing: 0.8 },
  slash: { fontSize: 26, fontFamily: fonts.bold }, // own geometry: sized to sit between the two 30pt numbers
  cat: { marginTop: SPACE.md, borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md },
  save: { marginTop: SPACE.lg, height: 50, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center' },
  hist: { flexDirection: 'row', justifyContent: 'space-between', borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md },
  histT: { fontSize: SIZE.sm, fontFamily: fonts.mono },
});
