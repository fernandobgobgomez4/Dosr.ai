// Focus — Home's compound-mode card, above Next up (lab DwX4Ba6ivUn3QbG3HsU3sf,
// his calls 11-03). GLP-1: "Protect your muscle" (protein + lifts this week).
// TRT: when labs are due + the last blood pressure. Both modes stack. Rules and
// sources: lib/compoundModes.ts, vault Compound-Modes-Research.md.
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from '../Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, MACRO, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useLiftSessions, useDoses, useStack } from '../../lib/AppDataContext';
import { useNutrition } from '../../lib/nutritionPlan';
import { localDateStr, parseLocalDate } from '../../lib/dates';
import { useToday } from '../../lib/useToday';
import { modesOf, trtLabsDue, TRT_MARKERS } from '../../lib/compoundModes';
import { BP_TONE, bpCategory, useBloodPressure } from '../../lib/bloodPressure';
import { useAASMode } from '../../lib/aasMode';
import { AASFocusCard } from './AASFocusCard';

const LIFT_NUDGE = 2;

// onLogFood opens the one food logger (Quick log) on Home, in place.
export function FocusCard({ onShowLift, onLogBP, onLogFood }: { onShowLift: () => void; onLogBP: () => void; onLogFood: () => void }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { doses } = useDoses();
  const { protocols, customCompounds, bloodworkDraws } = useStack();
  const { liftSessions } = useLiftSessions();
  const n = useNutrition();
  const { latest } = useBloodPressure();
  const modes = useMemo(() => modesOf(protocols, doses, customCompounds as { name: string; cat?: string }[]), [protocols, doses, customCompounds]);

  // Follows the day (C1 #16): frozen at mount, "Lifts this week" kept counting from launch day.
  const today = useToday();
  const weekFrom = useMemo(() => {
    const d = parseLocalDate(today);
    d.setDate(d.getDate() - 6);
    return localDateStr(d);
  }, [today]);
  const liftDays = useMemo(() => new Set((liftSessions || []).filter((s) => s.date >= weekFrom).map((s) => s.date)).size, [liftSessions, weekFrom]);
  const drawDates = useMemo(() => (bloodworkDraws || []).map((d) => d.date), [bloodworkDraws]);
  // Steroid/SARM mode (11-04) takes over from the TRT card: same BP, more labs.
  const aas = useAASMode(protocols, doses, customCompounds as { name: string; cat?: string }[], drawDates);
  const trt = aas.on ? undefined : modes.trt;
  const labs = useMemo(
    () => (trt ? trtLabsDue({ doses, protocols, drawDates }) : null),
    [trt, doses, protocols, drawDates],
  );

  if (!modes.glp1 && !trt && !aas.on) return null;
  const protein = Math.round(n.eaten.p);
  const proteinGoal = Math.round(n.targets.p);

  const btn = (label: string, onPress: () => void) => (
    <Pressable
      onPress={() => {
        haptic('light');
        onPress();
      }}
      style={[styles.btn, { borderColor: colors.emLine, backgroundColor: colors.emDim }]}
    >
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.btnText, { color: colors.em }]}>{label}</Text>
    </Pressable>
  );
  const bar = (frac: number, color: string) => (
    <View style={[styles.bar, { backgroundColor: colors.border }]}>
      <View style={{ width: `${Math.max(0, Math.min(1, frac)) * 100}%`, height: '100%', backgroundColor: color }} />
    </View>
  );

  return (
    <View style={{ gap: SPACE.lg }}>
      {modes.glp1 && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.emLine }]}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.em }]}>Focus · {modes.glp1}</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.title, { color: colors.white }]}>Protect your muscle</Text>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.t, { color: colors.white }]}>
                {n.hasTargets ? `Protein ${protein} / ${proteinGoal} g` : `Protein ${protein} g today`}
              </Text>
              {n.hasTargets && bar(proteinGoal > 0 ? protein / proteinGoal : 0, MACRO.p)}
            </View>
            {btn('+ Log food', onLogFood)}
          </View>
          <View style={[styles.row, { borderTopWidth: 1, borderTopColor: colors.border }]}>
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.t, { color: colors.white }]}>
                Lifts this week {liftDays} / {LIFT_NUDGE}
              </Text>
              {bar(liftDays / LIFT_NUDGE, colors.em)}
            </View>
            {btn('Log a lift', onShowLift)}
          </View>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.why, { color: colors.mutedHi }]}>
            Weight lost on GLP-1s can include muscle. Protein and lifting are the best-supported ways to keep it.
          </Text>
        </View>
      )}
      {aas.on && <AASFocusCard mode={aas} onLogBP={onLogBP} />}
      {trt && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.emLine }]}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.em }]}>Focus · {trt}</Text>
          {labs && (
            <>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.title, { color: labs.days < 0 ? colors.amber : colors.white }]}>
                {labs.days < 0 ? `Labs ${-labs.days} days past due` : labs.days === 0 ? 'Labs due today' : `Labs due in ${labs.days} days`}
              </Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.s, { color: colors.mutedHi }]}>
                {labs.first ? '3-month check' : 'Yearly check'} · {TRT_MARKERS.join(', ').toLowerCase()}
              </Text>
            </>
          )}
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.t, { color: colors.white }]}>Add your results</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.s, { color: colors.mutedHi }]}>Labs page · or scan the report</Text>
            </View>
            {btn('Labs ›', () => router.push('/more/labs' as never))}
          </View>
          <View style={[styles.row, { borderTopWidth: 1, borderTopColor: colors.border }]}>
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.t, { color: colors.white }]}>{latest ? `Blood pressure ${latest.sys}/${latest.dia}` : 'Blood pressure'}</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.s, { color: latest ? BP_TONE[bpCategory(latest.sys, latest.dia).tone] : colors.mutedHi }]}>
                {latest ? bpCategory(latest.sys, latest.dia).label : 'Not logged yet'}
              </Text>
            </View>
            {btn('Log BP', onLogBP)}
          </View>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.why, { color: colors.mutedHi }]}>
            Typical TRT monitoring (Endocrine Society): hematocrit and testosterone 3–6 months after starting, then yearly. Your provider sets your schedule.
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.lg },
  title: { fontSize: SIZE.lg, fontFamily: fonts.extrabold, letterSpacing: -0.5, marginTop: SPACE.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md },
  t: { fontSize: SIZE.sm, fontFamily: fonts.bold },
  s: { fontSize: SIZE.xs, fontFamily: fonts.mono, marginTop: 2 },
  bar: { height: 5, borderRadius: 3, marginTop: SPACE.sm, overflow: 'hidden' },
  btn: { borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md },
  btnText: { fontSize: SIZE.sm, fontFamily: fonts.extrabold },
  why: { fontSize: SIZE.sm, lineHeight: 17, fontFamily: fonts.regular, marginTop: SPACE.xs },
});
