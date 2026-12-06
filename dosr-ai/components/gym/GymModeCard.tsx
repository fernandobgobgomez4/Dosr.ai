// The Lifts page's Gym Mode card (lab round 7, "hold the K card"): your split, Change split, the
// panda coach switch, and the week strip; tap a day to see its lifts, edit it, or start it.
// The rest of the page (Tracked lifts) stays as it was.
import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Toggle } from '../Toggle';
import { Btn } from '../nutrition/kit';
import { LiteSheet } from '../home/LiteSheet';
import { useTheme } from '../../lib/ThemeContext';
import { CARD_DEPTH } from '../../lib/depth';
import { C, fonts, partColors, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, TYPE } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useAppData } from '../../lib/AppDataContext';
import { DAY_SHORT, dayName, liftsFor, nextDay, splitName, weekStrip, type DayKey } from '../../lib/gymPlan';
import { openGym, useGymSelector, useGymWorkout, type GymState } from '../../lib/gymSession';
import { LiftPickerList, PlanEditor } from './GymMode';
import { SplitSetupSheet } from './SplitSetup';
import { useGymActions } from './useGymActions';
import { useToday } from '../../lib/useToday';
import { parseLocalDate } from '../../lib/dates';

const DN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// The card reads only the live workout's day (C2 #2): a rep tap in Gym Mode doesn't redraw the
// Tracked lifts page under it. The day editor reads the whole workout, and only while it's open.
const selLiveDay = (s: GymState) => s.workout?.day ?? null;
function LivePlanEditor({ day, editing, onEditing, onAdd }: { day: DayKey; editing: boolean; onEditing: (on: boolean) => void; onAdd: () => void }) {
  const w = useGymWorkout();
  return <PlanEditor day={day} live={w?.day === day ? w : null} editing={editing} onEditing={onEditing} onAdd={onAdd} />;
}

