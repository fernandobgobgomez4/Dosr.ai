// Water settings, Alex's full version (canvas "Water settings"): daily goal,
// units, your log buttons, your day (wake / bed as a range or an exact time,
// weekends), coffee & tea, and the behind-pace reminders with how often and
// quiet hours. Rendered inside the Water screen's sheet and by the
// /more/water-settings route. Every change saves as it's made.
import React, { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { NOTIFICATIONS_OFF } from '../../lib/reminderSettings';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { Toggle } from '../Toggle';
import { TimePickerField } from '../TimePickerField';
import { Vessel } from './parts';
import { A, BOLD, Btn, Chip, MONO, Row, Seg, Stepper, useKit } from '../nutrition/kit';
import { haptic } from '../../lib/haptics';
import { RADIUS, SIZE, SPACE } from '../../lib/theme';
import { requestNotificationPermission } from '../../lib/notifications';
import {
  DEFAULT_BED,
  DEFAULT_QUIET_FROM,
  DEFAULT_QUIET_TO,
  DEFAULT_WAKE,
  MAX_BUTTONS,
  NUDGE_INTERVALS,
  everyLabel,
  fmt,
  foodWaterOz,
  rangeLabel,
  toUnit,
  useWater,
  type CoffeeCount,
  type WaterButton,
} from '../../lib/water';

const STEP_OZ = 2;
type Edit = 'wake' | 'bed' | 'wkWake' | 'wkBed' | 'quiet' | null;

export function WaterSettingsBody({ onDone }: { onDone: () => void }) {
  const k = useKit();
  const { plan, setPlan, auto, goalTraining, goalRest } = useWater();
  const [edit, setEdit] = useState<Edit>(null);
  // Notifications refused: say so with the way out, instead of a tap that does nothing (S9).
  // Drawn inline, because this body can sit inside a sheet where a second Modal won't show.
  const [nudgeDenied, setNudgeDenied] = useState(false);
  const u = plan.units;
  const manual = plan.goalMode === 'manual';

  const setButton = (id: string, fn: (b: WaterButton) => WaterButton) => setPlan((p) => ({ ...p, buttons: p.buttons.map((b) => (b.id === id ? fn(b) : b)) }));
  const moveButton = (id: string, dir: -1 | 1) =>
    setPlan((p) => {
      const i = p.buttons.findIndex((b) => b.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= p.buttons.length) return p;
      const next = [...p.buttons];
      [next[i], next[j]] = [next[j], next[i]];
      return { ...p, buttons: next };
    });
  const toggleNudge = async () => {
    if (!plan.nudge && !(await requestNotificationPermission())) {
      setNudgeDenied(true);
      return;
    }
    setNudgeDenied(false);
    setPlan((p) => ({ ...p, nudge: !p.nudge }));
  };

  const label = (text: string, right?: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{text}</Text>
      {right ? <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{right}</Text> : null}
    </View>
  );
  const timePill = (text: string, which: Edit) => (
    <Pressable
      onPress={() => setEdit(edit === which ? null : which)}
      accessibilityRole="button"
      style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, height: 36, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: k.card, borderWidth: 2, borderColor: edit === which ? k.accent : k.line }}
    >
      {/* own geometry: the time sits in a fixed 36 px pill */}
      <Text style={{ fontSize: 12.5, ...MONO, color: k.white }}>{text}</Text>
      <Icon name="chevD" size={11} color={A.muted} strokeWidth={3} />
    </Pressable>
  );
  const rangeEditor = (from: string, to: string | undefined, onFrom: (v: string) => void, onTo: (v: string) => void, hint: string) => (
    <View style={{ gap: SPACE.sm, padding: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: k.accent }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
        <View style={{ flex: 1 }}>
          <TimePickerField value={from} onChange={onFrom} />
        </View>
        <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>to</Text>
        <View style={{ flex: 1 }}>
          <TimePickerField value={to ?? from} onChange={onTo} />
        </View>
      </View>
      <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>{hint}</Text>
    </View>
  );

  const base = auto.base;
  const food = foodWaterOz(base);

  return (
    <View style={{ gap: SPACE.lg }}>
      {/* Daily goal */}
      <View style={{ gap: SPACE.sm }}>
        {label('Daily goal')}
        <View style={{ gap: SPACE.md, padding: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: SIZE.xxl, ...MONO, color: A.water, letterSpacing: -0.8 }}>
              {toUnit(goalTraining, u)}
              <Text style={{ fontSize: SIZE.sm, color: A.muted, ...BOLD }}> {u} · training days</Text>
            </Text>
            <Text style={{ fontSize: SIZE.md, ...MONO, color: k.white }}>
              {toUnit(goalRest, u)}
              <Text style={{ fontSize: SIZE.xs, color: A.muted, ...BOLD }}> rest</Text>
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            <Chip label="Set for me" on={!manual} height={38} onPress={() => setPlan((p) => ({ ...p, goalMode: 'auto' }))} />
            <Chip label="I'll set it" on={manual} height={38} onPress={() => setPlan((p) => ({ ...p, goalMode: 'manual', manualOz: p.manualOz || goalTraining, restOz: p.restOz ?? goalRest }))} />
          </View>
          {manual ? (
            <View style={{ gap: SPACE.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>Training days</Text>
                <Stepper value={fmt(plan.manualOz, u)} color={A.water} size={30} minWidth={64} onMinus={() => setPlan((p) => ({ ...p, manualOz: Math.max(16, p.manualOz - 4) }))} onPlus={() => setPlan((p) => ({ ...p, manualOz: Math.min(256, p.manualOz + 4) }))} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>Rest days</Text>
                <Stepper
                  value={fmt(plan.restOz ?? plan.manualOz, u)}
                  color={A.water}
                  size={30}
                  minWidth={64}
                  onMinus={() => setPlan((p) => ({ ...p, restOz: Math.max(16, (p.restOz ?? p.manualOz) - 4) }))}
                  onPlus={() => setPlan((p) => ({ ...p, restOz: Math.min(256, (p.restOz ?? p.manualOz) + 4) }))}
                />
              </View>
            </View>
          ) : (
            <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted, lineHeight: 16 }}>
              {auto.capped ? `Daily max ${fmt(base, u)}` : auto.weightLb ? `${auto.weightLb} lb × ½ oz = ${base}` : `No weight on file, so ${base} oz to start`}{auto.bonus ? ` · +${auto.bonus} on training days` : ''} · about {food} more comes from food (est.). Recalculates when your weight or schedule changes.
            </Text>
          )}
        </View>
      </View>

      {/* Units */}
      <Row title="Units" sub="changes every water number in the app">
        <Seg options={[{ id: 'oz', label: 'oz' }, { id: 'ml', label: 'ml' }]} value={u} onChange={(v) => setPlan((p) => ({ ...p, units: v }))} color="white" />
      </Row>

      {/* Log buttons */}
      <View style={{ gap: SPACE.sm }}>
        {label('Your log buttons', 'reorder · first = main')}
        {plan.buttons.map((b, i) => (
          <Row
            key={b.id}
            titleNode={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                <Vessel kind={b.kind} size={24} />
                <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>{b.label}</Text>
                {i === 0 && <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>main</Text>}
              </View>
            }
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
              {i > 0 && (
                <Pressable onPress={() => { haptic('light'); moveButton(b.id, -1); }} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Move ${b.label} up`}>
                  <View style={{ transform: [{ rotate: '90deg' }] }}>
                    <Icon name="chevL" size={14} color={A.muted} strokeWidth={2.6} />
                  </View>
                </Pressable>
              )}
              <Stepper
                value={fmt(b.oz, u)}
                color={A.water}
                size={30}
                minWidth={56}
                onMinus={() => setButton(b.id, (x) => ({ ...x, oz: Math.max(2, x.oz - STEP_OZ) }))}
                onPlus={() => setButton(b.id, (x) => ({ ...x, oz: Math.min(64, x.oz + STEP_OZ) }))}
              />
              {plan.buttons.length > 1 && (
                <Pressable onPress={() => setPlan((p) => ({ ...p, buttons: p.buttons.filter((x) => x.id !== b.id) }))} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Remove ${b.label}`}>
                  <Icon name="x" size={13} color={A.dim} strokeWidth={2.6} />
                </Pressable>
              )}
            </View>
          </Row>
        ))}
        {plan.buttons.length < MAX_BUTTONS && (
          <Pressable
            onPress={() => setPlan((p) => ({ ...p, buttons: [...p.buttons, { id: `c${Date.now()}`, label: 'Custom', kind: 'custom', oz: 16 }] }))}
            accessibilityRole="button"
            style={{ height: 44, borderRadius: RADIUS.lg, borderWidth: 2, borderStyle: 'dashed', borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>+ Add a size</Text>
          </Pressable>
        )}
      </View>

      {/* Your day: sets the pace line */}
      <View style={{ gap: SPACE.sm }}>
        {label('Your day · sets the pace line')}
        <Row title="Wake up" sub="a range is fine">
          {timePill(rangeLabel(plan.wake, plan.wakeTo, DEFAULT_WAKE), 'wake')}
        </Row>
        {edit === 'wake' &&
          rangeEditor(plan.wake ?? DEFAULT_WAKE, plan.wakeTo, (v) => setPlan((p) => ({ ...p, wake: v })), (v) => setPlan((p) => ({ ...p, wakeTo: v })), 'Same time twice = an exact time. The pace line starts from the middle.')}
        <Row title="Bed">{timePill(rangeLabel(plan.bed, plan.bedTo, DEFAULT_BED), 'bed')}</Row>
        {edit === 'bed' && rangeEditor(plan.bed ?? DEFAULT_BED, plan.bedTo, (v) => setPlan((p) => ({ ...p, bed: v })), (v) => setPlan((p) => ({ ...p, bedTo: v })), 'Same time twice = an exact time.')}
        <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
          <Chip label="Weekends: same" on={!plan.weekend} color="white" height={38} onPress={() => setPlan((p) => ({ ...p, weekend: undefined }))} />
          <Chip
            label="Set weekends"
            on={!!plan.weekend}
            color="white"
            height={38}
            onPress={() => setPlan((p) => ({ ...p, weekend: p.weekend ?? { wake: p.wake ?? DEFAULT_WAKE, wakeTo: p.wakeTo, bed: p.bed ?? DEFAULT_BED, bedTo: p.bedTo } }))}
          />
        </View>
        {plan.weekend && (
          <>
            <Row title="Weekend wake-up">{timePill(rangeLabel(plan.weekend.wake, plan.weekend.wakeTo, DEFAULT_WAKE), 'wkWake')}</Row>
            {edit === 'wkWake' &&
              rangeEditor(plan.weekend.wake, plan.weekend.wakeTo, (v) => setPlan((p) => ({ ...p, weekend: { ...p.weekend!, wake: v } })), (v) => setPlan((p) => ({ ...p, weekend: { ...p.weekend!, wakeTo: v } })), 'Saturday and Sunday.')}
            <Row title="Weekend bed">{timePill(rangeLabel(plan.weekend.bed, plan.weekend.bedTo, DEFAULT_BED), 'wkBed')}</Row>
            {edit === 'wkBed' &&
              rangeEditor(plan.weekend.bed, plan.weekend.bedTo, (v) => setPlan((p) => ({ ...p, weekend: { ...p.weekend!, bed: v } })), (v) => setPlan((p) => ({ ...p, weekend: { ...p.weekend!, bedTo: v } })), 'Friday and Saturday nights.')}
          </>
        )}
      </View>

      {/* Coffee & tea */}
      <Row title="Coffee & tea count as">
        <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
          {(['half', 'no', 'full'] as CoffeeCount[]).map((c) => (
            <Chip key={c} label={c === 'half' ? 'Half' : c === 'no' ? 'No' : 'Full'} on={(plan.coffee ?? 'half') === c} color="white" height={38} onPress={() => setPlan((p) => ({ ...p, coffee: c }))} />
          ))}
        </View>
      </Row>

      {/* Reminders */}
      <View style={{ gap: SPACE.sm }}>
        {label('Reminders')}
        <Row title="Nudge me when I'm behind" sub="only when under the pace line">
          <Toggle on={plan.nudge} onToggle={toggleNudge} label="Nudge me when I'm behind" />
        </Row>
        {nudgeDenied && (
          <View style={{ gap: SPACE.sm }}>
            <Text style={{ fontSize: SIZE.sm, lineHeight: 16, ...BOLD, color: k.text }}>{NOTIFICATIONS_OFF.body}</Text>
            <Btn label={NOTIFICATIONS_OFF.button} size="lg" onPress={() => void Linking.openSettings()} style={{ alignSelf: 'stretch' }} />
          </View>
        )}
        <Row title="Notify every">
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            {NUDGE_INTERVALS.map((min) => (
              <Chip key={min} label={everyLabel(min)} on={plan.nudgeEveryMin === min} color="white" height={38} onPress={() => setPlan((p) => ({ ...p, nudgeEveryMin: min }))} />
            ))}
          </View>
        </Row>
        <Row title="Quiet hours">{timePill(rangeLabel(plan.quietFrom ?? DEFAULT_QUIET_FROM, plan.quietTo ?? DEFAULT_QUIET_TO, DEFAULT_QUIET_FROM).replace(/ (am|pm)/g, (x) => x.trim()[0]), 'quiet')}</Row>
        {edit === 'quiet' &&
          rangeEditor(plan.quietFrom ?? DEFAULT_QUIET_FROM, plan.quietTo ?? DEFAULT_QUIET_TO, (v) => setPlan((p) => ({ ...p, quietFrom: v })), (v) => setPlan((p) => ({ ...p, quietTo: v })), 'No nudges between these times.')}
      </View>

      <Btn label="Save" onPress={onDone} kind="primary" size="xl" style={{ height: 52, marginTop: SPACE.sm }} />
    </View>
  );
}
