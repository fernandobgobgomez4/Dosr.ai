// The tracked-lifts page's Gym Mode card, "Ledger" (L7 option A, his pick 12-17, E26): the day leads with
// the split and Edit split under it, the week, then the day's full numbered list with sets × reps (any row
// opens Edit day), Edit day / Start Gym Mode. Edit day is a table: tap a number, one control docks under
// the list. No "next up" line: the week strip shows it. Kuma's Gym Mode switch lives in Edit split (C45).
import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Pip } from '../home/TodayHand';
import { Btn, inkOn } from '../nutrition/kit';
import { LiteSheet } from '../home/LiteSheet';
import { LiftLogSheet } from '../home/HandSheets';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, partColors, partFill, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, TYPE } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useGymSetup, useLiftSessions } from '../../lib/AppDataContext';
import { DAY_SHORT, dayName, daysToNextLift, liftsFor, nextDay, noLiftPlan, splitName, weekStrip, type DayKey } from '../../lib/gymPlan';
import { firstPlanLift } from '../../lib/liftAnim';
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
function LivePlanEditor({ day, onAdd }: { day: DayKey; onAdd: () => void }) {
  const w = useGymWorkout();
  return <PlanEditor table day={day} live={w?.day === day ? w : null} onAdd={onAdd} />;
}

