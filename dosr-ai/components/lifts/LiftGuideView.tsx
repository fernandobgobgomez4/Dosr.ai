// A lift's page in the Library (lab F3vXRMtEtLFFLJr2Ymy2CF, approved 10-28):
// the 3D player (drag to turn, Male / Female), the rep's phases lighting up as
// it plays, the muscles, three cues and the common mistake, your history once
// you've logged it, and Log this lift. A lift with no animation yet gets the
// muscle view: a standing body with that lift's muscles lit.
//
// A view, not a route, so the Library can keep ONE of these mounted and just
// change `id` (11-02): the 3D player's WebView then boots once per Library
// visit instead of once per lift. The /more/lift-guide route wraps it for the
// other ways in (onboarding).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { LiftPlayer } from '../LiftPlayer';
import { LogLiftSheet } from './LogLiftSheet';
import { useWinFeedback } from '../winFeedback';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useLiftSessions, useGymSetup, usePrefs } from '../../lib/AppDataContext';
import { LIFT_EQUIP_LABEL, LIFT_EXERCISES, type LiftSession } from '../../lib/lifts';
import { summarise, shortDate } from '../../lib/liftStats';
import { liftAnim, liftMuscles, liftPoster } from '../../lib/liftAnim';
import { LearnText } from '../learn/LearnText';
import { useOnAccent } from '../nutrition/kit';
import { Backdrop } from '../Backdrop';

// Glossary step 2 (E13): the cue words with a sourced meaning. Each is underlined once per Cues card, in the first
// line that has it, and at most two per card (the plan's cap); the 3D phase chips stay plain (one line, too small).
const LIFT_TERMS = ['lockout', 'hinge', 'brace'];
const NO_TERMS: string[] = [];
function termsByLine(lines: string[], cap = 2): string[][] {
  const seen = new Set<string>();
  return lines.map((line) => {
    const mine: string[] = [];
    for (const t of LIFT_TERMS) {
      if (seen.size >= cap) break; // checked before each add, so one line can't push the card past the cap
      if (seen.has(t) || !new RegExp(`\\b${t}\\b`, 'i').test(line)) continue;
      seen.add(t);
      mine.push(t);
    }
    return mine.length ? mine : NO_TERMS;
  });
}

