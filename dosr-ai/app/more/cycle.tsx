// Cycle tracker — start/end dates and progress for each protocol stack.
// Ported from the cycle-tracking fields the web build attached to protocols
// (App.jsx.txt:4010+, ProtocolsScreen).
import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { useAppData, type Protocol } from '../../lib/AppDataContext';
import { localDateStr, parseLocalDate } from '../../lib/dates';
import { haptic } from '../../lib/haptics';
import { Card, EmptyState, PrimaryButton, ScreenScroll, SectionLabel } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { ListSkeleton } from '../../components/Skeleton';
import { DatePickerField } from '../../components/DatePickerField';
import { fonts } from '../../lib/theme';

// Cycles can be planned ahead — let the picker reach a year into the future.
const maxStartDate = () => {
  const t = new Date();
  return localDateStr(new Date(t.getFullYear() + 1, t.getMonth(), t.getDate()));
};

const DAY = 86400000;
const todayISO = () => localDateStr();

function fmt(date: string) {
  const d = parseLocalDate(date);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function CycleCard({ stack }: { stack: Protocol }) {
  const { colors } = useTheme();
  const { updateProtocol } = useAppData();
  const [editOpen, setEditOpen] = useState(false);
  const [draftStart, setDraftStart] = useState('');
  const [draftWeeks, setDraftWeeks] = useState('');

  const weeks = stack.weeks ?? 8;
  const started = !!stack.startDate;

  let progress = 0;
  let daysElapsed = 0;
  let daysLeft = 0;
  let endLabel = '—';
  if (started && stack.startDate) {
    const startMs = new Date(stack.startDate).getTime();
    const endMs = startMs + weeks * 7 * DAY;
    endLabel = fmt(localDateStr(new Date(endMs)));
    const now = Date.now();
    daysElapsed = Math.max(0, Math.floor((now - startMs) / DAY));
    daysLeft = Math.max(0, Math.ceil((endMs - now) / DAY));
    progress = Math.max(0, Math.min(100, ((now - startMs) / (endMs - startMs)) * 100));
  }

  const startCycle = () => {
    haptic('medium');
    updateProtocol(stack.id, { startDate: todayISO() });
  };

  const openEdit = () => {
    setDraftStart(stack.startDate ?? todayISO());
    setDraftWeeks(String(weeks));
    setEditOpen(true);
  };

  const saveEdit = () => {
    haptic('light');
    const w = parseInt(draftWeeks, 10);
    updateProtocol(stack.id, {
      startDate: draftStart.trim() || stack.startDate,
      weeks: isNaN(w) || w <= 0 ? weeks : w,
    });
    setEditOpen(false);
  };

  const complete = started && daysLeft === 0;

  return (
    <Card>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.name, { color: colors.white }]}>{stack.name}</Text>
          <Text style={[styles.sub, { color: colors.mutedHi }]}>
            {(stack.items || []).length} compound{(stack.items || []).length === 1 ? '' : 's'} · {weeks} weeks
          </Text>
        </View>
        {started && (
          <Pressable onPress={openEdit} hitSlop={8} style={[styles.editBtn, { borderColor: colors.border }]}>
            <Icon name="edit" size={13} color={colors.text} />
          </Pressable>
        )}
      </View>

      {started ? (
        <>
          <View style={styles.dateRow}>
            <View>
              <Text style={[styles.dateLabel, { color: colors.mutedHi }]}>START</Text>
              <Text style={[styles.dateValue, { color: colors.text }]}>{fmt(stack.startDate!)}</Text>
            </View>
            <Icon name="arrowR" size={14} color={colors.muted} />
            <View>
              <Text style={[styles.dateLabel, { color: colors.mutedHi }]}>END</Text>
              <Text style={[styles.dateValue, { color: colors.text }]}>{endLabel}</Text>
            </View>
          </View>

          <View style={[styles.track, { backgroundColor: colors.bg }]}>
            <View
              style={[
                styles.fill,
                { width: `${progress}%`, backgroundColor: complete ? colors.em : colors.emHi },
              ]}
            />
          </View>
          <Text style={[styles.progressNote, { color: complete ? colors.em : colors.mutedHi }]}>
            {complete
              ? `Cycle complete — ${daysElapsed} days logged`
              : `Day ${daysElapsed} of ${weeks * 7} · ${daysLeft} day${daysLeft === 1 ? '' : 's'} remaining`}
          </Text>

          <Pressable
            onPress={() => {
              haptic('soft');
              updateProtocol(stack.id, { startDate: undefined });
            }}
            hitSlop={6}
            style={[styles.resetBtn, { borderColor: colors.border }]}
          >
            <Text style={[styles.resetText, { color: colors.muted }]}>Reset cycle</Text>
          </Pressable>
        </>
      ) : (
        <View style={{ marginTop: 10, gap: 8 }}>
          <Text style={[styles.notStarted, { color: colors.muted }]}>
            No cycle running. Start one to track {weeks} weeks of progress.
          </Text>
          <PrimaryButton label="Start cycle today" icon="flame" onPress={startCycle} />
        </View>
      )}

      {/* Edit cycle — a bottom sheet like every other edit flow in the app
          (this was the one remaining centered form dialog). */}
      <Modal visible={editOpen} transparent animationType="slide" onRequestClose={() => setEditOpen(false)}>
        {/* The number pad pushes the sheet up instead of covering the weeks box. */}
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={() => setEditOpen(false)}>
          <Pressable
            style={[styles.editSheet, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={[styles.grabber, { backgroundColor: colors.border }]} />
            <Text style={[styles.editTitle, { color: colors.white }]}>Edit cycle</Text>
            <Text style={[styles.fieldLabel, { color: colors.mutedHi }]}>START DATE</Text>
            <View>
              <DatePickerField value={draftStart} onChange={setDraftStart} maxDate={maxStartDate()} />
            </View>
            <Text style={[styles.fieldLabel, { color: colors.mutedHi }]}>LENGTH (WEEKS)</Text>
            <TextInput
              maxLength={8}
              value={draftWeeks}
              onChangeText={setDraftWeeks}
              keyboardType="number-pad"
              placeholderTextColor={colors.muted}
              style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.white }]}
            />
            <PrimaryButton label="Save" icon="check" onPress={saveEdit} />
          </Pressable>
        </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </Card>
  );
}

