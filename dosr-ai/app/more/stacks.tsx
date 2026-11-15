// Stacks / Protocols — create, edit, reorder, delete protocols and the
// compounds inside them; plus 6 pre-built templates. Rebuilt fresh from the
// web build's ProtocolsScreen + CreateProtocolModal + EditStackModal +
// TemplatePreviewModal (App.jsx.txt:13841, 14042, 14003, 4680).
import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Pressable } from '../../components/Pressable';
import Animated, { FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';
import { CARD_DEPTH } from '../../lib/depth';
import { useSelectPop } from '../../components/SelectPop';
import { MOTION } from '../../lib/motion';
import { useAppData } from '../../lib/AppDataContext';
import type { Protocol, ProtocolItem, CustomCompound } from '../../lib/AppDataContext';
import { localDateStr } from '../../lib/dates';
import { haptic } from '../../lib/haptics';
import { fonts, TEXT_SCALE_CAP, TYPE } from '../../lib/theme';
import { LIBRARY, CATEGORIES, type Compound } from '../../lib/compounds';
import { Icon } from '../../components/Icon';
import { Mascot } from '../../components/Mascot';
import { DatePickerField } from '../../components/DatePickerField';
import { useWinFeedback } from '../../components/winFeedback';
import { Bounce } from '../../components/Bounce';
import { PROTOCOL_TEMPLATES, type ProtocolTemplate } from '../../lib/protocolTemplates';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { useVials } from '../../lib/useVials';
import type { Dose } from '../../lib/streak';
import { lowVials, nextDue } from '../../lib/stackStats';
import { RestockLine, SectionRow, StackCard, StacksSummary, TemplateList, stackColor } from '../../components/stacks/StackViews';
import { RouteNote } from '../../components/stacks/RouteNote';
import { CycleSheet, NewStackSheet, StackMenuSheet } from '../../components/stacks/StackSheets';
import { commaToDot } from '../../lib/numericField';

// Free-tier cap: max stacks (= Protocols) a free user can create; paid = unlimited.
// (Locked product spec — the same cap is mirrored in app/(tabs)/library.tsx for the
// "New stack" path in the compound detail sheet. Both must agree on FREE_STACK_LIMIT.)
//
// Deliberately NOT enforced in app/onboarding.tsx: a brand-new user must be able to
// create their first stack during setup without ever meeting the paywall.
const FREE_STACK_LIMIT = 2;

const FREQ_OPTIONS = [
  'Daily',
  '2x daily',
  '3x daily',
  'Every other day',
  '2x weekly',
  '3x weekly',
  'Weekly',
  'Bi-weekly',
  'Monthly',
  'As needed',
];

const UNIT_OPTIONS = ['mcg', 'mg', 'IU', 'g'] as const;
type Unit = (typeof UNIT_OPTIONS)[number];

const WEEK_PRESETS: { weeks: number | undefined; label: string }[] = [
  { weeks: 4, label: '4 wk' },
  { weeks: 8, label: '8 wk' },
  { weeks: 12, label: '12 wk' },
  { weeks: 16, label: '16 wk' },
  { weeks: undefined, label: 'Ongoing' },
];

const TITRATION_PRESETS: { id: string; label: string; value: string | null }[] = [
  { id: 'none', label: 'None', value: null },
  { id: '2wk', label: '2 wk ramp', value: 'Ramp over 2 weeks' },
  { id: '4wk', label: '4 wk ramp', value: 'Ramp over 4 weeks' },
  { id: '6wk', label: '6 wk ramp', value: 'Ramp over 6 weeks' },
  { id: '8wk', label: '8 wk ramp', value: 'Ramp over 8 weeks' },
];

const toUnit = (raw: string): Unit | null => {
  const r = raw.toLowerCase();
  return r === 'iu' ? 'IU' : r === 'mg' ? 'mg' : r === 'g' ? 'g' : r === 'mcg' ? 'mcg' : null;
};

/** `fallback` is the compound's library unit, used while the dose is still blank
 *  (a compound added from the Library starts with no dose: the user sets their own). */
function parseDose(s: string, fallback?: string): { num: string; unit: Unit } {
  const trimmed = (s || '').trim();
  const base = toUnit(fallback || '') ?? 'mcg';
  const m = trimmed.match(/^([0-9]*\.?[0-9]*)\s*([a-zA-Z]+)?$/);
  if (!m) return { num: trimmed, unit: base };
  return { num: m[1] || '', unit: toUnit(m[2] || '') ?? base };
}

function combineDose(num: string, unit: Unit): string {
  return `${num}${unit}`;
}

function titrationKeyFor(s: string | null | undefined): string {
  if (!s) return 'none';
  const match = TITRATION_PRESETS.find((p) => p.value === s);
  return match?.id || 'custom';
}

// Furthest end-date a stack can run. ~10 years out keeps the calendar honest
// without letting users pick "year 9999". Used as DatePickerField maxDate.
function futureMaxDate(): string {
  const d = new Date();
  return localDateStr(new Date(d.getFullYear() + 10, d.getMonth(), d.getDate()));
}

function UnitPill({ unit, sel, onPress }: { unit: Unit; sel: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const pop = useSelectPop(sel);
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={{
        backgroundColor: sel ? colors.emDim : colors.bg,
        borderWidth: 1,
        borderColor: sel ? colors.emLine : colors.border,
        borderRadius: 7,
        paddingVertical: 9,
        paddingHorizontal: 12,
        minWidth: 34,
        alignItems: 'center',
      }}
    >
      <Animated.View style={pop}>
        <Text
          style={{
            fontSize: 12.5,
            fontWeight: '700',
            fontFamily: fonts.bold,
            color: sel ? colors.em : colors.mutedHi,
            letterSpacing: -0.05,
          }}
        >
          {unit}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

function UnitPills({ value, onChange }: { value: string; onChange: (u: Unit) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {UNIT_OPTIONS.map((u) => (
        <UnitPill key={u} unit={u} sel={value === u} onPress={() => onChange(u)} />
      ))}
    </View>
  );
}

function WeekChip({ label, sel, onPress }: { label: string; sel: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const pop = useSelectPop(sel);
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={{
        backgroundColor: sel ? colors.emDim : colors.card,
        borderWidth: 1,
        borderColor: sel ? colors.emLine : colors.border,
        borderRadius: 7,
        paddingVertical: 9,
        paddingHorizontal: 12,
      }}
    >
      <Animated.View style={pop}>
        <Text
          style={{
            fontSize: 12.5,
            fontWeight: '700',
            fontFamily: fonts.bold,
            color: sel ? colors.em : colors.mutedHi,
            letterSpacing: -0.05,
          }}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

function WeeksChips({
  value,
  onChange,
}: {
  value: number | undefined;
  onChange: (weeks: number | undefined) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5 }}>
      {WEEK_PRESETS.map((p) => (
        <WeekChip key={p.label} label={p.label} sel={value === p.weeks} onPress={() => onChange(p.weeks)} />
      ))}
    </ScrollView>
  );
}

function TitrationChip({ label, sel, onPress }: { label: string; sel: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const pop = useSelectPop(sel);
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={{
        backgroundColor: sel ? colors.emDim : colors.card,
        borderWidth: 1,
        borderColor: sel ? colors.emLine : colors.border,
        borderRadius: 7,
        paddingVertical: 9,
        paddingHorizontal: 12,
      }}
    >
      <Animated.View style={pop}>
        <Text
          style={{
            fontSize: 12.5,
            fontWeight: '700',
            fontFamily: fonts.bold,
            color: sel ? colors.em : colors.mutedHi,
            letterSpacing: -0.05,
          }}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

function TitrationChips({
  value,
  onChange,
  customMode,
  onCustomMode,
}: {
  value: string | null | undefined;
  onChange: (v: string | null) => void;
  customMode: boolean;
  onCustomMode: (on: boolean) => void;
}) {
  const activeKey = customMode ? 'custom' : titrationKeyFor(value);

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5 }}>
      {TITRATION_PRESETS.map((p) => (
        <TitrationChip
          key={p.id}
          label={p.label}
          sel={activeKey === p.id}
          onPress={() => {
            onCustomMode(false);
            onChange(p.value);
          }}
        />
      ))}
      <TitrationChip
        key="custom"
        label="Custom"
        sel={activeKey === 'custom'}
        onPress={() => onCustomMode(true)}
      />
    </ScrollView>
  );
}

// ── Compound picker (shared by Create + Edit) ────────────────────────────────
function CompoundPicker({
  customCompounds,
  onPick,
  onBack,
}: {
  customCompounds: CustomCompound[];
  onPick: (c: Compound | CustomCompound) => void;
  onBack: () => void;
}) {
  const { colors } = useTheme();
  const [search, setSearch] = useState('');
  const all = useMemo(() => [...LIBRARY, ...customCompounds], [customCompounds]);
  const q = search.toLowerCase().trim();
  const filtered = q
    ? all
        .filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            (c.cls || '').toLowerCase().includes(q),
        )
        .slice(0, 25)
    : all.slice(0, 30);

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 13 }}>
        <Pressable
          onPress={onBack}
          hitSlop={6}
          style={{
            width: 40,
            height: 44,
            borderRadius: 10,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.sub,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="chevL" size={18} color={colors.mutedHi} />
        </Pressable>
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 9,
            backgroundColor: colors.bg,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 11,
            paddingHorizontal: 13,
            minHeight: 44,
          }}
        >
          <Icon name="search" size={16} color={colors.mutedHi} />
          <TextInput
            maxLength={80}
            autoFocus
            value={search}
            onChangeText={setSearch}
            placeholder="Search compounds…"
            placeholderTextColor={colors.muted}
            style={{
              flex: 1,
              paddingVertical: 12,
              color: colors.white,
              fontSize: 15,
              fontFamily: fonts.medium,
              fontWeight: '500',
            }}
          />
          {!!search && (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <Icon name="x" size={14} color={colors.muted} />
            </Pressable>
          )}
        </View>
      </View>
      <View style={{ gap: 5 }}>
        {filtered.map((c) => {
          const meta = CATEGORIES.find((cat) => cat.id === c.cat);
          const dot = meta?.c || colors.muted;
          return (
            <Pressable
              key={c.id}
              onPress={() => onPick(c)}
              style={{
                backgroundColor: colors.card,
                ...CARD_DEPTH,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: 10,
                paddingVertical: 9,
                paddingHorizontal: 11,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: dot }} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text
                  style={{ fontSize: 12.5, color: colors.white, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.13 }}
                >
                  {c.name}
                </Text>
                <Text style={{ fontSize: 11, color: colors.mutedHi, fontFamily: fonts.mono, marginTop: 1, fontWeight: '500' }}>
                  {meta?.l || c.cat} · {c.cls}
                </Text>
              </View>
            </Pressable>
          );
        })}
        {filtered.length === 0 && (
          <Text
            style={{ fontSize: 11, color: colors.mutedHi, textAlign: 'center', paddingVertical: 24, fontFamily: fonts.regular }}
          >
            No compounds match &quot;{search}&quot;
          </Text>
        )}
      </View>
    </View>
  );
}

