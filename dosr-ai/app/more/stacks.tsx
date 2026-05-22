// Stacks / Protocols — create, edit, reorder, delete protocols and the
// compounds inside them; plus 6 pre-built templates. Rebuilt fresh from the
// web build's ProtocolsScreen + CreateProtocolModal + EditStackModal +
// TemplatePreviewModal (App.jsx.txt:13841, 14042, 14003, 4680).
import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../lib/ThemeContext';
import { useAppData } from '../../lib/AppDataContext';
import type { Protocol, ProtocolItem, CustomCompound } from '../../lib/AppDataContext';
import { haptic } from '../../lib/haptics';
import { fonts } from '../../lib/theme';
import { LIBRARY, CATEGORIES, type Compound } from '../../lib/compounds';
import { Icon } from '../../components/Icon';
import { Mascot } from '../../components/Mascot';
import { PROTOCOL_TEMPLATES, type ProtocolTemplate } from '../../lib/protocolTemplates';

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

// Stack-card accent rotates so adjacent cards read as separate.
function accentFor(i: number, colors: ReturnType<typeof useTheme>['colors']): string {
  return [colors.em, colors.violet, colors.cyan, colors.amber][i % 4];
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
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 13 }}>
        <Pressable onPress={onBack} hitSlop={6} style={{ padding: 4 }}>
          <Icon name="chevL" size={16} color={colors.mutedHi} />
        </Pressable>
        <TextInput
          autoFocus
          value={search}
          onChangeText={setSearch}
          placeholder="Search compounds…"
          placeholderTextColor={colors.muted}
          style={{
            flex: 1,
            backgroundColor: colors.bg,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 9,
            paddingVertical: 10,
            paddingHorizontal: 12,
            color: colors.white,
            fontSize: 13,
            fontFamily: fonts.regular,
            fontWeight: '500',
          }}
        />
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
                <Text style={{ fontSize: 10, color: colors.mutedHi, fontFamily: fonts.mono, marginTop: 1, fontWeight: '500' }}>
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
function FreqChips({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { colors } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5 }}>
      {FREQ_OPTIONS.map((f) => {
        const sel = value === f;
        return (
          <Pressable
            key={f}
            onPress={() => onChange(f)}
            style={{
              backgroundColor: sel ? colors.emDim : colors.card,
              borderWidth: 1,
              borderColor: sel ? colors.emLine : colors.border,
              borderRadius: 7,
              paddingVertical: 5,
              paddingHorizontal: 9,
            }}
          >
            <Text style={{ fontSize: 10.5, fontWeight: '700', fontFamily: fonts.bold, color: sel ? colors.em : colors.mutedHi }}>
              {f}
            </Text>
          </Pressable>
        );
      })}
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
                <Text style={{ fontSize: 20, fontWeight: '800', color: colors.white, fontFamily: fonts.bold, letterSpacing: -0.5 }}>
                  {template.name}
                </Text>
                <Text style={{ fontSize: 11.5, color: colors.mutedHi, marginTop: 4, fontFamily: fonts.regular, lineHeight: 16.7 }}>
                  {template.desc}
                </Text>
              </View>
              <Pressable
                onPress={onClose}
                style={{
                  backgroundColor: colors.sub,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 9,
                  width: 30,
                  height: 30,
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
                <Text style={{ fontSize: 9.5, color: colors.em, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.57, textTransform: 'uppercase' }}>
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
                <Text style={{ fontSize: 9.5, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.57, textTransform: 'uppercase' }}>
                  {template.weeks ? `${template.weeks} weeks` : 'Ongoing'}
                </Text>
              </View>
            </View>
            <Text
              style={{
                fontSize: 10,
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
                    {it.dose} · {it.freq}
                  </Text>
                </View>
              ))}
            </View>
            <Pressable
              onPress={onAdopt}
              style={{ backgroundColor: colors.em, paddingVertical: 14, borderRadius: 12, alignItems: 'center' }}
            >
              <Text style={{ fontSize: 13.5, fontWeight: '800', fontFamily: fonts.bold, color: '#000', letterSpacing: -0.13 }}>
                Adopt this template
              </Text>
            </Pressable>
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
    haptic('medium');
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
    fontFamily: fonts.regular,
    fontWeight: '500' as const,
  };
  const LS = {
    fontSize: 10,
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
                    style={{ fontSize: 19, fontWeight: '800', color: colors.white, fontFamily: fonts.bold, letterSpacing: -0.475 }}
                  >
                    New Protocol
                  </Text>
                  <Text style={{ fontSize: 11.5, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular }}>
                    Build a custom stack from scratch
                  </Text>
                </View>
                <Pressable
                  onPress={onClose}
                  style={{
                    backgroundColor: colors.sub,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 9,
                    width: 30,
                    height: 30,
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
                        value={cycleOn}
                        onChangeText={setCycleOn}
                        placeholder="Weeks on"
                        placeholderTextColor={colors.muted}
                        keyboardType="number-pad"
                        style={[IS, { flex: 1, textAlign: 'center' }]}
                      />
                      <Text style={{ color: colors.muted, fontSize: 14, fontWeight: '700' }}>/</Text>
                      <TextInput
                        value={cycleOff}
                        onChangeText={setCycleOff}
                        placeholder="Weeks rest"
                        placeholderTextColor={colors.muted}
                        keyboardType="number-pad"
                        style={[IS, { flex: 1, textAlign: 'center' }]}
                      />
                    </View>
                    <Text style={{ fontSize: 10, color: colors.mutedHi, marginTop: 5, lineHeight: 14, fontFamily: fonts.regular }}>
                      For cycled compounds (e.g. 8 on / 4 off). Leave blank for continuous use.
                    </Text>
                  </View>

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
                    <Text style={LS}>Compounds ({items.length})</Text>
                    <Pressable
                      onPress={() => setPicker(true)}
                      style={{
                        backgroundColor: colors.emDim,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        borderRadius: 8,
                        paddingVertical: 6,
                        paddingHorizontal: 11,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <Icon name="plus" size={11} color={colors.em} strokeWidth={2.5} />
                      <Text style={{ fontSize: 11, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>Add</Text>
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
                          <Pressable onPress={() => removeItem(i)} hitSlop={6} style={{ padding: 4 }}>
                            <Icon name="x" size={12} color={colors.muted} />
                          </Pressable>
                        </View>
                        <TextInput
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

                  <Pressable
                    onPress={finish}
                    disabled={!valid}
                    style={{
                      backgroundColor: valid ? colors.em : colors.sub,
                      paddingVertical: 13,
                      borderRadius: 11,
                      alignItems: 'center',
                      marginTop: 6,
                    }}
                  >
                    <Text style={{ fontSize: 13, fontWeight: '800', fontFamily: fonts.bold, color: valid ? '#000' : colors.muted, letterSpacing: -0.13 }}>
                      Save Protocol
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
    fontFamily: fonts.regular,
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
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{ fontSize: 11, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.bold, letterSpacing: 1.1, textTransform: 'uppercase' }}
                  >
                    Edit stack
                  </Text>
                  <Text
                    style={{ fontSize: 19, fontWeight: '800', color: colors.white, fontFamily: fonts.bold, letterSpacing: -0.475, marginTop: 2 }}
                  >
                    {stack.name}
                  </Text>
                </View>
                <Pressable
                  onPress={onClose}
                  style={{
                    backgroundColor: colors.sub,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 9,
                    width: 30,
                    height: 30,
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
                  {/* Cycle on/off */}
                  <View
                    style={{
                      backgroundColor: colors.card,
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
                        style={{ fontSize: 10, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 1, textTransform: 'uppercase' }}
                      >
                        Cycle on/off
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 9, color: colors.mutedHi, fontWeight: '600', marginBottom: 3, letterSpacing: 0.45, textTransform: 'uppercase' }}>
                          Weeks on
                        </Text>
                        <TextInput
                          value={stack.cycleOnWeeks?.toString() ?? ''}
                          onChangeText={setCycleOn}
                          placeholder="—"
                          placeholderTextColor={colors.muted}
                          keyboardType="number-pad"
                          style={[IS, { paddingVertical: 7, textAlign: 'center', fontFamily: fonts.mono, fontWeight: '700' }]}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 9, color: colors.mutedHi, fontWeight: '600', marginBottom: 3, letterSpacing: 0.45, textTransform: 'uppercase' }}>
                          Weeks off
                        </Text>
                        <TextInput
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
                      style={{ fontSize: 10, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 1, textTransform: 'uppercase' }}
                    >
                      Compounds ({stack.items.length})
                    </Text>
                    <Pressable
                      onPress={() => setPicker(true)}
                      style={{
                        backgroundColor: colors.emDim,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        borderRadius: 8,
                        paddingVertical: 6,
                        paddingHorizontal: 11,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <Icon name="plus" size={11} color={colors.em} strokeWidth={2.5} />
                      <Text style={{ fontSize: 11, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>Add</Text>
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
                    stack.items.map((it, i) => {
                      const titrationOn = !!it.titration;
                      const titrationText =
                        typeof it.titration === 'string' ? it.titration : '';
                      return (
                        <View
                          key={i}
                          style={{
                            backgroundColor: colors.card,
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
                            <Pressable onPress={() => removeItem(i)} hitSlop={6} style={{ padding: 4 }}>
                              <Icon name="x" size={12} color={colors.muted} />
                            </Pressable>
                          </View>
                          <TextInput
                            value={it.dose}
                            onChangeText={(v) => updateItemField(i, 'dose', v)}
                            placeholder="250mcg"
                            placeholderTextColor={colors.muted}
                            style={[IS, { paddingVertical: 7, fontSize: 12, fontFamily: fonts.mono }]}
                          />
                          <FreqChips
                            value={typeof it.freq === 'string' ? it.freq : 'Daily'}
                            onChange={(v) => updateItemField(i, 'freq', v)}
                          />

                          {/* Per-compound Start / End dates */}
                          <View style={{ flexDirection: 'row', gap: 6 }}>
                            <View style={{ flex: 1 }}>
                              <Text
                                style={{
                                  fontSize: 8.5,
                                  color: colors.mutedHi,
                                  fontWeight: '700',
                                  letterSpacing: 0.51,
                                  textTransform: 'uppercase',
                                  marginBottom: 3,
                                  fontFamily: fonts.bold,
                                }}
                              >
                                Start
                              </Text>
                              <TextInput
                                value={it.startDate ? it.startDate.substring(0, 10) : ''}
                                onChangeText={(v) =>
                                  updateItemField(i, 'startDate', v ? v : null)
                                }
                                placeholder="YYYY-MM-DD"
                                placeholderTextColor={colors.muted}
                                style={[
                                  IS,
                                  {
                                    paddingVertical: 6,
                                    paddingHorizontal: 8,
                                    fontSize: 10.5,
                                    fontFamily: fonts.mono,
                                    fontWeight: '600',
                                  },
                                ]}
                              />
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text
                                style={{
                                  fontSize: 8.5,
                                  color: colors.mutedHi,
                                  fontWeight: '700',
                                  letterSpacing: 0.51,
                                  textTransform: 'uppercase',
                                  marginBottom: 3,
                                  fontFamily: fonts.bold,
                                }}
                              >
                                End
                              </Text>
                              <TextInput
                                value={it.endDate ? it.endDate.substring(0, 10) : ''}
                                onChangeText={(v) =>
                                  updateItemField(i, 'endDate', v ? v : null)
                                }
                                placeholder="YYYY-MM-DD"
                                placeholderTextColor={colors.muted}
                                style={[
                                  IS,
                                  {
                                    paddingVertical: 6,
                                    paddingHorizontal: 8,
                                    fontSize: 10.5,
                                    fontFamily: fonts.mono,
                                    fontWeight: '600',
                                  },
                                ]}
                              />
                            </View>
                          </View>

                          {/* Titration toggle + freeform schedule text */}
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                            <Pressable
                              onPress={() =>
                                updateItemField(
                                  i,
                                  'titration',
                                  titrationOn
                                    ? null
                                    : titrationText || 'Ramp 0.25 → target over 4 wk',
                                )
                              }
                              hitSlop={4}
                              style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                            >
                              <View
                                style={{
                                  width: 16,
                                  height: 16,
                                  borderRadius: 4,
                                  borderWidth: 1.5,
                                  borderColor: titrationOn ? colors.em : colors.border,
                                  backgroundColor: titrationOn ? colors.em : 'transparent',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                {titrationOn && (
                                  <Icon name="check" size={10} color="#000" strokeWidth={3} />
                                )}
                              </View>
                              <Text
                                style={{
                                  fontSize: 10,
                                  color: colors.mutedHi,
                                  fontWeight: '700',
                                  letterSpacing: 0.6,
                                  textTransform: 'uppercase',
                                  fontFamily: fonts.bold,
                                }}
                              >
                                Titration
                              </Text>
                            </Pressable>
                            {titrationOn && (
                              <TextInput
                                value={titrationText}
                                onChangeText={(v) => updateItemField(i, 'titration', v)}
                                placeholder="e.g. 0.25 → 1.0 mg over 4 weeks"
                                placeholderTextColor={colors.muted}
                                style={[
                                  IS,
                                  {
                                    flex: 1,
                                    paddingVertical: 6,
                                    paddingHorizontal: 8,
                                    fontSize: 10.5,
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
                    })
                  )}

                  {/* Done button — changes auto-save, so this just dismisses. */}
                  <Pressable
                    onPress={onClose}
                    style={{ alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 18 }}
                  >
                    <Text
                      style={{
                        fontSize: 11.5,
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
function StackCard({
  protocol,
  index,
  total,
  onEdit,
  onDuplicate,
  onRemove,
  onReorder,
}: {
  protocol: Protocol;
  index: number;
  total: number;
  onEdit: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onReorder: (dir: -1 | 1) => void;
}) {
  const { colors } = useTheme();
  const accent = accentFor(index, colors);
  const dateLabel = protocol.startDate
    ? new Date(protocol.startDate).toLocaleDateString()
    : 'Started recently';
  const cycleLabel = protocol.weeks ? `${protocol.weeks}wk cycle` : 'Ongoing';
  const showCycle =
    (protocol.cycleOnWeeks != null && protocol.cycleOnWeeks !== 0) ||
    (protocol.cycleOffWeeks != null && protocol.cycleOffWeeks !== 0);

  const iconBtn = {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 7,
    paddingVertical: 5,
    paddingHorizontal: 7,
  };

  return (
    <View
      style={{
        backgroundColor: colors.cardHi,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 14,
        paddingVertical: 13,
        paddingHorizontal: 14,
        overflow: 'hidden',
      }}
    >
      {/* Left accent stripe */}
      <View
        style={{
          position: 'absolute',
          left: 0,
          top: 14,
          bottom: 14,
          width: 3,
          backgroundColor: accent,
          borderTopRightRadius: 2,
          borderBottomRightRadius: 2,
          opacity: 0.9,
        }}
      />
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          paddingLeft: 6,
          marginBottom: 8,
          gap: 6,
        }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={{ fontSize: 14.5, fontWeight: '700', color: colors.white, fontFamily: fonts.bold, letterSpacing: -0.22 }}
          >
            {protocol.name}
          </Text>
          <Text style={{ fontSize: 11, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular }}>
            {dateLabel} · {cycleLabel}
            {protocol.items.length > 0 ? ` · ${protocol.items.length} compound${protocol.items.length === 1 ? '' : 's'}` : ''}
          </Text>
          {showCycle && (
            <View
              style={{
                alignSelf: 'flex-start',
                marginTop: 5,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                backgroundColor: `${accent}1a`,
                borderWidth: 1,
                borderColor: `${accent}33`,
                paddingVertical: 2,
                paddingHorizontal: 7,
                borderRadius: 4,
              }}
            >
              <Icon name="rotate" size={9} color={accent} strokeWidth={2.4} />
              <Text
                style={{ fontSize: 9, color: accent, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.54, textTransform: 'uppercase' }}
              >
                Cycle: {protocol.cycleOnWeeks ?? '?'}wk on · {protocol.cycleOffWeeks ?? '?'}wk off
              </Text>
            </View>
          )}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 3 }}>
          {/* Reorder up/down — chevD rotated 180° for the up arrow since
              the Icon catalog only ships a chevron-down glyph. */}
          {total > 1 && (
            <View style={{ gap: 1, marginRight: 2 }}>
              <Pressable
                onPress={() => index !== 0 && onReorder(-1)}
                disabled={index === 0}
                hitSlop={4}
                style={{ padding: 2, opacity: index === 0 ? 0.25 : 0.7 }}
              >
                <View style={{ transform: [{ rotate: '180deg' }] }}>
                  <Icon name="chevD" size={11} color={colors.mutedHi} />
                </View>
              </Pressable>
              <Pressable
                onPress={() => index !== total - 1 && onReorder(1)}
                disabled={index === total - 1}
                hitSlop={4}
                style={{ padding: 2, opacity: index === total - 1 ? 0.25 : 0.7 }}
              >
                <Icon name="chevD" size={11} color={colors.mutedHi} />
              </Pressable>
            </View>
          )}
          <Pressable onPress={onEdit} style={iconBtn}>
            <Icon name="edit" size={11} color={colors.mutedHi} />
          </Pressable>
          <Pressable
            onPress={() => {
              haptic('medium');
              onDuplicate();
            }}
            style={iconBtn}
          >
            <Icon name="file" size={11} color={colors.mutedHi} />
          </Pressable>
          <Pressable onPress={onRemove} style={iconBtn}>
            <Icon name="x" size={11} color={colors.muted} />
          </Pressable>
        </View>
      </View>
      <View style={{ gap: 5, paddingLeft: 6 }}>
        {protocol.items.map((it, j) => (
          <View
            key={j}
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingVertical: 6,
              paddingHorizontal: 9,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 8,
              gap: 8,
            }}
          >
            <Text
              numberOfLines={1}
              style={{ fontSize: 12, color: colors.text, fontWeight: '600', fontFamily: fonts.regular, flex: 1, letterSpacing: -0.12 }}
            >
              {it.compound}
            </Text>
            <Text
              style={{ fontSize: 10.5, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}
              numberOfLines={1}
            >
              {it.dose} · {typeof it.freq === 'string' ? it.freq : 'custom'}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// ── Screen ───────────────────────────────────────────────────────────────────
export default function StacksScreen() {
  const { colors } = useTheme();
  const { protocols, addProtocol, removeProtocol, duplicateProtocol, reorderProtocol } = useAppData();

  const [showCreate, setShowCreate] = useState(false);
  const [showTemplate, setShowTemplate] = useState<ProtocolTemplate | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);

  const editing = editingId != null ? protocols.find((p) => p.id === editingId) || null : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 120, gap: 13 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 }}>
          <View>
            <Text
              style={{
                fontSize: 11,
                color: colors.mutedHi,
                fontWeight: '600',
                fontFamily: fonts.bold,
                letterSpacing: 1.1,
                textTransform: 'uppercase',
              }}
            >
              Stacks
            </Text>
            <Text
              style={{
                fontSize: 28,
                fontWeight: '800',
                color: colors.white,
                fontFamily: fonts.bold,
                lineHeight: 30.8,
                marginTop: 3,
                letterSpacing: -0.84,
              }}
            >
              Protocols
            </Text>
          </View>
          <Pressable
            onPress={() => {
              haptic('light');
              setShowCreate(true);
            }}
            style={{
              backgroundColor: colors.em,
              borderRadius: 10,
              paddingVertical: 8,
              paddingHorizontal: 12,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <Icon name="plus" size={13} color="#000" strokeWidth={2.5} />
            <Text style={{ fontSize: 11.5, fontWeight: '800', fontFamily: fonts.bold, color: '#000', letterSpacing: -0.11 }}>
              New Stack
            </Text>
          </Pressable>
        </View>

        {/* Active label */}
        <Text
          style={{
            fontSize: 10,
            color: colors.mutedHi,
            fontWeight: '700',
            fontFamily: fonts.bold,
            letterSpacing: 1.2,
            textTransform: 'uppercase',
            marginTop: 4,
          }}
        >
          Active ({protocols.length})
        </Text>

        {protocols.length === 0 ? (
          <View
            style={{
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.border,
              borderStyle: 'dashed',
              borderRadius: 14,
              paddingTop: 20,
              paddingHorizontal: 16,
              paddingBottom: 26,
              alignItems: 'center',
            }}
          >
            <View style={{ marginBottom: 10 }}>
              <Mascot pose="idle" size={84} />
            </View>
            <Text style={{ fontSize: 13, color: colors.text, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.13, textAlign: 'center' }}>
              I&apos;ll help you build your first protocol.
            </Text>
            <Text style={{ fontSize: 11.5, color: colors.mutedHi, marginTop: 3, fontFamily: fonts.regular, lineHeight: 17.25, textAlign: 'center' }}>
              Start from scratch or pick a template below — I&apos;ll take it from there.
            </Text>
          </View>
        ) : (
          protocols.map((p, i) => (
            <StackCard
              key={p.id}
              protocol={p}
              index={i}
              total={protocols.length}
              onEdit={() => {
                haptic('light');
                setEditingId(p.id);
              }}
              onDuplicate={() => duplicateProtocol(p.id)}
              onRemove={() => {
                haptic('medium');
                removeProtocol(p.id);
              }}
              onReorder={(dir) => {
                haptic('light');
                reorderProtocol(p.id, dir);
              }}
            />
          ))
        )}

        {/* Templates label */}
        <Text
          style={{
            fontSize: 10,
            color: colors.mutedHi,
            fontWeight: '700',
            fontFamily: fonts.bold,
            letterSpacing: 1.2,
            textTransform: 'uppercase',
            marginTop: 8,
          }}
        >
          Pre-built Templates
        </Text>

        {PROTOCOL_TEMPLATES.map((t) => (
          <Pressable
            key={t.id}
            onPress={() => {
              haptic('light');
              setShowTemplate(t);
            }}
            style={{
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 13,
              paddingVertical: 12,
              paddingHorizontal: 14,
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                style={{ fontSize: 13.5, fontWeight: '700', color: colors.white, fontFamily: fonts.bold, letterSpacing: -0.13 }}
              >
                {t.name}
              </Text>
              <Text style={{ fontSize: 11, color: colors.mutedHi, fontFamily: fonts.regular, marginTop: 2, lineHeight: 15.4 }}>
                {t.desc}
              </Text>
              <View style={{ flexDirection: 'row', gap: 5, marginTop: 7, flexWrap: 'wrap' }}>
                <View
                  style={{
                    backgroundColor: colors.emDim,
                    borderWidth: 1,
                    borderColor: colors.emLine,
                    paddingVertical: 2,
                    paddingHorizontal: 7,
                    borderRadius: 4,
                  }}
                >
                  <Text
                    style={{ fontSize: 9, color: colors.em, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.54, textTransform: 'uppercase' }}
                  >
                    {t.category}
                  </Text>
                </View>
                <View
                  style={{
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.border,
                    paddingVertical: 2,
                    paddingHorizontal: 7,
                    borderRadius: 4,
                  }}
                >
                  <Text
                    style={{ fontSize: 9, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.54, textTransform: 'uppercase' }}
                  >
                    {t.weeks ? `${t.weeks}wk` : 'Ongoing'}
                  </Text>
                </View>
                <View
                  style={{
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.border,
                    paddingVertical: 2,
                    paddingHorizontal: 7,
                    borderRadius: 4,
                  }}
                >
                  <Text
                    style={{ fontSize: 9, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.54, textTransform: 'uppercase' }}
                  >
                    {t.items.length} compounds
                  </Text>
                </View>
              </View>
            </View>
            <Icon name="chevR" size={14} color={colors.mutedHi} />
          </Pressable>
        ))}
      </ScrollView>

      {showCreate && (
        <CreateProtocolSheet
          onClose={() => setShowCreate(false)}
          onSave={(p) => {
            addProtocol(p);
            setShowCreate(false);
          }}
        />
      )}
      {showTemplate && (
        <TemplatePreviewSheet
          template={showTemplate}
          onClose={() => setShowTemplate(null)}
          onAdopt={() => {
            haptic('medium');
            addProtocol({
              name: showTemplate.name,
              items: showTemplate.items,
              weeks: showTemplate.weeks ?? undefined,
              startDate: new Date().toISOString(),
            } as Omit<Protocol, 'id'>);
            setShowTemplate(null);
          }}
        />
      )}
      {editing && <EditStackSheet stack={editing} onClose={() => setEditingId(null)} />}
    </SafeAreaView>
  );
}
