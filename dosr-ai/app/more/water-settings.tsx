// Water v2 — settings (canvas "Water settings", trimmed 10-24): daily goal,
// units, your log buttons, your day (wake/bed: the pace line), and the
// behind-pace nudge with how often. Weekend schedules, coffee & tea and quiet
// hours were cut on purpose.
// Every change saves as it's made; Done just goes back.
import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { Toggle } from '../../components/Toggle';
import { Card, Header, Kicker, Row, Segment, Stepper, Vessel } from '../../components/water/parts';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { requestNotificationPermission } from '../../lib/notifications';
import { TimePickerField } from '../../components/TimePickerField';
import { DEFAULT_BED, DEFAULT_WAKE, MAX_BUTTONS, NUDGE_INTERVALS, WATER, fmt, useWater, type WaterButton } from '../../lib/water';

const everyLabel = (min: number) => (min % 60 === 0 ? `${min / 60} h` : `${min} min`);
const STEP_OZ = 2;

export default function WaterSettingsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { plan, setPlan, auto } = useWater();
  const [pickInterval, setPickInterval] = useState(false);
  const u = plan.units;

  const setButton = (id: string, fn: (b: WaterButton) => WaterButton) =>
    setPlan((p) => ({ ...p, buttons: p.buttons.map((b) => (b.id === id ? fn(b) : b)) }));
  const removeButton = (id: string) => setPlan((p) => ({ ...p, buttons: p.buttons.filter((b) => b.id !== id) }));
  const addButton = () =>
    setPlan((p) =>
      p.buttons.length >= MAX_BUTTONS ? p : { ...p, buttons: [...p.buttons, { id: `c${Date.now()}`, label: 'Custom', kind: 'custom', oz: 16 }] },
    );

  const toggleNudge = async () => {
    if (!plan.nudge && !(await requestNotificationPermission())) return;
    setPlan((p) => ({ ...p, nudge: !p.nudge }));
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <Header title="Water settings" sub="goal · units · buttons · your day · reminders" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 6, paddingBottom: 138, gap: 12 }}>
        {/* Daily goal */}
        <Kicker text="Daily goal" />
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: 28, fontFamily: fonts.mono, color: WATER, letterSpacing: -0.8 }}>
              {fmt(plan.goalMode === 'manual' ? plan.manualOz : auto.total, u)}
            </Text>
            <Segment
              options={[
                { id: 'auto', label: 'Set for me' },
                { id: 'manual', label: "I'll set it" },
              ]}
              value={plan.goalMode}
              onChange={(m) => setPlan((p) => ({ ...p, goalMode: m, manualOz: m === 'manual' && p.goalMode === 'auto' ? auto.total : p.manualOz }))}
            />
          </View>
          {plan.goalMode === 'auto' ? (
            <Text style={{ fontSize: 11.5, lineHeight: 16, fontFamily: fonts.regular, color: colors.mutedHi }}>
              {auto.fromWeight
                ? `Half an ounce per pound of bodyweight (${fmt(auto.base, u)}), plus ${fmt(24, u)} on days you log a lift. Recalculates when your weight or training changes.`
                : `${fmt(auto.base, u)} to start. Add your weight in Profile and it's sized to you.`}
            </Text>
          ) : (
            <Row title="Your goal">
              <Stepper
                value={fmt(plan.manualOz, u)}
                onMinus={() => setPlan((p) => ({ ...p, manualOz: Math.max(16, p.manualOz - 4) }))}
                onPlus={() => setPlan((p) => ({ ...p, manualOz: Math.min(256, p.manualOz + 4) }))}
              />
            </Row>
          )}
        </Card>

        {/* Units */}
        <Row title="Units" sub="Changes every water number in the app">
          <Segment
            options={[
              { id: 'oz', label: 'oz' },
              { id: 'ml', label: 'ml' },
            ]}
            value={u}
            onChange={(v) => setPlan((p) => ({ ...p, units: v }))}
          />
        </Row>

        {/* Buttons */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
          <Kicker text="Your log buttons" />
          <Text style={{ fontSize: 11, fontFamily: fonts.regular, color: colors.muted }}>up to {MAX_BUTTONS}</Text>
        </View>
        {plan.buttons.map((b) => (
          <View key={b.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Row title={b.label}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Vessel kind={b.kind} size={20} />
                  <Stepper
                    value={fmt(b.oz, u)}
                    onMinus={() => setButton(b.id, (x) => ({ ...x, oz: Math.max(2, x.oz - STEP_OZ) }))}
                    onPlus={() => setButton(b.id, (x) => ({ ...x, oz: Math.min(64, x.oz + STEP_OZ) }))}
                  />
                </View>
              </Row>
            </View>
            {plan.buttons.length > 1 && (
              <Pressable
                onPress={() => {
                  haptic('light');
                  removeButton(b.id);
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${b.label}`}
                style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}
              >
                <Icon name="x" size={15} color={colors.muted} strokeWidth={2.2} />
              </Pressable>
            )}
          </View>
        ))}
        {plan.buttons.length < MAX_BUTTONS && (
          <Pressable
            onPress={() => {
              haptic('light');
              addButton();
            }}
            accessibilityRole="button"
            style={{ height: 44, borderRadius: 11, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderHi, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ fontSize: 13, fontFamily: fonts.bold, fontWeight: '700', color: colors.mutedHi }}>+ Add a size</Text>
          </Pressable>
        )}

        {/* Your day — sets the pace line on the Water screen and when nudges stop */}
        <View style={{ marginTop: 4, gap: 4 }}>
          <Kicker text="Your day" />
          <Text style={{ fontSize: 11.5, lineHeight: 16, fontFamily: fonts.regular, color: colors.mutedHi }}>
            Your goal is spread evenly from when you wake to when you sleep. That&apos;s the white pace line, and nudges stop at bedtime.
          </Text>
        </View>
        <Row title="Wake up">
          <View style={{ width: 150 }}>
            <TimePickerField value={plan.wake ?? DEFAULT_WAKE} onChange={(v) => setPlan((p) => ({ ...p, wake: v }))} />
          </View>
        </Row>
        <Row title="Bed">
          <View style={{ width: 150 }}>
            <TimePickerField value={plan.bed ?? DEFAULT_BED} onChange={(v) => setPlan((p) => ({ ...p, bed: v }))} />
          </View>
        </Row>

        {/* Reminders */}
        <View style={{ marginTop: 4 }}>
          <Kicker text="Reminders" />
        </View>
        <Row title="Nudge me when I'm behind" sub="Only when you fall behind for the day">
          <Toggle on={plan.nudge} onToggle={toggleNudge} />
        </Row>
        <View style={{ opacity: plan.nudge ? 1 : 0.5 }} pointerEvents={plan.nudge ? 'auto' : 'none'}>
          <Row title="Notify every">
            <Pressable
              onPress={() => {
                haptic('light');
                setPickInterval((o) => !o);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Notify every ${everyLabel(plan.nudgeEveryMin)}`}
              accessibilityState={{ expanded: pickInterval }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 8, backgroundColor: colors.card, borderWidth: 1, borderColor: '#23232b' }}
            >
              <Text style={{ fontSize: 12.5, fontFamily: fonts.mono, color: colors.white }}>{everyLabel(plan.nudgeEveryMin)}</Text>
              <Icon name="chevD" size={12} color={colors.mutedHi} strokeWidth={2.6} />
            </Pressable>
          </Row>
          {pickInterval && (
            <View style={{ marginTop: 6, borderRadius: 11, backgroundColor: colors.card, borderWidth: 1, borderColor: '#23232b', overflow: 'hidden' }}>
              {NUDGE_INTERVALS.map((m, i) => {
                const on = m === plan.nudgeEveryMin;
                return (
                  <Pressable
                    key={m}
                    onPress={() => {
                      haptic('light');
                      setPlan((p) => ({ ...p, nudgeEveryMin: m }));
                      setPickInterval(false);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      minHeight: 46,
                      paddingHorizontal: 14,
                      borderTopWidth: i ? 1 : 0,
                      borderTopColor: colors.border,
                    }}
                  >
                    <Text style={{ fontSize: 13.5, fontFamily: on ? fonts.bold : fonts.regular, color: on ? colors.white : colors.text }}>
                      Every {everyLabel(m)}
                    </Text>
                    {on && <Icon name="check" size={14} color={WATER} strokeWidth={2.6} />}
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          style={{ marginTop: 8, height: 52, borderRadius: 13, backgroundColor: WATER, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontSize: 15, fontFamily: fonts.bold, fontWeight: '700', color: '#070709' }}>Done</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
