// One lift, your progress on it (canvas board 3, 2026-09-24): the weight you
// moved each session (its top set) to drag through, your first log against
// now, pace, the next round-number milestone (drawn as plates for barbell
// lifts) and its sessions, each tappable to edit or delete in the Log a lift
// sheet. Reached from Tracked lifts or the New PR banner; ?id=<exerciseId>.
import React, { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Svg, { Rect } from 'react-native-svg';
import { useTheme, PartScope } from '../../lib/ThemeContext';
import { useOnAccent } from '../../components/nutrition/kit';
import { fonts, RADIUS, SIZE, SPACE } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { parseLocalDate } from '../../lib/dates';
import { haptic } from '../../lib/haptics';
import { undoable } from '../../lib/dialogs';
import { Icon } from '../../components/Icon';
import { useLiftSessions, useGymSetup, usePrefs } from '../../lib/AppDataContext';
import { LIFT_EQUIP_LABEL, LIFT_EXERCISES, fmtLiftSet, type LiftSession } from '../../lib/lifts';
import {
  agoLabel,
  milestonePlates,
  nextMilestone,
  pacePerWeek,

  setsLabel,
  shortDate,
  shownValue,
  summarise,
} from '../../lib/liftStats';
import { plateUnit, roundWeight } from '../../lib/plates';
import { rememberedBar, routeFor } from '../../lib/liftLoaders';
import { LiftScrubChart } from '../../components/lifts/LiftScrubChart';
import { LogLiftSheet } from '../../components/lifts/LogLiftSheet';
import { useWinFeedback } from '../../components/winFeedback';
import { useReviewPrompt } from '../../lib/reviewPrompt';

type Range = '4w' | '3m' | 'all';

// A lift's page wears lift red (E20).
export default function LiftDetailScreen() {
  return (
    <PartScope part="lift">
      <LiftDetailInner />
    </PartScope>
  );
}
function LiftDetailInner() {
  const askReview = useReviewPrompt();
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C2 #8)
  const router = useRouter();
  const win = useWinFeedback();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { customExercises, setCustomExercises, machineSetups } = useGymSetup();
  const { unitSystem } = usePrefs();
  const { setLiftSessions, liftSessions } = useLiftSessions();
  const isImperial = unitSystem === 'imperial';
  const unit = isImperial ? 'lb' : 'kg';
  const unitP = plateUnit(unitSystem);
  const toDisplay = (kg: number) => (isImperial ? kg * 2.20462 : kg);
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(r1(n))}`;

  const [range, setRange] = useState<Range>('all');
  const [probe, setProbe] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [logging, setLogging] = useState(false);
  // A past session open in the Log a lift sheet for editing.
  const [editing, setEditing] = useState<LiftSession | null>(null);

  const exercise = [...LIFT_EXERCISES, ...customExercises].find((e) => e.id === id);
  const summary = useMemo(() => (id ? summarise(liftSessions).get(id) : undefined), [liftSessions, id]);

  const back = (
    <Pressable
      onPress={() => router.back()}
      hitSlop={6}
      accessibilityRole="button"
      style={{ alignSelf: 'flex-start', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md, paddingVertical: SPACE.md, paddingLeft: SPACE.md, paddingRight: SPACE.lg, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: SPACE.xs }}
    >
      <Icon name="chevL" size={14} color={colors.em} strokeWidth={2.4} />
      <Text style={{ fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold, color: colors.text }}>Back</Text>
    </Pressable>
  );

  if (!summary || !exercise) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <View style={{ padding: SPACE.lg, gap: SPACE.lg }}>
          {back}
          <Text style={{ color: colors.text, fontFamily: fonts.regular, textAlign: 'center' }}>No sessions logged for this lift yet.</Text>
        </View>
      </SafeAreaView>
      </View>
    );
  }

  // Weights show to the 0.1 (202.5 lb); a body-weight-only lift shows reps.
  const byReps = summary.metric === 'reps';
  const val = (v: number) => roundWeight(shownValue(summary, v, toDisplay), unit);
  const vUnit = byReps ? 'reps' : unit;
  const all = summary.points;
  // Local midnight, not UTC: new Date('YYYY-MM-DD') put the window edge a day off in US time zones (C2 #30).
  const pts = range === '4w' ? all.filter((p) => Date.now() - parseLocalDate(p.session.date).getTime() <= 28 * 86400000) : range === '3m' ? all.filter((p) => Date.now() - parseLocalDate(p.session.date).getTime() <= 92 * 86400000) : all;
  const shown = pts.length ? pts : all.slice(-1);
  const active = probe != null && probe < shown.length ? probe : null;
  const cur = shown[active ?? shown.length - 1];
  const diff = cur.prev == null ? null : val(cur.best) - val(cur.prev);
  const lastPoint = all[all.length - 1];
  const prToday = lastPoint.pr && agoLabel(lastPoint.session.date) === 'today';

  // Bodyweight lifts log 0 kg, so a plate milestone means nothing for them.
  const ms = !byReps && summary.best > 0 ? nextMilestone(summary, unitP, toDisplay) : null;
  const isBarbell = routeFor(exercise).loader === 'barbell';
  const guides = [
    ...(range === 'all' && all.length > 1 ? [{ value: val(summary.first), label: `first · ${val(summary.first)}`, accent: false, below: true }] : []),
    ...(ms?.passed != null ? [{ value: ms.passed, label: `${ms.passed}${isBarbell ? '' : ` ${unit}`}`, accent: true }] : []),
  ].filter((g) => g.value >= Math.min(...shown.map((p) => val(p.best))) - 12);

  const pace = pacePerWeek(summary, byReps ? (v) => v : toDisplay);
  const recent = [...all].reverse().slice(0, showAll ? undefined : 3);

  // A new log: the sheet saved it set by set (one lift logger, 12-06); `done.pr` is the one PR rule.
  const save = (session: Omit<LiftSession, 'id'>, done: { pr: boolean; best1RM: number; prior: number }) => {
    setLogging(false);
    if (done.pr) {
      const prName = [...LIFT_EXERCISES, ...customExercises].find((e) => e.id === session.exerciseId)?.l ?? exercise.l;
      // A lift's first session is a PR too (lib/lifts sessionIsPR); bodyweight-only has no 1RM to show.
      win.milestone({ title: 'New PR', body: done.best1RM > 0 ? `${prName} · est. 1RM ${Math.round(toDisplay(done.best1RM))} ${unit}` : `${prName} · first session`, pose: 'celebrating' });
      // A real PR (beat an earlier best, not the first log): a happy moment to ask for a rating.
      if (done.prior > 0) void askReview('pr');
    } else {
      // "Change" in the sheet can log a different lift: name the one that was logged (C2 #24).
      const logged = [...LIFT_EXERCISES, ...customExercises].find((e) => e.id === session.exerciseId)?.l ?? exercise.l;
      win.small({ title: 'Lift logged', body: `${logged} · ${session.sets.length} ${session.sets.length === 1 ? 'set' : 'sets'}` });
    }
  };

  // Same edit and delete as Progress › Recent sessions: replace in place,
  // keeping the id; the chart and stats recompute from the new list.
  const saveEdit = (session: Omit<LiftSession, 'id'>) => {
    if (!editing) return;
    const editId = editing.id;
    setLiftSessions((prev) => prev.map((x) => (x.id === editId ? { id: editId, ...session } : x)).sort((a, b) => a.date.localeCompare(b.date)));
    setEditing(null);
    haptic('medium');
  };
  // One tap, then Undo for 5 s (Fernando 11-18, "1-B"): no "are you sure?".
  const deleteSession = (s: LiftSession) => {
    const at = liftSessions.findIndex((x) => x.id === s.id);
    setLiftSessions((prev) => prev.filter((x) => x.id !== s.id));
    setEditing(null);
    haptic('light');
    undoable({ label: 'Session deleted', restore: () => setLiftSessions((prev) => (prev.some((x) => x.id === s.id) ? prev : at >= 0 && at <= prev.length ? [...prev.slice(0, at), s, ...prev.slice(at)] : [...prev, s])) });
  };

  const kicker = { fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '700' as const, fontFamily: fonts.bold, letterSpacing: 1.2, textTransform: 'uppercase' as const };
  const stat = (label: string, value: string, accent = false, last = false) => (
    <View style={{ flex: 1, paddingVertical: SPACE.md, alignItems: 'center', borderRightWidth: last ? 0 : 1, borderRightColor: colors.border }}>
      {/* own geometry: kicker in the three-up stat cells ('SINCE SEP 20') */}
      <Text style={{ fontSize: 9, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.72, textTransform: 'uppercase' }}>{label}</Text>
      <Text style={{ fontSize: SIZE.sm, color: accent ? colors.emHi : colors.white, fontWeight: '800', fontFamily: fonts.mono, marginTop: SPACE.xs }}>{value}</Text>
    </View>
  );

  // Barbell milestone drawing: plates you've earned solid, plates to earn
  // dashed, on the bar you last used for this lift.
  const plates = ms && isBarbell ? milestonePlates(ms.target, ms.passed, unitP, rememberedBar(exercise.id, unitP, machineSetups[exercise.id])) : null;
  const plateW = (w: number) => (w >= (unitP === 'lb' ? 25 : 10) ? 11 : 8);
  const plateH = (w: number) => (w >= (unitP === 'lb' ? 25 : 10) ? 48 : 34);

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the Obsidian backdrop sits over it, outside the ScrollView.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: SPACE.lg, gap: SPACE.md, paddingBottom: 120 /* own geometry: scroll-end clearance */ }}>
        {back}

        {/* Hero: the lift, your number, the chart */}
        <View style={{ backgroundColor: colors.cardHi, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, overflow: 'hidden' }}>
          <View style={{ paddingTop: SPACE.lg, paddingHorizontal: SPACE.lg }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: SIZE.xs, color: colors.emHi, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 1.2, textTransform: 'uppercase', flexShrink: 1 }}>
                {exercise.muscle} · {LIFT_EQUIP_LABEL[exercise.equip] ?? exercise.equip}
              </Text>
              {prToday && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, backgroundColor: colors.emDim, borderWidth: 1, borderColor: colors.emLine, borderRadius: RADIUS.pill, paddingVertical: SPACE.xs, paddingLeft: SPACE.sm, paddingRight: 8 }}>
                  <Icon name="star" size={10} color={colors.emHi} strokeWidth={2.4} />
                  {/* own geometry: the PR TODAY badge */}
                  <Text style={{ fontSize: 9, color: colors.emHi, fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: 0.5 }}>PR TODAY</Text>
                </View>
              )}
            </View>
            <Text style={{ fontSize: SIZE.xl, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.white, letterSpacing: -0.7, marginTop: SPACE.xs }}>{exercise.l}</Text>
          </View>

          <View style={{ paddingTop: SPACE.md, paddingHorizontal: SPACE.lg, paddingBottom: SPACE.xs, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', minHeight: 64 }}>
            <View>
              <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
                {byReps ? 'MOST REPS' : 'TOP WEIGHT'} · {active == null ? 'NOW' : shortDate(cur.session.date).toUpperCase()}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.xs, marginTop: 2 }}>
                <Text style={{ fontSize: SIZE.display, lineHeight: 44, color: colors.white, fontWeight: '800', fontFamily: fonts.mono, letterSpacing: -1.6 }}>{val(cur.best)}</Text>
                <Text style={{ fontSize: SIZE.sm, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>{vUnit}</Text>
              </View>
            </View>
            <View style={{ flexShrink: 1, maxWidth: '58%', alignItems: 'flex-end', gap: SPACE.xs, paddingBottom: SPACE.xs }}>
              {/* The session's sets, so a scrub reads "SEP 20 · 185 lb · 3×8" */}
              <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.sm, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm }}>
                <Text numberOfLines={2} style={{ fontSize: SIZE.xs, color: colors.text, fontFamily: fonts.mono, fontWeight: '700', textAlign: 'right' }}>
                  {setsLabel(cur.session.sets, toDisplay, unit)}
                </Text>
              </View>
              <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, fontWeight: '700', color: diff != null && diff > 0 ? colors.emHi : colors.mutedHi }}>
                {diff == null ? 'first log' : `${cur.pr ? 'PR ' : ''}${signed(diff)} vs prev`}
              </Text>
            </View>
          </View>

          <View style={{ paddingHorizontal: SPACE.sm }}>
            <LiftScrubChart
              points={shown.map((p) => ({ value: val(p.best), pr: p.pr }))}
              guides={guides}
              active={active}
              label={byReps ? 'Most reps' : 'Top weight'}
              onProbe={setProbe}
            />
          </View>

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 2, paddingHorizontal: SPACE.lg, paddingBottom: SPACE.lg }}>
            <Text style={{ fontSize: SIZE.xs, color: colors.muted, fontFamily: fonts.mono, fontWeight: '600' }}>{shortDate(shown[0].session.date)}</Text>
            <View style={{ flexDirection: 'row', gap: SPACE.xs, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md, padding: SPACE.xs }}>
              {(
                [
                  ['4w', '4W'],
                  ['3m', '3M'],
                  ['all', 'All'],
                ] as [Range, string][]
              ).map(([rid, label]) => {
                const sel = range === rid;
                return (
                  <Pressable
                    key={rid}
                    onPress={() => {
                      haptic('tick');
                      setRange(rid);
                      setProbe(null);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: sel }}
                    hitSlop={{ top: 7, bottom: 7 }}
                    style={{ minHeight: 30, minWidth: 42, paddingHorizontal: SPACE.md, borderRadius: RADIUS.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: sel ? colors.em : 'transparent' }}
                  >
                    <Text style={{ fontSize: SIZE.xs, fontWeight: '800', fontFamily: fonts.extrabold, color: sel ? onAccent : colors.mutedHi }}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={{ fontSize: SIZE.xs, color: colors.muted, fontFamily: fonts.mono, fontWeight: '600' }}>{shortDate(shown[shown.length - 1].session.date)}</Text>
          </View>

          <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border }}>
            {stat(`Since ${shortDate(summary.firstDate)}`, `${signed(val(summary.last) - val(summary.first))} ${vUnit}`, true)}
            {stat('Pace', `${pace >= 0 ? '+' : '−'}${Math.abs(r1(pace))}/wk`)}
            {stat('Sessions', String(all.length), false, true)}
          </View>
        </View>

        {/* Next milestone */}
        {ms && (
          <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, padding: SPACE.lg, gap: SPACE.md }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flexShrink: 1 }}>
                <Text style={kicker}>Next milestone</Text>
                <Text style={{ fontSize: SIZE.lg, color: colors.white, fontWeight: '800', fontFamily: fonts.extrabold, marginTop: SPACE.xs }}>
                  {ms.target} {unit}
                  {plates && (
                    <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}>
                      {'  '}· {[...plates.earned, ...plates.toEarn].join(' + ')} a side
                    </Text>
                  )}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontSize: SIZE.xs, color: colors.emHi, fontWeight: '800', fontFamily: fonts.mono }}>{Math.round(ms.toGo * 10) / 10} {unit}</Text>
                <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}>to go</Text>
              </View>
            </View>
            {plates && (
              <Svg width="100%" height={52} viewBox="0 2 330 52" accessibilityLabel={`Plates a side for ${ms.target} ${unit}`}>
                <Rect x={10} y={26} width={310} height={4} rx={2} fill={colors.border} />
                <Rect x={60} y={22} width={6} height={12} rx={1.5} fill={colors.muted} />
                <Rect x={264} y={22} width={6} height={12} rx={1.5} fill={colors.muted} />
                {[...plates.earned.map((w) => ({ w, earned: true })), ...plates.toEarn.map((w) => ({ w, earned: false }))].map((p, i, arr) => { // index key: items have no identity (plates, weights repeat)
                  const left = 68 + arr.slice(0, i).reduce((s, q) => s + plateW(q.w) + 2, 0);
                  const right = 262 - arr.slice(0, i).reduce((s, q) => s + plateW(q.w) + 2, 0) - plateW(p.w);
                  const h = plateH(p.w);
                  const y = 28 - h / 2;
                  return (
                    <React.Fragment key={i}>
                      {[left, right].map((x) =>
                        p.earned ? (
                          <Rect key={x} x={x} y={y} width={plateW(p.w)} height={h} rx={2.5} fill={colors.em} />
                        ) : (
                          <Rect key={x} x={x} y={y} width={plateW(p.w)} height={h} rx={2} fill="none" stroke={colors.em} strokeWidth={1.4} strokeDasharray="3 2.5" />
                        ),
                      )}
                    </React.Fragment>
                  );
                })}
              </Svg>
            )}
            {plates && (
              <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono, textAlign: 'center', marginTop: -4 }}>
                {plates.earned.length ? `${plates.earned.join(' ')} on` : 'Empty bar'}
                {plates.toEarn.length ? ` · ${plates.toEarn.join(' ')} to earn` : ''}
              </Text>
            )}
            <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' }}>
              <View style={{ width: `${Math.max(3, Math.min(100, ms.progress * 100))}%`, height: '100%', borderRadius: 3, backgroundColor: colors.em }} />
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi, fontWeight: '600' }}>
                {ms.passed != null ? `${ms.passed} ✓ ${ms.passedOn ? shortDate(ms.passedOn) : ''}` : ''}
              </Text>
              {ms.weeksAway != null && (
                <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.text, fontWeight: '600', flexShrink: 1, textAlign: 'center' }}>~{ms.weeksAway} wks at your pace</Text>
              )}
              <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi, fontWeight: '600' }}>{ms.target}</Text>
            </View>
          </View>
        )}

        <Pressable
          onPress={() => {
            haptic('light');
            setLogging(true);
          }}
          accessibilityRole="button"
          style={{ minHeight: 52, borderRadius: RADIUS.md, backgroundColor: colors.em, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.sm }}
        >
          <Icon name="plus" size={15} color={onAccent} strokeWidth={2.6} />
          <Text style={{ fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.extrabold, color: onAccent, letterSpacing: -0.13 }}>Log {exercise.l}</Text>
        </Pressable>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: SPACE.xs }}>
          <Text style={kicker}>Sessions · tap to edit</Text>
          {all.length > 3 && (
            <Pressable onPress={() => setShowAll((v) => !v)} hitSlop={8} style={{ minHeight: 32, justifyContent: 'center' }}>
              <Text style={{ fontSize: SIZE.xs, color: colors.emHi, fontWeight: '700', fontFamily: fonts.bold }}>
                {showAll ? 'Show recent' : `All ${all.length} sessions`}
              </Text>
            </Pressable>
          )}
        </View>
        <View style={{ gap: SPACE.xs }}>
          {recent.map((p) => {
            const d = p.prev == null ? null : val(p.best) - val(p.prev);
            return (
              <Pressable
                key={p.session.id}
                onPress={() => {
                  haptic('light');
                  setEditing(p.session);
                }}
                accessibilityRole="button"
                accessibilityHint="Opens this session to edit or delete"
                style={({ pressed }) => ({ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md, paddingVertical: SPACE.md, paddingLeft: SPACE.md, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: SPACE.md, opacity: pressed ? 0.7 : 1 })}
              >
                {/* own geometry: the fixed 56 px date column */}
                <View style={{ width: 56 }}>
                  <Text style={{ fontSize: 12, color: colors.white, fontWeight: '700', fontFamily: fonts.bold }}>{shortDate(p.session.date)}</Text>
                  <Text style={{ fontSize: 9.5, color: colors.mutedHi, fontFamily: fonts.mono }}>{agoLabel(p.session.date)}</Text>
                </View>
                <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
                  {p.session.sets.map((s, i) => ( // index key: items have no identity (sets, read-only)
                    <View key={i} style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 4, paddingVertical: 2, paddingHorizontal: SPACE.xs }}>
                      {/* own geometry: set chips in a tight wrap row */}
                      <Text style={{ fontSize: 10, color: colors.text, fontFamily: fonts.mono, fontWeight: '600' }}>
                        {fmtLiftSet(s, (kg) => roundWeight(toDisplay(kg), unit))}
                      </Text>
                    </View>
                  ))}
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontSize: SIZE.sm, color: colors.white, fontWeight: '800', fontFamily: fonts.mono }}>{val(p.best)}</Text>
                  <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, fontWeight: '700', color: d != null && d > 0 ? colors.emHi : colors.mutedHi }}>
                    {d == null ? 'first' : `${p.pr ? 'PR ' : ''}${signed(d)}`}
                  </Text>
                </View>
                <Icon name="chevR" size={12} color={colors.muted} />
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {(logging || editing) && (
        <LogLiftSheet
          key={editing?.id ?? 'new'}
          unitSystem={unitSystem}
          customExercises={customExercises}
          addCustomExercise={(ex) => setCustomExercises((prev) => [...prev, ex])}
          sessions={liftSessions}
          initial={editing ?? undefined}
          startExerciseId={exercise.id}
          onClose={() => {
            setLogging(false);
            setEditing(null);
          }}
          onSave={editing ? saveEdit : save}
          onDelete={editing ? () => deleteSession(editing) : undefined}
        />
      )}
    </SafeAreaView>
    </View>
  );
}
