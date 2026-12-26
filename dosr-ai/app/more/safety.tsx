// Symptoms — symptom logger, quick-log grid, sparklines and pattern insights.
// Ported fresh from the web build's SymptomsScreen (App.jsx.txt:7865) plus its
// LogSymptomModal and SymptomDetailSheet.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { listLayout } from '../../lib/motionAnims';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Pressable } from '../../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  runOnJS,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Circle, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../../lib/ThemeContext';
import { CARD_DEPTH } from '../../lib/depth';
import { useAppData, useDoses, useBodyLogs } from '../../lib/AppDataContext';
import { daysBetween, localDateStr, parseLocalDate, shiftDays } from '../../lib/dates';
import type { Dose } from '../../lib/streak';
import { haptic } from '../../lib/haptics';
import { undoable } from '../../lib/dialogs';
import { RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, TYPE, fonts } from '../../lib/theme';
import {
  SYMPTOMS,
  SYMPTOM_SYSTEMS,
  symIcon,
  type Symptom,
  type SymptomEntry,
} from '../../lib/symptoms';
import { HistorySwitch } from '../../components/HistorySwitch';
import { Icon, type IconName } from '../../components/Icon';
import { Mascot } from '../../components/Mascot';
import { InteractionsView } from '../../components/InteractionsView';
import { Bounce } from '../../components/Bounce';
import { useWinFeedback } from '../../components/winFeedback';
import { DatePickerField } from '../../components/DatePickerField';
import { TimePickerField } from '../../components/TimePickerField';
import { useSelectPop } from '../../components/SelectPop';
import { MOTION } from '../../lib/motion';
import { Backdrop } from '../../components/Backdrop';

import { AppTextInput, fieldStyle, fieldLabel } from '../../components/Input';
import { useOnAccent } from '../../components/nutrition/kit';
const avg = (list: SymptomEntry[]) =>
  list.length === 0 ? 0 : list.reduce((s, e) => s + e.severity, 0) / list.length;
const sevC = (s: number) => (s >= 7 ? '#ef4444' : s >= 4 ? '#fbbf24' : '#10b981');
const QUICK_LOG_IDS = ['sleep', 'energy', 'mood', 'joint_pain', 'headache', 'libido'];
const CUSTOM_IC_CHOICES = [
  'spark', 'warn', 'heart', 'flame', 'droplet', 'body',
  'clock', 'shield', 'bell', 'activity', 'dna', 'eye',
];

// 14-bar severity sparkline.
function Sparkline({ values, color }: { values: number[]; color: string }) {
  // Tall enough that the bars read as a severity chart, not background texture.
  const W = 130;
  const H = 40;
  const padX = 3;
  const innerW = W - padX * 2;
  const step = innerW / Math.max(1, values.length - 1);
  return (
    <Svg viewBox={`0 0 ${W} ${H}`} width={W} height={H}>
      {values.map((v, i) => { // index key: chart marks, read-only
        if (v === 0) return null;
        const x = padX + i * step;
        const h = (v / 10) * (H - 6);
        return (
          <Rect
            key={i}
            x={x - 1.5}
            y={H - h - 2}
            width={3}
            height={h}
            rx={1}
            fill={color}
            opacity={0.4 + (v / 10) * 0.5}
          />
        );
      })}
    </Svg>
  );
}

// Draggable 1–10 severity slider — the web's <input type="range"> stand-in.
function SeveritySlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const { colors } = useTheme();
  const [w, setW] = useState(0);
  const trackW = Math.max(0, w - 22);
  const color = sevC(value);
  const setFromX = (x: number) => {
    if (trackW <= 0) return;
    const t = Math.max(0, Math.min(1, (x - 11) / trackW));
    onChange(Math.round(1 + t * 9));
  };
  const pan = Gesture.Pan()
    .onBegin((e) => runOnJS(setFromX)(e.x))
    .onUpdate((e) => runOnJS(setFromX)(e.x));
  const pct = (value - 1) / 9;
  return (
    <GestureDetector gesture={pan}>
      <View style={{ height: 28, justifyContent: 'center' }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        <View style={{ marginHorizontal: 11 /* own geometry: the thumb radius (trackW = w - 22, x - 11) */, height: 6, borderRadius: 3, backgroundColor: colors.sub }}>
          <View style={{ height: 6, borderRadius: 3, width: pct * trackW, backgroundColor: color }} />
        </View>
        <View
          style={{
            position: 'absolute',
            left: pct * trackW,
            width: 22,
            height: 22,
            borderRadius: 11,
            backgroundColor: color,
            borderWidth: 3,
            borderColor: colors.bg,
          }}
        />
      </View>
    </GestureDetector>
  );
}

