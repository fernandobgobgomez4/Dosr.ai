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
  TextInput,
  View,
} from 'react-native';
import { Pressable } from './Pressable';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS } from 'react-native-reanimated';
import { useTheme } from '../lib/ThemeContext';
import { haptic } from '../lib/haptics';
import { fonts } from '../lib/theme';
import { useSelectPop } from './SelectPop';
import {
  ACTIVITY_FACTORS,
  GOAL_FACTORS,
  computeNutritionGoalsFromDemographics,
  type ActivityId,
  type Demographics,
  type Gender,
  type GoalId,
  type NutritionGoals,
} from '../lib/demographics';
import { Icon } from './Icon';
import { commitField, decimalInput, digitsOnly, readField } from '../lib/numericField';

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
            marginHorizontal: 11,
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
        borderRadius: 11,
        paddingVertical: 12,
        paddingHorizontal: 6,
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
      }}
    >
      <Animated.View
        style={[
          { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
          popStyle,
        ]}
      >
        <Text style={{ fontSize: 15, color: selected ? '#000' : colors.text, fontFamily: fonts.regular }}>{symbol}</Text>
        <Text
          style={{
            fontSize: 12,
            fontWeight: '800',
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
        borderRadius: 5,
        paddingVertical: 4,
        paddingHorizontal: 9,
      }}
    >
      <Animated.View style={popStyle}>
        <Text
          style={{
            fontSize: 10,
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
        borderRadius: 10,
        paddingVertical: 10,
        paddingHorizontal: 12,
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
              fontSize: 13,
              fontWeight: '700',
              fontFamily: fonts.bold,
              color: selected ? colors.em : colors.white,
              letterSpacing: -0.13,
            }}
          >
            {label}
          </Text>
          <Text
            style={{
              fontSize: 10.5,
              color: colors.mutedHi,
              marginTop: 1,
              fontFamily: fonts.medium,
              fontWeight: '500',
            }}
          >
            {sub}
          </Text>
        </View>
        <Text
          style={{
            fontSize: 10,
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
        borderRadius: 11,
        paddingVertical: 10,
        paddingHorizontal: 6,
        alignItems: 'center',
      }}
    >
      <Animated.View style={[{ alignItems: 'center' }, popStyle]}>
        <Text
          style={{
            fontSize: 12,
            fontWeight: '800',
            fontFamily: fonts.extrabold,
            color: selected ? '#000' : colors.text,
            letterSpacing: -0.18,
          }}
        >
          {label}
        </Text>
        <Text
          style={{
            fontSize: 9,
            fontWeight: '600',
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
  onSave: (demo: Demographics, goals: NutritionGoals | null) => void;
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
    initial?.weightKg ? String(Math.round(initial.weightKg * 2.205)) : '180',
  );
  const [weightKg, setWeightKg] = useState<string>(String(initial?.weightKg ?? 82));
  const [activity, setActivity] = useState<ActivityId>(initial?.activity || 'moderate');
  const [goalSel, setGoalSel] = useState<GoalId>(initial?.goal || 'maintain');

  const valid = age >= 18 && !!gender;

  const save = () => {
    if (!valid) return;
    haptic('medium');
    const ftValue = readField(heightFt, 'ft');
    const inValue = readField(heightIn, 'in');
    const cm =
      heightUnit === 'ft'
        ? Math.round(((ftValue ?? 5) * 12 + (inValue ?? 0)) * 2.54)
        : (readField(heightCm, 'cm') ?? 178);
    const lbValue = readField(weightLb, 'lb');
    const kg =
      weightUnit === 'lb'
        ? Math.round((lbValue ?? 180) / 2.205)
        : (readField(weightKg, 'kg') ?? 82);
    const demo: Demographics = {
      age,
      gender,
      heightCm: cm,
      weightKg: kg,
      activity,
      goal: goalSel,
    };
    const goals = computeNutritionGoalsFromDemographics(demo);
    onSave(demo, goals);
  };

  const LS = {
    fontSize: 10,
    color: colors.mutedHi,
    fontWeight: '700' as const,
    fontFamily: fonts.bold,
    letterSpacing: 1,
    textTransform: 'uppercase' as const,
    marginBottom: 9,
  };
  const numInput = {
    flex: 1,
    backgroundColor: 'transparent',
    color: colors.white,
    fontSize: 20,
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
    borderRadius: 11,
    paddingVertical: 11,
    paddingHorizontal: 13,
    flexDirection: 'row' as const,
    alignItems: 'baseline' as const,
    gap: 6,
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: colors.border,
              maxHeight: '94%',
            }}
          >
            <ScrollView
              contentContainerStyle={{ paddingTop: 22, paddingHorizontal: 20, paddingBottom: 28 }}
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
                  marginBottom: 16,
                }}
              />
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  marginBottom: 14,
                  gap: 10,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontSize: 11,
                      color: colors.mutedHi,
                      fontWeight: '600',
                      fontFamily: fonts.semibold,
                      letterSpacing: 1.1,
                      textTransform: 'uppercase',
                    }}
                  >
                    Personalize
                  </Text>
                  <Text
                    style={{
                      fontSize: 22,
                      fontWeight: '800',
                      color: colors.white,
                      fontFamily: fonts.extrabold,
                      letterSpacing: -0.55,
                      marginTop: 2,
                    }}
                  >
                    About you
                  </Text>
                  <Text
                    style={{
                      fontSize: 11.5,
                      color: colors.mutedHi,
                      marginTop: 4,
                      fontFamily: fonts.regular,
                      lineHeight: 16.7,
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
                    borderRadius: 10,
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
              <View style={{ marginBottom: 18 }}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    marginBottom: 9,
                  }}
                >
                  <Text style={LS}>Age</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
                    <Text
                      style={{
                        fontSize: 26,
                        color: age < 18 ? '#fb7185' : colors.white,
                        fontWeight: '800',
                        fontFamily: fonts.extrabold,
                        letterSpacing: -0.78,
                        lineHeight: 26,
                      }}
                    >
                      {age}
                    </Text>
                    <Text
                      style={{ fontSize: 10.5, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}
                    >
                      yrs
                    </Text>
                  </View>
                </View>
                <AgeSlider
                  value={age}
                  onChange={setAge}
                  accentColor={age < 18 ? '#fb7185' : colors.em}
                  trackColor={colors.sub}
                />
                {age < 18 && (
                  <View
                    style={{
                      marginTop: 8,
                      paddingVertical: 7,
                      paddingHorizontal: 10,
                      backgroundColor: 'rgba(251,113,133,0.1)',
                      borderWidth: 1,
                      borderColor: 'rgba(251,113,133,0.3)',
                      borderRadius: 8,
                      flexDirection: 'row',
                      alignItems: 'flex-start',
                      gap: 7,
                    }}
                  >
                    <Icon name="warn" size={12} color="#fb7185" strokeWidth={2} />
                    <Text
                      style={{
                        flex: 1,
                        fontSize: 10.5,
                        color: '#fb7185',
                        fontFamily: fonts.semibold,
                        fontWeight: '600',
                        lineHeight: 14.7,
                      }}
                    >
                      You must be 18 or older to use DOSR-AI.
                    </Text>
                  </View>
                )}
              </View>

              {/* Gender */}
              <View style={{ marginBottom: 18 }}>
                <Text style={LS}>Gender</Text>
                <View style={{ flexDirection: 'row', gap: 7 }}>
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
              <View style={{ marginBottom: 18 }}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 9,
                  }}
                >
                  <Text style={{ ...LS, marginBottom: 0 }}>Height</Text>
                  <View
                    style={{
                      flexDirection: 'row',
                      gap: 3,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: 8,
                      padding: 3,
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
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={numCard}>
                      <TextInput
                        maxLength={8}
                        value={heightFt}
                        onChangeText={(v) => setHeightFt(digitsOnly(v))}
                        onBlur={commitField(heightFt, 'ft', setHeightFt)}
                        keyboardType="number-pad"
                        style={numInput}
                      />
                      <Text style={{ fontSize: 11, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}>
                        ft
                      </Text>
                    </View>
                    <View style={numCard}>
                      <TextInput
                        maxLength={8}
                        value={heightIn}
                        onChangeText={(v) => setHeightIn(digitsOnly(v))}
                        onBlur={commitField(heightIn, 'in', setHeightIn)}
                        keyboardType="number-pad"
                        style={numInput}
                      />
                      <Text style={{ fontSize: 11, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}>
                        in
                      </Text>
                    </View>
                  </View>
                ) : (
                  <View style={numCard}>
                    <TextInput
                      maxLength={8}
                      value={heightCm}
                      onChangeText={(v) => setHeightCm(decimalInput(v))}
                      onBlur={commitField(heightCm, 'cm', setHeightCm)}
                      keyboardType="decimal-pad"
                      style={numInput}
                    />
                    <Text style={{ fontSize: 11, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}>
                      cm
                    </Text>
                  </View>
                )}
              </View>

              {/* Weight */}
              <View style={{ marginBottom: 22 }}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 9,
                  }}
                >
                  <Text style={{ ...LS, marginBottom: 0 }}>Weight</Text>
                  <View
                    style={{
                      flexDirection: 'row',
                      gap: 3,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: 8,
                      padding: 3,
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
                <View style={numCard}>
                  <TextInput
                    maxLength={8}
                    value={weightUnit === 'lb' ? weightLb : weightKg}
                    onChangeText={(v) => {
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
                  <Text style={{ fontSize: 11, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}>
                    {weightUnit}
                  </Text>
                </View>
              </View>

              {/* Activity */}
              <View style={{ marginBottom: 18 }}>
                <Text style={LS}>Activity level</Text>
                <View style={{ gap: 6 }}>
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
              <View style={{ marginBottom: 22 }}>
                <Text style={LS}>Goal</Text>
                <View style={{ flexDirection: 'row', gap: 7 }}>
                  {(Object.entries(GOAL_FACTORS) as [GoalId, (typeof GOAL_FACTORS)[GoalId]][]).map(([id, g]) => (
                    <GoalChip
                      key={id}
                      label={g.l}
                      sub={g.sub.split(' (')[0]}
                      selected={goalSel === id}
                      onPress={() => setGoalSel(id)}
                      colors={colors}
                    />
                  ))}
                </View>
              </View>

              {/* Save */}
              <Pressable
                onPress={save}
                disabled={!valid}
                style={{
                  backgroundColor: valid ? colors.em : colors.sub,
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