export default function CycleScreen() {
  const { protocols, hydrated } = useAppData();
  const active = protocols.filter((p) => p.startDate);

  if (!hydrated) {
    return (
      <View style={{ flex: 1 }}>
        <ListSkeleton rows={4} />
      </View>
    );
  }

  return (
    <ScreenScroll contentStyle={{ paddingBottom: 138 }}>
      {active.length > 0 && <SectionLabel>Active cycles</SectionLabel>}
      {protocols.length === 0 ? (
        <EmptyState
          icon="clock"
          title="No stacks to track"
          sub="Create a stack first, then start a cycle to track its start and end dates."
        />
      ) : (
        protocols.map((p) => <CycleCard key={p.id} stack={p} />)
      )}
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontSize: 15, fontWeight: '800', fontFamily: fonts.extrabold },
  sub: { fontSize: 11.5, marginTop: 2, fontFamily: fonts.regular },
  editBtn: { width: 36, height: 36, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 12, marginBottom: 10 },
  dateLabel: { fontSize: 9, fontWeight: '700', letterSpacing: 1, fontFamily: fonts.bold },
  dateValue: { fontSize: 13, fontWeight: '700', marginTop: 2, fontFamily: fonts.bold },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  progressNote: { fontSize: 11.5, fontWeight: '600', marginTop: 7, fontFamily: fonts.semibold },
  resetBtn: { borderWidth: 1, borderRadius: 9, paddingVertical: 12, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  resetText: { fontSize: 14, fontWeight: '700', fontFamily: fonts.bold },
  notStarted: { fontSize: 12, lineHeight: 17, fontFamily: fonts.regular },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
  editSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 32,
    gap: 8,
  },
  grabber: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 10 },
  editTitle: { fontSize: 16, fontWeight: '800', marginBottom: 2, fontFamily: fonts.extrabold },
  fieldLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 1, fontFamily: fonts.bold },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 14, fontSize: 14, fontFamily: fonts.regular },
});