// Custom-symptom "System" selector chip — own component so useSelectPop is
// called once per chip (never inside a .map() callback).
function SystemChip({
  sys,
  selected,
  onPress,
}: {
  sys: { id: string; c: string; l: string };
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const pop = useSelectPop(selected);
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={{
        backgroundColor: selected ? `${sys.c}26` : colors.card,
        borderWidth: 1,
        borderColor: selected ? sys.c : colors.border,
        borderRadius: RADIUS.sm,
        paddingVertical: SPACE.sm,
        paddingHorizontal: SPACE.md,
      }}
    >
      <Animated.View style={pop}>
        <Text
          style={{
            fontSize: SIZE.xs,
            fontWeight: '700',
            fontFamily: fonts.bold,
            color: selected ? sys.c : colors.text,
          }}
        >
          {sys.l}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

// Custom-symptom icon-picker chip — own component for the same hook-safety reason.
function IconChip({
  name,
  selected,
  accent,
  onPress,
}: {
  name: string;
  selected: boolean;
  accent: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const pop = useSelectPop(selected);
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={{
        width: '15.2%',
        aspectRatio: 1,
        backgroundColor: selected ? `${accent}26` : colors.card,
        borderWidth: 1,
        borderColor: selected ? accent : colors.border,
        borderRadius: RADIUS.md,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Animated.View style={pop}>
        <Icon
          name={name as IconName}
          size={16}
          color={selected ? accent : colors.mutedHi}
          strokeWidth={1.9}
        />
      </Animated.View>
    </Pressable>
  );
}

// "Link to recent dose" selectable row — own component so the select-pop hook is
// per-row, never inside the .map().
function DoseLinkChip({
  dose,
  selected,
  onPress,
}: {
  dose: Dose;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const pop = useSelectPop(selected);
  return (
    <Pressable
      onPress={onPress}
      style={{
        backgroundColor: selected ? colors.emDim : colors.bg,
        borderWidth: 1,
        borderColor: selected ? colors.emLine : colors.border,
        borderRadius: RADIUS.md,
        paddingVertical: SPACE.sm,
        paddingHorizontal: SPACE.md,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}
    >
      <Animated.View
        style={[pop, { flex: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}
      >
        <Text
          style={{ fontSize: SIZE.sm, color: selected ? colors.em : colors.text, fontWeight: '600', fontFamily: fonts.semibold }}
        >
          {dose.peptide} · {dose.amount}
          {dose.unit} · {dose.date}
        </Text>
        {selected && <Icon name="check" size={13} color={colors.em} strokeWidth={2.5} />}
      </Animated.View>
    </Pressable>
  );
}

// ── Log Symptom bottom sheet ─────────────────────────────────────────────────
function LogSymptomSheet({
  prefill,
  onClose,
  onSave,
}: {
  prefill: Symptom | null;
  onClose: () => void;
  onSave: (e: SymptomEntry) => void;
}) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills, by contrast (E14)
  const { customSymptoms, addCustomSymptom } = useAppData();
  const { doses } = useDoses();
  const win = useWinFeedback();

  const [step, setStep] = useState<'pick' | 'detail' | 'custom'>(prefill ? 'detail' : 'pick');
  const [picked, setPicked] = useState<Symptom | null>(prefill);
  const [severity, setSeverity] = useState(5);
  const [notes, setNotes] = useState('');
  const [date, setDate] = useState(localDateStr());
  const [time, setTime] = useState(new Date().toTimeString().slice(0, 5));
  const [linkDose, setLinkDose] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [customName, setCustomName] = useState('');
  const [customSys, setCustomSys] = useState('misc');
  const [customIc, setCustomIc] = useState('spark');

  const allSymptoms = [...SYMPTOMS, ...customSymptoms];
  const filtered = search
    ? allSymptoms.filter((s) => s.name.toLowerCase().includes(search.toLowerCase()))
    : allSymptoms;
  const recentDoses = (doses || [])
    .filter((d) => !!d.date && daysBetween(d.date, localDateStr()) < 7)
    .slice(-12)
    .reverse();

  const IS = { ...fieldStyle(colors), width: '100%' as const };
  const LS = fieldLabel(colors);

  const save = () => {
    if (!picked) return;
    win.small({ title: 'Check-in saved', icon: 'edit' });
    onSave({
      id: `s${Date.now()}`,
      date,
      time,
      symptomId: picked.id,
      severity,
      notes,
      linkedDoseId: linkDose,
    });
  };
  const saveCustom = () => {
    if (!customName.trim()) return;
    const newSym = {
      id: `csym${Date.now()}`,
      name: customName.trim(),
      system: customSys,
      ic: customIc,
      related: [],
      custom: true as const,
    };
    addCustomSymptom(newSym);
    setPicked(newSym);
    setStep('detail');
  };

  const customSysMeta = SYMPTOM_SYSTEMS.find((s) => s.id === customSys) || { c: colors.muted, l: '' };
  const pickedSys = picked ? SYMPTOM_SYSTEMS.find((s) => s.id === picked.system) : null;
  const pickedColor = pickedSys?.c || colors.muted;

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
              maxHeight: '90%',
            }}
          >
            <ScrollView
              contentContainerStyle={{ paddingTop: SPACE.xl, paddingHorizontal: 20 /* own geometry: screen gutter */, paddingBottom: 28 /* own geometry: scroll-end clearance */ }}
              keyboardShouldPersistTaps="handled"
            >
              <View
                style={{
                  width: 40,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: colors.border,
                  alignSelf: 'center',
                  marginBottom: SPACE.lg,
                }}
              />
              {/* Header */}
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  marginBottom: SPACE.lg,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, flex: 1 }}>
                  {step !== 'pick' && (
                    <Pressable
                      onPress={() => setStep('pick')}
                      hitSlop={6}
                      style={{ width: 36, height: 36, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Icon name="chevL" size={16} color={colors.mutedHi} />
                    </Pressable>
                  )}
                  <View>
                    <Text
                      style={{
                        fontSize: SIZE.lg,
                        fontWeight: '800',
                        color: colors.ink,
                        fontFamily: fonts.extrabold,
                        letterSpacing: -0.475,
                      }}
                    >
                      {step === 'pick'
                        ? 'Log Symptom'
                        : step === 'custom'
                          ? 'Custom Symptom'
                          : picked?.name || 'Detail'}
                    </Text>
                    <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular }}>
                      {step === 'pick'
                        ? "Choose what you're tracking"
                        : step === 'custom'
                          ? 'Add a new symptom'
                          : 'Severity 1-10'}
                    </Text>
                  </View>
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

              {/* Step: pick */}
              {step === 'pick' && (
                <>
                  <AppTextInput
                    maxLength={80}
                    value={search}
                    onChangeText={setSearch}
                    placeholder="Search symptoms…"
                    placeholderTextColor={colors.muted}
                    style={[IS, { marginBottom: SPACE.md }]}
                  />
                  {/* Empty-search affordance — show only when the user has typed
                      something that matches nothing, nudging them toward custom. */}
                  {search.trim() && filtered.length === 0 && (
                    <View
                      style={{
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderStyle: 'dashed',
                        borderRadius: RADIUS.md,
                        paddingVertical: SPACE.lg,
                        paddingHorizontal: SPACE.lg,
                        alignItems: 'center',
                        marginBottom: SPACE.md,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: SIZE.sm,
                          color: colors.text,
                          fontWeight: '700',
                          fontFamily: fonts.bold,
                          letterSpacing: -0.12,
                          textAlign: 'center',
                        }}
                      >
                        No symptoms match &quot;{search.trim()}&quot;
                      </Text>
                      <Text
                        style={{
                          fontSize: SIZE.xs,
                          color: colors.mutedHi,
                          fontFamily: fonts.regular,
                          marginTop: SPACE.xs,
                          textAlign: 'center',
                          lineHeight: 16,
                        }}
                      >
                        Tap{' '}
                        <Text style={{ color: colors.em, fontWeight: '700', fontFamily: fonts.bold }}>Create custom symptom</Text>{' '}
                        below to add it.
                      </Text>
                    </View>
                  )}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm, marginBottom: SPACE.md }}>
                    {filtered.map((s) => {
                      const sm = SYMPTOM_SYSTEMS.find((x) => x.id === s.system) || { c: colors.muted };
                      return (
                        <Pressable
                          key={s.id}
                          onPress={() => {
                            haptic('tick');
                            setPicked(s);
                            setStep('detail');
                          }}
                          style={{
                            width: '48.5%',
                            backgroundColor: colors.card,
                            ...CARD_DEPTH,
                            borderWidth: 1,
                            borderColor: colors.border,
                            borderRadius: RADIUS.md,
                            paddingVertical: SPACE.md,
                            paddingHorizontal: SPACE.md,
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: SPACE.sm,
                          }}
                        >
                          <View
                            style={{
                              width: 28,
                              height: 28,
                              borderRadius: RADIUS.sm,
                              backgroundColor: `${sm.c}22`,
                              borderWidth: 1,
                              borderColor: `${sm.c}55`,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Icon name={symIcon(s) as IconName} size={13} color={sm.c} strokeWidth={1.9} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text
                              numberOfLines={1}
                              style={{
                                fontSize: SIZE.xs,
                                color: colors.ink,
                                fontWeight: '700',
                                fontFamily: fonts.bold,
                                letterSpacing: -0.115,
                              }}
                            >
                              {s.name}
                            </Text>
                            {s.custom && (
                              <Text
                                style={{
                                  fontSize: 8, // own geometry: tag under the name in a two-up tile
                                  color: colors.violet,
                                  fontFamily: fonts.bold,
                                  fontWeight: '700',
                                  letterSpacing: 0.48,
                                  marginTop: 1,
                                }}
                              >
                                CUSTOM
                              </Text>
                            )}
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Pressable
                    onPress={() => setStep('custom')}
                    style={{
                      backgroundColor: colors.card,
                      ...CARD_DEPTH,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderStyle: 'dashed',
                      borderRadius: RADIUS.md,
                      paddingVertical: SPACE.md,
                      paddingHorizontal: SPACE.lg,
                      minHeight: 44,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: SPACE.sm,
                    }}
                  >
                    <Icon name="plus" size={13} color={colors.mutedHi} strokeWidth={2} />
                    <Text style={{ fontSize: SIZE.sm, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.semibold }}>
                      Create custom symptom
                    </Text>
                  </Pressable>
                </>
              )}

              {/* Step: custom */}
              {step === 'custom' && (
                <View style={{ gap: SPACE.md }}>
                  <View>
                    <Text style={LS}>Name *</Text>
                    <AppTextInput
                      maxLength={80}
                      value={customName}
                      onChangeText={setCustomName}
                      placeholder="e.g. Calf cramps"
                      placeholderTextColor={colors.muted}
                      style={IS}
                    />
                  </View>
                  <View>
                    <Text style={LS}>System</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm }}>
                      {SYMPTOM_SYSTEMS.map((s) => (
                        <SystemChip
                          key={s.id}
                          sys={s}
                          selected={customSys === s.id}
                          onPress={() => {
                            haptic('tick');
                            setCustomSys(s.id);
                          }}
                        />
                      ))}
                    </View>
                  </View>
                  <View>
                    <Text style={LS}>Icon</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs }}>
                      {CUSTOM_IC_CHOICES.map((name) => (
                        <IconChip
                          key={name}
                          name={name}
                          selected={name === customIc}
                          accent={customSysMeta.c}
                          onPress={() => {
                            haptic('tick');
                            setCustomIc(name);
                          }}
                        />
                      ))}
                    </View>
                  </View>
                  <Pressable
                    onPress={saveCustom}
                    disabled={!customName.trim()}
                    style={{
                      backgroundColor: customName.trim() ? colors.em : colors.sub,
                      paddingVertical: SPACE.lg,
                      minHeight: 52,
                      justifyContent: 'center',
                      borderRadius: RADIUS.md,
                      alignItems: 'center',
                      marginTop: SPACE.xs,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: SIZE.md,
                        fontWeight: '800',
                        fontFamily: fonts.extrabold,
                        color: customName.trim() ? '#000' : colors.muted,
                        letterSpacing: -0.13,
                      }}
                    >
                      Continue
                    </Text>
                  </Pressable>
                </View>
              )}

              {/* Step: detail */}
              {step === 'detail' && picked && (
                <View style={{ gap: SPACE.md }}>
                  <View
                    style={{
                      backgroundColor: colors.card,
                      ...CARD_DEPTH,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: RADIUS.md,
                      paddingVertical: SPACE.md,
                      paddingHorizontal: SPACE.lg,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: SPACE.md,
                    }}
                  >
                    <View
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: RADIUS.md,
                        backgroundColor: `${pickedColor}22`,
                        borderWidth: 1,
                        borderColor: `${pickedColor}55`,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon name={symIcon(picked) as IconName} size={18} color={pickedColor} strokeWidth={1.9} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{ fontSize: SIZE.md, fontWeight: '700', color: colors.ink, fontFamily: fonts.bold, letterSpacing: -0.21 }}
                      >
                        {picked.name}
                      </Text>
                      <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.regular, marginTop: 1 }}>
                        {pickedSys?.l || picked.system}
                      </Text>
                    </View>
                  </View>

                  {/* Severity */}
                  <View>
                    <View
                      style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACE.sm }}
                    >
                      <Text style={LS}>Severity</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.xs }}>
                        {/* own geometry: the slider's hero readout, above the ladder on purpose */}
                        <Text style={{ fontSize: 24, color: sevC(severity), fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: -0.48 }}>
                          {severity}
                        </Text>
                        <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}>
                          / 10
                        </Text>
                      </View>
                    </View>
                    <SeveritySlider value={severity} onChange={setSeverity} />
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: SPACE.xs }}>
                      {['1 Mild', '5 Moderate', '10 Severe'].map((t) => (
                        <Text key={t} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
                          {t}
                        </Text>
                      ))}
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', gap: SPACE.md }}>
                    <View style={{ flex: 1 }}>
                      <Text style={LS}>Date</Text>
                      <DatePickerField value={date} onChange={setDate} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={LS}>Time</Text>
                      <TimePickerField value={time} onChange={setTime} />
                    </View>
                  </View>

                  {recentDoses.length > 0 && (
                    <View>
                      <Text style={LS}>Link to recent dose (optional)</Text>
                      <View style={{ gap: SPACE.xs }}>
                        {recentDoses.map((d) => (
                          <DoseLinkChip
                            key={d.id}
                            dose={d}
                            selected={linkDose === d.id}
                            onPress={() => setLinkDose(linkDose === d.id ? null : d.id)}
                          />
                        ))}
                      </View>
                    </View>
                  )}

                  <View>
                    <Text style={LS}>Notes</Text>
                    <AppTextInput
                      maxLength={1000}
                      value={notes}
                      onChangeText={setNotes}
                      placeholder="Onset time, location, what triggered it…"
                      placeholderTextColor={colors.muted}
                      multiline
                      style={[IS, { minHeight: 56, textAlignVertical: 'top' }]}
                    />
                  </View>

                  <Bounce
                    haptic={null}
                    onPress={save}
                    style={{ backgroundColor: colors.em, paddingVertical: SPACE.lg, minHeight: 52, justifyContent: 'center', borderRadius: RADIUS.md, alignItems: 'center', marginTop: SPACE.xs }}
                  >
                    <Text style={{ fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.extrabold, color: onAccent, letterSpacing: -0.13 }}>
                      Save Entry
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

