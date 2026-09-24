// Log a lift — the bottom sheet for logging or editing one lift session, plus
// the custom-exercise sheet it opens. Moved out of app/more/progress.tsx
// unchanged (2026-09-24) so the Log a lift rework can land in a file of its own.
import React, { useState } from 'react';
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
import { useTheme } from '../../lib/ThemeContext';
import { haptic } from '../../lib/haptics';
import { fonts } from '../../lib/theme';
import { Icon } from '../Icon';
import { DatePickerField } from '../DatePickerField';
import { Bounce } from '../Bounce';
import {
  LIFT_EXERCISES,
  LIFT_EQUIP_LABEL,
  sessionVolume,
  sessionBest1RM,
  type CustomExercise,
  type LiftSession,
  type LiftSet,
} from '../../lib/lifts';
import { localDateStr } from '../../lib/dates';

const kgToLb = (kg: number) => kg * 2.20462;
const lbToKg = (lb: number) => lb / 2.20462;
const todayStr = () => localDateStr();

// ── Custom exercise bottom sheet ─────────────────────────────────────────────
const MUSCLES = [
  'Chest', 'Shoulders', 'Triceps', 'Back', 'Biceps', 'Forearms', 'Quads',
  'Hamstrings', 'Glutes', 'Calves', 'Core', 'Cardio', 'Other',
];
const EQUIPS = [
  { id: 'barbell', l: 'Barbell' },
  { id: 'dumbbell', l: 'Dumbbell' },
  { id: 'machine', l: 'Machine' },
  { id: 'cable', l: 'Cable' },
  { id: 'bw', l: 'Bodyweight' },
];

