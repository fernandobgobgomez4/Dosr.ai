// The Lifts page's Gym Mode card (lab round 7, "hold the K card"): your split, Change split, the
// panda coach switch, and the week strip; tap a day to see its lifts, edit it, or start it.
// The rest of the page (Tracked lifts) stays as it was.
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Toggle } from '../Toggle';
import { Btn } from '../nutrition/kit';
import { LiteSheet } from '../home/LiteSheet';
import { useTheme } from '../../lib/ThemeContext';
import { CARD_DEPTH } from '../../lib/depth';
import { fonts, partColors, TEXT_SCALE_CAP, TYPE } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useAppData } from '../../lib/AppDataContext';
import { DAY_SHORT, dayName, liftsFor, nextDay, splitName, weekStrip, type DayKey } from '../../lib/gymPlan';
import { openGym, useGym } from '../../lib/gymSession';
import { LiftPickerList, PlanEditor } from './GymMode';
import { SplitSetupSheet } from './SplitSetup';
import { useGymActions } from './useGymActions';

const DN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function GymModeCard() {
  const { colors, accentKey } = useTheme();
  const lift = partColors(accentKey).lift;
  const { gymPlan, setGymPlan } = useAppData();
  const { all, start, addLift } = useGymActions();
  const g = useGym();
  const week = weekStrip(gymPlan);
  const todayIdx = (new Date().getDay() + 6) % 7;
  const [sel, setSel] = useState(todayIdx);
  const [sheet, setSheet] = useState<null | 'split' | 'edit' | 'add'>(null);
  const next = nextDay(gymPlan);
  const selDay = week[sel];
  const plan = selDay !== 'rest' ? liftsFor(gymPlan, selDay) : [];
  const editDay: DayKey | null = selDay !== 'rest' ? selDay : null;

  return (
    <View style={{ gap: 11 }}>
      <View style={{ backgroundColor: colors.card, ...CARD_DEPTH, borderWidth: 1, borderColor: colors.border, borderRadius: 20, padding: 14, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: lift }]}>Gym Mode</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 18, fontFamily: fonts.extrabold, color: colors.white, letterSpacing: -0.4, marginTop: 3 }}>{splitName(gymPlan)}</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 11, fontFamily: fonts.mono, color: colors.mutedHi, marginTop: 2 }}>
              {gymPlan.days.filter(Boolean).length} days a week{next ? ` · next up: ${dayName(gymPlan, next)}` : ''}
              {gymPlan.pending ? ' · new split from your next workout' : ''}
            </Text>
          </View>
          <Btn size="sm" label="Change split" onPress={() => setSheet('split')} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: 13, fontFamily: fonts.semibold, color: colors.text }}>Panda coach</Text>
            <Text style={{ fontSize: 11, color: colors.mutedHi, marginTop: 1 }}>One line at rest, PRs and the next lift</Text>
          </View>
          <Toggle on={gymPlan.coach !== false} onToggle={() => setGymPlan((p) => ({ ...p, coach: p.coach === false, updatedAt: new Date().toISOString() }))} />
        </View>
      </View>

      <View style={{ backgroundColor: colors.card, ...CARD_DEPTH, borderWidth: 1, borderColor: colors.border, borderRadius: 20, padding: 14, gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {week.map((d, k) => {
            const on = k === sel;
            return (
              <Pressable
                key={k}
                onPress={() => { haptic('tick'); setSel(k); }}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                hitSlop={{ top: 4, bottom: 4 }}
                accessibilityLabel={`${DN[k]}: ${d === 'rest' ? 'rest day' : `${dayName(gymPlan, d)} day`}`}
                style={{
                  flex: 1,
                  minWidth: 0,
                  alignItems: 'center',
                  paddingTop: 6,
                  paddingBottom: 5,
                  borderRadius: 12,
                  borderWidth: 2,
                  borderBottomWidth: 4,
                  backgroundColor: on ? '#ffffff' : colors.card,
                  borderColor: on ? '#ffffff' : k === todayIdx ? `${lift}66` : colors.borderHi,
                  borderBottomColor: on ? '#a1a1aa' : k === todayIdx ? `${lift}66` : colors.borderHi,
                }}
              >
                <Text maxFontSizeMultiplier={1.15} style={{ fontSize: 9, fontFamily: fonts.bold, letterSpacing: 0.8, color: on ? '#000' : colors.muted }}>{DN[k].toUpperCase()}</Text>
                <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ fontSize: 8.5, fontFamily: fonts.extrabold, letterSpacing: 0.4, marginTop: 3, color: d === 'rest' ? (on ? '#52525b' : colors.muted) : lift }}>
                  {d === 'rest' ? 'REST' : (DAY_SHORT[d] ?? dayName(gymPlan, d)).toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {selDay === 'rest' ? (
          <View style={{ alignItems: 'center', paddingVertical: 12 }}>
            <Text style={{ fontSize: 18, fontFamily: fonts.extrabold, color: colors.white }}>Rest day</Text>
            <Text style={{ fontSize: 11.5, fontFamily: fonts.mono, color: colors.mutedHi, marginTop: 4 }}>Muscle grows while you recover.</Text>
          </View>
        ) : (
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={[TYPE.kicker, { color: colors.mutedHi }]}>{DN[sel]} · {dayName(gymPlan, selDay)} day</Text>
              <Text style={{ fontSize: 11, fontFamily: fonts.mono, color: colors.mutedHi }}>{plan.reduce((t, p) => t + p.sets, 0)} sets</Text>
            </View>
            <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 16, overflow: 'hidden' }}>
              {plan.map((p, k) => {
                const ex = all.find((e) => e.id === p.exerciseId);
                return (
                  <View key={`${p.exerciseId}${k}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderTopWidth: k ? 1 : 0, borderTopColor: colors.border }}>
                    <Text style={{ width: 18, fontSize: 11, fontFamily: fonts.mono, color: colors.muted }}>{k + 1}</Text>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={{ fontSize: 14, fontFamily: fonts.extrabold, color: colors.white }}>{ex?.l ?? p.exerciseId}</Text>
                      <Text numberOfLines={1} style={{ fontSize: 10.5, fontFamily: fonts.mono, color: colors.mutedHi, marginTop: 1 }}>{ex?.muscle}</Text>
                    </View>
                    <Text style={{ fontSize: 12, fontFamily: fonts.mono, fontWeight: '700', color: colors.text }}>{p.sets} × {p.reps}</Text>
                  </View>
                );
              })}
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Btn label="Edit day" size="md" flex={1} onPress={() => setSheet('edit')} />
              {g.workout ? (
                <Btn kind="primary" size="md" flex={1} label="Back to Gym Mode" onPress={openGym} />
              ) : (
                <Btn kind="primary" size="md" flex={1} label={selDay === next ? 'Start Gym Mode' : `Start ${dayName(gymPlan, selDay)} instead`} onPress={() => start(selDay)} />
              )}
            </View>
          </>
        )}
      </View>

      {sheet === 'split' && <SplitSetupSheet onClose={() => setSheet(null)} />}
      {editDay && (sheet === 'edit' || sheet === 'add') && (
        <LiteSheet
          title={sheet === 'add' ? 'Add a lift' : `${dayName(gymPlan, editDay)} day`}
          sub={sheet === 'add' ? `Adds to your ${dayName(gymPlan, editDay)} day` : 'Saved to your account'}
          onClose={() => setSheet(sheet === 'add' ? 'edit' : null)}
          footer={<Btn kind="primary" size="xl" label={sheet === 'add' ? 'Done adding' : 'Save day'} onPress={() => setSheet(sheet === 'add' ? 'edit' : null)} />}
        >
          {sheet === 'add' ? (
            <LiftPickerList exclude={plan.map((p) => p.exerciseId)} actionLabel="Add" onPick={(e) => addDayLift(e.id)} />
          ) : (
            <PlanEditor day={editDay} live={g.workout?.day === editDay ? g.workout : null} onAdd={() => setSheet('add')} />
          )}
        </LiteSheet>
      )}
    </View>
  );

  // Adding from the week page edits that day's plan (not today's live workout, unless it's the same day).
  function addDayLift(id: string) {
    if (!editDay) return;
    if (g.workout?.day === editDay) {
      addLift(id);
      return;
    }
    setGymPlan((p) => ({ ...p, lifts: { ...p.lifts, [editDay]: [...liftsFor(p, editDay), { exerciseId: id, sets: 3, reps: 10 }] }, updatedAt: new Date().toISOString() }));
  }
}
