// Stacks / Protocols — create, edit, reorder, delete protocols and the
// compounds inside them; plus 6 pre-built templates. Rebuilt fresh from the
// web build's ProtocolsScreen + CreateProtocolModal + EditStackModal +
// TemplatePreviewModal (App.jsx.txt:13841, 14042, 14003, 4680).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { listLayout } from '../../lib/motionAnims';
import {
  AppState,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Pressable } from '../../components/Pressable';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { CompoundsTop } from '../../components/compounds/CompoundsTop';
import { NewHere } from '../../components/NewHere';
import { useTheme, PartScope } from '../../lib/ThemeContext';
import { CARD_DEPTH } from '../../lib/depth';
import { useSelectPop } from '../../components/SelectPop';
import { MOTION } from '../../lib/motion';
import { useAppData, useStack, useDoses, usePrefs } from '../../lib/AppDataContext';
import type { Protocol, ProtocolItem, CustomCompound } from '../../lib/AppDataContext';
import { localDateStr } from '../../lib/dates';
import { haptic } from '../../lib/haptics';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, TYPE } from '../../lib/theme';
import { LIBRARY, CATEGORIES, findCompound, type Compound } from '../../lib/compounds';
import { Backdrop } from '../../components/Backdrop';
import { Icon } from '../../components/Icon';
import { Mascot } from '../../components/Mascot';
import { DatePickerField } from '../../components/DatePickerField';
import { useWinFeedback } from '../../components/winFeedback';
import { Bounce } from '../../components/Bounce';
import { PROTOCOL_TEMPLATES, type ProtocolTemplate } from '../../lib/protocolTemplates';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { useVials } from '../../lib/useVials';
import type { Dose } from '../../lib/streak';
import { freqLabel, lowVials, nextDue } from '../../lib/stackStats';
import { occurrenceKey } from '../../lib/listKeys';
import { RestockLine, SectionRow, StackCard, StacksSummary, TemplateList, stackColor } from '../../components/stacks/StackViews';
import { RouteNote } from '../../components/stacks/RouteNote';
import { CycleSheet, NewStackSheet, StackMenuSheet } from '../../components/stacks/StackSheets';
import { commaToDot } from '../../lib/numericField';
import { searchCompounds } from '../../lib/compoundSearch';

import { AppTextInput, FocusBox, fieldStyle, fieldLabel } from '../../components/Input';
import { useOnAccent } from '../../components/nutrition/kit';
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

/** A stack item is ready when the user has given both a dose (number + unit) and a frequency. */
const DOSE_RE = /^\s*\d*[.,]?\d+\s*(mcg|mg|g|iu|ml)\s*$/i;
const itemReady = (it: { dose: string; freq: ProtocolItem['freq'] }) =>
  DOSE_RE.test(it.dose || '') && !!it.freq && (typeof it.freq !== 'string' || !!it.freq.trim());

/** "250 MCG" -> "250mcg", "2 iu" -> "2IU", "0,5 Mg" -> "0.5mg": one spelling for every reader (C8 verifier). */
const UNIT_SPELLING: Record<string, string> = { mcg: 'mcg', mg: 'mg', g: 'g', iu: 'IU', ml: 'mL' };
function normDose(raw: string): string {
  const s = commaToDot(raw).replace(/\s+/g, '');
  const m = s.match(/^(\d*\.?\d+)([a-zA-Z]+)$/);
  return m && UNIT_SPELLING[m[2].toLowerCase()] ? `${m[1]}${UNIT_SPELLING[m[2].toLowerCase()]}` : s;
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
        borderRadius: RADIUS.sm,
        paddingVertical: SPACE.sm,
        paddingHorizontal: 12,
        minWidth: 34,
        alignItems: 'center',
      }}
    >
      <Animated.View style={pop}>
        <Text
          style={{
            fontSize: 12.5, // own geometry: unit pills sit four-up beside the dose input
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
    <View style={{ flexDirection: 'row', gap: SPACE.xs }}>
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
        borderRadius: RADIUS.sm,
        paddingVertical: SPACE.sm,
        paddingHorizontal: SPACE.md,
      }}
    >
      <Animated.View style={pop}>
        <Text
          style={{
            fontSize: SIZE.sm,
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
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SPACE.xs }}>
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
        borderRadius: RADIUS.sm,
        paddingVertical: SPACE.sm,
        paddingHorizontal: SPACE.md,
      }}
    >
      <Animated.View style={pop}>
        <Text
          style={{
            fontSize: SIZE.sm,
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
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SPACE.xs }}>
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
  const filtered = searchCompounds(all, search);

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, marginBottom: SPACE.md }}>
        <Pressable
          onPress={onBack}
          hitSlop={6}
          style={{
            width: 40,
            height: 44,
            borderRadius: RADIUS.md,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.sub,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="chevL" size={18} color={colors.mutedHi} />
        </Pressable>
        <FocusBox
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: SPACE.sm,
            backgroundColor: colors.bg,
            borderWidth: 1,
            borderColor: colors.borderHi,
            borderRadius: RADIUS.md,
            paddingHorizontal: SPACE.md,
            minHeight: 44,
          }}
        >
          <Icon name="search" size={16} color={colors.mutedHi} />
          <AppTextInput
            maxLength={80}
            autoFocus
            value={search}
            onChangeText={setSearch}
            placeholder="Search compounds…"
            placeholderTextColor={colors.muted}
            style={{
              flex: 1,
              paddingVertical: SPACE.md,
              color: colors.ink,
              fontSize: SIZE.md,
              fontFamily: fonts.medium,
              fontWeight: '500',
            }}
          />
          {!!search && (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <Icon name="x" size={14} color={colors.muted} />
            </Pressable>
          )}
        </FocusBox>
      </View>
      <View style={{ gap: SPACE.xs }}>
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
                borderRadius: RADIUS.md,
                paddingVertical: SPACE.sm,
                paddingHorizontal: SPACE.md,
                flexDirection: 'row',
                alignItems: 'center',
                gap: SPACE.sm,
              }}
            >
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: dot }} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text
                  style={{ fontSize: SIZE.sm, color: colors.ink, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.13 }}
                >
                  {c.name}
                </Text>
                <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, marginTop: 1, fontWeight: '500' }}>
                  {meta?.l || c.cat} · {c.cls}
                </Text>
              </View>
            </Pressable>
          );
        })}
        {filtered.length === 0 && (
          <Text
            style={{ fontSize: SIZE.xs, color: colors.mutedHi, textAlign: 'center', paddingVertical: SPACE.xl, fontFamily: fonts.regular }}
          >
            No compounds match &quot;{search}&quot;
          </Text>
        )}
        {!search.trim() && filtered.length < all.length ? (
          <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, textAlign: 'center', paddingVertical: SPACE.md, fontFamily: fonts.regular }}>
            Search to see all {all.length} compounds
          </Text>
        ) : null}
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
        borderRadius: RADIUS.sm,
        paddingVertical: SPACE.sm,
        paddingHorizontal: SPACE.md,
      }}
    >
      <Animated.View style={pop}>
        <Text style={{ fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold, color: sel ? colors.em : colors.mutedHi }}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

