// Water v2 — the main water screen (canvas "Water"). Reached from the Food page's
// water card while the Nutrition v2 preview is on (lib/previews.ts).
// Settings live one tap away (water-settings.tsx); a custom amount is a sheet
// over this screen, not a page.
import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { Toggle } from '../../components/Toggle';
import { Card, Header, Kicker, RoundButton, Row, Segment, Vessel } from '../../components/water/parts';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { shiftDays } from '../../lib/dates';
import { requestNotificationPermission } from '../../lib/notifications';
import { TimePickerField } from '../../components/TimePickerField';
import {
  DEFAULT_BED,
  DEFAULT_WAKE,
  MAX_BUTTONS,
  clockLabel,
  WATER,
  WATER_DIM,
  WATER_LINE,
  dayFraction,
  fmt,
  fromUnit,
  toUnit,
  useWater,
  type WaterPlan,
} from '../../lib/water';

const timeLabel = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const everyLabel = (min: number) => (min % 60 === 0 ? `${min / 60} h` : `${min} min`);

export default function WaterScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const w = useWater();
  const { plan, setPlan, totalOz, goalOz, behindOz, entries } = w;
  const [custom, setCustom] = useState(false);

  const pct = goalOz > 0 ? Math.min(1, totalOz / goalOz) : 0;
  const pace = dayFraction(new Date(), plan);
  const wake = clockLabel(plan.wake, DEFAULT_WAKE);
  const bed = clockLabel(plan.bed, DEFAULT_BED);
  const done = totalOz >= goalOz;
  const status = done ? 'Goal hit' : behindOz >= 8 ? `${fmt(behindOz, plan.units)} behind` : 'On pace';
  const smallest = [...plan.buttons].sort((a, b) => a.oz - b.oz).find((b) => b.oz >= behindOz);

  const logDrink = (oz: number) => {
    haptic('medium');
    w.log(oz);
  };

  const toggleNudge = async () => {
    if (!plan.nudge && !(await requestNotificationPermission())) return;
    setPlan((p) => ({ ...p, nudge: !p.nudge }));
  };

  // Last seven days, oldest first; today from the live total.
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = shiftDays(i - 6);
    const oz = d === w.today ? totalOz : w.history[d];
    const day = new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'narrow' });
    return { d, day, hit: oz !== undefined && oz >= goalOz, logged: oz !== undefined && oz > 0, isToday: d === w.today };
  });
  const hits = week.filter((x) => x.hit).length;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <Header
        title="Water"
        sub={`Today · ${fmt(totalOz, plan.units)} of ${fmt(goalOz, plan.units)}`}
        onBack={() => router.back()}
        right={<RoundButton icon="edit" label="Water settings" onPress={() => router.push('/more/water-settings')} />}
      />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 6, paddingBottom: 138, gap: 12 }}>
        {/* Today */}
        <Card style={{ borderColor: WATER_LINE, boxShadow: '0px 0px 28px rgba(34,211,238,0.12), inset 0px 1px 0px rgba(34,211,238,0.10)' }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
            <View>
              <Kicker text="Today" />
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 4 }}>
                <Text style={{ fontSize: 40, lineHeight: 44, fontFamily: fonts.bold, fontWeight: '700', color: WATER, letterSpacing: -1.6 }}>
                  {toUnit(totalOz, plan.units).toLocaleString()}
                </Text>
                <Text style={{ fontSize: 14, fontFamily: fonts.bold, color: colors.mutedHi }}>/ {fmt(goalOz, plan.units)}</Text>
              </View>
            </View>
            <View style={{ paddingVertical: 7, paddingHorizontal: 11, borderRadius: 10, backgroundColor: colors.sub, borderWidth: 1, borderColor: colors.borderHi }}>
              <Text style={{ fontSize: 12, fontFamily: fonts.bold, fontWeight: '700', color: done ? WATER : colors.text }}>{status}</Text>
            </View>
          </View>
          {/* Bar with the pace marker: where you'd be drinking evenly from 8am to 10pm */}
          <View style={{ height: 22, justifyContent: 'center' }}>
            <View style={{ height: 14, borderRadius: 7, backgroundColor: colors.surface, overflow: 'hidden' }}>
              <View style={{ width: `${pct * 100}%`, height: '100%', borderRadius: 7, backgroundColor: WATER }} />
            </View>
            {!done && pace > 0 && pace < 1 && (
              <View style={{ position: 'absolute', left: `${pace * 100}%`, top: 0, bottom: 0, width: 3, marginLeft: -1.5, borderRadius: 2, backgroundColor: colors.white }} />
            )}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: 11.5, fontFamily: fonts.regular, color: colors.mutedHi }}>
              {done
                ? 'Done for today.'
                : behindOz >= 8
                  ? smallest
                    ? `One ${smallest.label.toLowerCase()} puts you back on pace.`
                    : 'A couple of drinks puts you back on pace.'
                  : `The white line is where you'd be if you sipped evenly from ${wake} to ${bed}. Stay at or past it.`}
            </Text>
            <Text style={{ fontSize: 11, fontFamily: fonts.mono, color: colors.muted }}>
              {wake}–{bed}
            </Text>
          </View>
        </Card>

        {/* Log a drink */}
        <Kicker text="Log a drink" />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {plan.buttons.map((b) => (
            <Pressable
              key={b.id}
              onPress={() => logDrink(b.oz)}
              accessibilityRole="button"
              accessibilityLabel={`Log ${b.label}, ${fmt(b.oz, plan.units)}`}
              style={{
                flex: 1,
                minHeight: 84,
                borderRadius: 14,
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: '#23232b',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <Vessel kind={b.kind} />
              <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>{b.label}</Text>
              <Text style={{ fontSize: 11, fontFamily: fonts.mono, color: WATER }}>{fmt(b.oz, plan.units)}</Text>
            </Pressable>
          ))}
          <Pressable
            onPress={() => setCustom(true)}
            accessibilityRole="button"
            accessibilityLabel="Log a custom amount"
            style={{ flex: 1, minHeight: 84, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderHi, alignItems: 'center', justifyContent: 'center', gap: 4 }}
          >
            <Icon name="plus" size={18} color={colors.mutedHi} strokeWidth={2.2} />
            <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, fontWeight: '700', color: colors.mutedHi }}>Custom</Text>
          </Pressable>
        </View>

        {/* Today's drinks — tap × to undo one */}
        {entries.length > 0 && (
          <Card style={{ gap: 6, paddingVertical: 10 }}>
            {[...entries].reverse().slice(0, 6).map((e) => (
              <View key={e.t} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 36 }}>
                <Text style={{ fontSize: 12.5, fontFamily: fonts.mono, color: colors.mutedHi }}>{timeLabel(e.t)}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Text style={{ fontSize: 13, fontFamily: fonts.mono, color: colors.white }}>{fmt(e.oz, plan.units)}</Text>
                  <Pressable
                    onPress={() => {
                      haptic('light');
                      w.remove(e.t);
                    }}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${fmt(e.oz, plan.units)} at ${timeLabel(e.t)}`}
                  >
                    <Icon name="x" size={14} color={colors.muted} strokeWidth={2.2} />
                  </Pressable>
                </View>
              </View>
            ))}
          </Card>
        )}

        {/* Goal */}
        <Card>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Kicker text={`Your goal · ${fmt(goalOz, plan.units)}`} />
            <Text style={{ fontSize: 11, fontFamily: fonts.regular, color: colors.muted }}>
              {plan.goalMode === 'manual' ? 'set by you' : 'recalculates daily'}
            </Text>
          </View>
          {plan.goalMode === 'auto' ? (
            <View style={{ gap: 6 }}>
              <GoalLine label={w.auto.fromWeight ? 'Bodyweight × ½ oz' : 'Starting goal (add your weight in Profile)'} oz={w.auto.base} units={plan.units} />
              {w.auto.training > 0 && <GoalLine label="Lift logged today" oz={w.auto.training} units={plan.units} plus />}
            </View>
          ) : (
            <Text style={{ fontSize: 12.5, fontFamily: fonts.regular, color: colors.mutedHi }}>Change it in water settings.</Text>
          )}
        </Card>

        {/* Nudges */}
        <Row
          title="Nudge me when I'm behind"
          sub={plan.nudge ? `At most every ${everyLabel(plan.nudgeEveryMin)}, until ${bed}` : 'Off'}
        >
          <Toggle on={plan.nudge} onToggle={toggleNudge} />
        </Row>

        {/* This week */}
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Kicker text="This week" />
            <Text style={{ fontSize: 11.5, fontFamily: fonts.mono, color: colors.mutedHi }}>
              {hits} of 7 days hit
            </Text>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {week.map((x) => (
              <View key={x.d} style={{ alignItems: 'center', gap: 6 }}>
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    backgroundColor: x.hit ? WATER : x.logged ? WATER_DIM : colors.surface,
                    borderWidth: x.isToday ? 1.5 : 0,
                    borderColor: colors.white,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {x.hit && <Icon name="check" size={14} color="#070709" strokeWidth={3} />}
                </View>
                <Text style={{ fontSize: 11, fontFamily: fonts.bold, color: x.isToday ? colors.white : colors.muted }}>{x.day}</Text>
              </View>
            ))}
          </View>
        </Card>
      </ScrollView>

      {custom && (
        <CustomSheet
          plan={plan}
          onClose={() => setCustom(false)}
          onLog={(oz, saveAsButton, at) => {
            haptic('medium');
            w.log(oz, at);
            if (saveAsButton)
              setPlan((p: WaterPlan) =>
                p.buttons.length >= MAX_BUTTONS
                  ? p
                  : { ...p, buttons: [...p.buttons, { id: `c${Date.now()}`, label: 'Custom', kind: 'custom', oz }] },
              );
            setCustom(false);
          }}
        />
      )}
    </SafeAreaView>
  );
}

function GoalLine({ label, oz, units, plus }: { label: string; oz: number; units: WaterPlan['units']; plus?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Text style={{ fontSize: 12.5, fontFamily: fonts.regular, color: colors.text }}>{label}</Text>
      <Text style={{ fontSize: 12.5, fontFamily: fonts.mono, color: colors.white }}>
        {plus ? '+' : ''}
        {fmt(oz, units)}
      </Text>
    </View>
  );
}

// ── Custom amount (canvas "Custom amount") ───────────────────────────────────
function CustomSheet({
  plan,
  onClose,
  onLog,
}: {
  plan: WaterPlan;
  onClose: () => void;
  onLog: (oz: number, saveAsButton: boolean, at?: number) => void;
}) {
  const { colors } = useTheme();
  const [units, setUnits] = useState<WaterPlan['units']>(plan.units);
  const [text, setText] = useState(String(toUnit(16, plan.units)));
  const [save, setSave] = useState(false);
  // "When": now, or an earlier time today.
  const [earlier, setEarlier] = useState(false);
  const [when, setWhen] = useState(() => {
    const d = new Date(Date.now() - 60 * 60_000);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });
  const at = (() => {
    if (!earlier) return undefined;
    const [h, m] = when.split(':').map((x) => parseInt(x, 10));
    const d = new Date();
    d.setHours(h || 0, m || 0, 0, 0);
    return Math.min(d.getTime(), Date.now());
  })();
  const value = parseFloat(text.replace(',', '.'));
  const oz = Number.isFinite(value) && value > 0 ? Math.round(fromUnit(value, units) * 10) / 10 : 0;
  const presets = [4, 8, 16, 20, 32];
  const canSave = plan.buttons.length < MAX_BUTTONS;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" />
          <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: colors.border, paddingTop: 14, paddingHorizontal: 20, paddingBottom: 34, gap: 14 }}>
            <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center' }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: 19, fontFamily: fonts.bold, fontWeight: '700', color: colors.white, letterSpacing: -0.5 }}>Custom amount</Text>
              <Segment
                options={[
                  { id: 'oz', label: 'oz' },
                  { id: 'ml', label: 'ml' },
                ]}
                value={units}
                onChange={(u) => {
                  setUnits(u);
                  setText(String(toUnit(oz || 16, u)));
                }}
              />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 8 }}>
              <TextInput
                value={text}
                onChangeText={setText}
                keyboardType="decimal-pad"
                autoFocus
                selectTextOnFocus
                accessibilityLabel={`Amount in ${units}`}
                style={{ fontSize: 48, fontFamily: fonts.bold, color: WATER, minWidth: 90, textAlign: 'center', padding: 0 }}
              />
              <Text style={{ fontSize: 18, fontFamily: fonts.bold, color: colors.mutedHi }}>{units}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {presets.map((p) => (
                <Pressable
                  key={p}
                  onPress={() => {
                    haptic('light');
                    setText(String(toUnit(p, units)));
                  }}
                  style={{ flex: 1, height: 38, borderRadius: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: '#23232b', alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text style={{ fontSize: 12, fontFamily: fonts.mono, color: colors.white }}>{fmt(p, units)}</Text>
                </Pressable>
              ))}
            </View>
            <Row title="When">
              <Segment
                options={[
                  { id: 'now', label: 'Now' },
                  { id: 'earlier', label: 'Earlier' },
                ]}
                value={earlier ? 'earlier' : 'now'}
                onChange={(v) => setEarlier(v === 'earlier')}
              />
            </Row>
            {earlier && <TimePickerField value={when} onChange={setWhen} />}
            {canSave && (
              <Row title="Save as a button" sub={`Adds a ${fmt(oz || 0, plan.units)} button next to your others`}>
                <Toggle on={save} onToggle={() => setSave((s) => !s)} />
              </Row>
            )}
            <Pressable
              onPress={() => oz > 0 && onLog(oz, save && canSave, at)}
              accessibilityRole="button"
              style={{ height: 52, borderRadius: 13, backgroundColor: oz > 0 ? WATER : colors.card, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={{ fontSize: 15, fontFamily: fonts.bold, fontWeight: '700', color: oz > 0 ? '#070709' : colors.muted }}>
                {oz > 0 ? `Log ${fmt(oz, units)}` : 'Enter an amount'}
              </Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