export function GymModeCard() {
  const { colors, accentKey } = useTheme();
  const lift = partColors(accentKey).lift;
  const { gymPlan, setGymPlan } = useGymSetup();
  const { all, start, addLift } = useGymActions();
  const liveDay = useGymSelector(selLiveDay);
  // Re-derived when the day turns (midnight, or back to the front on a new day), so an app left
  // open overnight doesn't keep highlighting yesterday (C2 #34).
  const today = useToday();
  const todayIdx = (parseLocalDate(today).getDay() + 6) % 7;
  const week = weekStrip(gymPlan, parseLocalDate(today), liveDay);
  const [sel, setSel] = useState(todayIdx);
  const prevToday = useRef(todayIdx);
  useEffect(() => {
    // Follow the new day only if the old today was still selected; a day you tapped stays.
    setSel((s) => (s === prevToday.current ? todayIdx : s));
    prevToday.current = todayIdx;
  }, [todayIdx]);
  const [sheet, setSheet] = useState<null | 'split' | 'edit' | 'add' | 'log'>(null);
  const { liftSessions } = useLiftSessions();
  const noPlan = noLiftPlan(gymPlan, !!liveDay, liftSessions.length);
  const next = nextDay(gymPlan);
  const selDay = week[sel];
  const plan = selDay !== 'rest' ? liftsFor(gymPlan, selDay) : [];
  const editDay: DayKey | null = selDay !== 'rest' ? selDay : null;
  const sets = plan.reduce((t, p) => t + p.sets, 0);
  const dayTitle = selDay === 'rest' ? 'Rest day' : `${dayName(gymPlan, selDay)} day`;
  const dayWhen = sel === todayIdx ? `Today · ${DN[sel]}` : DN[sel];
  // Today's workout is done: the button offers the next one in order, not the same day again (E2).
  const doneToday = !liveDay && sel === todayIdx && gymPlan.lastWorkout?.date === today && gymPlan.lastWorkout.day === selDay;
  const startDay = doneToday && next ? next : selDay;

  return (
    <View style={{ gap: SPACE.md }}>
      <View style={{ borderRadius: RADIUS.lg, borderWidth: 1.5, borderColor: lift, backgroundColor: colors.card, padding: SPACE.lg, gap: SPACE.md }}>
        {/* The K card's inner frame, as on Home; the K index leads the header row. */}
        <View pointerEvents="none" style={{ position: 'absolute', left: 7, top: 7, right: 7, bottom: 7, borderWidth: 1, borderColor: `${lift}4d`, borderRadius: RADIUS.md }} />
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.md }}>
          <View style={{ alignItems: 'center' }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xxl, lineHeight: 30 /* own geometry: card index */, fontFamily: fonts.extrabold, color: lift }}>K</Text>
            <Pip k="lift" size={14} filled color={lift} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: lift }]}>{noPlan ? `Today · ${DN[todayIdx]}` : dayWhen}</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xxl, fontFamily: fonts.extrabold, color: colors.ink, letterSpacing: -0.6 }}>{noPlan ? 'No lift days yet' : dayTitle}</Text>
            {!noPlan && (
              <Pressable onPress={() => { haptic('tick'); setSheet('split'); }} accessibilityRole="button" accessibilityLabel={`${splitName(gymPlan)}. Edit split`} hitSlop={{ top: 8, bottom: 8 }} style={{ minHeight: 28 /* own geometry: one mono line, hitSlop to 44 */, justifyContent: 'center', alignSelf: 'flex-start' }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>
                  {splitName(gymPlan)}{gymPlan.pending ? ' · new split next workout' : ''} · <Text style={{ color: colors.text, fontFamily: fonts.bold }}>Edit split ›</Text>
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        {noPlan ? (
          // No lift days picked and nothing lifted: a plain log, as Home's K card, never a made-up week (E2).
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            <Btn label="Set up split" size="md" flex={1} onPress={() => setSheet('split')} />
            <Btn kind="color" color={partFill(lift)} textColor={inkOn(partFill(lift))} size="md" flex={1} label="Log lift" onPress={() => setSheet('log')} />
          </View>
        ) : (
          <>
            {/* Days they never picked are no week of theirs: no strip until they set up a split or finish a workout (E2). */}
            {(gymPlan.daysChosen || gymPlan.lastWorkout || gymPlan.lastDone || liveDay || daysToNextLift(gymPlan) != null) && <View style={{ flexDirection: 'row', gap: SPACE.xs }}>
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
                      backgroundColor: on ? colors.ink : colors.card,
                      borderColor: on ? colors.ink : k === todayIdx ? `${lift}66` : colors.borderHi,
                      borderBottomColor: on ? '#a1a1aa' : k === todayIdx ? `${lift}66` : colors.borderHi,
                    }}
                  >
                    <Text maxFontSizeMultiplier={1.15} style={{ fontSize: 9 /* own geometry: seven day cells across */, fontFamily: fonts.bold, letterSpacing: 0.8, color: on ? colors.bg : colors.muted }}>{DN[k].toUpperCase()}</Text>
                    <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ fontSize: 8.5 /* own geometry: seven day cells across */, fontFamily: fonts.extrabold, letterSpacing: 0.4, marginTop: 3 /* own geometry: day cell */, color: d === 'rest' ? colors.muted : lift }}>
                      {d === 'rest' ? 'REST' : (DAY_SHORT[d] ?? dayName(gymPlan, d)).toUpperCase()}
                    </Text>
                  </Pressable>
                );
              })}
            </View>}

            {selDay === 'rest' ? (
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.mutedHi }}>Muscle grows while you recover.</Text>
            ) : (
              // The day's whole list, numbered; any row opens Edit day.
              <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, overflow: 'hidden' }}>
                {plan.length ? plan.map((p, k) => {
                  const ex = all.find((e) => e.id === p.exerciseId);
                  const name = ex?.l ?? p.exerciseId;
                  return (
                    <Pressable key={`${p.exerciseId}${k}`} onPress={() => { haptic('tick'); setSheet('edit'); }} feel="dim" accessibilityRole="button" accessibilityLabel={`${k + 1}. ${name}, ${p.sets} sets of ${p.reps}. Edit day`}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 48, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, borderTopWidth: k ? 1 : 0, borderTopColor: colors.border }}>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ width: 16, fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.muted }}>{k + 1}</Text>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.md, fontFamily: fonts.extrabold, color: colors.ink }}>{name}</Text>
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi, marginTop: 1 }}>{ex?.muscle}</Text>
                      </View>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.mono, fontWeight: '700', color: colors.text }}>{p.sets} × {p.reps}</Text>
                    </Pressable>
                  );
                }) : (
                  <Pressable onPress={() => { haptic('tick'); setSheet('edit'); }} accessibilityRole="button" style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: SPACE.md }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.mutedHi }}>No lifts on this day yet. Tap to add one.</Text>
                  </Pressable>
                )}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm, borderTopWidth: 1, borderTopColor: colors.border }}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>{plan.length} lifts · {sets} sets</Text>
                </View>
              </View>
            )}

            <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
              <Btn label={editDay ? 'Edit day' : 'Edit split'} size="md" flex={1} onPress={() => setSheet(editDay ? 'edit' : 'split')} />
              {/* Start in lift red, like Log lift on Home (Command's call, inside the domain-colour rule). */}
              {selDay !== 'rest' && (liveDay ? (
                <Btn kind="color" color={partFill(lift)} textColor={inkOn(partFill(lift))} size="md" flex={1} label="Back to Gym Mode" onPress={openGym} />
              ) : (
                <Btn kind="color" color={partFill(lift)} textColor={inkOn(partFill(lift))} size="md" flex={1} label={selDay === next ? 'Start Gym Mode' : doneToday && next ? `Start ${dayName(gymPlan, next)}` : `Start ${dayName(gymPlan, selDay)} instead`} onPress={() => { if (startDay !== 'rest') start(startDay); }} />
              ))}
            </View>
          </>
        )}
      </View>

      {sheet === 'log' && <LiftLogSheet startExerciseId={firstPlanLift(gymPlan)} onClose={() => setSheet(null)} />}
      {sheet === 'split' && <SplitSetupSheet onClose={() => setSheet(null)} />}
      {editDay && (sheet === 'edit' || sheet === 'add') && (
        <LiteSheet
          title={sheet === 'add' ? 'Add a lift' : `${dayName(gymPlan, editDay)} day`}
          sub={sheet === 'add' ? `Adds to your ${dayName(gymPlan, editDay)} day` : 'Saved to your account'}
          onClose={() => setSheet(sheet === 'add' ? 'edit' : null)}
          footer={<Btn kind="primary" size="xl" label={sheet === 'add' ? 'Done adding' : 'Done'} onPress={() => setSheet(sheet === 'add' ? 'edit' : null)} />}
        >
          {/* The day editor stays mounted under the picker, so its docked control and place survive Add. */}
          {sheet === 'add' && <LiftPickerList exclude={plan.map((p) => p.exerciseId)} actionLabel="Add" onPick={(e) => addDayLift(e.id)} />}
          <View style={{ display: sheet === 'add' ? 'none' : 'flex', gap: SPACE.md }}>
            <LivePlanEditor day={editDay} onAdd={() => setSheet('add')} />
          </View>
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