function FreqChips({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SPACE.xs }}>
      {FREQ_OPTIONS.map((f) => (
        <FreqChip key={f} label={f} sel={value === f} onPress={() => onChange(f)} />
      ))}
    </ScrollView>
  );
}

// ── Template sheet: what's in it first, then how often (build 55) ───────────
function TemplatePreviewSheet({
  template,
  onClose,
  onAdopt,
}: {
  template: ProtocolTemplate;
  onClose: () => void;
  /** Their own choices: how often per compound (in template order) and a length in weeks (undefined = ongoing). */
  onAdopt: (freqs: string[], weeks: number | undefined) => void;
}) {
  const { colors } = useTheme();
  const { customCompounds } = useStack();
  const onAccent = useOnAccent(); // ink on accent fills, by contrast (E14)
  // A tap on a template shows what's in it, nothing to fill in; "Use this template" asks how often.
  const [step, setStep] = useState<'look' | 'set'>('look');
  const looking = step === 'look';
  const scroller = useRef<ScrollView>(null);
  // E8 (C114): nothing prefilled. Each field starts empty; "Commonly used: …" fills it on a tap. Not
  // "Studies used": these values carry no per-template source (verifier, 12-17), so the chip claims no study.
  const [freqs, setFreqs] = useState<string[]>(() => template.items.map(() => ''));
  const [weeks, setWeeks] = useState('');
  const [ongoing, setOngoing] = useState(false);
  const ready = freqs.every((f) => !!f);
  const IS = { ...fieldStyle(colors) };
  const LS = fieldLabel(colors);
  const studied = (label: string, on: boolean, onPress: () => void) => (
    <Pressable
      onPress={() => {
        haptic('light');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`Commonly used: ${label}. Tap to use it.`}
      hitSlop={4}
      style={{ alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center', paddingHorizontal: SPACE.md, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: on ? colors.emLine : colors.border, backgroundColor: on ? colors.emDim : colors.card }}
    >
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: on ? colors.em : colors.mutedHi }}>Commonly used: {label}</Text>
    </Pressable>
  );
  return (
    // Android back steps from "how often" to what's in it (choices kept), then closes.
    <Modal visible transparent animationType="slide" onRequestClose={() => (looking ? onClose() : setStep('look'))}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: RADIUS.sheet,
            borderTopRightRadius: RADIUS.sheet,
            borderWidth: 1,
            borderColor: colors.border,
            maxHeight: '85%',
          }}
        >
          <ScrollView ref={scroller} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: SPACE.xl, paddingHorizontal: 20 /* own geometry: screen gutter */, paddingBottom: 28 /* own geometry: scroll-end clearance */ }}>
            <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: SPACE.lg }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: SPACE.sm, gap: SPACE.md }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: SIZE.lg, fontWeight: '800', color: colors.ink, fontFamily: fonts.extrabold, letterSpacing: -0.5 }}>
                  {template.name}
                </Text>
                <Text style={{ fontSize: SIZE.sm, color: colors.mutedHi, marginTop: SPACE.xs, fontFamily: fonts.regular, lineHeight: 16.7 }}>
                  {looking ? template.desc : 'You choose how often. Your dose comes after.'}
                </Text>
              </View>
              <Pressable
                onPress={onClose}
                hitSlop={6}
                style={{
                  backgroundColor: colors.sub,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: RADIUS.md,
                  width: 36,
                  height: 36,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="x" size={13} color={colors.muted} />
              </Pressable>
            </View>
            {looking ? (
              <View style={{ backgroundColor: colors.card, ...CARD_DEPTH, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, marginTop: SPACE.md, marginBottom: SPACE.lg }}>
                {template.items.map((it, i) => {
                  const kind = findCompound(it.compound, customCompounds)?.cls; // what it is, from its Library page
                  return (
                    <View key={it.compound} style={{ paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, gap: 2, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowTitle, color: colors.ink }}>{it.compound}</Text>
                      {kind ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.regular, color: colors.mutedHi }}>{kind}</Text> : null}
                    </View>
                  );
                })}
              </View>
            ) : (
            <>
            <View style={{ gap: SPACE.md, marginTop: SPACE.sm, marginBottom: SPACE.lg }}>
              {template.items.map((it, i) => ( // index key: static list (template items)
                <View
                  key={i}
                  style={{ gap: SPACE.sm, padding: SPACE.md, backgroundColor: colors.card, ...CARD_DEPTH, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md }}
                >
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, color: colors.ink, fontFamily: fonts.bold, letterSpacing: -0.2 }}>
                    {it.compound}
                  </Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>How often</Text>
                  {studied(it.studiedFreq, freqs[i] === it.studiedFreq, () => setFreqs((f) => f.map((v, j) => (j === i ? it.studiedFreq : v))))}
                  <FreqChips value={freqs[i]} onChange={(v) => setFreqs((f) => f.map((x, j) => (j === i ? v : x)))} />
                </View>
              ))}
            </View>
            <View style={{ gap: SPACE.sm, marginBottom: SPACE.lg }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>How long (weeks, optional)</Text>
              {studied(
                template.studiedWeeks ? `${template.studiedWeeks} weeks` : 'ongoing',
                template.studiedWeeks ? weeks === String(template.studiedWeeks) : ongoing,
                () => {
                  if (template.studiedWeeks) {
                    setWeeks(String(template.studiedWeeks));
                    setOngoing(false);
                  } else {
                    setWeeks('');
                    setOngoing(true);
                  }
                },
              )}
              <AppTextInput
                maxLength={3}
                value={weeks}
                onChangeText={(v) => {
                  setWeeks(v.replace(/[^0-9]/g, ''));
                  setOngoing(false);
                }}
                placeholder="Leave blank for ongoing"
                placeholderTextColor={colors.muted}
                keyboardType="number-pad"
                style={IS}
              />
            </View>
            </>
            )}
            <Bounce
              onPress={() => {
                if (looking) {
                  haptic('light');
                  setStep('set');
                  scroller.current?.scrollTo({ y: 0, animated: false });
                  return;
                }
                if (!ready) return;
                onAdopt(freqs, weeks ? parseInt(weeks, 10) || undefined : undefined);
              }}
              disabled={!looking && !ready}
              haptic={null}
              style={{ backgroundColor: looking || ready ? colors.em : colors.sub, paddingVertical: SPACE.lg, minHeight: 52, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={{ fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.extrabold, color: looking || ready ? onAccent : colors.mutedHi, letterSpacing: -0.13 }}>
                {looking ? 'Use this template' : ready ? 'Add to my compounds' : 'Choose how often for each'}
              </Text>
            </Bounce>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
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
  const { customCompounds } = useStack();
  const [name, setName] = useState('');
  const [weeks, setWeeks] = useState('');
  const [cycleOn, setCycleOn] = useState('');
  const [cycleOff, setCycleOff] = useState('');
  const [items, setItems] = useState<DraftItem[]>([]);
  const [picker, setPicker] = useState(false);
  // A pin-lesson link hides the sheet (a pushed screen opens behind a Modal)
  // instead of closing it, so the draft is still here on the way back.
  const [away, setAway] = useState(false);
  useFocusEffect(useCallback(() => setAway(false), []));
  // Hiding the Modal unmounts its ScrollView, so it came back at the top. The offset is kept here
  // and put back once on the way back (remount audit #7).
  const scrollRef = useRef<ScrollView>(null);
  const scrollY = useRef(0);
  const restoreScroll = useRef(false);

  // Never a made-up dose or schedule (audit C8 #1): a new compound starts blank and the
  // user enters both before Save, like Library "Add to stack" and the templates.
  const addItem = (cmp: Compound | CustomCompound) => {
    setItems((arr) => [...arr, { compound: cmp.name, dose: '', freq: '' }]);
    setPicker(false);
  };
  const removeItem = (i: number) => setItems((arr) => arr.filter((_, j) => j !== i));
  const updateItem = (i: number, k: 'dose' | 'freq', v: string) =>
    setItems((arr) => arr.map((it, j) => (j === i ? { ...it, [k]: v } : it)));

  const itemsReady = items.every(itemReady);
  const valid = !!name.trim() && items.length > 0 && itemsReady;
  const finish = () => {
    if (!valid) return;
    // Haptic is owned by win.milestone in the parent onSave — don't double-buzz.
    onSave({
      name: name.trim(),
      items: items.map((it) => ({ ...it, dose: normDose(it.dose) })),
      weeks: weeks ? parseInt(weeks, 10) : undefined,
      cycleOnWeeks: cycleOn ? parseInt(cycleOn, 10) : undefined,
      cycleOffWeeks: cycleOff ? parseInt(cycleOff, 10) : undefined,
      startDate: new Date().toISOString(),
    } as Omit<Protocol, 'id'>);
  };

  const IS = { ...fieldStyle(colors) };
  const LS = fieldLabel(colors);

  return (
    <Modal visible={!away} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: RADIUS.sheet,
              borderTopRightRadius: RADIUS.sheet,
              borderWidth: 1,
              borderColor: colors.border,
              maxHeight: '90%',
            }}
          >
            <ScrollView
              ref={scrollRef}
              onScroll={(e) => {
                if (!restoreScroll.current) scrollY.current = e.nativeEvent.contentOffset.y;
              }}
              scrollEventThrottle={64}
              onContentSizeChange={() => {
                if (!restoreScroll.current) return;
                restoreScroll.current = false;
                scrollRef.current?.scrollTo({ y: scrollY.current, animated: false });
              }}
              contentContainerStyle={{ paddingTop: SPACE.xl, paddingHorizontal: 20 /* own geometry: screen gutter */, paddingBottom: 28 /* own geometry: scroll-end clearance */ }}
              keyboardShouldPersistTaps="handled"
            >
              <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: SPACE.lg }} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: SPACE.lg }}>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{ fontSize: SIZE.lg, fontWeight: '800', color: colors.ink, fontFamily: fonts.extrabold, letterSpacing: -0.475 }}
                  >
                    New stack
                  </Text>
                  <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular }}>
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
                    borderRadius: RADIUS.md,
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
                <View style={{ gap: SPACE.md }}>
                  <View>
                    <Text style={LS}>Stack name *</Text>
                    <AppTextInput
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
                    <AppTextInput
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
                    <View style={{ flexDirection: 'row', gap: SPACE.sm, alignItems: 'center' }}>
                      <AppTextInput
                        maxLength={8}
                        value={cycleOn}
                        onChangeText={setCycleOn}
                        placeholder="Weeks on"
                        placeholderTextColor={colors.muted}
                        keyboardType="number-pad"
                        style={[IS, { flex: 1, textAlign: 'center' }]}
                      />
                      <Text style={{ color: colors.muted, fontSize: SIZE.md, fontWeight: '700', fontFamily: fonts.bold }}>/</Text>
                      <AppTextInput
                        maxLength={8}
                        value={cycleOff}
                        onChangeText={setCycleOff}
                        placeholder="Weeks rest"
                        placeholderTextColor={colors.muted}
                        keyboardType="number-pad"
                        style={[IS, { flex: 1, textAlign: 'center' }]}
                      />
                    </View>
                    <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, marginTop: SPACE.xs, lineHeight: 14, fontFamily: fonts.regular }}>
                      For cycled compounds (e.g. 8 on / 4 off). Leave blank for continuous use.
                    </Text>
                  </View>

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: SPACE.sm }}>
                    <Text style={LS}>Compounds ({items.length})</Text>
                    <Pressable
                      onPress={() => setPicker(true)}
                      hitSlop={6}
                      style={{
                        backgroundColor: colors.emDim,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        borderRadius: RADIUS.sm,
                        paddingVertical: SPACE.md,
                        paddingHorizontal: SPACE.lg,
                        minHeight: 44,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: SPACE.sm,
                      }}
                    >
                      <Icon name="plus" size={11} color={colors.em} strokeWidth={2.5} />
                      <Text style={{ fontSize: SIZE.md, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>Add</Text>
                    </Pressable>
                  </View>

                  {items.length === 0 ? (
                    <View
                      style={{
                        backgroundColor: colors.bg,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderStyle: 'dashed',
                        borderRadius: RADIUS.md,
                        paddingVertical: SPACE.lg,
                        paddingHorizontal: SPACE.lg,
                      }}
                    >
                      <Text style={{ fontSize: SIZE.sm, color: colors.muted, textAlign: 'center', fontFamily: fonts.regular }}>
                        Add a compound and I&apos;ll start the protocol with it.
                      </Text>
                    </View>
                  ) : (
                    items.map((it, i) => (
                      <View
                        key={occurrenceKey(items, i, (x) => x.compound)}
                        style={{
                          backgroundColor: colors.card,
                          ...CARD_DEPTH,
                          borderWidth: 1,
                          borderColor: colors.border,
                          borderRadius: RADIUS.md,
                          paddingVertical: SPACE.md,
                          paddingHorizontal: SPACE.md,
                          gap: SPACE.sm,
                        }}
                      >
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                          <Text
                            style={{ fontSize: SIZE.sm, color: colors.ink, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.13, flex: 1 }}
                          >
                            {it.compound}
                          </Text>
                          <Pressable onPress={() => removeItem(i)} hitSlop={12} style={{ padding: SPACE.xs }}>
                            <Icon name="x" size={12} color={colors.muted} />
                          </Pressable>
                        </View>
                        <RouteNote
                          compound={it.compound}
                          onLeave={() => {
                            restoreScroll.current = true;
                            setAway(true);
                          }}
                        />
                        <AppTextInput
                          maxLength={80}
                          value={it.dose}
                          onChangeText={(v) => updateItem(i, 'dose', v)}
                          placeholder="Your dose + unit (mcg, mg, IU)"
                          placeholderTextColor={colors.muted}
                          style={[IS, { paddingVertical: SPACE.sm, fontSize: SIZE.sm, fontFamily: fonts.mono }]}
                        />
                        <FreqChips value={it.freq} onChange={(v) => updateItem(i, 'freq', v)} />
                      </View>
                    ))
                  )}

                  {items.length > 0 && !itemsReady ? (
                    <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, lineHeight: 16, fontFamily: fonts.regular }}>
                      Each compound needs your dose with its unit, and how often you take it.
                    </Text>
                  ) : null}
                  <Bounce
                    onPress={finish}
                    disabled={!valid}
                    haptic={null}
                    style={{
                      backgroundColor: valid ? colors.em : colors.sub,
                      paddingVertical: SPACE.lg,
                      minHeight: 52,
                      borderRadius: RADIUS.md,
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginTop: SPACE.sm,
                    }}
                  >
                    <Text style={{ fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.extrabold, color: valid ? '#000' : colors.muted, letterSpacing: -0.13 }}>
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
  onLeave,
}: {
  item: ProtocolItem;
  onRemove: () => void;
  onLeave: () => void;
  onUpdate: (k: 'dose' | 'freq' | 'startDate' | 'endDate' | 'titration', v: string | null) => void;
}) {
  const { colors } = useTheme();
  const dose = parseDose(item.dose, LIBRARY.find((c) => c.name === item.compound)?.unit);
  const titrationStr = typeof item.titration === 'string' ? item.titration : '';
  const presetKey = titrationKeyFor(item.titration);
  const [forceCustom, setForceCustom] = useState(false);
  const customMode = forceCustom || presetKey === 'custom';
  const futureMax = useMemo(() => futureMaxDate(), []);

  const IS = { ...fieldStyle(colors) };
  const subLabel = {
    fontSize: SIZE.xs,
    color: colors.mutedHi,
    fontWeight: '700' as const,
    letterSpacing: 0.54,
    textTransform: 'uppercase' as const,
    fontFamily: fonts.bold,
    marginBottom: SPACE.xs,
  };

  return (
    <View
      style={{
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: RADIUS.md,
        paddingVertical: SPACE.md,
        paddingHorizontal: SPACE.md,
        gap: SPACE.md,
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text
          style={{
            fontSize: SIZE.sm,
            color: colors.ink,
            fontWeight: '700',
            fontFamily: fonts.bold,
            letterSpacing: -0.13,
            flex: 1,
          }}
        >
          {item.compound}
        </Text>
        <Pressable onPress={onRemove} hitSlop={12} style={{ padding: SPACE.xs }}>
          <Icon name="x" size={13} color={colors.muted} />
        </Pressable>
      </View>
      <RouteNote compound={item.compound} onLeave={onLeave} />
      {!itemReady(item) ? (
        <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, lineHeight: 16, fontFamily: fonts.regular }}>
          Add your dose and how often you take it.
        </Text>
      ) : null}

      <View>
        <Text style={subLabel}>Dose</Text>
        <View style={{ flexDirection: 'row', gap: SPACE.sm, alignItems: 'center' }}>
          <AppTextInput
            maxLength={8}
            value={dose.num}
            onChangeText={(v) => onUpdate('dose', combineDose(commaToDot(v), dose.unit))}
            placeholder="0"
            placeholderTextColor={colors.muted}
            keyboardType="decimal-pad"
            style={[
              IS,
              {
                flex: 1,
                paddingVertical: SPACE.sm,
                fontSize: SIZE.md,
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
        {/* A structured schedule (set days, every N hours) shows as what it is, not 'Daily' (C8 verifier). */}
        {item.freq && typeof item.freq === 'object' ? (
          <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, marginBottom: SPACE.xs, fontFamily: fonts.regular }}>
            Now: {freqLabel(item.freq)}. Pick one below to change it.
          </Text>
        ) : null}
        <FreqChips
          // Missing (an older or cloud item) runs as Daily, so show Daily; only an explicit '' is unpicked.
          value={item.freq === undefined ? 'Daily' : typeof item.freq === 'string' ? item.freq : ''}
          onChange={(v) => onUpdate('freq', v)}
        />
      </View>

      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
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
          <AppTextInput
            maxLength={80}
            value={titrationStr}
            onChangeText={(v) => onUpdate('titration', v)}
            placeholder="e.g. 0.25 → 1.0 mg over 4 weeks"
            placeholderTextColor={colors.muted}
            style={[
              IS,
              {
                marginTop: SPACE.sm,
                paddingVertical: SPACE.sm,
                paddingHorizontal: SPACE.md,
                fontSize: SIZE.sm,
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
  stack: saved,
  onClose,
}: {
  stack: Protocol;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const { customCompounds, updateProtocol } = useStack();
  const [picker, setPicker] = useState(false);

  // A local draft (audit C8 #22): each keystroke used to write the whole app context (every
  // reader re-rendered, every card's schedule maths re-ran, sync diffed). Edits land here and are
  // written 400 ms after the last one, and at once when the sheet closes or the app leaves the
  // foreground, so nothing is lost. An empty name is never written: the stack keeps its old one.
  const [stack, setDraft] = useState<Protocol>(saved);
  const pending = useRef<Partial<Protocol>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const write = useRef<() => void>(() => {});
  useEffect(() => {
    write.current = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      const p = { ...pending.current };
      pending.current = {};
      if (p.name !== undefined && !p.name.trim()) delete p.name;
      if (Object.keys(p).length) updateProtocol(saved.id, p);
    };
  }, [updateProtocol, saved.id]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') write.current();
    });
    return () => {
      sub.remove();
      write.current();
    };
  }, []);
  const patch = (p: Partial<Protocol>) => {
    pending.current = { ...pending.current, ...p };
    setDraft((d) => ({ ...d, ...p }));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => write.current(), 400);
  };

  const setItems = (items: ProtocolItem[]) => patch({ items });
  const setCycleOn = (v: string) => patch({ cycleOnWeeks: v === '' ? undefined : parseInt(v, 10) });
  const setCycleOff = (v: string) => patch({ cycleOffWeeks: v === '' ? undefined : parseInt(v, 10) });

  // Blank dose and schedule (audit C8 #1): the row asks for both until they're set.
  const addItem = (cmp: Compound | CustomCompound) => {
    setItems([...stack.items, { compound: cmp.name, dose: '', freq: '' }]);
    setPicker(false);
  };
  const removeItem = (i: number) => setItems(stack.items.filter((_, j) => j !== i));
  const updateItemField = (
    i: number,
    k: 'dose' | 'freq' | 'startDate' | 'endDate' | 'titration',
    v: string | null,
  ) => setItems(stack.items.map((it, j) => (j === i ? { ...it, [k]: v } : it)));

  const IS = { ...fieldStyle(colors) };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: RADIUS.sheet,
              borderTopRightRadius: RADIUS.sheet,
              borderWidth: 1,
              borderColor: colors.border,
              maxHeight: '92%',
            }}
          >
            <ScrollView
              contentContainerStyle={{ paddingTop: SPACE.xl, paddingHorizontal: 20 /* own geometry: screen gutter */, paddingBottom: 28 /* own geometry: scroll-end clearance */ }}
              keyboardShouldPersistTaps="handled"
            >
              <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: SPACE.lg }} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: SPACE.lg, gap: SPACE.md }}>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.semibold, letterSpacing: 1.1, textTransform: 'uppercase' }}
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
                    borderRadius: RADIUS.md,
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
                <View style={{ gap: SPACE.md }}>
                  {/* Stack name (editable) */}
                  <View>
                    <Text
                      style={{
                        fontSize: SIZE.xs,
                        color: colors.mutedHi,
                        fontWeight: '700',
                        fontFamily: fonts.bold,
                        letterSpacing: 1,
                        textTransform: 'uppercase',
                        marginBottom: SPACE.xs,
                      }}
                    >
                      Stack name
                    </Text>
                    <AppTextInput
                      maxLength={80}
                      value={stack.name}
                      onChangeText={(v) => patch({ name: v })}
                      placeholder="e.g. Wolverine"
                      placeholderTextColor={colors.muted}
                      style={[
                        IS,
                        {
                          fontSize: SIZE.lg,
                          fontWeight: '800',
                          fontFamily: fonts.extrabold,
                          letterSpacing: -0.34,
                          color: colors.ink,
                        },
                      ]}
                    />
                  </View>

                  {/* Total length (weeks chips) */}
                  <View>
                    <Text
                      style={{
                        fontSize: SIZE.xs,
                        color: colors.mutedHi,
                        fontWeight: '700',
                        fontFamily: fonts.bold,
                        letterSpacing: 1,
                        textTransform: 'uppercase',
                        marginBottom: SPACE.xs,
                      }}
                    >
                      Total length
                    </Text>
                    <WeeksChips
                      value={stack.weeks}
                      onChange={(w) => patch({ weeks: w })}
                    />
                  </View>

                  {/* Cycle on/off */}
                  <View
                    style={{
                      backgroundColor: colors.card,
                      ...CARD_DEPTH,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: RADIUS.md,
                      paddingVertical: SPACE.md,
                      paddingHorizontal: SPACE.md,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginBottom: SPACE.sm }}>
                      <Icon name="rotate" size={11} color={colors.mutedHi} strokeWidth={2} />
                      <Text
                        style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 1, textTransform: 'uppercase' }}
                      >
                        Cycle on/off
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: SPACE.sm, alignItems: 'flex-end' }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '600', marginBottom: SPACE.xs, letterSpacing: 0.45, textTransform: 'uppercase', fontFamily: fonts.semibold }}>
                          Weeks on
                        </Text>
                        <AppTextInput
                          maxLength={8}
                          value={stack.cycleOnWeeks?.toString() ?? ''}
                          onChangeText={setCycleOn}
                          placeholder="—"
                          placeholderTextColor={colors.muted}
                          keyboardType="number-pad"
                          style={[IS, { paddingVertical: SPACE.sm, textAlign: 'center', fontFamily: fonts.mono, fontWeight: '700' }]}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '600', marginBottom: SPACE.xs, letterSpacing: 0.45, textTransform: 'uppercase', fontFamily: fonts.semibold }}>
                          Weeks off
                        </Text>
                        <AppTextInput
                          maxLength={8}
                          value={stack.cycleOffWeeks?.toString() ?? ''}
                          onChangeText={setCycleOff}
                          placeholder="—"
                          placeholderTextColor={colors.muted}
                          keyboardType="number-pad"
                          style={[IS, { paddingVertical: SPACE.sm, textAlign: 'center', fontFamily: fonts.mono, fontWeight: '700' }]}
                        />
                      </View>
                    </View>
                  </View>

                  {/* Compounds list */}
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: SPACE.xs }}>
                    <Text
                      style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 1, textTransform: 'uppercase' }}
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
                        borderRadius: RADIUS.sm,
                        paddingVertical: SPACE.md,
                        paddingHorizontal: SPACE.lg,
                        minHeight: 44,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: SPACE.sm,
                      }}
                    >
                      <Icon name="plus" size={11} color={colors.em} strokeWidth={2.5} />
                      <Text style={{ fontSize: SIZE.md, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>Add</Text>
                    </Pressable>
                  </View>

                  {stack.items.length === 0 ? (
                    <View
                      style={{
                        backgroundColor: colors.bg,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderStyle: 'dashed',
                        borderRadius: RADIUS.md,
                        paddingVertical: SPACE.lg,
                        paddingHorizontal: SPACE.lg,
                      }}
                    >
                      <Text style={{ fontSize: SIZE.sm, color: colors.muted, textAlign: 'center', fontFamily: fonts.regular }}>
                        No compounds yet — add one above.
                      </Text>
                    </View>
                  ) : (
                    stack.items.map((it, i) => (
                      <CompoundEditRow
                        key={occurrenceKey(stack.items, i, (x) => x.compound)}
                        item={it}
                        onRemove={() => removeItem(i)}
                        onUpdate={(k, v) => updateItemField(i, k, v)}
                        // Edits auto-save, so a pin-lesson link just closes the sheet first.
                        onLeave={onClose}
                      />
                    ))
                  )}

                  {/* Done button — changes auto-save, so this just dismisses. */}
                  <Pressable
                    onPress={onClose}
                    hitSlop={6}
                    style={{ alignSelf: 'center', paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, minHeight: 44, justifyContent: 'center' }}
                  >
                    <Text
                      style={{
                        fontSize: SIZE.md,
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
// Stacks wear dose green; the accent keeps the chrome (E21, C47).
export default function StacksScreen() {
  return (
    <PartScope part="dose">
      <StacksInner />
    </PartScope>
  );
}
function StacksInner() {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // by contrast, not by name (E14)
  const router = useRouter();
  const { duplicateProtocol, reorderProtocol } = useAppData();
  const { doses } = useDoses();
  const { protocols, addProtocol, removeProtocol, updateProtocol, customCompounds } = useStack();
  const { hydrated } = usePrefs();
  const { vials } = useVials();
  const win = useWinFeedback();
  const { isPro, presentPaywall } = useRevenueCat();
  // Free-tier stack cap. Returns true (and opens the paywall) when this creation
  // must be blocked, so every add path early-returns on a single call. Paid users
  // always get false. Editing existing stacks is intentionally NOT capped;
  // duplicate goes through the same check at its own call site.
  const stackCapBlocked = () => {
    if (!isPro && protocols.length >= FREE_STACK_LIMIT) {
      haptic('light');
      presentPaywall();
      return true;
    }
    return false;
  };
  const [showNew, setShowNew] = useState(false);
  // D13: once you run a stack, Stacks and templates fold under one row below your compounds.
  const [stacksOpen, setStacksOpen] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [showTemplate, setShowTemplate] = useState<ProtocolTemplate | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [menuId, setMenuId] = useState<number | null>(null);
  const [cycleId, setCycleId] = useState<number | null>(null);
  const byId = (id: number | null) => (id != null ? protocols.find((p) => p.id === id) || null : null);
  const editing = byId(editingId);
  const menuStack = byId(menuId);
  const cycleStack = byId(cycleId);
  // Home's "Set how often" › Custom opens this stack's editor straight away (?edit=<stack id>),
  // once per visit, after the stacks have loaded.
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const openedEdit = useRef<string | null>(null);
  useEffect(() => {
    if (!edit || openedEdit.current === edit || !hydrated) return;
    openedEdit.current = edit;
    if (protocols.some((p) => p.id === Number(edit))) setEditingId(Number(edit));
  }, [edit, hydrated, protocols]);
  const menuIdx = menuStack ? protocols.indexOf(menuStack) : -1;

  const today = localDateStr();
  const allDoses = useMemo(() => (doses || []) as Dose[], [doses]);
  const next = useMemo(() => nextDue(protocols, allDoses, today), [protocols, allDoses, today]);
  const low = useMemo(() => lowVials(protocols, vials, allDoses, today), [protocols, vials, allDoses, today]);
  const compoundCount = useMemo(
    () => new Set(protocols.flatMap((p) => (p.items || []).map((i) => i.compound.toLowerCase().trim()))).size,
    [protocols],
  );

  // A compound row opens its Library page (tunneling lab, part A), pushed over this screen so
  // Back lands here. A name the library can't place (a deleted custom) stays a plain row.
  const onCompound = useCallback(
    (name: string) => {
      const c = findCompound(name, customCompounds);
      if (!c) return undefined;
      return () => {
        haptic('light');
        // Cast: the typed-routes list regenerates on the next expo start, before that it lacks this route.
        router.push({ pathname: '/more/compound', params: { name: c.name } } as never);
      };
    },
    [customCompounds, router],
  );

  // + : one sheet that says what a stack is and offers both ways to make one.
  const openNew = () => {
    haptic('light');
    if (stackCapBlocked()) return;
    setShowNew(true);
  };

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the Obsidian backdrop sits over it, outside the ScrollView.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.lg, paddingBottom: 138 /* own geometry: scroll-end clearance */, gap: SPACE.md }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header: back, centred title, + new stack (same shape as the split headers) */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginBottom: 2 }}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={{ width: 36, height: 36, borderRadius: RADIUS.md, backgroundColor: colors.sub, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="chevL" size={16} color={colors.muted} strokeWidth={2} />
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center', gap: SPACE.xs }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.mutedHi }}>Your doses</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xxl, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.ink, lineHeight: 30.8, letterSpacing: -0.84 }}>
              Compounds
            </Text>
            <NewHere page="compounds" logged={allDoses.length > 0} />
          </View>
          <Pressable
            onPress={openNew}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="New stack"
            style={{ width: 36, height: 36, borderRadius: RADIUS.md, backgroundColor: colors.em, alignItems: 'center', justifyContent: 'center' }}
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
              borderRadius: RADIUS.lg,
              paddingTop: SPACE.xl,
              paddingHorizontal: SPACE.lg,
              paddingBottom: SPACE.lg,
              alignItems: 'center',
              gap: SPACE.xs,
            }}
          >
            <View style={{ marginBottom: SPACE.sm }}>
              <Mascot pose="idle" size={84} />
            </View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowTitle, color: colors.ink, textAlign: 'center' }}>
              Add your first compound
            </Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.body, color: colors.mutedHi, textAlign: 'center' }}>
              Build your own, or pick a template.
            </Text>
            <Pressable
              onPress={openNew}
              accessibilityRole="button"
              style={{ marginTop: SPACE.md, minHeight: 44, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.md, backgroundColor: colors.em, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}
            >
              <Icon name="plus" size={15} color={onAccent} strokeWidth={2.6} />
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.extrabold, fontWeight: '800', color: onAccent }}>New stack</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {/* D13 (his pick C1): the A card opened up, every compound, the last pins. */}
            <CompoundsTop next={next} vials={vials} />
            {low.slice(0, 2).map((l) => (
              <RestockLine key={l.compound} item={l} onPress={() => router.push('/more/calc?tab=vials' as never)} />
            ))}
            {/* Stacks (how compounds are grouped and scheduled) and the templates fold under one row. */}
            <Pressable
              onPress={() => {
                haptic('tick');
                setStacksOpen((o) => !o);
              }}
              accessibilityRole="button"
              accessibilityState={{ expanded: stacksOpen }}
              accessibilityLabel="Stacks and templates"
              style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 52, paddingHorizontal: SPACE.lg, backgroundColor: colors.card, ...CARD_DEPTH, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, marginTop: SPACE.sm }}
            >
              <Icon name="rotate" size={16} color={colors.mutedHi} strokeWidth={2} />
              <Text style={{ flex: 1, fontSize: SIZE.md, fontFamily: fonts.bold, color: colors.ink }}>Stacks and templates</Text>
              <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>
                {protocols.length} stack{protocols.length === 1 ? '' : 's'}
              </Text>
              <Icon name={stacksOpen ? 'chevU' : 'chevD'} size={13} color={colors.muted} strokeWidth={2} />
            </Pressable>
            {stacksOpen && <StacksSummary protocols={protocols} doses={allDoses} next={next} />}
            {stacksOpen && <SectionRow
              label="Running"
              count={`${protocols.length} stack${protocols.length === 1 ? '' : 's'} · ${compoundCount} compound${compoundCount === 1 ? '' : 's'}`}
            />}
            {stacksOpen && protocols.map((p, i) => (
              <Animated.View
                key={p.id}
                entering={FadeInDown.duration(MOTION.duration.base).delay(Math.min(i, MOTION.staggerCap) * MOTION.stagger)}
                exiting={FadeOut.duration(MOTION.duration.fast)}
                layout={listLayout()}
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
                  onCompound={onCompound}
                />
              </Animated.View>
            ))}
          </>
        )}

        {/* Templates stay at the bottom, for new users and for a second stack (inside the fold once you run one) */}
        {hydrated && (protocols.length === 0 || stacksOpen) && (
          <>
            <SectionRow label="Templates" count={`${PROTOCOL_TEMPLATES.length}`} />
            <TemplateList
              templates={PROTOCOL_TEMPLATES}
              onPick={(t) => {
                haptic('light');
                setShowTemplate(t);
              }}
            />
          </>
        )}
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
          key={showTemplate.id}
          template={showTemplate}
          onClose={() => setShowTemplate(null)}
          onAdopt={(freqs, weeks) => {
            if (stackCapBlocked()) {
              setShowTemplate(null);
              return;
            }
            // E8 (C114): only what they chose; no dose (they add it), no schedule from the template.
            addProtocol({
              name: showTemplate.name,
              items: showTemplate.items.map((it, i) => ({ compound: it.compound, dose: '', freq: freqs[i] })),
              weeks,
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
    </View>
  );
}
