// Lifts — this week, tracked lifts, sessions and the rep-max calculator. (The
// body-weight chart and photo grid that used to share this screen were deleted
// in C6; the Progress tab owns them.)
// Ported fresh from the web build's ProgressScreen (App.jsx.txt:16782) plus
// its RepMaxCalc, LogLiftModal and CustomExerciseModal.
import React, { useMemo, useState } from 'react';
import { listLayout } from '../../lib/motionAnims';
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
} from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';
import { CARD_DEPTH } from '../../lib/depth';
import { haptic } from '../../lib/haptics';
import { undoable } from '../../lib/dialogs';
import { fonts, RADIUS, SIZE, SPACE } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { Icon } from '../../components/Icon';
import { MOTION } from '../../lib/motion';
import {
  LIFT_EXERCISES,
  fmtLiftSet,
  sessionVolume,
  sessionTopWeight,
  type CustomExercise,
  type LiftSession,
} from '../../lib/lifts';
import { useLiftSessions, useGymSetup, usePrefs } from '../../lib/AppDataContext';
import { localDateStr, parseLocalDate } from '../../lib/dates';
import { LogLiftSheet } from '../../components/lifts/LogLiftSheet';
import { LiftShelf, TrainingWall } from '../../components/lifts/LiftShelf';
import { LiftTop } from '../../components/lifts/LiftTop';
import { FirstDay } from '../../components/lifts/FirstDay';
import { useGymToday } from '../../components/gym/GymMode';
import { liftAsks, liftFace, oneLift } from '../../components/home/handParts';
import { fromCard } from '../../components/home/TodayHand';
import { useGymActions } from '../../components/gym/useGymActions';
import { usePageHand } from '../../components/home/pageHand';
import { openGym } from '../../lib/gymSession';
import { useProfile } from '../../lib/profile';
import { planNext } from '../../lib/nextLift';
import { useToday } from '../../lib/useToday';
import { GymStartSheet } from '../../components/gym/GymStartSheet';
import { cardioLine } from '../../lib/cardio';
import { parseNum } from '../../lib/numericField';
import { roundWeight } from '../../lib/plates';

import { AppTextInput } from '../../components/Input';
import { NewHere } from '../../components/NewHere';
const kgToLb = (kg: number) => kg * 2.20462;

// ── Rep-max calculator — inline collapsible card ─────────────────────────────
/** E19: the rep-max calculator is off the Lifts page; flip to bring it back. */
const SHOW_REP_MAX = false;

