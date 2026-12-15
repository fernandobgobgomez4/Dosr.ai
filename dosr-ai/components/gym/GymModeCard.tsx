// The tracked-lifts page's Gym Mode card, as the Home K card opened up small (L1 Lifts A, his pick
// 12-15, E19): the day leads, the week under it, one line of lifts (tap for all), Edit split / Start.
// Kuma's Gym Mode switch lives in Edit split now (C45).
import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { Pip } from '../home/TodayHand';
import { Btn } from '../nutrition/kit';
import { LiteSheet } from '../home/LiteSheet';
import { useTheme } from '../../lib/ThemeContext';
import { C, fonts, partColors, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, TYPE } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useGymSetup } from '../../lib/AppDataContext';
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
function LivePlanEditor({ day, onAdd }: { day: DayKey; onAdd: () => void }) {
  const w = useGymWorkout();
  return <PlanEditor day={day} live={w?.day === day ? w : null} onAdd={onAdd} />;
}

export function GymModeCard() {
  const { colors, accentKey } = useTheme();
  const lift = partColors(accentKey).lift;
  const { gymPlan, setGymPlan } = useGymSetup();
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
  const [open, setOpen] = useState(false); // the day's full lift list, under the one-line preview
  const next = nextDay(gymPlan);
  const selDay = week[sel];
  const plan = selDay !== 'rest' ? liftsFor(gymPlan, selDay) : [];
  const editDay: DayKey | null = selDay !== 'rest' ? selDay : null;
  const sets = plan.reduce((t, p) => t + p.sets, 0);
  const names = plan.map((p) => all.find((e) => e.id === p.exerciseId)?.l ?? p.exerciseId);
  const preview = names.length > 3 ? `${names.slice(0, 3).join(' · ')} +${names.length - 3}` : names.join(' · ');
  const dayTitle = selDay === 'rest' ? 'Rest day' : `${dayName(gymPlan, selDay)} day`;
  const dayWhen = sel === todayIdx ? `Today · ${DN[sel]}` : DN[sel];

  return (
    <View style={{ gap: SPACE.md }}>
      <View style={{ borderRadius: RADIUS.lg, borderWidth: 1.5, borderColor: lift, backgroundColor: colors.card, padding: SPACE.lg, gap: SPACE.md }}>
        {/* The K card's inner frame and corner index, as on Home. */}
        <View pointerEvents="none" style={{ position: 'absolute', left: 7, top: 7, right: 7, bottom: 7, borderWidth: 1, borderColor: `${lift}4d`, borderRadius: RADIUS.md }} />
        <View pointerEvents="none" style={{ position: 'absolute', left: SPACE.lg, top: SPACE.lg, alignItems: 'center' }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xxl, lineHeight: 30 /* own geometry: card index */, fontFamily: fonts.extrabold, color: lift }}>K</Text>
          <Pip k="lift" size={14} filled color={lift} />
        </View>
        <View style={{ alignItems: 'center', gap: 2, paddingHorizontal: 36 /* own geometry: clears the corner index */ }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: lift }]}>{dayWhen}</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xxl, fontFamily: fonts.extrabold, color: colors.white, letterSpacing: -0.6, marginTop: 2 }}>{dayTitle}</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>
            {selDay === 'rest' ? 'Muscle grows while you recover' : `${plan.length} lifts · ${sets} sets`} · {splitName(gymPlan)}
            {gymPlan.pending ? ' · new split next workout' : ''}
          </Text>
        </View>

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

        {selDay !== 'rest' && (open ? (
          // Tap the list to fold it back to one line (and the button back to Edit split).
          <Pressable onPress={() => { haptic('tick'); setOpen(false); }} accessibilityRole="button" accessibilityLabel="Hide the lift list" feel="dim" style={{ borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, overflow: 'hidden' }}>
            {plan.map((p, k) => {
              const ex = all.find((e) => e.id === p.exerciseId);
              return (
                <View key={`${p.exerciseId}${k}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 /* own geometry: tight list row */, paddingVertical: 10 /* own geometry: tight list row */, paddingHorizontal: SPACE.md, borderTopWidth: k ? 1 : 0, borderTopColor: colors.border }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.md, fontFamily: fonts.extrabold, color: colors.white }}>{ex?.l ?? p.exerciseId}</Text>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi, marginTop: 1 }}>{ex?.muscle}</Text>
                  </View>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.mono, fontWeight: '700', color: colors.text }}>{p.sets} × {p.reps}</Text>
                </View>
              );
            })}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.xs, minHeight: 44, borderTopWidth: 1, borderTopColor: colors.border }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.bold, color: colors.mutedHi }}>Hide</Text>
              <Icon name="chevU" size={12} color={colors.mutedHi} strokeWidth={2.4} />
            </View>
          </Pressable>
        ) : (
          <Pressable onPress={() => { haptic('tick'); setOpen(true); }} accessibilityRole="button" accessibilityLabel={`See all ${plan.length} lifts`} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, minHeight: 44 }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ flex: 1, fontSize: SIZE.sm, fontFamily: fonts.semibold, color: colors.text }}>{preview}</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.bold, color: colors.mutedHi }}>All {plan.length}</Text>
            <Icon name="chevR" size={12} color={colors.mutedHi} strokeWidth={2.4} />
          </Pressable>
        ))}

        <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
          <Btn label={open && editDay ? 'Edit day' : 'Edit split'} size="md" flex={1} onPress={() => setSheet(open && editDay ? 'edit' : 'split')} />
          {selDay !== 'rest' && (liveDay ? (
            <Btn kind="primary" size="md" flex={1} label="Back to Gym Mode" onPress={openGym} />
          ) : (
            <Btn kind="primary" size="md" flex={1} label={selDay === next ? 'Start Gym Mode' : `Start ${dayName(gymPlan, selDay)} instead`} onPress={() => start(selDay)} />
          ))}
        </View>
      </View>

      {sheet === 'split' && <SplitSetupSheet onClose={() => setSheet(null)} />}
      {editDay && (sheet === 'edit' || sheet === 'add') && (
        <LiteSheet
          title={sheet === 'add' ? 'Add a lift' : `${dayName(gymPlan, editDay)} day`}
          sub={sheet === 'add' ? `Adds to your ${dayName(gymPlan, editDay)} day` : 'Saved to your account'}
          onClose={() => setSheet(sheet === 'add' ? 'edit' : null)}
          footer={<Btn kind="primary" size="xl" label={sheet === 'add' ? 'Done adding' : 'Done'} onPress={() => setSheet(sheet === 'add' ? 'edit' : null)} />}
        >
          {sheet === 'add' ? (
            <LiftPickerList exclude={plan.map((p) => p.exerciseId)} actionLabel="Add" onPick={(e) => addDayLift(e.id)} />
          ) : (
            <LivePlanEditor day={editDay} onAdd={() => setSheet('add')} />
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