// backLabel: where Back goes. The Library tab owns it; anything else routed here says "Back" (C2 #18).
export function LiftGuideView({ id, onBack, active = true, backLabel = 'Library' }: { id?: string; onBack: () => void; active?: boolean; backLabel?: string }) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // by contrast, not by name (E14)
  const router = useRouter();
  const win = useWinFeedback();
  const { customExercises, setCustomExercises } = useGymSetup();
  const { unitSystem } = usePrefs();
  const { liftSessions } = useLiftSessions();
  const [body, setBody] = useState<'m' | 'f'>('m');
  const [phase, setPhase] = useState<string | null>(null);
  const [logging, setLogging] = useState(false);
  const scroll = useRef<ScrollView>(null);

  // A new lift in the same (kept) view starts at the top, with no stale phase or open sheet.
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
    setPhase(null);
    setLogging(false);
  }, [id]);

  const lift = [...LIFT_EXERCISES, ...customExercises].find((e) => e.id === id);
  const anim = id ? liftAnim(id) : null;
  const cueTerms = useMemo(() => (anim ? termsByLine([...anim.cues, anim.mistake]) : []), [anim]);
  const summary = useMemo(() => (id ? summarise(liftSessions).get(id) : undefined), [liftSessions, id]);
  const sessions = useMemo(() => liftSessions.filter((s) => s.exerciseId === id), [liftSessions, id]);
  const isImperial = unitSystem === 'imperial';
  const unit = isImperial ? 'lb' : 'kg';
  const show = (kg: number) => Math.round(isImperial ? kg * 2.20462 : kg);

  const back = (
    <Pressable
      onPress={onBack}
      hitSlop={6}
      accessibilityRole="button"
      style={{ alignSelf: 'flex-start', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md, paddingVertical: SPACE.md, paddingLeft: SPACE.md, paddingRight: SPACE.lg, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: SPACE.xs }}
    >
      <Icon name="chevL" size={14} color={colors.em} strokeWidth={2.4} />
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold, color: colors.text }}>{backLabel}</Text>
    </Pressable>
  );

  if (!lift) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <View style={{ padding: SPACE.lg, gap: SPACE.lg }}>
          {back}
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.text, fontFamily: fonts.regular, textAlign: 'center' }}>That lift is not in the library.</Text>
        </View>
      </SafeAreaView>
      </View>
    );
  }

  const muscles = liftMuscles(lift.id, lift.muscle);
  // The sheet saved the lift set by set (one lift logger, 12-06); `done.pr` is the one PR rule.
  const save = (session: Omit<LiftSession, 'id'>, done: { pr: boolean; best1RM: number }) => {
    setLogging(false);
    // "Change" in the sheet can log a different lift: name the one that was logged (as the lift page, C2 #24).
    const name = [...LIFT_EXERCISES, ...customExercises].find((e) => e.id === session.exerciseId)?.l ?? lift.l;
    if (done.pr) {
      win.milestone({ title: 'New PR', body: done.best1RM > 0 ? `${name} · est. 1RM ${show(done.best1RM)} ${unit}` : `${name} · first session`, pose: 'celebrating' });
    } else {
      win.small({ title: 'Lift logged', body: `${name} · ${session.sets.length} ${session.sets.length === 1 ? 'set' : 'sets'}` });
    }
  };

  const kicker = { ...TYPE.kicker, color: colors.mutedHi };
  const card = { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, padding: SPACE.lg };

  return (
    // The compound page's backdrop on the lift page too (E14).
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView ref={scroll} contentContainerStyle={{ padding: SPACE.lg, gap: SPACE.md, paddingBottom: 140 /* own geometry: scroll-end clearance */ }} showsVerticalScrollIndicator={false}>
        {back}
        <View style={{ gap: SPACE.xs, marginTop: SPACE.xs }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={kicker}>
            {lift.muscle} · {LIFT_EQUIP_LABEL[lift.equip] ?? lift.equip}
          </Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xxl, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.white, letterSpacing: -0.8 }}>{lift.l}</Text>
        </View>

        {/* Player: the lift, or the muscle view when it has no animation yet */}
        <View>
          <LiftPlayer lift={anim?.a ?? null} muscles={muscles} poster={liftPoster(lift.id, body)} body={body} accent={colors.em} paused={!active} onPhase={setPhase} style={{ height: 360, borderWidth: 1, borderColor: colors.border }} />
          <View style={{ position: 'absolute', top: 10, right: 10, flexDirection: 'row', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md, padding: SPACE.xs, gap: SPACE.xs }}>
            {(['m', 'f'] as const).map((b) => (
              <Pressable
                key={b}
                onPress={() => {
                  haptic('tick');
                  setBody(b);
                }}
                accessibilityRole="button"
                accessibilityLabel={b === 'm' ? 'Male body' : 'Female body'}
                style={{ paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, borderRadius: RADIUS.sm, backgroundColor: body === b ? colors.em : 'transparent' }}
              >
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontWeight: '800', fontFamily: fonts.extrabold, color: body === b ? onAccent : colors.mutedHi }}>{b === 'm' ? 'M' : 'F'}</Text>
              </Pressable>
            ))}
          </View>
          {!anim && (
            <View style={{ position: 'absolute', left: 12, bottom: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.emLine, borderRadius: RADIUS.sm, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>Muscles worked</Text>
            </View>
          )}
        </View>

        {/* Phases of one rep, the current one lit */}
        {anim && anim.phases.length > 0 && (
          <View style={{ flexDirection: 'row', gap: SPACE.xs }}>
            {anim.phases.map((p) => {
              const on = p === phase;
              return (
                <View key={p} style={{ flex: 1, alignItems: 'center', gap: SPACE.xs }}>
                  <View style={{ alignSelf: 'stretch', height: 4, borderRadius: 2, backgroundColor: on ? colors.em : colors.border }} />
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 10.5 /* own geometry: one cell per phase, single line */, fontWeight: '700', fontFamily: fonts.bold, color: on ? colors.em : colors.mutedHi }} numberOfLines={1}>
                    {p}
                  </Text>
                </View>
              );
            })}
          </View>
        )}

        {/* Muscles */}
        <View style={[card, { gap: SPACE.md }]}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={kicker}>Muscles</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm }}>
            {muscles.map((m) => (
              <View key={m} style={{ backgroundColor: colors.emDim, borderWidth: 1, borderColor: colors.emLine, borderRadius: RADIUS.sm, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>{m}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Cues + the common mistake */}
        {anim && anim.cues.length > 0 && (
          <View style={[card, { gap: SPACE.md }]}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={kicker}>Cues</Text>
            {anim.cues.map((c, i) => (
              <View key={c} style={{ flexDirection: 'row', gap: SPACE.md, alignItems: 'flex-start' }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ width: 18, fontSize: SIZE.sm, fontWeight: '800', fontFamily: fonts.mono, color: colors.em }}>{i + 1}</Text>
                <LearnText terms={cueTerms[i]} style={{ flex: 1, fontSize: SIZE.md, lineHeight: 20, fontFamily: fonts.regular, color: colors.text }}>{c}</LearnText>
              </View>
            ))}
            {!!anim.mistake && (
              <View style={{ marginTop: 2, padding: SPACE.md, borderRadius: RADIUS.md, backgroundColor: 'rgba(251,191,36,0.08)', borderWidth: 1, borderColor: 'rgba(251,191,36,0.28)', gap: SPACE.xs }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 1.2, textTransform: 'uppercase', color: '#fbbf24' }}>Common mistake</Text>
                <LearnText terms={cueTerms[anim.cues.length]} style={{ fontSize: SIZE.sm, lineHeight: 19, fontFamily: fonts.regular, color: colors.text }}>{anim.mistake}</LearnText>
              </View>
            )}
          </View>
        )}

        {/* Your history, once it's been logged */}
        {summary && (
          <Pressable
            onPress={() => router.push({ pathname: '/more/lift', params: { id: lift.id } })}
            accessibilityRole="button"
            accessibilityLabel="Your history, open"
            style={[card, { flexDirection: 'row', alignItems: 'center', gap: SPACE.md }]}
          >
            <View style={{ flex: 1, gap: SPACE.xs }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={kicker}>Your history</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.white }}>
                {summary.metric === 'weight' ? `Best ${show(summary.best)} ${unit}` : `Best ${summary.best} reps`} · {sessions.length} {sessions.length === 1 ? 'session' : 'sessions'}
              </Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.regular, color: colors.mutedHi }}>Last logged {shortDate(summary.lastDate)}</Text>
            </View>
            <Icon name="chevR" size={13} color={colors.mutedHi} />
          </Pressable>
        )}

        <Pressable
          onPress={() => {
            haptic('light');
            setLogging(true);
          }}
          accessibilityRole="button"
          style={{ backgroundColor: colors.em, borderRadius: RADIUS.lg, minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.sm }}
        >
          <Icon name="plus" size={16} color={onAccent} strokeWidth={2.8} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.extrabold, color: onAccent }}>Log this lift</Text>
        </Pressable>
      </ScrollView>

      {logging && (
        <LogLiftSheet
          unitSystem={unitSystem}
          customExercises={customExercises}
          addCustomExercise={(ex) => setCustomExercises((prev) => [...prev, ex])}
          sessions={liftSessions}
          startExerciseId={lift.id}
          onClose={() => setLogging(false)}
          onSave={save}
        />
      )}
    </SafeAreaView>
    </View>
  );
}