function RepMaxCalc({ weightUnit }: { weightUnit: string }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  // Opens empty (Fernando 11-18: nothing pre-filled).
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');

  const w = parseNum(weight) || 0;
  const r = parseInt(reps, 10) || 0;

  const epley1RM = r >= 1 ? w * (1 + r / 30) : 0;
  const brzycki1RM = r >= 1 && r < 37 ? (w * 36) / (37 - r) : 0;
  const lombardi1RM = r >= 1 ? w * Math.pow(r, 0.1) : 0;
  const avg1RM = r >= 1 ? Math.round((epley1RM + brzycki1RM + lombardi1RM) / 3) : 0;

  const targetRepRanges = [1, 2, 3, 5, 8, 10, 12];
  const weightForReps = (target: number) =>
    avg1RM > 0 ? Math.round((avg1RM / (1 + target / 30)) * 2) / 2 : 0;

  const valid = w > 0 && r > 0 && r < 37;

  return (
    <View
      style={{
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: RADIUS.lg,
        overflow: 'hidden',
      }}
    >
      <Pressable
        onPress={() => {
          haptic('tick');
          setOpen((o) => !o);
        }}
        style={{
          paddingVertical: SPACE.md,
          paddingHorizontal: SPACE.lg,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: SPACE.md,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
          <View
            style={{
              width: 30,
              height: 30,
              borderRadius: RADIUS.sm,
              backgroundColor: colors.emDim,
              borderWidth: 1,
              borderColor: colors.emLine,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="calc" size={15} color={colors.em} strokeWidth={2} />
          </View>
          <View>
            <Text
              style={{
                fontSize: SIZE.sm,
                color: colors.ink,
                fontWeight: '700',
                fontFamily: fonts.bold,
                letterSpacing: -0.125,
              }}
            >
              Rep max calculator
            </Text>
            <Text
              style={{
                fontSize: SIZE.xs,
                color: colors.mutedHi,
                fontFamily: fonts.mono,
                marginTop: 1,
                fontWeight: '500',
              }}
            >
              Estimate 1RM and target weights
            </Text>
          </View>
        </View>
        <Icon name="chevR" size={13} color={colors.mutedHi} />
      </Pressable>

      {open && (
        <Animated.View
          entering={FadeIn.duration(MOTION.duration.nav)}
          style={{ paddingHorizontal: SPACE.lg, paddingBottom: SPACE.lg, gap: SPACE.md }}
        >
          {/* Inputs */}
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            {[
              { l: `Weight (${weightUnit})`, v: weight, set: setWeight, kb: 'decimal-pad' as const },
              { l: 'Reps', v: reps, set: setReps, kb: 'number-pad' as const },
            ].map((f) => (
              <View key={f.l} style={{ flex: 1 }}>
                <Text
                  style={{
                    fontSize: SIZE.xs,
                    color: colors.mutedHi,
                    fontWeight: '700',
                    fontFamily: fonts.bold,
                    letterSpacing: 0.95,
                    textTransform: 'uppercase',
                    marginBottom: SPACE.xs,
                  }}
                >
                  {f.l}
                </Text>
                <AppTextInput
                  placeholder="0"
                  maxLength={80}
                  value={f.v}
                  onChangeText={f.set}
                  keyboardType={f.kb}
                  style={{
                    backgroundColor: colors.bg,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: RADIUS.md,
                    paddingVertical: SPACE.sm,
                    paddingHorizontal: SPACE.md,
                    color: colors.ink,
                    fontSize: SIZE.md,
                    fontWeight: '700',
                    fontFamily: fonts.mono,
                    textAlign: 'center',
                  }}
                />
              </View>
            ))}
          </View>

          {valid ? (
            <>
              {/* Headline 1RM */}
              <View
                style={{
                  backgroundColor: colors.emDim,
                  borderWidth: 1,
                  borderColor: colors.emLine,
                  borderRadius: RADIUS.md,
                  paddingVertical: SPACE.md,
                  paddingHorizontal: SPACE.md,
                }}
              >
                <Text
                  style={{
                    fontSize: SIZE.xs,
                    color: colors.em,
                    fontWeight: '700',
                    fontFamily: fonts.bold,
                    letterSpacing: 0.95,
                    textTransform: 'uppercase',
                  }}
                >
                  Estimated 1RM
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.xs, marginTop: SPACE.xs }}>
                  <Text
                    style={{
                      fontSize: SIZE.xxl,
                      color: colors.em,
                      fontWeight: '800',
                      fontFamily: fonts.mono,
                      letterSpacing: -0.9,
                    }}
                  >
                    {avg1RM}
                  </Text>
                  <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}>
                    {weightUnit} avg
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: SPACE.md, marginTop: SPACE.sm, flexWrap: 'wrap' }}>
                  <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
                    Epley {Math.round(epley1RM)}
                  </Text>
                  <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
                    · Brzycki {Math.round(brzycki1RM)}
                  </Text>
                  <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
                    · Lombardi {Math.round(lombardi1RM)}
                  </Text>
                </View>
              </View>

              {/* Estimated max at rep ranges */}
              <View>
                <Text
                  style={{
                    fontSize: SIZE.xs,
                    color: colors.mutedHi,
                    fontWeight: '700',
                    fontFamily: fonts.bold,
                    letterSpacing: 0.95,
                    textTransform: 'uppercase',
                    marginBottom: SPACE.sm,
                  }}
                >
                  Estimated max at
                </Text>
                <View style={{ flexDirection: 'row', gap: SPACE.xs }}>
                  {targetRepRanges.map((t) => (
                    <View
                      key={t}
                      style={{
                        flex: 1,
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: RADIUS.sm,
                        paddingVertical: SPACE.sm,
                        paddingHorizontal: 2,
                        alignItems: 'center',
                      }}
                    >
                      <Text style={{ fontSize: 9 /* own geometry: seven flex cells share one row */, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.mono }}>
                        {t}RM
                      </Text>
                      <Text
                        style={{
                          fontSize: SIZE.xs,
                          color: colors.ink,
                          fontWeight: '800',
                          fontFamily: fonts.mono,
                          marginTop: 2,
                          letterSpacing: -0.22,
                        }}
                      >
                        {weightForReps(t)}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>

              <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.medium, lineHeight: 14.25, fontWeight: '500' }}>
                Most accurate at 2–10 reps.
              </Text>
            </>
          ) : (
            <Text
              style={{
                fontSize: SIZE.xs,
                color: colors.mutedHi,
                textAlign: 'center',
                paddingVertical: SPACE.sm,
                fontFamily: fonts.regular,
              }}
            >
              Enter weight and reps (1–36) to calculate.
            </Text>
          )}
        </Animated.View>
      )}
    </View>
  );
}

