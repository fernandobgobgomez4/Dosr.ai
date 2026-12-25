// Demographics modal — set age, gender, height, weight, activity level,
// body-comp goal. On save it persists both the demographics block and the
// computed nutrition goals. Ported from the web build's DemographicsModal
// (App.jsx:15070).
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Pressable } from './Pressable';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS } from 'react-native-reanimated';
import { useTheme } from '../lib/ThemeContext';
import { haptic } from '../lib/haptics';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../lib/theme';
import { useSelectPop } from './SelectPop';
import {
  ACTIVITY_FACTORS,
  GOAL_FACTORS,
  NO_CUT_LINE,
  isUnderweight,
  type ActivityId,
  type Demographics,
  type Gender,
  type GoalId,
} from '../lib/demographics';
import { Icon } from './Icon';
import { commitField, decimalInput, digitsOnly, readField } from '../lib/numericField';

import { AppTextInput, FocusBox, fieldLabel } from './Input';
// ── Age slider — 0–100, draggable on Pan ─────────────────────────────────────
function AgeSlider({
  value,
  onChange,
  accentColor,
  trackColor,
}: {
  value: number;
  onChange: (v: number) => void;
  accentColor: string;
  trackColor: string;
}) {
  const { colors } = useTheme();
  const [w, setW] = useState(0);
  const trackW = Math.max(0, w - 22);

  const setFromX = (x: number) => {
    if (trackW <= 0) return;
    const t = Math.max(0, Math.min(1, (x - 11) / trackW));
    onChange(Math.round(t * 100));
  };

  const pan = Gesture.Pan()
    .onBegin((e) => runOnJS(setFromX)(e.x))
    .onUpdate((e) => runOnJS(setFromX)(e.x));

  const pct = value / 100;
  return (
    <GestureDetector gesture={pan}>
      <View
        style={{ height: 28, justifyContent: 'center' }}
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
      >
        <View
          style={{
            marginHorizontal: 11, // own geometry: the thumb radius (trackW = w - 22, x - 11)
            height: 6,
            borderRadius: 3,
            backgroundColor: trackColor,
          }}
        >
          <View
            style={{
              height: 6,
              borderRadius: 3,
              width: pct * trackW,
              backgroundColor: accentColor,
            }}
          />
        </View>
        <View
          style={{
            position: 'absolute',
            left: pct * trackW,
            width: 22,
            height: 22,
            borderRadius: 11,
            backgroundColor: accentColor,
            borderWidth: 3,
            borderColor: colors.bg,
          }}
        />
      </View>
    </GestureDetector>
  );
}