// ── Frequency chips ──────────────────────────────────────────────────────────
function FreqChip({ label, sel, onPress }: { label: string; sel: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const pop = useSelectPop(sel);
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={{
        backgroundColor: sel ? colors.emDim : colors.card,
        borderWidth: 1,
        borderColor: sel ? colors.emLine : colors.border,
        borderRadius: 7,
        paddingVertical: 9,
        paddingHorizontal: 12,
      }}
    >
      <Animated.View style={pop}>
        <Text style={{ fontSize: 12.5, fontWeight: '700', fontFamily: fonts.bold, color: sel ? colors.em : colors.mutedHi }}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

function FreqChips({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5 }}>
      {FREQ_OPTIONS.map((f) => (
        <FreqChip key={f} label={f} sel={value === f} onPress={() => onChange(f)} />
      ))}
    </ScrollView>
  );
}

// ── Template preview sheet ───────────────────────────────────────────────────
function TemplatePreviewSheet({
  template,
  onClose,
  onAdopt,
}: {
  template: ProtocolTemplate;
  onClose: () => void;
  onAdopt: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            borderWidth: 1,
            borderColor: colors.border,
            maxHeight: '85%',
          }}
        >
          <ScrollView contentContainerStyle={{ paddingTop: 22, paddingHorizontal: 20, paddingBottom: 28 }}>
            <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: 16 }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6, gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 20, fontWeight: '800', color: colors.white, fontFamily: fonts.extrabold, letterSpacing: -0.5 }}>
                  {template.name}
                </Text>
                <Text style={{ fontSize: 11.5, color: colors.mutedHi, marginTop: 4, fontFamily: fonts.regular, lineHeight: 16.7 }}>
                  {template.desc}
                </Text>
              </View>
              <Pressable
                onPress={onClose}
                hitSlop={6}
                style={{
                  backgroundColor: colors.sub,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 10,
                  width: 36,
                  height: 36,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="x" size={13} color={colors.muted} />
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 12, marginBottom: 14, flexWrap: 'wrap' }}>
              <View
                style={{
                  backgroundColor: colors.emDim,
                  borderWidth: 1,
                  borderColor: colors.emLine,
                  paddingVertical: 3,
                  paddingHorizontal: 9,
                  borderRadius: 5,
                }}
              >
                <Text style={{ fontSize: 11, color: colors.em, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.57, textTransform: 'uppercase' }}>
                  {template.category}
                </Text>
              </View>
              <View
                style={{
                  backgroundColor: colors.card,
                  borderWidth: 1,
                  borderColor: colors.border,
                  paddingVertical: 3,
                  paddingHorizontal: 9,
                  borderRadius: 5,
                }}
              >
                <Text style={{ fontSize: 11, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.57, textTransform: 'uppercase' }}>
                  {template.weeks ? `${template.weeks} weeks` : 'Ongoing'}
                </Text>
              </View>
            </View>
            <Text
              style={{
                fontSize: 11,
                color: colors.mutedHi,
                fontWeight: '700',
                fontFamily: fonts.bold,
                letterSpacing: 1,
                textTransform: 'uppercase',
                marginBottom: 8,
              }}
            >
              Compounds
            </Text>
            <View style={{ gap: 6, marginBottom: 18 }}>
              {template.items.map((it, i) => (
                <View
                  key={i}
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingVertical: 10,
                    paddingHorizontal: 12,
                    backgroundColor: colors.card,
                    ...CARD_DEPTH,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 10,
                  }}
                >
                  <Text
                    style={{ fontSize: 13, color: colors.white, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.2 }}
                  >
                    {it.compound}
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.em, fontWeight: '600', fontFamily: fonts.mono }}>
                    {[it.dose, it.freq].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              ))}
            </View>
            <Bounce
              onPress={onAdopt}
              haptic={null}
              style={{ backgroundColor: colors.em, paddingVertical: 16, minHeight: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={{ fontSize: 15, fontWeight: '800', fontFamily: fonts.extrabold, color: '#000', letterSpacing: -0.13 }}>
                Adopt this template
              </Text>
            </Bounce>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// ── Create-protocol sheet ────────────────────────────────────────────────────
type DraftItem = { compound: string; dose: string; freq: string };

function CreateProtocolSheet({
  onClose,
  onSave,
}: {
  onClose: () => void;
  onSave: (p: Omit<Protocol, 'id'>) => void;
}) {
  const { colors } = useTheme();
  const { customCompounds } = useAppData();
  const [name, setName] = useState('');
  const [weeks, setWeeks] = useState('');
  const [cycleOn, setCycleOn] = useState('');
  const [cycleOff, setCycleOff] = useState('');
  const [items, setItems] = useState<DraftItem[]>([]);
  const [picker, setPicker] = useState(false);

  const addItem = (cmp: Compound | CustomCompound) => {
    const unit = (cmp as any).unit || 'mcg';
    const dose = unit === 'mcg' ? '250mcg' : unit === 'mg' ? '10mg' : unit === 'IU' ? '2IU' : '100mg';
    setItems((arr) => [...arr, { compound: cmp.name, dose, freq: 'Daily' }]);
    setPicker(false);
  };
  const removeItem = (i: number) => setItems((arr) => arr.filter((_, j) => j !== i));
  const updateItem = (i: number, k: 'dose' | 'freq', v: string) =>
    setItems((arr) => arr.map((it, j) => (j === i ? { ...it, [k]: v } : it)));

  const valid = !!name.trim() && items.length > 0;
  const finish = () => {
    if (!valid) return;
    // Haptic is owned by win.milestone in the parent onSave — don't double-buzz.
    onSave({
      name: name.trim(),
      items,
      weeks: weeks ? parseInt(weeks, 10) : undefined,
      cycleOnWeeks: cycleOn ? parseInt(cycleOn, 10) : undefined,
      cycleOffWeeks: cycleOff ? parseInt(cycleOff, 10) : undefined,
      startDate: new Date().toISOString(),
    } as Omit<Protocol, 'id'>);
  };

  const IS = {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 9,
    paddingVertical: 10,
    paddingHorizontal: 12,
    color: colors.white,
    fontSize: 13,
    fontFamily: fonts.medium,
    fontWeight: '500' as const,
  };
  const LS = {
    fontSize: 11,
    color: colors.mutedHi,
    fontWeight: '700' as const,
    fontFamily: fonts.bold,
    letterSpacing: 1,
    textTransform: 'uppercase' as const,
    marginBottom: 5,
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: colors.border,
              maxHeight: '90%',
            }}
          >
            <ScrollView
              contentContainerStyle={{ paddingTop: 22, paddingHorizontal: 20, paddingBottom: 28 }}
              keyboardShouldPersistTaps="handled"
            >
              <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: 16 }} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{ fontSize: 19, fontWeight: '800', color: colors.white, fontFamily: fonts.extrabold, letterSpacing: -0.475 }}
                  >
                    New stack
                  </Text>
                  <Text style={{ fontSize: 11.5, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular }}>
                    Build a custom stack from scratch
                  </Text>
                </View>
                <Pressable
                  onPress={onClose}
                  hitSlop={6}
                  style={{
                    backgroundColor: colors.sub,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 10,
                    width: 36,
                    height: 36,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="x" size={13} color={colors.muted} />
                </Pressable>
              </View>

              {picker ? (
                <CompoundPicker
                  customCompounds={customCompounds}
                  onPick={addItem}
                  onBack={() => setPicker(false)}
                />
              ) : (
                <View style={{ gap: 11 }}>
                  <View>
                    <Text style={LS}>Stack name *</Text>
                    <TextInput
                      maxLength={80}
                      value={name}
                      onChangeText={setName}
                      placeholder="e.g. Wolverine, Recomp Q1"
                      placeholderTextColor={colors.muted}
                      style={IS}
                    />
                  </View>
                  <View>
                    <Text style={LS}>Cycle length (weeks, optional)</Text>
                    <TextInput
                      maxLength={8}
                      value={weeks}
                      onChangeText={setWeeks}
                      placeholder="Leave blank for ongoing"
                      placeholderTextColor={colors.muted}
                      keyboardType="number-pad"
                      style={IS}
                    />
                  </View>
                  <View>
                    <Text style={LS}>Cycle on / off (optional)</Text>
                    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                      <TextInput
                        maxLength={8}
                        value={cycleOn}
                        onChangeText={setCycleOn}
                        placeholder="Weeks on"
                        placeholderTextColor={colors.muted}
                        keyboardType="number-pad"
                        style={[IS, { flex: 1, textAlign: 'center' }]}
                      />
                      <Text style={{ color: colors.muted, fontSize: 14, fontWeight: '700', fontFamily: fonts.bold }}>/</Text>
                      <TextInput
                        maxLength={8}
                        value={cycleOff}
                        onChangeText={setCycleOff}
                        placeholder="Weeks rest"
                        placeholderTextColor={colors.muted}
                        keyboardType="number-pad"
                        style={[IS, { flex: 1, textAlign: 'center' }]}
                      />
                    </View>
                    <Text style={{ fontSize: 11, color: colors.mutedHi, marginTop: 5, lineHeight: 14, fontFamily: fonts.regular }}>
                      For cycled compounds (e.g. 8 on / 4 off). Leave blank for continuous use.
                    </Text>
                  </View>

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
                    <Text style={LS}>Compounds ({items.length})</Text>
                    <Pressable
                      onPress={() => setPicker(true)}
                      hitSlop={6}
                      style={{
                        backgroundColor: colors.emDim,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        borderRadius: 8,
                        paddingVertical: 12,
                        paddingHorizontal: 16,
                        minHeight: 44,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <Icon name="plus" size={11} color={colors.em} strokeWidth={2.5} />
                      <Text style={{ fontSize: 14, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>Add</Text>
                    </Pressable>
                  </View>

                  {items.length === 0 ? (
                    <View
                      style={{
                        backgroundColor: colors.bg,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderStyle: 'dashed',
                        borderRadius: 11,
                        paddingVertical: 18,
                        paddingHorizontal: 14,
                      }}
                    >
                      <Text style={{ fontSize: 11.5, color: colors.muted, textAlign: 'center', fontFamily: fonts.regular }}>
                        Add a compound and I&apos;ll start the protocol with it.
                      </Text>
                    </View>
                  ) : (
                    items.map((it, i) => (
                      <View
                        key={i}
                        style={{
                          backgroundColor: colors.card,
                          ...CARD_DEPTH,
                          borderWidth: 1,
                          borderColor: colors.border,
                          borderRadius: 11,
                          paddingVertical: 10,
                          paddingHorizontal: 11,
                          gap: 8,
                        }}
                      >
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                          <Text
                            style={{ fontSize: 12.5, color: colors.white, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.13, flex: 1 }}
                          >
                            {it.compound}
                          </Text>
                          <Pressable onPress={() => removeItem(i)} hitSlop={12} style={{ padding: 4 }}>
                            <Icon name="x" size={12} color={colors.muted} />
                          </Pressable>
                        </View>
                        <RouteNote compound={it.compound} />
                        <TextInput
                          maxLength={80}
                          value={it.dose}
                          onChangeText={(v) => updateItem(i, 'dose', v)}
                          placeholder="250mcg"
                          placeholderTextColor={colors.muted}
                          style={[IS, { paddingVertical: 7, fontSize: 12, fontFamily: fonts.mono }]}
                        />
                        <FreqChips value={it.freq} onChange={(v) => updateItem(i, 'freq', v)} />
                      </View>
                    ))
                  )}

                  <Bounce
                    onPress={finish}
                    disabled={!valid}
                    haptic={null}
                    style={{
                      backgroundColor: valid ? colors.em : colors.sub,
                      paddingVertical: 16,
                      minHeight: 52,
                      borderRadius: 11,
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginTop: 6,
                    }}
                  >
                    <Text style={{ fontSize: 15, fontWeight: '800', fontFamily: fonts.extrabold, color: valid ? '#000' : colors.muted, letterSpacing: -0.13 }}>
                      Save stack
                    </Text>
                  </Bounce>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Per-compound editor row (Edit sheet) ─────────────────────────────────────
// Pulls dose into a number input + unit-pill selector, dates into the shared
// DatePickerField, and titration into a preset chip row with a Custom escape
// hatch. customMode is local so the input stays open while the user is
// composing, even before they've typed.
function CompoundEditRow({
  item,
  onRemove,
  onUpdate,
}: {
  item: ProtocolItem;
  onRemove: () => void;
  onUpdate: (k: 'dose' | 'freq' | 'startDate' | 'endDate' | 'titration', v: string | null) => void;
}) {
  const { colors } = useTheme();
  const dose = parseDose(item.dose, LIBRARY.find((c) => c.name === item.compound)?.unit);
  const titrationStr = typeof item.titration === 'string' ? item.titration : '';
  const presetKey = titrationKeyFor(item.titration);
  const [forceCustom, setForceCustom] = useState(false);
  const customMode = forceCustom || presetKey === 'custom';
  const futureMax = useMemo(() => futureMaxDate(), []);

  const IS = {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 9,
    paddingVertical: 10,
    paddingHorizontal: 12,
    color: colors.white,
    fontSize: 13,
    fontFamily: fonts.medium,
    fontWeight: '500' as const,
  };
  const subLabel = {
    fontSize: 11,
    color: colors.mutedHi,
    fontWeight: '700' as const,
    letterSpacing: 0.54,
    textTransform: 'uppercase' as const,
    fontFamily: fonts.bold,
    marginBottom: 5,
  };

  return (
    <View
      style={{
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 12,
        gap: 10,
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text
          style={{
            fontSize: 13,
            color: colors.white,
            fontWeight: '700',
            fontFamily: fonts.bold,
            letterSpacing: -0.13,
            flex: 1,
          }}
        >
          {item.compound}
        </Text>
        <Pressable onPress={onRemove} hitSlop={12} style={{ padding: 4 }}>
          <Icon name="x" size={13} color={colors.muted} />
        </Pressable>
      </View>
      <RouteNote compound={item.compound} />

      <View>
        <Text style={subLabel}>Dose</Text>
        <View style={{ flexDirection: 'row', gap: 7, alignItems: 'center' }}>
          <TextInput
            maxLength={8}
            value={dose.num}
            onChangeText={(v) => onUpdate('dose', combineDose(commaToDot(v), dose.unit))}
            placeholder="250"
            placeholderTextColor={colors.muted}
            keyboardType="decimal-pad"
            style={[
              IS,
              {
                flex: 1,
                paddingVertical: 8,
                fontSize: 14,
                fontFamily: fonts.mono,
                fontWeight: '700',
                textAlign: 'center',
              },
            ]}
          />
          <UnitPills value={dose.unit} onChange={(u) => onUpdate('dose', combineDose(dose.num, u))} />
        </View>
      </View>

      <View>
        <Text style={subLabel}>Frequency</Text>
        <FreqChips
          value={typeof item.freq === 'string' ? item.freq : 'Daily'}
          onChange={(v) => onUpdate('freq', v)}
        />
      </View>

      <View style={{ flexDirection: 'row', gap: 7 }}>
        <View style={{ flex: 1 }}>
          <Text style={subLabel}>Start</Text>
          <DatePickerField
            value={item.startDate ? item.startDate.substring(0, 10) : ''}
            onChange={(v) => onUpdate('startDate', v)}
            onClear={() => onUpdate('startDate', null)}
            placeholder="Set start"
            maxDate={futureMax}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={subLabel}>End</Text>
          <DatePickerField
            value={item.endDate ? item.endDate.substring(0, 10) : ''}
            onChange={(v) => onUpdate('endDate', v)}
            onClear={() => onUpdate('endDate', null)}
            placeholder="Set end"
            maxDate={futureMax}
          />
        </View>
      </View>

      <View>
        <Text style={subLabel}>Titration</Text>
        <TitrationChips
          value={item.titration}
          onChange={(v) => onUpdate('titration', v)}
          customMode={customMode}
          onCustomMode={(on) => {
            setForceCustom(on);
            if (on) {
              const isPreset = TITRATION_PRESETS.some((p) => p.value === item.titration);
              if (item.titration == null || isPreset) {
                onUpdate('titration', '');
              }
            }
          }}
        />
        {customMode && (
          <TextInput
            maxLength={80}
            value={titrationStr}
            onChangeText={(v) => onUpdate('titration', v)}
            placeholder="e.g. 0.25 → 1.0 mg over 4 weeks"
            placeholderTextColor={colors.muted}
            style={[
              IS,
              {
                marginTop: 6,
                paddingVertical: 8,
                paddingHorizontal: 10,
                fontSize: 11.5,
                fontFamily: fonts.mono,
                fontWeight: '600',
                color: colors.cyan,
                borderColor: 'rgba(34,211,238,0.3)',
              },
            ]}
          />
        )}
      </View>
    </View>
  );
}

// ── Edit-stack sheet ─────────────────────────────────────────────────────────
function EditStackSheet({
  stack,
  onClose,
}: {
  stack: Protocol;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const { customCompounds, updateProtocol } = useAppData();
  const [picker, setPicker] = useState(false);

  const setItems = (items: ProtocolItem[]) => updateProtocol(stack.id, { items });
  const setCycleOn = (v: string) =>
    updateProtocol(stack.id, { cycleOnWeeks: v === '' ? undefined : parseInt(v, 10) });
  const setCycleOff = (v: string) =>
    updateProtocol(stack.id, { cycleOffWeeks: v === '' ? undefined : parseInt(v, 10) });

  const addItem = (cmp: Compound | CustomCompound) => {
    const unit = (cmp as any).unit || 'mcg';
    const dose = unit === 'mcg' ? '250mcg' : unit === 'mg' ? '10mg' : unit === 'IU' ? '2IU' : '100mg';
    setItems([...stack.items, { compound: cmp.name, dose, freq: 'Daily' }]);
    setPicker(false);
  };
  const removeItem = (i: number) => setItems(stack.items.filter((_, j) => j !== i));
  const updateItemField = (
    i: number,
    k: 'dose' | 'freq' | 'startDate' | 'endDate' | 'titration',
    v: string | null,
  ) => setItems(stack.items.map((it, j) => (j === i ? { ...it, [k]: v } : it)));

  const IS = {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 9,
    paddingVertical: 10,
    paddingHorizontal: 12,
    color: colors.white,
    fontSize: 13,
    fontFamily: fonts.medium,
    fontWeight: '500' as const,
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: colors.border,
              maxHeight: '92%',
            }}
          >
            <ScrollView
              contentContainerStyle={{ paddingTop: 22, paddingHorizontal: 20, paddingBottom: 28 }}
              keyboardShouldPersistTaps="handled"
            >
              <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: 16 }} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{ fontSize: 11, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.semibold, letterSpacing: 1.1, textTransform: 'uppercase' }}
                  >
                    Edit stack
                  </Text>
                </View>
                <Pressable
                  onPress={onClose}
                  hitSlop={6}
                  style={{
                    backgroundColor: colors.sub,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 10,
                    width: 36,
                    height: 36,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="x" size={13} color={colors.muted} />
                </Pressable>
              </View>

              {picker ? (
                <CompoundPicker
                  customCompounds={customCompounds}
                  onPick={addItem}
                  onBack={() => setPicker(false)}
                />
              ) : (
                <View style={{ gap: 11 }}>
                  {/* Stack name (editable) */}
                  <View>
                    <Text
                      style={{
                        fontSize: 11,
                        color: colors.mutedHi,
                        fontWeight: '700',
                        fontFamily: fonts.bold,
                        letterSpacing: 1,
                        textTransform: 'uppercase',
                        marginBottom: 5,
                      }}
                    >
                      Stack name
                    </Text>
                    <TextInput
                      maxLength={80}
                      value={stack.name}
                      onChangeText={(v) => updateProtocol(stack.id, { name: v })}
                      placeholder="e.g. Wolverine"
                      placeholderTextColor={colors.muted}
                      style={[
                        IS,
                        {
                          fontSize: 17,
                          fontWeight: '800',
                          fontFamily: fonts.extrabold,
                          letterSpacing: -0.34,
                          color: colors.white,
                        },
                      ]}
                    />
                  </View>

                  {/* Total length (weeks chips) */}
                  <View>
                    <Text
                      style={{
                        fontSize: 11,
                        color: colors.mutedHi,
                        fontWeight: '700',
                        fontFamily: fonts.bold,
                        letterSpacing: 1,
                        textTransform: 'uppercase',
                        marginBottom: 5,
                      }}
                    >
                      Total length
                    </Text>
                    <WeeksChips
                      value={stack.weeks}
                      onChange={(w) => updateProtocol(stack.id, { weeks: w })}
                    />
                  </View>

                  {/* Cycle on/off */}
                  <View
                    style={{
                      backgroundColor: colors.card,
                      ...CARD_DEPTH,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: 11,
                      paddingVertical: 11,
                      paddingHorizontal: 12,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                      <Icon name="rotate" size={11} color={colors.mutedHi} strokeWidth={2} />
                      <Text
                        style={{ fontSize: 11, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 1, textTransform: 'uppercase' }}
                      >
                        Cycle on/off
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 11, color: colors.mutedHi, fontWeight: '600', marginBottom: 3, letterSpacing: 0.45, textTransform: 'uppercase', fontFamily: fonts.semibold }}>
                          Weeks on
                        </Text>
                        <TextInput
                          maxLength={8}
                          value={stack.cycleOnWeeks?.toString() ?? ''}
                          onChangeText={setCycleOn}
                          placeholder="—"
                          placeholderTextColor={colors.muted}
                          keyboardType="number-pad"
                          style={[IS, { paddingVertical: 7, textAlign: 'center', fontFamily: fonts.mono, fontWeight: '700' }]}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 11, color: colors.mutedHi, fontWeight: '600', marginBottom: 3, letterSpacing: 0.45, textTransform: 'uppercase', fontFamily: fonts.semibold }}>
                          Weeks off
                        </Text>
                        <TextInput
                          maxLength={8}
                          value={stack.cycleOffWeeks?.toString() ?? ''}
                          onChangeText={setCycleOff}
                          placeholder="—"
                          placeholderTextColor={colors.muted}
                          keyboardType="number-pad"
                          style={[IS, { paddingVertical: 7, textAlign: 'center', fontFamily: fonts.mono, fontWeight: '700' }]}
                        />
                      </View>
                    </View>
                  </View>

                  {/* Compounds list */}
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                    <Text
                      style={{ fontSize: 11, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 1, textTransform: 'uppercase' }}
                    >
                      Compounds ({stack.items.length})
                    </Text>
                    <Pressable
                      onPress={() => setPicker(true)}
                      hitSlop={6}
                      style={{
                        backgroundColor: colors.emDim,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        borderRadius: 8,
                        paddingVertical: 12,
                        paddingHorizontal: 16,
                        minHeight: 44,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <Icon name="plus" size={11} color={colors.em} strokeWidth={2.5} />
                      <Text style={{ fontSize: 14, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>Add</Text>
                    </Pressable>
                  </View>

                  {stack.items.length === 0 ? (
                    <View
                      style={{
                        backgroundColor: colors.bg,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderStyle: 'dashed',
                        borderRadius: 11,
                        paddingVertical: 18,
                        paddingHorizontal: 14,
                      }}
                    >
                      <Text style={{ fontSize: 11.5, color: colors.muted, textAlign: 'center', fontFamily: fonts.regular }}>
                        No compounds yet — add one above.
                      </Text>
                    </View>
                  ) : (
                    stack.items.map((it, i) => (
                      <CompoundEditRow
                        key={i}
                        item={it}
                        onRemove={() => removeItem(i)}
                        onUpdate={(k, v) => updateItemField(i, k, v)}
                      />
                    ))
                  )}

                  {/* Done button — changes auto-save, so this just dismisses. */}
                  <Pressable
                    onPress={onClose}
                    hitSlop={6}
                    style={{ alignSelf: 'center', paddingVertical: 12, paddingHorizontal: 18, minHeight: 44, justifyContent: 'center' }}
                  >
                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: '700',
                        fontFamily: fonts.bold,
                        color: colors.mutedHi,
                        letterSpacing: -0.06,
                      }}
                    >
                      Done
                    </Text>
                  </Pressable>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Stack card ───────────────────────────────────────────────────────────────
export default function StacksScreen() {
  const { colors, accentKey } = useTheme();
  const onAccent = accentKey === 'rose' ? '#fff' : '#000';
  const router = useRouter();
  const { protocols, doses, addProtocol, removeProtocol, duplicateProtocol, reorderProtocol, updateProtocol, hydrated } = useAppData();
  const { vials } = useVials();
  const win = useWinFeedback();
  const { isPaid, presentPaywall } = useRevenueCat();
  // Free-tier stack cap. Returns true (and opens the paywall) when this creation
  // must be blocked, so every add path early-returns on a single call. Paid users
  // always get false. Editing existing stacks is intentionally NOT capped;
  // duplicate goes through the same check at its own call site.
  const stackCapBlocked = () => {
    if (!isPaid && protocols.length >= FREE_STACK_LIMIT) {
      haptic('light');
      presentPaywall();
      return true;
    }
    return false;
  };
  const [showNew, setShowNew] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [showTemplate, setShowTemplate] = useState<ProtocolTemplate | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [menuId, setMenuId] = useState<number | null>(null);
  const [cycleId, setCycleId] = useState<number | null>(null);
  const byId = (id: number | null) => (id != null ? protocols.find((p) => p.id === id) || null : null);
  const editing = byId(editingId);
  const menuStack = byId(menuId);
  const cycleStack = byId(cycleId);
  const menuIdx = menuStack ? protocols.indexOf(menuStack) : -1;

  const today = localDateStr();
  const allDoses = useMemo(() => (doses || []) as Dose[], [doses]);
  const next = useMemo(() => nextDue(protocols, allDoses, today), [protocols, allDoses, today]);
  const low = useMemo(() => lowVials(protocols, vials, allDoses, today), [protocols, vials, allDoses, today]);
  const compoundCount = useMemo(
    () => new Set(protocols.flatMap((p) => (p.items || []).map((i) => i.compound.toLowerCase().trim()))).size,
    [protocols],
  );

  // + : one sheet that says what a stack is and offers both ways to make one.
  const openNew = () => {
    haptic('light');
    if (stackCapBlocked()) return;
    setShowNew(true);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 138, gap: 12 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header: back, centred title, + new stack (same shape as the split headers) */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 }}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: colors.sub, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="chevL" size={16} color={colors.muted} strokeWidth={2} />
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center', gap: 3 }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.mutedHi }}>Protocols</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 28, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.white, lineHeight: 30.8, letterSpacing: -0.84 }}>
              Stacks
            </Text>
          </View>
          <Pressable
            onPress={openNew}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="New stack"
            style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: colors.em, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="plus" size={17} color={onAccent} strokeWidth={2.6} />
          </Pressable>
        </View>

        {!hydrated ? null : protocols.length === 0 ? (
          <View
            style={{
              backgroundColor: colors.card,
              ...CARD_DEPTH,
              borderWidth: 1,
              borderColor: colors.border,
              borderStyle: 'dashed',
              borderRadius: 16,
              paddingTop: 20,
              paddingHorizontal: 16,
              paddingBottom: 18,
              alignItems: 'center',
              gap: 4,
            }}
          >
            <View style={{ marginBottom: 6 }}>
              <Mascot pose="idle" size={84} />
            </View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowTitle, color: colors.white, textAlign: 'center' }}>
              I&apos;ll help you build your first stack.
            </Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.body, color: colors.mutedHi, textAlign: 'center' }}>
              Build your own, or start from a template below.
            </Text>
            <Pressable
              onPress={openNew}
              accessibilityRole="button"
              style={{ marginTop: 12, minHeight: 44, paddingHorizontal: 18, borderRadius: 12, backgroundColor: colors.em, flexDirection: 'row', alignItems: 'center', gap: 7 }}
            >
              <Icon name="plus" size={15} color={onAccent} strokeWidth={2.6} />
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 14, fontFamily: fonts.extrabold, fontWeight: '800', color: onAccent }}>New stack</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <StacksSummary protocols={protocols} doses={allDoses} next={next} />
            {low.slice(0, 2).map((l) => (
              <RestockLine key={l.compound} item={l} onPress={() => router.push('/more/calc?tab=vials' as never)} />
            ))}
            <SectionRow
              label="Running"
              count={`${protocols.length} stack${protocols.length === 1 ? '' : 's'} · ${compoundCount} compound${compoundCount === 1 ? '' : 's'}`}
            />
            {protocols.map((p, i) => (
              <Animated.View
                key={p.id}
                entering={FadeInDown.duration(MOTION.duration.base).delay(Math.min(i, MOTION.staggerCap) * MOTION.stagger)}
                exiting={FadeOut.duration(MOTION.duration.fast)}
                layout={LinearTransition.springify()}
              >
                <StackCard
                  protocol={p}
                  color={stackColor(i, colors)}
                  doses={allDoses}
                  vials={vials}
                  low={low}
                  onOpen={() => {
                    haptic('light');
                    setEditingId(p.id);
                  }}
                  onMenu={() => {
                    haptic('light');
                    setMenuId(p.id);
                  }}
                  onCycle={() => {
                    haptic('light');
                    setCycleId(p.id);
                  }}
                />
              </Animated.View>
            ))}
          </>
        )}

        {/* Templates stay at the bottom, for new users and for a second stack */}
        <SectionRow label="Templates" count={`${PROTOCOL_TEMPLATES.length}`} />
        <TemplateList
          templates={PROTOCOL_TEMPLATES}
          onPick={(t) => {
            haptic('light');
            setShowTemplate(t);
          }}
        />
      </ScrollView>

      {showNew && (
        <NewStackSheet
          templates={PROTOCOL_TEMPLATES}
          onClose={() => setShowNew(false)}
          onBuild={() => {
            setShowNew(false);
            setShowCreate(true);
          }}
          onTemplate={(t) => {
            setShowNew(false);
            setShowTemplate(t);
          }}
        />
      )}
      {showCreate && (
        <CreateProtocolSheet
          onClose={() => setShowCreate(false)}
          onSave={(p) => {
            // Defense in depth: the create button already blocks at the cap, but a
            // sheet left open across a state change must not slip an add through.
            if (stackCapBlocked()) {
              setShowCreate(false);
              return;
            }
            addProtocol(p);
            win.milestone({
              title: 'Stack created!',
              icon: 'dna',
              pose: 'cheering',
              line: 'Your protocol is live.',
            });
            setShowCreate(false);
          }}
        />
      )}
      {showTemplate && (
        <TemplatePreviewSheet
          template={showTemplate}
          onClose={() => setShowTemplate(null)}
          onAdopt={() => {
            if (stackCapBlocked()) {
              setShowTemplate(null);
              return;
            }
            addProtocol({
              name: showTemplate.name,
              items: showTemplate.items,
              weeks: showTemplate.weeks ?? undefined,
              startDate: new Date().toISOString(),
            } as Omit<Protocol, 'id'>);
            win.milestone({ title: 'Template added!', icon: 'dna', pose: 'cheering' });
            setShowTemplate(null);
          }}
        />
      )}
      {menuStack && (
        <StackMenuSheet
          stack={menuStack}
          canUp={menuIdx > 0}
          canDown={menuIdx >= 0 && menuIdx < protocols.length - 1}
          onClose={() => setMenuId(null)}
          onEdit={() => {
            setMenuId(null);
            setEditingId(menuStack.id);
          }}
          onCycle={() => {
            setMenuId(null);
            setCycleId(menuStack.id);
          }}
          onDuplicate={() => {
            setMenuId(null);
            // Duplicating creates a NEW stack, so it must respect the same cap.
            if (stackCapBlocked()) return;
            haptic('medium');
            duplicateProtocol(menuStack.id);
          }}
          onMove={(dir) => {
            haptic('light');
            reorderProtocol(menuStack.id, dir);
          }}
          onDelete={() => {
            haptic('medium');
            setMenuId(null);
            removeProtocol(menuStack.id);
          }}
        />
      )}
      {cycleStack && (
        <CycleSheet
          stack={cycleStack}
          onClose={() => setCycleId(null)}
          onSave={(patch) => {
            haptic('light');
            updateProtocol(cycleStack.id, patch);
            setCycleId(null);
          }}
        />
      )}
      {editing && <EditStackSheet stack={editing} onClose={() => setEditingId(null)} />}
    </SafeAreaView>
  );
}