function CustomExerciseSheet({
  onClose,
  onSave,
}: {
  onClose: () => void;
  onSave: (ex: CustomExercise) => void;
}) {
  const { colors } = useTheme();
  const [name, setName] = useState('');
  const [muscle, setMuscle] = useState('Chest');
  const [equip, setEquip] = useState('barbell');
  const valid = name.trim().length >= 2;

  const muscleToCat = (m: string) =>
    ['Chest', 'Shoulders', 'Triceps'].includes(m)
      ? 'push'
      : ['Back', 'Biceps', 'Forearms'].includes(m)
        ? 'pull'
        : ['Quads', 'Hamstrings', 'Glutes', 'Calves'].includes(m)
          ? 'legs'
          : 'core';

  const save = () => {
    if (!valid) return;
    haptic('medium');
    onSave({
      id: `cu_${Date.now()}`,
      l: name.trim(),
      cat: muscleToCat(muscle),
      muscle,
      equip,
    });
  };

  const labelStyle = {
    fontSize: 10,
    color: colors.mutedHi,
    fontWeight: '700' as const,
    fontFamily: fonts.bold,
    letterSpacing: 1,
    textTransform: 'uppercase' as const,
    marginBottom: 6,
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
              maxHeight: '85%',
            }}
          >
            <ScrollView
              contentContainerStyle={{ paddingTop: 22, paddingHorizontal: 20, paddingBottom: 28 }}
              keyboardShouldPersistTaps="handled"
            >
              <View
                style={{
                  width: 40,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: colors.border,
                  alignSelf: 'center',
                  marginBottom: 16,
                }}
              />
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  marginBottom: 18,
                }}
              >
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
                    Custom
                  </Text>
                  <Text
                    style={{
                      fontSize: 22,
                      fontWeight: '800',
                      color: colors.white,
                      fontFamily: fonts.bold,
                      letterSpacing: -0.55,
                      marginTop: 2,
                    }}
                  >
                    Add exercise
                  </Text>
                </View>
                <Pressable
                  onPress={onClose}
                  hitSlop={6}
                  style={{
                    backgroundColor: colors.sub,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 9,
                    width: 36,
                    height: 36,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="x" size={14} color={colors.muted} />
                </Pressable>
              </View>

              <View style={{ marginBottom: 14 }}>
                <Text style={labelStyle}>Exercise name</Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="e.g. Cable Pullover, Trap Bar Carry"
                  placeholderTextColor={colors.muted}
                  autoFocus
                  style={{
                    backgroundColor: colors.bg,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 10,
                    paddingVertical: 11,
                    paddingHorizontal: 13,
                    color: colors.white,
                    fontSize: 13.5,
                    fontFamily: fonts.regular,
                    fontWeight: '500',
                  }}
                />
              </View>

              <View style={{ marginBottom: 14 }}>
                <Text style={labelStyle}>Muscle group</Text>
                <View style={{ flexDirection: 'row', gap: 5, flexWrap: 'wrap' }}>
                  {MUSCLES.map((m) => {
                    const sel = muscle === m;
                    return (
                      <Pressable
                        key={m}
                        onPress={() => setMuscle(m)}
                        hitSlop={6}
                        style={{
                          backgroundColor: sel ? colors.emDim : colors.card,
                          borderWidth: 1,
                          borderColor: sel ? colors.emLine : colors.border,
                          borderRadius: 8,
                          paddingVertical: 9,
                          paddingHorizontal: 12,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 11.5,
                            fontWeight: '700',
                            fontFamily: fonts.bold,
                            color: sel ? colors.em : colors.text,
                          }}
                        >
                          {m}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={{ marginBottom: 18 }}>
                <Text style={labelStyle}>Equipment</Text>
                <View style={{ flexDirection: 'row', gap: 5 }}>
                  {EQUIPS.map((eq) => {
                    const sel = equip === eq.id;
                    return (
                      <Pressable
                        key={eq.id}
                        onPress={() => setEquip(eq.id)}
                        hitSlop={6}
                        style={{
                          flex: 1,
                          backgroundColor: sel ? colors.emDim : colors.card,
                          borderWidth: 1,
                          borderColor: sel ? colors.emLine : colors.border,
                          borderRadius: 8,
                          paddingVertical: 10,
                          paddingHorizontal: 2,
                          alignItems: 'center',
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 10.5,
                            fontWeight: '700',
                            fontFamily: fonts.bold,
                            color: sel ? colors.em : colors.text,
                          }}
                        >
                          {eq.l}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <Bounce
                onPress={save}
                disabled={!valid}
                haptic={null}
                style={{
                  backgroundColor: valid ? colors.em : colors.sub,
                  paddingVertical: 16,
                  minHeight: 52,
                  borderRadius: 11,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 7,
                }}
              >
                {valid && <Icon name="check" size={15} color="#000" strokeWidth={3} />}
                <Text
                  style={{
                    fontSize: 15,
                    fontWeight: '800',
                    fontFamily: fonts.bold,
                    color: valid ? '#000' : colors.muted,
                    letterSpacing: -0.13,
                  }}
                >
                  Save exercise
                </Text>
              </Bounce>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Log lift bottom sheet ────────────────────────────────────────────────────
const EQUIP_FILTERS = [
  { id: 'all', l: 'All' },
  { id: 'barbell', l: 'Barbell' },
  { id: 'dumbbell', l: 'Dumbbell' },
  { id: 'machine', l: 'Machine' },
  { id: 'cable', l: 'Cable' },
  { id: 'bw', l: 'Bodyweight' },
];

export function LogLiftSheet({
  unitSystem,
  customExercises,
  addCustomExercise,
  initial,
  onClose,
  onSave,
}: {
  unitSystem: string;
  customExercises: CustomExercise[];
  addCustomExercise: (ex: CustomExercise) => void;
  initial?: LiftSession;
  onClose: () => void;
  onSave: (session: Omit<LiftSession, 'id'>) => void;
}) {
  const { colors } = useTheme();
  const [exerciseId, setExerciseId] = useState(initial?.exerciseId ?? 'bench');
  const [date, setDate] = useState(initial?.date ?? todayStr());
  const [sets, setSets] = useState<{ weight: string; reps: string }[]>(
    initial
      ? initial.sets.map((set) => ({
          weight: set.weight
            ? String(Math.round((unitSystem === 'imperial' ? kgToLb(set.weight) : set.weight) * 10) / 10)
            : '',
          reps: String(set.reps),
        }))
      : [
          { weight: '', reps: '' },
          { weight: '', reps: '' },
          { weight: '', reps: '' },
        ],
  );
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [search, setSearch] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [equipFilter, setEquipFilter] = useState('all');
  const [showCustom, setShowCustom] = useState(false);

  const isImperial = unitSystem === 'imperial';
  const weightUnit = isImperial ? 'lb' : 'kg';

  const allExercises = [
    ...LIFT_EXERCISES,
    ...customExercises.map((e) => ({ ...e, custom: true })),
  ];
  const exercise = allExercises.find((e) => e.id === exerciseId);
  const filteredExercises = allExercises.filter((e) => {
    if (equipFilter !== 'all' && e.equip !== equipFilter) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      e.l.toLowerCase().includes(q) ||
      e.muscle.toLowerCase().includes(q) ||
      (LIFT_EQUIP_LABEL[e.equip] || '').toLowerCase().includes(q)
    );
  });

  const updateSet = (i: number, field: 'weight' | 'reps', value: string) =>
    setSets((prev) => prev.map((s, idx) => (idx === i ? { ...s, [field]: value } : s)));
  const addSet = () => {
    const last = sets[sets.length - 1];
    setSets((prev) => [...prev, { weight: last?.weight || '', reps: last?.reps || '' }]);
  };
  const removeSet = (i: number) => {
    if (sets.length <= 1) return;
    setSets((prev) => prev.filter((_, idx) => idx !== i));
  };

  const isBodyweight = exercise?.equip === 'bw';

  // Validation reads inputs in display units, converts to kg for storage.
  // Bodyweight exercises let users leave the weight field blank — that saves
  // as 0 added load (just bodyweight × reps). Non-bodyweight needs weight > 0.
  const validSets: LiftSet[] = sets
    .map((s) => ({
      rawWeight: s.weight,
      weightDisplay: parseFloat(s.weight),
      reps: parseInt(s.reps, 10),
    }))
    .filter((s) => {
      if (isNaN(s.reps) || s.reps <= 0) return false;
      if (isBodyweight) return s.rawWeight.trim() === '' || !isNaN(s.weightDisplay);
      return !isNaN(s.weightDisplay) && s.weightDisplay > 0;
    })
    .map((s) => {
      const blank = isBodyweight && s.rawWeight.trim() === '';
      const displayKg = blank
        ? 0
        : isImperial
          ? lbToKg(s.weightDisplay)
          : s.weightDisplay;
      return { weight: parseFloat(displayKg.toFixed(2)), reps: s.reps };
    });
  const canSave = validSets.length > 0;

  const toDisplay = (kg: number) => (isImperial ? kgToLb(kg) : kg);
  const previewBest = sessionBest1RM(validSets);
  const previewVol = sessionVolume(validSets);

  const save = () => {
    if (!canSave) return;
    haptic('success');
    onSave({ date, exerciseId, sets: validSets, notes });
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
              maxHeight: '92%',
            }}
          >
            <ScrollView
              contentContainerStyle={{ paddingTop: 22, paddingHorizontal: 20, paddingBottom: 28 }}
              keyboardShouldPersistTaps="handled"
            >
              <View
                style={{
                  width: 40,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: colors.border,
                  alignSelf: 'center',
                  marginBottom: 16,
                }}
              />
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  marginBottom: 14,
                }}
              >
                <View style={{ flex: 1 }}>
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
                    Log lift
                  </Text>
                  <Text
                    style={{
                      fontSize: 19,
                      fontWeight: '800',
                      color: colors.white,
                      fontFamily: fonts.bold,
                      letterSpacing: -0.475,
                      marginTop: 2,
                    }}
                  >
                    {exercise?.l || 'Pick an exercise'}
                  </Text>
                </View>
                <Pressable
                  onPress={onClose}
                  hitSlop={6}
                  style={{
                    backgroundColor: colors.sub,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 9,
                    width: 36,
                    height: 36,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="x" size={13} color={colors.muted} />
                </Pressable>
              </View>

              {pickerOpen ? (
                <>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 9 }}>
                    <Pressable
                      onPress={() => {
                        setPickerOpen(false);
                        setSearch('');
                      }}
                      hitSlop={6}
                      style={{
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: 8,
                        paddingVertical: 12,
                        paddingHorizontal: 16,
                        minHeight: 44,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <Icon name="chevL" size={11} color={colors.mutedHi} />
                      <Text style={{ fontSize: 14, fontWeight: '700', fontFamily: fonts.bold, color: colors.mutedHi }}>
                        Back
                      </Text>
                    </Pressable>
                    <TextInput
                      value={search}
                      onChangeText={setSearch}
                      placeholder="Search exercises, muscle, equipment…"
                      placeholderTextColor={colors.muted}
                      autoFocus
                      style={[IS, { flex: 1, paddingVertical: 9 }]}
                    />
                  </View>
                  <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap', marginBottom: 9 }}>
                    {EQUIP_FILTERS.map((f) => {
                      const sel = equipFilter === f.id;
                      return (
                        <Pressable
                          key={f.id}
                          onPress={() => setEquipFilter(f.id)}
                          hitSlop={6}
                          style={{
                            backgroundColor: sel ? colors.emDim : 'transparent',
                            borderWidth: 1,
                            borderColor: sel ? colors.emLine : colors.border,
                            borderRadius: 7,
                            paddingVertical: 9,
                            paddingHorizontal: 12,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12.5,
                              fontWeight: '700',
                              fontFamily: fonts.bold,
                              color: sel ? colors.em : colors.mutedHi,
                            }}
                          >
                            {f.l}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <View style={{ gap: 5 }}>
                    <Pressable
                      onPress={() => setShowCustom(true)}
                      style={{
                        backgroundColor: colors.emDim,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        borderStyle: 'dashed',
                        borderRadius: 9,
                        paddingVertical: 12,
                        paddingHorizontal: 16,
                        minHeight: 44,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                      }}
                    >
                      <Icon name="plus" size={13} color={colors.em} strokeWidth={2.5} />
                      <Text style={{ fontSize: 14, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>
                        Add custom exercise
                      </Text>
                    </Pressable>
                    {filteredExercises.map((e) => {
                      const isSel = e.id === exerciseId;
                      return (
                        <Pressable
                          key={e.id}
                          onPress={() => {
                            setExerciseId(e.id);
                            setPickerOpen(false);
                            setSearch('');
                          }}
                          style={{
                            backgroundColor: colors.card,
                            borderWidth: 1,
                            borderColor: isSel ? colors.emLine : colors.border,
                            borderRadius: 9,
                            paddingVertical: 9,
                            paddingHorizontal: 11,
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <View style={{ flex: 1 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Text
                                style={{
                                  fontSize: 12,
                                  color: colors.white,
                                  fontWeight: '700',
                                  fontFamily: fonts.bold,
                                  letterSpacing: -0.06,
                                }}
                              >
                                {e.l}
                              </Text>
                              {e.custom && (
                                <View
                                  style={{
                                    backgroundColor: 'rgba(167,139,250,0.15)',
                                    borderWidth: 1,
                                    borderColor: 'rgba(167,139,250,0.35)',
                                    paddingVertical: 1,
                                    paddingHorizontal: 5,
                                    borderRadius: 3,
                                  }}
                                >
                                  <Text
                                    style={{
                                      fontSize: 8,
                                      color: colors.violet,
                                      fontWeight: '700',
                                      fontFamily: fonts.bold,
                                      letterSpacing: 0.48,
                                    }}
                                  >
                                    CUSTOM
                                  </Text>
                                </View>
                              )}
                            </View>
                            <Text
                              style={{
                                fontSize: 10,
                                color: colors.mutedHi,
                                fontFamily: fonts.mono,
                                marginTop: 1,
                                fontWeight: '500',
                              }}
                            >
                              {e.muscle} · {LIFT_EQUIP_LABEL[e.equip] || e.equip}
                            </Text>
                          </View>
                          {isSel && <Icon name="check" size={13} color={colors.em} strokeWidth={2.5} />}
                        </Pressable>
                      );
                    })}
                    {filteredExercises.length === 0 && (
                      <Text
                        style={{
                          fontSize: 11,
                          color: colors.mutedHi,
                          textAlign: 'center',
                          paddingVertical: 24,
                          fontFamily: fonts.regular,
                        }}
                      >
                        No exercises match &quot;{search}&quot;
                      </Text>
                    )}
                  </View>
                </>
              ) : (
                <View style={{ gap: 11 }}>
                  <Pressable
                    onPress={() => setPickerOpen(true)}
                    style={{
                      backgroundColor: colors.cardHi,
                      borderWidth: 1,
                      borderColor: colors.emLine,
                      borderRadius: 14,
                      paddingVertical: 13,
                      paddingLeft: 16,
                      paddingRight: 12,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 11,
                      overflow: 'hidden',
                    }}
                  >
                    <View
                      style={{
                        position: 'absolute',
                        left: 0,
                        top: 12,
                        bottom: 12,
                        width: 3,
                        backgroundColor: colors.em,
                        borderTopRightRadius: 2,
                        borderBottomRightRadius: 2,
                      }}
                    />
                    <View
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 10,
                        backgroundColor: colors.emDim,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon name="trend" size={19} color={colors.em} strokeWidth={2} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        style={{
                          fontSize: 9.5,
                          fontWeight: '700',
                          fontFamily: fonts.bold,
                          color: colors.em,
                          letterSpacing: 1.05,
                          textTransform: 'uppercase',
                        }}
                      >
                        Exercise
                      </Text>
                      <Text
                        style={{
                          fontWeight: '800',
                          color: colors.white,
                          fontSize: 15.5,
                          fontFamily: fonts.bold,
                          letterSpacing: -0.23,
                          marginTop: 1,
                        }}
                      >
                        {exercise?.l || 'Pick exercise'}
                      </Text>
                      {exercise && (
                        <Text style={{ fontSize: 10.5, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500', marginTop: 1 }}>
                          {exercise.muscle} · {LIFT_EQUIP_LABEL[exercise.equip] || exercise.equip}
                        </Text>
                      )}
                    </View>
                    <View
                      style={{
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: 9,
                        paddingVertical: 7,
                        paddingHorizontal: 11,
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', fontFamily: fonts.bold, color: colors.text }}>
                        Change
                      </Text>
                    </View>
                  </Pressable>

                  <View>
                    <Text style={LS}>Date</Text>
                    <DatePickerField value={date} onChange={setDate} />
                  </View>

                  <View>
                    <View
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'baseline',
                        marginBottom: 6,
                      }}
                    >
                      <Text style={LS}>Sets</Text>
                      <Text style={{ fontSize: 10, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
                        weight × reps
                      </Text>
                    </View>
                    <View style={{ gap: 5 }}>
                      {sets.map((s, i) => (
                        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                          <View
                            style={{
                              width: 22,
                              height: 22,
                              borderRadius: 11,
                              backgroundColor: colors.emDim,
                              borderWidth: 1,
                              borderColor: colors.emLine,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Text style={{ fontSize: 10, color: colors.em, fontFamily: fonts.mono, fontWeight: '800' }}>
                              {i + 1}
                            </Text>
                          </View>
                          <TextInput
                            value={s.weight}
                            onChangeText={(v) => updateSet(i, 'weight', v)}
                            keyboardType="decimal-pad"
                            placeholder={isBodyweight ? 'bw +' : weightUnit}
                            placeholderTextColor={colors.muted}
                            style={[
                              IS,
                              { flex: 1, paddingVertical: 9, textAlign: 'center', fontFamily: fonts.mono, fontWeight: '700' },
                            ]}
                          />
                          <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 13, fontWeight: '600' }}>
                            ×
                          </Text>
                          <TextInput
                            value={s.reps}
                            onChangeText={(v) => updateSet(i, 'reps', v)}
                            keyboardType="number-pad"
                            placeholder="reps"
                            placeholderTextColor={colors.muted}
                            style={[
                              IS,
                              { flex: 1, paddingVertical: 9, textAlign: 'center', fontFamily: fonts.mono, fontWeight: '700' },
                            ]}
                          />
                          <Pressable
                            onPress={() => removeSet(i)}
                            hitSlop={8}
                            style={{
                              backgroundColor: colors.card,
                              borderWidth: 1,
                              borderColor: colors.border,
                              borderRadius: 7,
                              paddingVertical: 9,
                              paddingHorizontal: 9,
                            }}
                          >
                            <Icon name="x" size={11} color={colors.muted} />
                          </Pressable>
                        </View>
                      ))}
                    </View>
                    <Pressable
                      onPress={addSet}
                      style={{
                        marginTop: 7,
                        backgroundColor: colors.emDim,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        borderStyle: 'dashed',
                        borderRadius: 9,
                        paddingVertical: 12,
                        minHeight: 44,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 5,
                      }}
                    >
                      <Icon name="plus" size={11} color={colors.em} strokeWidth={2.4} />
                      <Text style={{ fontSize: 14, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>
                        Add set
                      </Text>
                    </Pressable>
                  </View>

                  {validSets.length > 0 && (
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {[
                        { l: '1RM est.', v: `${Math.round(toDisplay(previewBest))}${weightUnit}`, c: colors.em },
                        { l: 'Volume', v: `${Math.round(toDisplay(previewVol))}${weightUnit}`, c: colors.white },
                        { l: 'Sets', v: String(validSets.length), c: colors.white },
                      ].map((t) => (
                        <View
                          key={t.l}
                          style={{
                            flex: 1,
                            backgroundColor: colors.card,
                            borderWidth: 1,
                            borderColor: colors.border,
                            borderRadius: 9,
                            paddingVertical: 9,
                            paddingHorizontal: 10,
                            alignItems: 'center',
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 9,
                              color: colors.mutedHi,
                              fontWeight: '700',
                              fontFamily: fonts.bold,
                              letterSpacing: 0.72,
                              textTransform: 'uppercase',
                            }}
                          >
                            {t.l}
                          </Text>
                          <Text style={{ fontSize: 14, color: t.c, fontWeight: '800', fontFamily: fonts.mono, marginTop: 3 }}>
                            {t.v}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}

                  <View>
                    <Text style={LS}>Notes (optional)</Text>
                    <TextInput
                      value={notes}
                      onChangeText={setNotes}
                      placeholder="How did it feel? RPE, form notes…"
                      placeholderTextColor={colors.muted}
                      multiline
                      style={[IS, { minHeight: 56, textAlignVertical: 'top' }]}
                    />
                  </View>

                  <Bounce
                    onPress={save}
                    disabled={!canSave}
                    haptic={null}
                    style={{
                      backgroundColor: canSave ? colors.em : colors.card,
                      borderWidth: canSave ? 0 : 1,
                      borderColor: colors.border,
                      paddingVertical: 16,
                      minHeight: 52,
                      borderRadius: 11,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 15,
                        fontWeight: '800',
                        fontFamily: fonts.bold,
                        color: canSave ? '#000' : colors.mutedHi,
                        letterSpacing: -0.13,
                      }}
                    >
                      {canSave ? 'Save session' : 'Add at least one set'}
                    </Text>
                  </Bounce>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>

      {showCustom && (
        <CustomExerciseSheet
          onClose={() => setShowCustom(false)}
          onSave={(ex) => {
            addCustomExercise(ex);
            setExerciseId(ex.id);
            setShowCustom(false);
            setPickerOpen(false);
            setSearch('');
          }}
        />
      )}
    </Modal>
  );
}
