// Stacks page sheets (11-08 rework): what + opens (build your own, or start
// from a template), what ⋯ on a stack opens, and the cycle editor that used to
// live on the separate Cycle page (app/more/cycle.tsx, now a redirect here).
// Same bottom-sheet shape as the app's other edit flows.
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Pressable } from '../Pressable';
import { Icon, type IconName } from '../Icon';
import { PrimaryButton } from '../ui';
import { DatePickerField } from '../DatePickerField';
import { useTheme } from '../../lib/ThemeContext';
import { haptic } from '../../lib/haptics';
import { fonts, RADIUS, SCRIM, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { localDateStr, parseLocalDate } from '../../lib/dates';
import type { Protocol } from '../../lib/AppDataContext';
import type { ProtocolTemplate } from '../../lib/protocolTemplates';
import { TemplateRow } from './StackViews';

import { AppTextInput } from '../Input';
function Sheet({ title, sub, onClose, children }: { title: string; sub?: string; onClose: () => void; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, backgroundColor: SCRIM, justifyContent: 'flex-end' }}>
          <Pressable feel="none" style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" />
          <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet, borderWidth: 1, borderColor: colors.border, maxHeight: '86%' }}>
            <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginTop: 12 }} />
            <View style={{ paddingHorizontal: 20 /* own geometry: screen gutter 20 */, paddingTop: SPACE.lg, paddingBottom: SPACE.md, gap: SPACE.xs }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ ...TYPE.sheetTitle, color: colors.white }}>{title}</Text>
              {sub ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.body, color: colors.mutedHi }}>{sub}</Text> : null}
            </View>
            <ScrollView contentContainerStyle={{ paddingHorizontal: 20 /* own geometry: screen gutter */, paddingBottom: 36 /* own geometry: scroll-end clearance */, gap: SPACE.md }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {children}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function ActionRow({ icon, label, sub, onPress, tone, strong }: { icon: IconName; label: string; sub?: string; onPress: () => void; tone?: string; strong?: boolean }) {
  const { colors } = useTheme();
  const c = tone ?? colors.text;
  return (
    <Pressable
      onPress={onPress}
      feel="dim"
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 52, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.md, backgroundColor: colors.card, borderWidth: 1, borderColor: strong ? colors.emLine : colors.border }}
    >
      <View style={{ width: 34, height: 34, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', backgroundColor: strong ? colors.em : colors.sub }}>
        <Icon name={icon} size={16} color={strong ? '#000' : c} strokeWidth={strong ? 2.6 : 2} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowTitle, color: tone ?? colors.white }}>{label}</Text>
        {sub ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.regular, color: colors.mutedHi }}>{sub}</Text> : null}
      </View>
      {strong && <Icon name="chevR" size={13} color={colors.mutedHi} />}
    </Pressable>
  );
}

/** What + opens: build one yourself, or start from a template. */
export function NewStackSheet({
  templates,
  onClose,
  onBuild,
  onTemplate,
}: {
  templates: ProtocolTemplate[];
  onClose: () => void;
  onBuild: () => void;
  onTemplate: (t: ProtocolTemplate) => void;
}) {
  const { colors } = useTheme();
  return (
    <Sheet title="New stack" sub="A stack is the compounds you run together, on a schedule." onClose={onClose}>
      <ActionRow strong icon="plus" label="Build your own" sub="Pick compounds, schedule and length" onPress={onBuild} />
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.mutedHi, marginTop: SPACE.md }}>Or start from a template</Text>
      <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, overflow: 'hidden', backgroundColor: colors.card }}>
        {templates.map((t, i) => (
          <TemplateRow key={t.id} t={t} first={i === 0} onPress={() => onTemplate(t)} />
        ))}
      </View>
    </Sheet>
  );
}