// ── Symptom detail bottom sheet ──────────────────────────────────────────────
function SymptomDetailSheet({
  symptomId,
  onClose,
}: {
  symptomId: string;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const { customSymptoms } = useAppData();
  const { symptomEntries } = useBodyLogs();
  const allSymptoms = [...SYMPTOMS, ...customSymptoms];
  const sym = allSymptoms.find((s) => s.id === symptomId);
  const myEntries = symptomEntries
    .filter((e) => e.symptomId === symptomId)
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));

  // Nothing to show (C8 #54): close at once instead of a transparent full-screen modal that
  // did nothing but swallow the next tap.
  const empty = !sym || myEntries.length === 0;
  useEffect(() => {
    if (empty) onClose();
  }, [empty, onClose]);
  if (!sym || empty) return null;

  const sysMeta = SYMPTOM_SYSTEMS.find((s) => s.id === sym.system) || { c: colors.muted, l: '' };
  const last30 = myEntries.filter((e) => daysBetween(e.date, localDateStr()) < 30);
  const data = last30.map((e) => ({ date: e.date, sev: e.severity })).reverse();
  const W = 290;
  const H = 100;
  const padL = 24;
  const padR = 8;
  const padT = 8;
  const padB = 18;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;
  const xFor = (i: number) => padL + (data.length === 1 ? innerW / 2 : (i / (data.length - 1)) * innerW);
  const yFor = (v: number) => padT + innerH - ((v - 1) / 9) * innerH;
  const linePts = data.map((d, i) => `${xFor(i).toFixed(1)},${yFor(d.sev).toFixed(1)}`).join(' ');
  const avg = myEntries.reduce((s, e) => s + e.severity, 0) / myEntries.length;
  const peak = Math.max(...myEntries.map((e) => e.severity));

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: RADIUS.sheet,
            borderTopRightRadius: RADIUS.sheet,
            borderWidth: 1,
            borderColor: colors.border,
            maxHeight: '86%',
          }}
        >
          <ScrollView contentContainerStyle={{ paddingTop: SPACE.xl, paddingHorizontal: 20 /* own geometry: screen gutter */, paddingBottom: 28 /* own geometry: scroll-end clearance */ }}>
            <View
              style={{
                width: 40,
                height: 4,
                borderRadius: 2,
                backgroundColor: colors.border,
                alignSelf: 'center',
                marginBottom: SPACE.lg,
              }}
            />
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                marginBottom: SPACE.lg,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, flex: 1 }}>
                <View
                  style={{
                    width: 46,
                    height: 46,
                    borderRadius: RADIUS.md,
                    backgroundColor: `${sysMeta.c}22`,
                    borderWidth: 1,
                    borderColor: `${sysMeta.c}55`,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name={symIcon(sym) as IconName} size={22} color={sysMeta.c} strokeWidth={1.9} />
                </View>
                <View>
                  <Text
                    style={{
                      fontSize: SIZE.xs,
                      color: sysMeta.c,
                      fontWeight: '700',
                      fontFamily: fonts.bold,
                      letterSpacing: 1.14,
                      textTransform: 'uppercase',
                    }}
                  >
                    {sysMeta.l || sym.system}
                  </Text>
                  <Text
                    style={{ fontSize: SIZE.lg, fontWeight: '800', color: colors.ink, fontFamily: fonts.extrabold, letterSpacing: -0.45, marginTop: 2 }}
                  >
                    {sym.name}
                  </Text>
                </View>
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

            {/* Stats */}
            <View style={{ flexDirection: 'row', gap: SPACE.sm, marginBottom: SPACE.md }}>
              {[
                { l: 'Entries', v: String(myEntries.length), c: colors.ink },
                { l: 'Avg', v: avg.toFixed(1), c: colors.ink },
                { l: 'Peak', v: `${peak}/10`, c: sevC(peak) },
              ].map((s) => (
                <View
                  key={s.l}
                  style={{
                    flex: 1,
                    backgroundColor: colors.card,
                    ...CARD_DEPTH,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: RADIUS.md,
                    paddingVertical: SPACE.sm,
                    paddingHorizontal: SPACE.sm,
                    alignItems: 'center',
                  }}
                >
                  <Text
                    style={{
                      fontSize: SIZE.xs,
                      color: colors.mutedHi,
                      fontWeight: '700',
                      fontFamily: fonts.bold,
                      letterSpacing: 0.9,
                      textTransform: 'uppercase',
                    }}
                  >
                    {s.l}
                  </Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontWeight: '800', color: s.c, marginTop: SPACE.xs, fontFamily: fonts.mono }}>
                    {s.v}
                  </Text>
                </View>
              ))}
            </View>

            {/* Trend chart */}
            {data.length > 1 && (
              <View
                style={{
                  backgroundColor: colors.card,
                  ...CARD_DEPTH,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: RADIUS.md,
                  paddingTop: SPACE.md,
                  paddingHorizontal: SPACE.md,
                  paddingBottom: SPACE.sm,
                  marginBottom: SPACE.md,
                }}
              >
                <Text
                  style={{
                    fontSize: SIZE.xs,
                    color: colors.mutedHi,
                    fontWeight: '700',
                    fontFamily: fonts.bold,
                    letterSpacing: 1.2,
                    textTransform: 'uppercase',
                    marginBottom: SPACE.sm,
                    paddingLeft: SPACE.xs,
                  }}
                >
                  Trend · 30 days
                </Text>
                <View style={{ width: '100%', aspectRatio: W / H }}>
                  <Svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%">
                    {[1, 5, 10].map((v) => (
                      <React.Fragment key={v}>
                        <Line x1={padL} y1={yFor(v)} x2={W - padR} y2={yFor(v)} stroke={colors.border} strokeWidth={0.5} opacity={0.5} />
                        <SvgText x={padL - 3} y={yFor(v) + 3} fontSize={8} fill={colors.mutedHi} fontFamily="GeistMono-Regular" textAnchor="end">
                          {String(v)}
                        </SvgText>
                      </React.Fragment>
                    ))}
                    <Polyline points={linePts} fill="none" stroke={colors.em} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                    {data.map((d, i) => ( // index key: chart marks, read-only
                      <Circle
                        key={i}
                        cx={xFor(i)}
                        cy={yFor(d.sev)}
                        r={3}
                        fill={sevC(d.sev)}
                        stroke={colors.surface}
                        strokeWidth={1}
                      />
                    ))}
                  </Svg>
                </View>
              </View>
            )}

            {/* History */}
            <Text
              style={{
                fontSize: SIZE.xs,
                color: colors.mutedHi,
                fontWeight: '700',
                fontFamily: fonts.bold,
                letterSpacing: 1.2,
                textTransform: 'uppercase',
                marginBottom: SPACE.sm,
              }}
            >
              History
            </Text>
            <View style={{ gap: SPACE.xs }}>
              {myEntries.slice(0, 20).map((e) => (
                <View
                  key={e.id}
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingVertical: SPACE.sm,
                    paddingHorizontal: SPACE.md,
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: RADIUS.md,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: SIZE.sm, color: colors.text, fontWeight: '600', fontFamily: fonts.semibold, letterSpacing: -0.115 }}>
                      {parseLocalDate(e.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · {e.time}
                    </Text>
                    {!!e.notes && (
                      <Text
                        style={{ fontSize: SIZE.xs, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular, fontStyle: 'italic', lineHeight: 14.7 }}
                      >
                        &quot;{e.notes}&quot;
                      </Text>
                    )}
                  </View>
                  <Text style={{ fontSize: SIZE.md, color: sevC(e.severity), fontWeight: '800', fontFamily: fonts.mono }}>
                    {e.severity}
                    <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '500', fontFamily: fonts.medium }}>/10</Text>
                  </Text>
                </View>
              ))}
            </View>

            {/* Related compounds */}
            {sym.related.length > 0 && (
              <>
                <Text
                  style={{
                    fontSize: SIZE.xs,
                    color: colors.mutedHi,
                    fontWeight: '700',
                    fontFamily: fonts.bold,
                    letterSpacing: 1.2,
                    textTransform: 'uppercase',
                    marginTop: SPACE.lg,
                    marginBottom: SPACE.sm,
                  }}
                >
                  Commonly linked to
                </Text>
                <View style={{ flexDirection: 'row', gap: SPACE.xs, flexWrap: 'wrap' }}>
                  {sym.related.map((r) => (
                    <View
                      key={r}
                      style={{
                        backgroundColor: colors.emDim,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        paddingVertical: SPACE.xs,
                        paddingHorizontal: SPACE.sm,
                        borderRadius: RADIUS.sm,
                      }}
                    >
                      {/* own geometry: the compound tag pill */}
                      <Text style={{ fontSize: 10.5, color: colors.em, fontWeight: '700', fontFamily: fonts.bold }}>
                        {r}
                      </Text>
                    </View>
                  ))}
                </View>
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// ── Clear-all confirm sheet ──────────────────────────────────────────────────
function ClearConfirmSheet({
  count,
  onClose,
  onConfirm,
}: {
  count: number;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: RADIUS.sheet,
            borderTopRightRadius: RADIUS.sheet,
            borderWidth: 1,
            borderColor: colors.border,
            paddingTop: SPACE.xl,
            paddingHorizontal: 20, // own geometry: screen gutter 20
            paddingBottom: SPACE.xl,
          }}
        >
          <View
            style={{
              width: 40,
              height: 4,
              borderRadius: 2,
              backgroundColor: colors.border,
              alignSelf: 'center',
              marginBottom: SPACE.lg,
            }}
          />
          <Text style={{ fontSize: SIZE.lg, fontWeight: '800', color: colors.ink, fontFamily: fonts.extrabold, letterSpacing: -0.475 }}>
            Clear all symptom entries?
          </Text>
          <Text style={{ fontSize: SIZE.sm, color: colors.mutedHi, fontFamily: fonts.regular, marginTop: SPACE.sm, lineHeight: 18.75 }}>
            This deletes every logged entry — {count} total. Custom symptoms you created stay.
            Nothing else is touched.
          </Text>
          <View style={{ flexDirection: 'row', gap: SPACE.sm, marginTop: SPACE.lg }}>
            <Pressable
              onPress={onClose}
              style={{
                flex: 1,
                backgroundColor: colors.card,
                ...CARD_DEPTH,
                borderWidth: 1,
                borderColor: colors.border,
                paddingVertical: SPACE.md,
                minHeight: 44,
                justifyContent: 'center',
                borderRadius: RADIUS.md,
                alignItems: 'center',
              }}
            >
              <Text style={{ fontSize: SIZE.md, fontWeight: '700', fontFamily: fonts.bold, color: colors.text, letterSpacing: -0.13 }}>
                Cancel
              </Text>
            </Pressable>
            <Pressable
              onPress={onConfirm}
              style={{ flex: 1, backgroundColor: colors.red, paddingVertical: SPACE.lg, minHeight: 52, justifyContent: 'center', borderRadius: RADIUS.md, alignItems: 'center' }}
            >
              <Text style={{ fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.extrabold, color: '#0e0e11', letterSpacing: -0.13 }}>
                Clear all
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ── Screen ───────────────────────────────────────────────────────────────────
export default function SymptomsScreen() {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills, by contrast (E14)
  const router = useRouter();
  const { clearSymptomEntries, customSymptoms } = useAppData();
  const { symptomEntries, setSymptomEntries, addSymptomEntry } = useBodyLogs();
  const { doses } = useDoses();
  const entries = symptomEntries;
  // The latest list, for Undo: it restores into whatever was logged since, not a stale copy.
  const entriesRef = useRef(entries);
  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);
  // One entry, or all of them, with a 5 s Undo like every other log (audit C8 #9).
  const deleteEntry = (id: SymptomEntry['id']) => {
    const gone = entriesRef.current.find((x) => x.id === id);
    if (!gone) return;
    haptic('light');
    // Functional (C8 verifier): two quick deletes each filter the latest list, so the second
    // never writes back a stale copy holding the first.
    setSymptomEntries((prev) => prev.filter((x) => x.id !== id));
    undoable({
      label: 'Entry deleted',
      restore: () => {
        setSymptomEntries((prev) => (prev.some((x) => x.id === gone.id) ? prev : [...prev, gone]));
      },
    });
  };
  const clearAll = () => {
    const all = entriesRef.current;
    clearSymptomEntries();
    undoable({
      label: `${all.length} entr${all.length === 1 ? 'y' : 'ies'} cleared`,
      restore: () => {
        setSymptomEntries((prev) => {
          const ids = new Set(prev.map((x) => x.id));
          return [...prev, ...all.filter((x) => !ids.has(x.id))];
        });
      },
    });
  };

  const [showLog, setShowLog] = useState(false);
  const [prefillSym, setPrefillSym] = useState<Symptom | null>(null);
  const [openDetail, setOpenDetail] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [tab, setTab] = useState<'symptoms' | 'interactions'>('symptoms');

  const allSymptoms = useMemo(() => [...SYMPTOMS, ...customSymptoms], [customSymptoms]);

  // Memoised (audit C8 #26): the windows, tally, patterns and averages re-ran on every render
  // (each tab tap, each sheet open). Days are LOCAL calendar days (C8 #50): new Date('YYYY-MM-DD')
  // is UTC midnight, which shifted every window by the UTC offset.
  const todayKey = localDateStr();
  const { last7, last14, prev7, recent, topSyms, patterns, thisAvg, trendDir } = useMemo(() => {
    const age = (date: string) => daysBetween(date, todayKey);
    const last7 = entries.filter((e) => age(e.date) < 7);
    const last14 = entries.filter((e) => age(e.date) < 14);
    const prev7 = entries.filter((e) => age(e.date) >= 7 && age(e.date) < 14);
    const recent = [...last14].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));

    // Top 3 most-logged symptoms in the last 14 days.
    const tally: Record<string, number> = {};
    last14.forEach((e) => {
      tally[e.symptomId] = (tally[e.symptomId] || 0) + 1;
    });
    const topSyms = Object.entries(tally)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([id]) => allSymptoms.find((s) => s.id === id))
      .filter((s): s is Symptom => !!s);

    // Pattern detection — strongest compound correlation 1–3 days after dosing.
    const patterns = topSyms
      .map((sym) => {
        const symEntries = last14.filter((e) => e.symptomId === sym.id);
        if (symEntries.length < 3) return null;
        const scores: Record<string, number> = {};
        (doses || []).forEach((dose) => {
          if (!dose.date) return;
          symEntries.forEach((se) => {
            const dayDiff = daysBetween(dose.date, se.date);
            if (dayDiff >= 1 && dayDiff <= 3) {
              scores[dose.peptide] = (scores[dose.peptide] || 0) + se.severity;
            }
          });
        });
        const best = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
        if (!best || best[1] < 9) return null;
        return { symptom: sym, compound: best[0] };
      })
      .filter((p): p is { symptom: Symptom; compound: string } => !!p);

    const thisAvg = avg(last7);
    const lastAvg = avg(prev7);
    const trendDir = prev7.length === 0 ? 0 : Math.sign(thisAvg - lastAvg);
    return { last7, last14, prev7, recent, topSyms, patterns, thisAvg, trendDir };
  }, [entries, doses, allSymptoms, todayKey]);

  const symSparkline = (symId: string) => {
    const out: number[] = [];
    for (let d = 13; d >= 0; d--) {
      const dateStr = shiftDays(-d);
      const onDay = last14.filter((e) => e.symptomId === symId && e.date === dateStr);
      out.push(onDay.length === 0 ? 0 : Math.max(...onDay.map((e) => e.severity)));
    }
    return out;
  };

  const quickPicks = QUICK_LOG_IDS.map((id) => SYMPTOMS.find((s) => s.id === id)).filter(
    (s): s is Symptom => !!s,
  );

  const openLogger = (sym: Symptom | null) => {
    setPrefillSym(sym);
    setShowLog(true);
  };
  const closeLogger = () => {
    setShowLog(false);
    setPrefillSym(null);
  };

  const kicker = {
    ...TYPE.kicker,
    color: colors.mutedHi,
    fontWeight: '700' as const,
    fontFamily: fonts.bold,
    letterSpacing: 1.2,
    textTransform: 'uppercase' as const,
  };

  return (
    // colors.bg paints Midnight / Light; on Dark Premium the Obsidian backdrop sits over it, outside the ScrollView.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.lg, paddingBottom: 138 /* own geometry: scroll-end clearance */, gap: SPACE.md }}
        showsVerticalScrollIndicator={false}
      >
        {/* Screen header */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.md }}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={{
              width: 36,
              height: 36,
              borderRadius: RADIUS.md,
              backgroundColor: colors.sub,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="chevL" size={16} color={colors.muted} strokeWidth={2} />
          </Pressable>
          <View>
            <Text
              style={{
                fontSize: SIZE.xs,
                color: colors.mutedHi,
                fontWeight: '600',
                fontFamily: fonts.semibold,
                letterSpacing: 1.1,
                textTransform: 'uppercase',
              }}
            >
              History
            </Text>
            <Text
              style={{
                fontSize: SIZE.xxl,
                fontWeight: '800',
                color: colors.ink,
                fontFamily: fonts.extrabold,
                lineHeight: 30.8,
                marginTop: SPACE.xs,
                letterSpacing: -0.84,
              }}
            >
              Safety
            </Text>
          </View>
        </View>

        <HistorySwitch active="safety" />

        {/* Symptoms / Interactions tab strip */}
        <View
          style={{
            flexDirection: 'row',
            gap: SPACE.xs,
            backgroundColor: colors.card,
            ...CARD_DEPTH,
            padding: SPACE.xs,
            borderRadius: RADIUS.md,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          {(['symptoms', 'interactions'] as const).map((t) => {
            const active = tab === t;
            return (
              <Pressable
                key={t}
                onPress={() => {
                  haptic('tick');
                  setTab(t);
                }}
                style={{
                  flex: 1,
                  backgroundColor: active ? colors.em : 'transparent',
                  borderRadius: RADIUS.sm,
                  paddingVertical: SPACE.md,
                  minHeight: 44,
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
              >
                <Text
                  style={{
                    fontSize: SIZE.xs,
                    fontWeight: '700',
                    fontFamily: fonts.bold,
                    color: active ? '#000' : colors.mutedHi,
                  }}
                >
                  {t === 'symptoms' ? 'Symptoms' : 'Interactions'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {tab === 'symptoms' && (
          <View style={{ gap: SPACE.md }}>
            {/* Action bar */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: SPACE.md }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={kicker}>My symptoms</Text>
            <Text style={{ fontSize: SIZE.sm, color: colors.text, fontFamily: fonts.medium, marginTop: 2, fontWeight: '500' }}>
              {entries.length === 0 ? "Track how you're feeling" : `${last7.length} logged this week`}
            </Text>
          </View>
          <Pressable
            onPress={() => openLogger(null)}
            style={{
              backgroundColor: colors.em,
              borderRadius: RADIUS.md,
              paddingVertical: SPACE.md,
              paddingHorizontal: SPACE.lg,
              minHeight: 44,
              flexDirection: 'row',
              alignItems: 'center',
              gap: SPACE.sm,
            }}
          >
            <Icon name="plus" size={15} color={onAccent} strokeWidth={2.5} />
            <Text style={{ fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.extrabold, color: onAccent, letterSpacing: -0.115 }}>
              Log symptom
            </Text>
          </Pressable>
        </View>

        {entries.length === 0 ? (
          <>
            {/* Empty state */}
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
                paddingBottom: SPACE.xl,
                alignItems: 'center',
              }}
            >
              <View style={{ marginBottom: SPACE.md }}>
                <Mascot pose="thinking" size={84} />
              </View>
              <Text
                style={{ fontSize: SIZE.sm, color: colors.text, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.13, textAlign: 'center' }}
              >
                Tracking how things feel helps spot patterns.
              </Text>
              <Text
                style={{ fontSize: SIZE.xs, color: colors.mutedHi, marginTop: SPACE.xs, fontFamily: fonts.regular, lineHeight: 17.25, textAlign: 'center' }}
              >
                Tap one below to log it in two taps, or hit{' '}
                <Text style={{ color: colors.em, fontWeight: '700', fontFamily: fonts.bold }}>Log symptom</Text> for the full
                picker.
              </Text>
            </View>
            {/* Quick log grid */}
            <View>
              <Text style={[kicker, { marginBottom: SPACE.sm }]}>Quick log</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm }}>
                {quickPicks.map((s) => {
                  const sm = SYMPTOM_SYSTEMS.find((x) => x.id === s.system) || { c: colors.muted, l: '' };
                  return (
                    <Pressable
                      key={s.id}
                      onPress={() => openLogger(s)}
                      style={{
                        width: '48.5%',
                        backgroundColor: colors.card,
                        ...CARD_DEPTH,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: RADIUS.md,
                        paddingVertical: SPACE.md,
                        paddingHorizontal: SPACE.md,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: SPACE.sm,
                      }}
                    >
                      <View
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: RADIUS.sm,
                          backgroundColor: `${sm.c}22`,
                          borderWidth: 1,
                          borderColor: `${sm.c}55`,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Icon name={symIcon(s) as IconName} size={14} color={sm.c} strokeWidth={1.9} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          numberOfLines={1}
                          style={{ fontSize: SIZE.sm, color: colors.ink, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.06 }}
                        >
                          {s.name}
                        </Text>
                        <Text
                          style={{
                            fontSize: 9.5, // own geometry: two-up tile label
                            color: colors.mutedHi,
                            fontFamily: fonts.semibold,
                            marginTop: 1,
                            fontWeight: '600',
                            letterSpacing: 0.57,
                            textTransform: 'uppercase',
                          }}
                        >
                          {sm.l || s.system}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </>
        ) : (
          <>
            {/* Pattern callout */}
            {patterns.length > 0 && (
              <Animated.View
                entering={FadeIn.duration(MOTION.duration.base)}
                style={{
                  backgroundColor: colors.emDim,
                  borderWidth: 1,
                  borderColor: colors.emLine,
                  borderRadius: RADIUS.lg,
                  paddingVertical: SPACE.md,
                  paddingHorizontal: SPACE.lg,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginBottom: SPACE.md }}>
                  <View
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: RADIUS.sm,
                      backgroundColor: colors.emDim,
                      borderWidth: 1,
                      borderColor: colors.emLine,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon name="spark" size={12} color={colors.em} strokeWidth={2.2} />
                  </View>
                  <Text
                    style={{
                      fontSize: SIZE.xs,
                      color: colors.em,
                      fontWeight: '700',
                      fontFamily: fonts.bold,
                      letterSpacing: 1.1,
                      textTransform: 'uppercase',
                    }}
                  >
                    Possible link
                  </Text>
                </View>
                <View style={{ gap: SPACE.sm }}>
                  {patterns.map((p) => (
                    <Pressable
                      key={p.symptom.id}
                      onPress={() => setOpenDetail(p.symptom.id)}
                      style={{
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: RADIUS.md,
                        paddingVertical: SPACE.sm,
                        paddingHorizontal: SPACE.md,
                      }}
                    >
                      <Text style={{ fontSize: SIZE.xs, color: colors.text, fontFamily: fonts.regular, lineHeight: 16.675 }}>
                        Your <Text style={{ color: colors.ink, fontWeight: '700', fontFamily: fonts.bold }}>{p.symptom.name}</Text>{' '}
                        tends to spike <Text style={{ color: colors.em, fontWeight: '700', fontFamily: fonts.bold }}>1–3 days</Text> after{' '}
                        <Text style={{ color: colors.ink, fontWeight: '700', fontFamily: fonts.bold }}>{p.compound}</Text>.
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={{ ...TYPE.caption, color: colors.muted, marginTop: SPACE.sm }}>
                  Correlation only — not proof of cause. Tap a pattern to see its full trend.
                </Text>
              </Animated.View>
            )}

            {/* Week summary */}
            <View
              style={{
                backgroundColor: colors.cardHi,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: RADIUS.lg,
                paddingVertical: SPACE.md,
                paddingHorizontal: SPACE.lg,
              }}
            >
              <Text style={kicker}>This week</Text>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', marginTop: SPACE.xs }}>
                <Text style={{ fontSize: SIZE.lg, fontWeight: '800', color: colors.ink, fontFamily: fonts.extrabold, letterSpacing: -0.36 }}>
                  {last7.length}{' '}
                  <Text style={{ fontSize: SIZE.sm, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.semibold }}>entries</Text>
                </Text>
                {last7.length > 0 && (
                  <Text style={{ marginLeft: SPACE.sm, fontSize: SIZE.md, color: sevC(thisAvg), fontFamily: fonts.regular }}>
                    avg {thisAvg.toFixed(1)}/10
                  </Text>
                )}
              </View>
              {prev7.length > 0 && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, marginTop: SPACE.xs }}>
                  <Icon
                    name="trend"
                    size={11}
                    color={trendDir > 0 ? '#ef4444' : trendDir < 0 ? '#10b981' : colors.mutedHi}
                  />
                  <Text
                    style={{
                      fontSize: SIZE.xs,
                      fontFamily: fonts.semibold,
                      fontWeight: '600',
                      color: trendDir > 0 ? '#ef4444' : trendDir < 0 ? '#10b981' : colors.mutedHi,
                    }}
                  >
                    {trendDir > 0 ? 'Slightly worse' : trendDir < 0 ? 'Slightly better' : 'About the same'} vs last
                    week
                  </Text>
                </View>
              )}
            </View>

            {/* Top symptoms */}
            {topSyms.length > 0 && (
              <View>
                <Text style={[kicker, { marginBottom: SPACE.sm }]}>Most tracked · 14 days</Text>
                <View style={{ gap: SPACE.sm }}>
                  {topSyms.map((sym) => {
                    const sm = SYMPTOM_SYSTEMS.find((s) => s.id === sym.system) || { c: colors.muted };
                    const symEntries = last14.filter((e) => e.symptomId === sym.id);
                    const symAvg = avg(symEntries);
                    return (
                      <Pressable
                        key={sym.id}
                        onPress={() => setOpenDetail(sym.id)}
                        style={{
                          backgroundColor: colors.card,
                          ...CARD_DEPTH,
                          borderWidth: 1,
                          borderColor: colors.border,
                          borderRadius: RADIUS.md,
                          paddingVertical: SPACE.md,
                          paddingHorizontal: SPACE.md,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: SPACE.md,
                        }}
                      >
                        <View
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: RADIUS.md,
                            backgroundColor: `${sm.c}22`,
                            borderWidth: 1,
                            borderColor: `${sm.c}55`,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Icon name={symIcon(sym) as IconName} size={16} color={sm.c} strokeWidth={1.9} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text
                            style={{ fontSize: SIZE.sm, color: colors.ink, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.13 }}
                          >
                            {sym.name}
                          </Text>
                          <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, marginTop: 1, fontWeight: '500' }}>
                            {symEntries.length} entries · avg{' '}
                            <Text style={{ color: sevC(symAvg) }}>{symAvg.toFixed(1)}</Text>/10
                          </Text>
                        </View>
                        <Sparkline values={symSparkline(sym.id)} color={sm.c} />
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Recent */}
            <View>
              <View
                style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: SPACE.sm }}
              >
                <Text style={kicker}>Recent</Text>
                <Pressable onPress={() => setConfirmClear(true)} hitSlop={6}>
                  <Text
                    style={{
                      color: colors.mutedHi,
                      fontSize: SIZE.xs,
                      fontWeight: '600',
                      fontFamily: fonts.semibold,
                      textDecorationLine: 'underline',
                    }}
                  >
                    Clear all
                  </Text>
                </Pressable>
              </View>
              <View style={{ gap: SPACE.sm }}>
                {recent.length === 0 ? (
                  <View
                    style={{
                      backgroundColor: colors.card,
                      ...CARD_DEPTH,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderStyle: 'dashed',
                      borderRadius: RADIUS.md,
                      paddingVertical: SPACE.lg,
                      paddingHorizontal: SPACE.lg,
                      alignItems: 'center',
                    }}
                  >
                    <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.regular, textAlign: 'center' }}>
                      Nothing in the last 14 days — older entries still show in detail view.
                    </Text>
                  </View>
                ) : (
                  recent.slice(0, 20).map((e) => {
                    const sym = allSymptoms.find((s) => s.id === e.symptomId);
                    if (!sym) return null;
                    const sm = SYMPTOM_SYSTEMS.find((s) => s.id === sym.system) || { c: colors.muted };
                    const c = sevC(e.severity);
                    return (
                      <Animated.View
                        key={e.id}
                        entering={FadeInDown.duration(MOTION.duration.base)}
                        exiting={FadeOut.duration(MOTION.duration.fast)}
                        layout={listLayout()}
                      >
                      <Pressable
                        onPress={() => setOpenDetail(sym.id)}
                        style={{
                          backgroundColor: colors.card,
                          ...CARD_DEPTH,
                          borderWidth: 1,
                          borderColor: colors.border,
                          borderRadius: RADIUS.md,
                          paddingVertical: SPACE.md,
                          paddingHorizontal: SPACE.md,
                          overflow: 'hidden',
                        }}
                      >
                        <View
                          style={{
                            position: 'absolute',
                            left: 0,
                            top: 10,
                            bottom: 10,
                            width: 3,
                            backgroundColor: sm.c,
                            borderTopRightRadius: 2,
                            borderBottomRightRadius: 2,
                            opacity: 0.85,
                          }}
                        />
                        <View
                          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingLeft: SPACE.sm, gap: SPACE.sm }}
                        >
                          <View style={{ flex: 1 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                              <Icon name={symIcon(sym) as IconName} size={13} color={sm.c} strokeWidth={2} />
                              <Text
                                style={{ fontSize: SIZE.sm, color: colors.ink, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.13 }}
                              >
                                {sym.name}
                              </Text>
                            </View>
                            <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, marginTop: 2, fontWeight: '500' }}>
                              {parseLocalDate(e.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · {e.time}
                            </Text>
                            {!!e.notes && (
                              <Text
                                style={{ fontSize: SIZE.xs, color: colors.text, marginTop: SPACE.xs, fontFamily: fonts.regular, fontStyle: 'italic', lineHeight: 15.4 }}
                              >
                                &quot;{e.notes}&quot;
                              </Text>
                            )}
                          </View>
                          <View style={{ alignItems: 'center' }}>
                            <Text style={{ fontSize: SIZE.lg, color: c, fontWeight: '800', fontFamily: fonts.mono }}>
                              {e.severity}
                            </Text>
                            <Text
                              style={{
                                fontSize: 8, // own geometry: under the score in a list row
                                color: c,
                                fontWeight: '700',
                                fontFamily: fonts.bold,
                                letterSpacing: 0.48,
                                textTransform: 'uppercase',
                                marginTop: 2,
                              }}
                            >
                              / 10
                            </Text>
                          </View>
                          <Pressable
                            onPress={() => deleteEntry(e.id)}
                            hitSlop={12}
                            accessibilityLabel={`Delete ${sym.name} entry`}
                            style={{ padding: SPACE.xs, alignSelf: 'center' }}
                          >
                            <Icon name="x" size={12} color={colors.muted} />
                          </Pressable>
                        </View>
                      </Pressable>
                      </Animated.View>
                    );
                  })
                )}
              </View>
            </View>
          </>
        )}
          </View>
        )}

        {tab === 'interactions' && <InteractionsView />}
      </ScrollView>

      {showLog && (
        <LogSymptomSheet
          prefill={prefillSym}
          onClose={closeLogger}
          onSave={(entry) => {
            addSymptomEntry(entry);
            closeLogger();
          }}
        />
      )}
      {openDetail && <SymptomDetailSheet symptomId={openDetail} onClose={() => setOpenDetail(null)} />}
      {confirmClear && (
        <ClearConfirmSheet
          count={entries.length}
          onClose={() => setConfirmClear(false)}
          onConfirm={() => {
            clearAll();
            setConfirmClear(false);
            haptic('medium');
          }}
        />
      )}
    </SafeAreaView>
    </View>
  );
}
