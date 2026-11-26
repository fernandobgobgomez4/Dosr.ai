// This week — Home v2's pill organizer (home lab, 10-28). Seven compartments,
// Monday to Sunday: a pip per scheduled dose (filled when logged, amber when a
// past one was missed shows an X), a small grey dumbbell on training days, and today's lid
// lifted. The Stacks link (a tour target) sits in its header.
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { useTheme } from '../../lib/ThemeContext';
import { useAppData } from '../../lib/AppDataContext';
import { C, fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { useDepth } from '../../lib/depth';
import { localDateStr } from '../../lib/dates';
import { getScheduledOn } from '../../lib/streak';
import { isTrainingDay, useNutrition } from '../../lib/nutritionPlan';

const MISSED = C.amber;
const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

function Dumbbell({ color }: { color: string }) {
  return (
    <Svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round">
      <Path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11" />
    </Svg>
  );
}

/** A missed dose: an X in the pip's place. */
function Missed({ color }: { color: string }) {
  return (
    <Svg width={8} height={8} viewBox="0 0 8 8">
      <Path d="M1 1 L7 7 M7 1 L1 7" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

export function WeekOrganizer({ onStacks, stacksRef, onLayout }: { onStacks: () => void; stacksRef?: React.Ref<View>; onLayout?: () => void }) {
  const { colors } = useTheme();
  const depth = useDepth();
  const { protocols, doses, liftSessions } = useAppData();
  const { plan } = useNutrition();

  const week = useMemo(() => {
    const now = new Date();
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
    const today = localDateStr();
    return DAYS.map((label, i) => {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      const date = localDateStr(d);
      const scheduled = getScheduledOn(protocols, d, doses).map((s) => s.compound);
      const logged = new Set((doses || []).filter((x) => x.date === date).map((x) => x.peptide));
      const lifted = liftSessions.some((s) => s.date === date);
      return {
        label,
        n: d.getDate(),
        date,
        today: date === today,
        past: date < today,
        pips: scheduled.map((c) => logged.has(c)),
        training: isTrainingDay(plan.training, date, lifted),
      };
    });
  }, [protocols, doses, liftSessions, plan.training]);

  return (
    <View style={[styles.card, depth.card, { borderColor: colors.border }]}>
      <View style={styles.head}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.em }]}>This week</Text>
        <View ref={stacksRef} onLayout={onLayout} collapsable={false}>
          <Pressable onPress={onStacks} hitSlop={6} style={styles.link}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.linkText, { color: colors.em }]}>Stacks</Text>
            <Icon name="chevR" size={11} color={colors.em} />
          </Pressable>
        </View>
      </View>
      <View style={styles.org}>
        {week.map((d) => (
          <View
            key={d.date}
            style={[
              styles.cell,
              { borderColor: d.today ? colors.emLine : colors.border, backgroundColor: d.today ? 'rgba(16,185,129,0.06)' : colors.surface, opacity: d.past ? 0.8 : 1 },
            ]}
          >
            <View
              style={[
                styles.lid,
                { backgroundColor: d.today ? 'rgba(16,185,129,0.14)' : colors.card, borderColor: d.today ? colors.emLine : colors.border },
                d.today && styles.lidOpen,
              ]}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.lidText, { color: d.today ? colors.em : colors.mutedHi }]}>{d.label}</Text>
            </View>
            <View style={styles.liftSlot}>{d.training && <Dumbbell color={colors.mutedHi} />}</View>
            <View style={styles.pips}>
              {d.pips.length === 0 ? (
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.rest, { color: colors.muted }]}>rest</Text>
              ) : (
                d.pips.slice(0, 4).map((on, k) =>
                  !on && d.past ? (
                    <Missed key={k} color={MISSED} />
                  ) : (
                    <View
                      key={k}
                      style={[styles.pip, on ? { backgroundColor: colors.em, borderColor: colors.em } : { borderColor: colors.muted }]}
                    />
                  ),
                )
              )}
            </View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.day, { color: d.today ? colors.em : colors.muted }]}>{d.n}</Text>
          </View>
        ))}
      </View>
      <View style={styles.legend}>
        <View style={styles.key}>
          <View style={[styles.pip, { backgroundColor: colors.em, borderColor: colors.em }]} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.keyText, { color: colors.mutedHi }]}>Logged</Text>
        </View>
        <View style={styles.key}>
          <Missed color={MISSED} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.keyText, { color: colors.mutedHi }]}>Missed</Text>
        </View>
        <View style={styles.key}>
          <View style={[styles.pip, { borderColor: colors.muted }]} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.keyText, { color: colors.mutedHi }]}>To do</Text>
        </View>
        <View style={styles.key}>
          <Dumbbell color={colors.mutedHi} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.keyText, { color: colors.mutedHi }]}>Training</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.lg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: SPACE.sm },
  linkText: { fontSize: SIZE.xs, fontFamily: fonts.bold, letterSpacing: 0.63, textTransform: 'uppercase' },
  org: { flexDirection: 'row', gap: SPACE.xs, marginTop: SPACE.lg },
  cell: { flex: 1, height: 68, borderRadius: RADIUS.md, borderWidth: 1, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: SPACE.sm, gap: SPACE.xs },
  lid: { position: 'absolute', left: -1, right: -1, top: -1, height: 15, borderTopLeftRadius: RADIUS.md, borderTopRightRadius: RADIUS.md, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  lidOpen: { transform: [{ translateY: -7 }, { rotate: '-6deg' }] },
  // Own geometry (like the Hand's ranks): the lid is 15px tall and the cell 68px, so these stay
  // under the ladder; 11 would spill out of the lid at large text sizes.
  lidText: { fontSize: 8, fontFamily: fonts.bold, letterSpacing: 0.6 },
  liftSlot: { height: 13, justifyContent: 'center' },
  pips: { flexDirection: 'row', gap: 3, minHeight: 8, alignItems: 'center' }, // 4 pips must fit a ~38px cell
  pip: { width: 7, height: 7, borderRadius: 4, borderWidth: 1.5 },
  rest: { fontSize: 8, fontFamily: fonts.mono }, // own geometry: fixed 68px cell
  day: { fontSize: 9, fontFamily: fonts.mono }, // own geometry: fixed 68px cell
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.md, marginTop: SPACE.md },
  key: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  keyText: { fontSize: SIZE.xs, fontFamily: fonts.mono },
});