// ── Screen ───────────────────────────────────────────────────────────────────
// The Lifts screen: the Lifts wedge on the More wheel (training.tsx) and the old /more/progress
// link, which since C6 #22 opens Lifts only. The old Body side (weight chart, photo grid with a
// no-undo Remove) was deleted: the Progress tab owns body, photos and weigh-ins.
export default function ProgressRoute() {
  return <ProgressScreen />;
}

export function ProgressScreen() {
  const { colors } = useTheme();
  const router = useRouter();

  // liftSessions (useLiftSessions slice, D24) / customExercises / unitSystem live in AppDataContext so the
  // Supabase mirror can observe + sync them (same AsyncStorage keys as before).
  const { customExercises, setCustomExercises } = useGymSetup();
  const { unitSystem } = usePrefs();
  const { setLiftSessions, liftSessions } = useLiftSessions();

  const [editingSession, setEditingSession] = useState<LiftSession | null>(null);
  const [showPast, setShowPast] = useState(false); // folded: the page shows, the numbers are one tap in
  const [showAllSessions, setShowAllSessions] = useState(false);
  // The K card on top is Home's: same count, same logger, opened in place.
  const gym = useGymToday();
  const today = useToday();
  const [profile] = useProfile();
  const page = usePageHand([{ ...liftFace(gym, liftSessions, today, { asks: liftAsks(gym, profile.focus, liftSessions) }), instead: gym.live ? openGym : undefined }]);
  const { jumpTo } = useGymActions();
  const liftPlan = useMemo(() => planNext(liftSessions, [...LIFT_EXERCISES, ...customExercises], today), [liftSessions, customExercises, today]);
  // A lift tapped beside the card (E13): Start opens on it, on the day shown here; mid-workout it jumps there.
  const [focus, setFocus] = useState<string>();
  const pickLift = (id: string) => {
    if (jumpTo(id)) return;
    setFocus(id);
    fromCard('lift', () => {});
  };

  const isImperial = unitSystem === 'imperial';
  const toDisplay = (kg: number) => (isImperial ? kgToLb(kg) : kg);
  const weightUnit = isImperial ? 'lb' : 'kg';

  const addCustomExercise = (ex: CustomExercise) =>
    setCustomExercises((prev) => [...prev, ex]);

  // Built-ins plus the user's own lifts. Every id -> exercise lookup on this
  // screen must go through this, not LIFT_EXERCISES — a custom lift missed by
  // a lookup falls back to its raw `cu_<timestamp>` id and shows up as that.
  const allLiftExercises = [...LIFT_EXERCISES, ...customExercises];


  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the fixed
    // Obsidian backdrop sits over it, outside the ScrollView, so it never scrolls or re-renders with it.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.lg, paddingBottom: 172 /* own geometry: scroll-end clearance */, gap: SPACE.md }}
        showsVerticalScrollIndicator={false}
      >
        {/* Screen header — centered per user request (web is left-aligned). */}
        <View style={{ position: 'relative', marginBottom: 2, minHeight: 36 }}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: 36,
              height: 36,
              borderRadius: RADIUS.md,
              backgroundColor: colors.sub,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="chevL" size={16} color={colors.muted} strokeWidth={2} />
          </Pressable>
          <Text
            style={{
              fontSize: SIZE.xs,
              color: colors.mutedHi,
              fontWeight: '600',
              fontFamily: fonts.semibold,
              letterSpacing: 1.1,
              textTransform: 'uppercase',
              textAlign: 'center',
            }}
          >
            Your training
          </Text>
          <Text
            style={{
              fontSize: SIZE.xxl,
              fontWeight: '800',
              color: colors.ink,
              fontFamily: fonts.extrabold,
              lineHeight: 30.8,
              marginTop: SPACE.xs,
              letterSpacing: -0.84,
              textAlign: 'center',
            }}
          >
            Lifts
          </Text>
          <NewHere page="lifts" logged={liftSessions.length > 0} />
        </View>

        <Animated.View entering={FadeIn.duration(MOTION.duration.nav)} style={{ gap: SPACE.md }}>
          {(
            <>
              {/* The K card, as on Home: a tap opens the lift logger in place (12-26). */}
              <LiftTop card={page.hand('lift')} g={gym} onPick={pickLift} />
              {liftSessions.length === 0 && <FirstDay g={gym} onPick={pickLift} />}

              {liftSessions.length > 0 && (
                <Animated.View entering={FadeInDown.duration(MOTION.duration.base)} style={{ gap: SPACE.lg, marginTop: SPACE.sm }}>
                  <LiftShelf onOpen={(id) => router.push(id === 'cardio' ? '/more/lifts' : { pathname: '/more/lift', params: { id } })} onAll={() => router.push('/more/lifts')} />
                  <TrainingWall />
                </Animated.View>
              )}

              {/* The rep-max calculator is stashed (E19, his call 12-15): hidden, code kept. */}
              {SHOW_REP_MAX && (
                <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(165)}>
                  <RepMaxCalc weightUnit={weightUnit} />
                </Animated.View>
              )}

              {/* Recent sessions */}
              {liftSessions.length > 0 && (
                <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(220)}>
                  <Pressable onPress={() => { haptic('tick'); setShowPast((v) => !v); }} feel="dim" accessibilityRole="button" accessibilityState={{ expanded: showPast }} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={{ fontSize: SIZE.lg, fontFamily: fonts.extrabold, color: colors.ink }}>Past sessions</Text>
                    <View style={{ transform: [{ rotate: showPast ? '90deg' : '0deg' }] }}><Icon name="chevR" size={16} color={colors.mutedHi} /></View>
                  </Pressable>
                  {showPast && <View style={{ gap: SPACE.xs }}>
                    {[...liftSessions]
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .slice(0, showAllSessions ? undefined : 3) // 3 (11-09): Tracked Lifts holds the rest
                      .map((s) => {
                        const ex = allLiftExercises.find((e) => e.id === s.exerciseId);
                        const top = sessionTopWeight(s.sets);
                        const vol = sessionVolume(s.sets);
                        const daysAgo = Math.round((parseLocalDate(localDateStr()).getTime() - parseLocalDate(s.date).getTime()) / 86400000);
                        const dayLabel = daysAgo === 0 ? 'Today' : daysAgo === 1 ? 'Yesterday' : `${daysAgo}d ago`;
                        return (
                          <Animated.View
                            key={s.id}
                            entering={FadeInDown.duration(MOTION.duration.base)}
                            exiting={FadeOut.duration(MOTION.duration.fast)}
                            layout={listLayout()}
                            style={{
                              backgroundColor: colors.card,
                              borderWidth: 1,
                              borderColor: colors.border,
                              borderRadius: RADIUS.md,
                              paddingVertical: SPACE.sm,
                              paddingHorizontal: SPACE.md,
                              position: 'relative',
                            }}
                          >
                            <Pressable
                              // A cardio entry (D19) has no sets to edit: it reads as one line, and the × deletes it.
                              disabled={!!s.cardio}
                              onPress={() => {
                                haptic('light');
                                setEditingSession(s);
                              }}
                              style={{ paddingRight: SPACE.xl }}
                            >
                              <View
                                style={{
                                  flexDirection: 'row',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  marginBottom: SPACE.xs,
                                }}
                              >
                                <Text
                                  style={{
                                    fontSize: SIZE.sm,
                                    color: colors.ink,
                                    fontWeight: '700',
                                    fontFamily: fonts.bold,
                                    letterSpacing: -0.06,
                                  }}
                                >
                                  {ex?.l || s.exerciseId}
                                </Text>
                                <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500' }}>
                                  {dayLabel}
                                </Text>
                              </View>
                              <View style={{ flexDirection: 'row', gap: SPACE.xs, flexWrap: 'wrap' }}>
                                {s.sets.map((set, i) => ( // index key: items have no identity (sets, read-only)
                                  <View
                                    key={i}
                                    style={{
                                      backgroundColor: colors.surface,
                                      borderWidth: 1,
                                      borderColor: colors.border,
                                      paddingVertical: 2,
                                      paddingHorizontal: SPACE.sm,
                                      borderRadius: 4,
                                    }}
                                  >
                                    <Text style={{ fontSize: SIZE.xs, color: colors.text, fontFamily: fonts.mono, fontWeight: '600' }}>
                                      {fmtLiftSet(set, (kg) => roundWeight(toDisplay(kg), weightUnit))}
                                    </Text>
                                  </View>
                                ))}
                              </View>
                              {s.cardio ? (
                                <Text style={{ fontSize: SIZE.xs, color: colors.text, fontFamily: fonts.mono, fontWeight: '600' }}>
                                  {cardioLine(s.cardio, weightUnit === 'lb')}
                                </Text>
                              ) : (
                              <View style={{ flexDirection: 'row', gap: SPACE.md, marginTop: SPACE.xs }}>
                                <Text style={{ fontSize: SIZE.xs, color: colors.em, fontFamily: fonts.mono, fontWeight: '700' }}>
                                  top {top > 0 ? `${roundWeight(toDisplay(top), weightUnit)}${weightUnit}` : 'bw'}
                                </Text>
                                <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
                                  vol {Math.round(toDisplay(vol))}
                                  {weightUnit}
                                </Text>
                              </View>
                              )}
                            </Pressable>
                            <Pressable
                              onPress={() => {
                                // One tap, then Undo for 5 s (Fernando 11-18, "1-B").
                                const at = liftSessions.findIndex((x) => x.id === s.id);
                                setLiftSessions((prev) => prev.filter((x) => x.id !== s.id));
                                haptic('light');
                                undoable({ label: 'Session deleted', restore: () => setLiftSessions((prev) => (prev.some((x) => x.id === s.id) ? prev : at >= 0 && at <= prev.length ? [...prev.slice(0, at), s, ...prev.slice(at)] : [...prev, s])) });
                              }}
                              // 20 px box + 12 each side = a 44 px target, the minimum (C2 #35).
                              hitSlop={12}
                              accessibilityRole="button"
                              accessibilityLabel="Delete session"
                              style={{
                                position: 'absolute',
                                top: 8,
                                right: 8,
                                width: 20,
                                height: 20,
                                borderRadius: 5,
                                backgroundColor: colors.surface,
                                borderWidth: 1,
                                borderColor: colors.border,
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <Icon name="x" size={11} color={colors.muted} />
                            </Pressable>
                          </Animated.View>
                        );
                      })}
                  </View>}
                  {showPast && liftSessions.length > 3 && (
                    <Pressable
                      onPress={() => {
                        haptic('tick');
                        setShowAllSessions((v) => !v);
                      }}
                      style={{ marginTop: SPACE.sm, alignItems: 'center' }}
                    >
                      <Text style={{ fontSize: SIZE.xs, color: colors.em, fontFamily: fonts.bold, fontWeight: '700' }}>
                        {showAllSessions ? 'Show recent' : `Show all ${liftSessions.length} sessions`}
                      </Text>
                    </Pressable>
                  )}
                </Animated.View>
              )}
            </>
          )}
        </Animated.View>
      </ScrollView>

      {/* An earlier session, opened to change it. New lifts are logged from the K card. */}
      {editingSession && (
        <LogLiftSheet
          unitSystem={unitSystem}
          customExercises={customExercises}
          addCustomExercise={addCustomExercise}
          sessions={liftSessions}
          initial={editingSession}
          onClose={() => setEditingSession(null)}
          onSave={(session) => {
            // In place, same id: no PR talk for an old session.
            setLiftSessions((prev) => prev.map((x) => (x.id === editingSession.id ? { id: editingSession.id, ...session } : x)));
            setEditingSession(null);
            haptic('medium');
          }}
        />
      )}
    </SafeAreaView>
    {page.ghost}
    {page.open === 'lift' && <GymStartSheet above={page.above()} onClose={() => page.close(() => setFocus(undefined))} focus={focus} forDay={focus ? gym.day : undefined} oneLift={oneLift(gym, liftPlan, allLiftExercises)?.id} />}
    </View>
  );
}