export function GymModeCard() {
  const { colors, accentKey } = useTheme();
  const lift = partColors(accentKey).lift;
  const { gymPlan, setGymPlan } = useAppData();
  const { all, start, addLift } = useGymActions();
  const liveDay = useGymSelector(selLiveDay);
  const week = weekStrip(gymPlan);
  // Re-derived when the day turns (midnight, or back to the front on a new day), so an app left
  // open overnight doesn't keep highlighting yesterday (C2 #34).
  const today = useToday();
  const todayIdx = (parseLocalDate(today).getDay() + 6) % 7;
  const [sel, setSel] = useState(todayIdx);
  const prevToday = useRef(todayIdx);
  useEffect(() => {
    // Follow the new day only if the old today was still selected; a day you tapped stays.
    setSel((s) => (s === prevToday.current ? todayIdx : s));
    prevToday.current = todayIdx;
  }, [todayIdx]);
  const [sheet, setSheet] = useState<null | 'split' | 'edit' | 'add'>(null);
  // The day editor's Edit mode lives here, so "Add a lift" and back keeps it (remount audit #1).
  const [editing, setEditing] = useState(false);
  const next = nextDay(gymPlan);
  const selDay = week[sel];
  const plan = selDay !== 'rest' ? liftsFor(gymPlan, selDay) : [];
  const editDay: DayKey | null = selDay !== 'rest' ? selDay : null;

  return (
    <View style={{ gap: SPACE.md }}>
      <View style={{ backgroundColor: colors.card, ...CARD_DEPTH, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, padding: SPACE.md, gap: SPACE.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.md }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: lift }]}>Gym Mode</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontFamily: fonts.extrabold, color: colors.white, letterSpacing: -0.4, marginTop: SPACE.xs }}>{splitName(gymPlan)}</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi, marginTop: 2 }}>
              {gymPlan.days.filter(Boolean).length} days a week{next ? ` · next up: ${dayName(gymPlan, next)}` : ''}
              {gymPlan.pending ? ' · new split from your next workout' : ''}
            </Text>
          </View>
          <Btn size="sm" label="Change split" onPress={() => setSheet('split')} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: SPACE.md }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: colors.text }}>Panda coach</Text>
            <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, marginTop: 1 }}>One line at rest, PRs and the next lift</Text>
          </View>
          <Toggle on={gymPlan.coach !== false} onToggle={() => setGymPlan((p) => ({ ...p, coach: p.coach === false, updatedAt: new Date().toISOString() }))} />
        </View>
      </View>

      <View style={{ backgroundColor: colors.card, ...CARD_DEPTH, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, padding: SPACE.md, gap: SPACE.md }}>
        <View style={{ flexDirection: 'row', gap: SPACE.xs }}>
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
                  paddingTop: 6, // own geometry: seven day cells across
                  paddingBottom: 5, // own geometry: seven day cells across
                  borderRadius: RADIUS.md,
                  borderWidth: 2,
                  borderBottomWidth: 4,
                  backgroundColor: on ? C.white : colors.card,
                  borderColor: on ? C.white : k === todayIdx ? `${lift}66` : colors.borderHi,
                  borderBottomColor: on ? '#a1a1aa' : k === todayIdx ? `${lift}66` : colors.borderHi,
                }}
              >
                <Text maxFontSizeMultiplier={1.15} style={{ fontSize: 9 /* own geometry: seven day cells across */, fontFamily: fonts.bold, letterSpacing: 0.8, color: on ? '#000' : colors.muted }}>{DN[k].toUpperCase()}</Text>
                <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ fontSize: 8.5 /* own geometry: seven day cells across */, fontFamily: fonts.extrabold, letterSpacing: 0.4, marginTop: 3 /* own geometry: day cell */, color: d === 'rest' ? (on ? C.muted : colors.muted) : lift }}>
                  {d === 'rest' ? 'REST' : (DAY_SHORT[d] ?? dayName(gymPlan, d)).toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {selDay === 'rest' ? (
          <View style={{ alignItems: 'center', paddingVertical: SPACE.md }}>
            <Text style={{ fontSize: SIZE.lg, fontFamily: fonts.extrabold, color: colors.white }}>Rest day</Text>
            <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi, marginTop: SPACE.xs }}>Muscle grows while you recover.</Text>
          </View>
        ) : (
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={[TYPE.kicker, { color: colors.mutedHi }]}>{DN[sel]} · {dayName(gymPlan, selDay)} day</Text>
              <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>{plan.reduce((t, p) => t + p.sets, 0)} sets</Text>
            </View>
            <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, overflow: 'hidden' }}>
              {plan.map((p, k) => {
                const ex = all.find((e) => e.id === p.exerciseId);
                return (
                  <View key={`${p.exerciseId}${k}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 /* own geometry: tight list row */, paddingVertical: 10 /* own geometry: tight list row */, paddingHorizontal: SPACE.md, borderTopWidth: k ? 1 : 0, borderTopColor: colors.border }}>
                    <Text style={{ width: 18, fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.muted }}>{k + 1}</Text>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={{ fontSize: SIZE.md, fontFamily: fonts.extrabold, color: colors.white }}>{ex?.l ?? p.exerciseId}</Text>
                      <Text numberOfLines={1} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi, marginTop: 1 }}>{ex?.muscle}</Text>
                    </View>
                    <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.mono, fontWeight: '700', color: colors.text }}>{p.sets} × {p.reps}</Text>
                  </View>
                );
              })}
            </View>
            <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
              <Btn label="Edit day" size="md" flex={1} onPress={() => { setEditing(false); setSheet('edit'); }} />
              {liveDay ? (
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
            <LivePlanEditor day={editDay} editing={editing} onEditing={setEditing} onAdd={() => setSheet('add')} />
          )}
        </LiteSheet>
      )}
    </View>
  );

  // Adding from the week page edits that day's plan (not today's live workout, unless it's the same day).
  function addDayLift(id: string) {
    if (!editDay) return;
    if (liveDay === editDay) {
      addLift(id);
      return;
    }
    setGymPlan((p) => ({ ...p, lifts: { ...p.lifts, [editDay]: [...liftsFor(p, editDay), { exerciseId: id, sets: 3, reps: 10 }] }, updatedAt: new Date().toISOString() }));
  }
}