// ── Gender chip — ♂/♀ symbol + label; pops on select ─────────────────────────
function GenderChip({
  symbol,
  label,
  selected,
  onPress,
  colors,
}: {
  symbol: string;
  label: string;
  selected: boolean;
  onPress: () => void;
  colors: ReturnType<typeof useTheme>['colors'];
}) {
  const popStyle = useSelectPop(selected);
  return (
    <Pressable
      onPress={onPress}
      style={{
        flex: 1,
        backgroundColor: selected ? colors.em : colors.card,
        borderWidth: 1,
        borderColor: selected ? 'transparent' : colors.border,
        borderRadius: RADIUS.md,
        paddingVertical: SPACE.md,
        paddingHorizontal: 6, // own geometry: two-up chip, padding and gaps kept
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: SPACE.sm,
      }}
    >
      <Animated.View
        style={[
          { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.sm },
          popStyle,
        ]}
      >
        <Text style={{ fontSize: SIZE.md, color: selected ? '#000' : colors.text, fontFamily: fonts.regular }}>{symbol}</Text>
        <Text
          style={{
            fontSize: 12, // own geometry: label in a two-up chip
            fontFamily: fonts.extrabold,
            color: selected ? '#000' : colors.text,
            letterSpacing: -0.12,
          }}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

// ── Unit pill — single label (ft/cm, lb/kg); pops on select ───────────────────
function UnitPill({
  label,
  selected,
  onPress,
  colors,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  colors: ReturnType<typeof useTheme>['colors'];
}) {
  const popStyle = useSelectPop(selected);
  return (
    <Pressable
      onPress={onPress}
      hitSlop={{ top: 12, bottom: 12, left: 6, right: 6 }}
      style={{
        backgroundColor: selected ? colors.em : 'transparent',
        // own geometry: the unit pill keeps its size
        borderRadius: 5,
        paddingVertical: 4,
        paddingHorizontal: SPACE.sm,
      }}
    >
      <Animated.View style={popStyle}>
        <Text
          style={{
            fontSize: 10, // own geometry: pill label
            fontWeight: '800',
            fontFamily: fonts.mono,
            letterSpacing: 0.4,
            textTransform: 'uppercase',
            color: selected ? '#000' : colors.mutedHi,
          }}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

// ── Activity chip — label + sub + multiplier; pops on select ──────────────────
function ActivityChip({
  label,
  sub,
  mult,
  selected,
  onPress,
  colors,
}: {
  label: string;
  sub: string;
  mult: number;
  selected: boolean;
  onPress: () => void;
  colors: ReturnType<typeof useTheme>['colors'];
}) {
  const popStyle = useSelectPop(selected);
  return (
    <Pressable
      onPress={onPress}
      style={{
        backgroundColor: selected ? colors.emDim : colors.card,
        borderWidth: 1,
        borderColor: selected ? colors.emLine : colors.border,
        borderRadius: RADIUS.md,
        paddingVertical: 10, // own geometry: five stacked rows, list height kept
        paddingHorizontal: SPACE.md,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}
    >
      <Animated.View
        style={[
          { flex: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
          popStyle,
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontSize: SIZE.sm,
              fontFamily: fonts.bold,
              color: selected ? colors.em : colors.ink,
              letterSpacing: -0.13,
            }}
          >
            {label}
          </Text>
          <Text
            style={{
              fontSize: SIZE.xs,
              color: colors.mutedHi,
              marginTop: 1,
              fontFamily: fonts.medium,
            }}
          >
            {sub}
          </Text>
        </View>
        <Text
          style={{
            fontSize: SIZE.xs,
            color: selected ? colors.em : colors.mutedHi,
            fontFamily: fonts.mono,
            fontWeight: '700',
            letterSpacing: 0.5,
          }}
        >
          ×{mult}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

// ── Goal chip — label + sub; pops on select ───────────────────────────────────
function GoalChip({
  label,
  sub,
  selected,
  onPress,
  colors,
}: {
  label: string;
  sub: string;
  selected: boolean;
  onPress: () => void;
  colors: ReturnType<typeof useTheme>['colors'];
}) {
  const popStyle = useSelectPop(selected);
  return (
    <Pressable
      onPress={onPress}
      style={{
        flex: 1,
        backgroundColor: selected ? colors.em : colors.card,
        borderWidth: 1,
        borderColor: selected ? 'transparent' : colors.border,
        borderRadius: RADIUS.md,
        paddingVertical: 10, // own geometry: three-up tile, padding and sizes kept
        paddingHorizontal: SPACE.sm,
        alignItems: 'center',
      }}
    >
      <Animated.View style={[{ alignItems: 'center' }, popStyle]}>
        <Text
          style={{
            fontSize: 12, // own geometry: three-up tile label
            fontFamily: fonts.extrabold,
            color: selected ? '#000' : colors.text,
            letterSpacing: -0.18,
          }}
        >
          {label}
        </Text>
        <Text
          style={{
            fontSize: 9, // own geometry: three-up tile caption
            fontFamily: fonts.semibold,
            color: selected ? '#000' : colors.mutedHi,
            marginTop: 2,
            opacity: selected ? 0.85 : 1,
            textAlign: 'center',
          }}
        >
          {sub}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

export function DemographicsSheet({
  initial,
  onClose,
  onSave,
}: {
  initial: Demographics | null;
  onClose: () => void;
  onSave: (demo: Demographics) => void;
}) {
  const { colors } = useTheme();
  const [age, setAge] = useState<number>(initial?.age ?? 28);
  const [gender, setGender] = useState<Gender>(initial?.gender ?? null);
  // Height/weight are held as the RAW STRING being typed, not as numbers. A
  // numeric state forces the box to re-render whatever the last parse
  // produced, so backspacing to empty (or typing "82.") wrote the default
  // straight back in — the field could never be cleared or given a decimal.
  // Parsing and clamping happen on blur, via readField/commitField.
  const [heightUnit, setHeightUnit] = useState<'ft' | 'cm'>('ft');
  const [heightFt, setHeightFt] = useState<string>(
    initial?.heightCm ? String(Math.floor(initial.heightCm / 2.54 / 12)) : '5',
  );
  const [heightIn, setHeightIn] = useState<string>(
    initial?.heightCm ? String(Math.round(initial.heightCm / 2.54) % 12) : '10',
  );
  const [heightCm, setHeightCm] = useState<string>(String(initial?.heightCm ?? 178));
  const [weightUnit, setWeightUnit] = useState<'lb' | 'kg'>('lb');
  const [weightLb, setWeightLb] = useState<string>(
    initial?.weightKg ? String(Math.round(initial.weightKg * 2.20462)) : '180',
  );
  const [weightKg, setWeightKg] = useState<string>(String(initial?.weightKg ? Math.round(initial.weightKg * 10) / 10 : 82));
  const [heightGuessed, setHeightGuessed] = useState(!!initial?.heightGuessed);
  const [weightGuessed, setWeightGuessed] = useState(!!initial?.weightGuessed);
  const [activity, setActivity] = useState<ActivityId>(initial?.activity || 'moderate');
  const [goalSel, setGoalSel] = useState<GoalId>(initial?.goal || 'maintain');

  const valid = age >= 18 && !!gender;

  // The height and weight in the boxes, as they'd be saved.
  const body = () => {
    const ftValue = readField(heightFt, 'ft');
    const inValue = readField(heightIn, 'in');
    const cm =
      heightUnit === 'ft'
        ? Math.round(((ftValue ?? 5) * 12 + (inValue ?? 0)) * 2.54)
        : (readField(heightCm, 'cm') ?? 178);
    const lbValue = readField(weightLb, 'lb');
    const kg =
      weightUnit === 'lb'
        // D5: 0.1 kg, so a whole-lb entry reads back the same (whole kg turned 180 lb into 181).
        ? Math.round(((lbValue ?? 180) / 2.20462) * 10) / 10
        : (readField(weightKg, 'kg') ?? 82);
    return { heightCm: cm, weightKg: kg };
  };
  // An average from onboarding stays one until they type in its box.
  const stats = {
    ...body(),
    ...(heightGuessed ? { heightGuessed: true as const } : {}),
    ...(weightGuessed ? { weightGuessed: true as const } : {}),
  };
  // Underweight: no Cut to pick, and one already saved reads as Maintain (D15).
  const low = isUnderweight(stats);
  const goal: GoalId = low && goalSel === 'cut' ? 'maintain' : goalSel;

  const save = () => {
    if (!valid) return;
    haptic('medium');
    const demo: Demographics = {
      age,
      gender,
      ...stats,
      activity,
      goal,
    };
    onSave(demo);
  };

  const LS = fieldLabel(colors);
  const numInput = {
    flex: 1,
    backgroundColor: 'transparent',
    color: colors.ink,
    fontSize: 20, // own geometry: two-up number fields (ft / in), the number never shrinks
    fontFamily: fonts.extrabold,
    fontWeight: '800' as const,
    letterSpacing: -0.4,
    padding: 0,
  };
  const numCard = {
    flex: 1,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: RADIUS.md,
    paddingVertical: SPACE.md,
    paddingHorizontal: SPACE.md,
    flexDirection: 'row' as const,
    alignItems: 'baseline' as const,
    gap: SPACE.sm,
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: RADIUS.sheet,
              borderTopRightRadius: RADIUS.sheet,
              borderWidth: 1,
              borderColor: colors.border,
              maxHeight: '94%',
            }}
          >
            <ScrollView
              // own geometry: 20 side gutter and 28 bottom are the sheet's frame (4 off the scale either way)
              contentContainerStyle={{ paddingTop: SPACE.xl, paddingHorizontal: 20 /* own geometry: screen gutter */, paddingBottom: 28 /* own geometry: scroll-end clearance */ }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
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
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  marginBottom: SPACE.lg,
                  gap: SPACE.md,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontSize: SIZE.xs,
                      color: colors.mutedHi,
                      fontFamily: fonts.semibold,
                      letterSpacing: 1.1,
                      textTransform: 'uppercase',
                    }}
                  >
                    Personalize
                  </Text>
                  <Text
                    style={{
                      fontSize: SIZE.xl,
                      color: colors.ink,
                      fontFamily: fonts.extrabold,
                      letterSpacing: -0.55,
                      marginTop: 2,
                    }}
                  >
                    About you
                  </Text>
                  <Text
                    style={{
                      fontSize: SIZE.xs,
                      color: colors.mutedHi,
                      marginTop: SPACE.xs,
                      fontFamily: fonts.regular,
                      lineHeight: 16,
                    }}
                  >
                    Used to compute your calorie and macro targets. Stored locally — never sent.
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
                    width: 40,
                    height: 40,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="x" size={14} color={colors.muted} />
                </Pressable>
              </View>

              {/* Age slider */}
              <View style={{ marginBottom: SPACE.lg }}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    marginBottom: SPACE.sm,
                  }}
                >
                  <Text style={LS}>Age</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
                    <Text
                      maxFontSizeMultiplier={TEXT_SCALE_CAP}
                      style={{
                        fontSize: SIZE.xxl,
                        color: age < 18 ? colors.red : colors.ink,
                        fontFamily: fonts.extrabold,
                        letterSpacing: -0.78,
                        lineHeight: 32,
                      }}
                    >
                      {age}
                    </Text>
                    <Text
                      style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}
                    >
                      yrs
                    </Text>
                  </View>
                </View>
                <AgeSlider
                  value={age}
                  onChange={setAge}
                  accentColor={age < 18 ? colors.red : colors.em}
                  trackColor={colors.sub}
                />
                {age < 18 && (
                  <View
                    style={{
                      marginTop: SPACE.sm,
                      paddingVertical: SPACE.sm,
                      paddingHorizontal: SPACE.sm,
                      backgroundColor: 'rgba(239,68,68,0.1)',
                      borderWidth: 1,
                      borderColor: 'rgba(239,68,68,0.3)',
                      borderRadius: RADIUS.sm,
                      flexDirection: 'row',
                      alignItems: 'flex-start',
                      gap: SPACE.sm,
                    }}
                  >
                    <Icon name="warn" size={12} color={colors.red} strokeWidth={2} />
                    <Text
                      style={{
                        flex: 1,
                        fontSize: SIZE.xs,
                        color: colors.red,
                        fontFamily: fonts.semibold,
                        lineHeight: 15,
                      }}
                    >
                      You must be 18 or older to use DOSR-AI.
                    </Text>
                  </View>
                )}
              </View>

              {/* Gender */}
              <View style={{ marginBottom: SPACE.lg }}>
                <Text style={LS}>Gender</Text>
                {/* own geometry: gap 7 between the two-up chips */}
                <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                  {(
                    [
                      { id: 'male' as const, l: 'Male', e: '♂' },
                      { id: 'female' as const, l: 'Female', e: '♀' },
                    ]
                  ).map((g) => (
                    <GenderChip
                      key={g.id}
                      symbol={g.e}
                      label={g.l}
                      selected={gender === g.id}
                      onPress={() => setGender(g.id)}
                      colors={colors}
                    />
                  ))}
                </View>
              </View>

              {/* Height */}
              <View style={{ marginBottom: SPACE.lg }}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: SPACE.sm,
                  }}
                >
                  <Text style={{ ...LS, marginBottom: 0 }}>Height</Text>
                  <View
                    style={{
                      // own geometry: the unit switch wraps two 5-radius pills with 3 of padding
                      flexDirection: 'row',
                      gap: SPACE.xs,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: 8,
                      padding: SPACE.xs,
                    }}
                  >
                    {(['ft', 'cm'] as const).map((u) => (
                      <UnitPill
                        key={u}
                        label={u}
                        selected={heightUnit === u}
                        onPress={() => setHeightUnit(u)}
                        colors={colors}
                      />
                    ))}
                  </View>
                </View>
                {heightUnit === 'ft' ? (
                  <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                    <FocusBox style={numCard}>
                      <AppTextInput
                        maxLength={8}
                        value={heightFt}
                        onChangeText={(v) => { setHeightGuessed(false); setHeightFt(digitsOnly(v)); }}
                        onBlur={commitField(heightFt, 'ft', setHeightFt)}
                        keyboardType="number-pad"
                        style={numInput}
                      />
                      <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}>
                        ft
                      </Text>
                    </FocusBox>
                    <FocusBox style={numCard}>
                      <AppTextInput
                        maxLength={8}
                        value={heightIn}
                        onChangeText={(v) => { setHeightGuessed(false); setHeightIn(digitsOnly(v)); }}
                        onBlur={commitField(heightIn, 'in', setHeightIn)}
                        keyboardType="number-pad"
                        style={numInput}
                      />
                      <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}>
                        in
                      </Text>
                    </FocusBox>
                  </View>
                ) : (
                  <FocusBox style={numCard}>
                    <AppTextInput
                      maxLength={8}
                      value={heightCm}
                      onChangeText={(v) => { setHeightGuessed(false); setHeightCm(decimalInput(v)); }}
                      onBlur={commitField(heightCm, 'cm', setHeightCm)}
                      keyboardType="decimal-pad"
                      style={numInput}
                    />
                    <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}>
                      cm
                    </Text>
                  </FocusBox>
                )}
              </View>

              {/* Weight */}
              <View style={{ marginBottom: SPACE.xl }}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: SPACE.sm,
                  }}
                >
                  <Text style={{ ...LS, marginBottom: 0 }}>Weight</Text>
                  <View
                    style={{
                      // own geometry: the unit switch wraps two 5-radius pills with 3 of padding
                      flexDirection: 'row',
                      gap: SPACE.xs,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: 8,
                      padding: SPACE.xs,
                    }}
                  >
                    {(['lb', 'kg'] as const).map((u) => (
                      <UnitPill
                        key={u}
                        label={u}
                        selected={weightUnit === u}
                        onPress={() => setWeightUnit(u)}
                        colors={colors}
                      />
                    ))}
                  </View>
                </View>
                <FocusBox style={numCard}>
                  <AppTextInput
                    maxLength={8}
                    value={weightUnit === 'lb' ? weightLb : weightKg}
                    onChangeText={(v) => {
                      setWeightGuessed(false);
                      if (weightUnit === 'lb') setWeightLb(digitsOnly(v));
                      else setWeightKg(decimalInput(v));
                    }}
                    onBlur={commitField(
                      weightUnit === 'lb' ? weightLb : weightKg,
                      weightUnit,
                      weightUnit === 'lb' ? setWeightLb : setWeightKg,
                    )}
                    keyboardType={weightUnit === 'lb' ? 'number-pad' : 'decimal-pad'}
                    style={numInput}
                  />
                  <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}>
                    {weightUnit}
                  </Text>
                </FocusBox>
              </View>

              {/* Activity */}
              <View style={{ marginBottom: SPACE.lg }}>
                <Text style={LS}>Activity level</Text>
                {/* own geometry: gap 6 between the stacked activity rows */}
                <View style={{ gap: SPACE.sm }}>
                  {(Object.entries(ACTIVITY_FACTORS) as [ActivityId, (typeof ACTIVITY_FACTORS)[ActivityId]][]).map(
                    ([id, a]) => (
                      <ActivityChip
                        key={id}
                        label={a.l}
                        sub={a.sub}
                        mult={a.v}
                        selected={activity === id}
                        onPress={() => setActivity(id)}
                        colors={colors}
                      />
                    ),
                  )}
                </View>
              </View>

              {/* Goal */}
              <View style={{ marginBottom: SPACE.xl }}>
                <Text style={LS}>Goal</Text>
                {/* own geometry: gap 7 between the three-up goal tiles */}
                <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                  {(Object.entries(GOAL_FACTORS) as [GoalId, (typeof GOAL_FACTORS)[GoalId]][]).filter(([id]) => !low || id !== 'cut').map(([id, g]) => (
                    <GoalChip
                      key={id}
                      label={g.l}
                      sub={g.sub.split(' (')[0]}
                      selected={goal === id}
                      onPress={() => setGoalSel(id)}
                      colors={colors}
                    />
                  ))}
                </View>
                {low && <Text style={{ fontSize: SIZE.sm, lineHeight: 18, fontFamily: fonts.regular, color: colors.mutedHi, marginTop: SPACE.sm }}>{NO_CUT_LINE}</Text>}
              </View>

              {/* Save */}
              <Pressable
                onPress={save}
                disabled={!valid}
                style={{
                  backgroundColor: valid ? colors.em : colors.sub,
                  paddingVertical: SPACE.lg,
                  minHeight: 52,
                  borderRadius: RADIUS.md,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text
                  style={{
                    fontSize: SIZE.md,
                    fontFamily: fonts.extrabold,
                    color: valid ? '#000' : colors.muted,
                    letterSpacing: -0.13,
                  }}
                >
                  {valid
                    ? 'Save & compute targets'
                    : age < 18
                      ? 'Must be 18+'
                      : 'Select gender to continue'}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