/** What ⋯ on a stack opens. Delete asks once more, in place. */
export function StackMenuSheet({
  stack,
  canUp,
  canDown,
  onClose,
  onEdit,
  onCycle,
  onDuplicate,
  onMove,
  onDelete,
}: {
  stack: Protocol;
  canUp: boolean;
  canDown: boolean;
  onClose: () => void;
  onEdit: () => void;
  onCycle: () => void;
  onDuplicate: () => void;
  onMove: (dir: -1 | 1) => void;
  onDelete: () => void;
}) {
  const { colors } = useTheme();
  const [confirm, setConfirm] = useState(false);
  return (
    <Sheet title={stack.name} onClose={onClose}>
      <ActionRow icon="edit" label="Edit stack" sub="Compounds, schedule, notes" onPress={onEdit} />
      <ActionRow icon="rotate" label={stack.weeks ? 'Edit cycle' : 'Set a cycle length'} sub="Start date and length in weeks" onPress={onCycle} />
      <ActionRow icon="file" label="Duplicate" onPress={onDuplicate} />
      {canUp && <ActionRow icon="chevU" label="Move up" onPress={() => onMove(-1)} />}
      {canDown && <ActionRow icon="chevD" label="Move down" onPress={() => onMove(1)} />}
      <ActionRow
        icon="x"
        label={confirm ? 'Tap again to delete' : 'Delete stack'}
        sub={confirm ? 'Your logged doses stay in History' : undefined}
        tone={colors.red}
        onPress={() => {
          if (!confirm) {
            haptic('light');
            setConfirm(true);
            return;
          }
          onDelete();
        }}
      />
    </Sheet>
  );
}

// Cycles can be planned ahead: let the picker reach a year out.
const maxStart = () => {
  const t = new Date();
  return localDateStr(new Date(t.getFullYear() + 1, t.getMonth(), t.getDate()));
};
const WEEK_PRESETS = [4, 8, 12, 16];

/** Start date + length. "Stop tracking" makes the stack ongoing again. */
export function CycleSheet({
  stack,
  onClose,
  onSave,
}: {
  stack: Protocol;
  onClose: () => void;
  onSave: (patch: Partial<Protocol>) => void;
}) {
  const { colors } = useTheme();
  const tracked = !!stack.weeks;
  const [start, setStart] = useState(tracked && stack.startDate ? localDateStr(parseLocalDate(stack.startDate)) : localDateStr());
  const [weeks, setWeeks] = useState(String(stack.weeks ?? 8));
  const w = parseInt(weeks, 10);
  const valid = !isNaN(w) && w > 0 && w <= 104;
  const label = { ...TYPE.kicker, color: colors.mutedHi };
  return (
    <Sheet title={tracked ? 'Edit cycle' : 'Track as a cycle'} sub="The stack card counts the weeks down from the start date." onClose={onClose}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={label}>Start date</Text>
      <DatePickerField value={start} onChange={setStart} maxDate={maxStart()} />
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[label, { marginTop: SPACE.sm }]}>Length (weeks)</Text>
      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
        {WEEK_PRESETS.map((n) => {
          const on = w === n;
          return (
            <Pressable
              key={n}
              onPress={() => {
                haptic('tick');
                setWeeks(String(n));
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={{ flex: 1, minHeight: 44, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: on ? colors.emLine : colors.border, backgroundColor: on ? colors.emDim : colors.card }}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: on ? colors.em : colors.mutedHi }}>{n} wk</Text>
            </Pressable>
          );
        })}
      </View>
      <AppTextInput
        maxLength={3}
        value={weeks}
        onChangeText={setWeeks}
        keyboardType="number-pad"
        accessibilityLabel="Length in weeks"
        placeholder="Weeks"
        placeholderTextColor={colors.muted}
        // own geometry: paddingVertical 14 keeps the field at its 44+ px height
        style={{ borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, paddingVertical: SPACE.lg, fontSize: SIZE.md, fontFamily: fonts.regular, backgroundColor: colors.bg, borderColor: colors.border, color: colors.white }}
      />
      <View style={{ marginTop: SPACE.sm }}>
        <PrimaryButton label="Save" icon="check" disabled={!valid || !start} onPress={() => onSave({ startDate: start, weeks: w })} />
      </View>
      {tracked && (
        <Pressable
          onPress={() => {
            haptic('soft');
            onSave({ weeks: undefined });
          }}
          accessibilityRole="button"
          style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: colors.mutedHi }}>Stop tracking as a cycle</Text>
        </Pressable>
      )}
    </Sheet>
  );
}
