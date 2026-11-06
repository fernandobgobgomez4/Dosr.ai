// Today's plate — Home v2's food card (home lab, 10-28). The same tilted plate
// as the nutrition page (PlateCard + its stickers), calories left beside it,
// the three macros, and the next meal. Tapping opens Nutrition. The last row
// (quick-log lab, 11-03) opens Quick log straight from Home: no trip through the
// Nutrition page to log a meal.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { PlateCard, stickersOf } from '../nutrition/plate';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { useDepth } from '../../lib/depth';
import { MACROS, timeLabel, useNutrition } from '../../lib/nutritionPlan';

const KCAL = '#f59e0b';

export function PlateSummary() {
  const { colors } = useTheme();
  const depth = useDepth();
  const router = useRouter();
  const { targets, eaten, meals, items } = useNutrition();
  const left = Math.round(targets.cal - eaten.cal);
  const next = meals.find((m) => m.status === 'now' || m.status === 'next');
  const go = () => router.push('/more/food' as never);

  return (
    <Pressable onPress={go} style={[styles.card, depth.card, { borderColor: colors.border }]}>
      <View style={styles.head}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: KCAL }]}>Today&apos;s plate</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.mono, { color: colors.mutedHi }]}>
          {Math.round(eaten.cal).toLocaleString()} / {Math.round(targets.cal).toLocaleString()} kcal
        </Text>
      </View>
      <View style={styles.row}>
        <PlateCard target={targets} eaten={eaten} width={172} stickers={stickersOf(items, 3)} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.left, { color: colors.em }]}>{Math.abs(left).toLocaleString()}</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.leftUnit, { color: colors.mutedHi }]}>{left >= 0 ? 'kcal left' : 'kcal over'}</Text>
          <View style={styles.macros}>
            {MACROS.map((m) => {
              const v = Math.round(eaten[m.k]), g = Math.round(targets[m.k]);
              return (
                <View key={m.k}>
                  <View style={styles.macro}>
                    <View style={[styles.swatch, { backgroundColor: m.color }]} />
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.macroName, { color: colors.text }]}>{m.l}</Text>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.mono, { color: colors.mutedHi }]}>
                      {v}/{g} g
                    </Text>
                  </View>
                  <View style={[styles.track, { backgroundColor: colors.border }]}>
                    <View style={{ width: `${g > 0 ? Math.min(100, (v / g) * 100) : 0}%`, height: '100%', backgroundColor: m.color }} />
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      </View>
      <View style={[styles.foot, { borderTopColor: colors.border }]}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.next, { color: colors.text }]} numberOfLines={1}>
          {next ? (
            <>
              Next: <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.em, fontWeight: '800', fontFamily: fonts.extrabold }}>{next.label}</Text> · {timeLabel(next.time)}
            </>
          ) : (
            'All meals logged'
          )}
        </Text>
        <View style={styles.link}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.linkText, { color: KCAL }]}>Plate</Text>
          <Icon name="chevR" size={11} color={KCAL} />
        </View>
      </View>
      <View style={styles.quick}>
        <Pressable
          onPress={() => router.push('/more/quick-log' as never)}
          accessibilityLabel="Quick log a meal"
          style={[styles.qbtn, { borderColor: 'rgba(245,158,11,0.35)', backgroundColor: 'rgba(245,158,11,0.1)' }]}
        >
          <Icon name="plus" size={14} color={KCAL} strokeWidth={2.6} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.qText, { color: KCAL }]}>Quick log</Text>
        </Pressable>
        <Pressable
          onPress={() => router.push({ pathname: '/more/quick-log', params: { snap: '1' } } as never)}
          accessibilityLabel="Snap a photo of your meal"
          style={[styles.qbtn, { borderColor: colors.borderHi, backgroundColor: colors.cardHi }]}
        >
          <Icon name="camera" size={14} color={colors.text} strokeWidth={2.2} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.qText, { color: colors.text }]}>Snap it</Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 14 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  mono: { fontSize: 10.5, fontFamily: fonts.mono },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  left: { fontSize: 30, lineHeight: 32, fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: -1.2 },
  leftUnit: { fontSize: 9.5, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.9, textTransform: 'uppercase', marginTop: 4 },
  macros: { gap: 7, marginTop: 12 },
  macro: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  swatch: { width: 8, height: 8, borderRadius: 2.5 },
  macroName: { flex: 1, fontSize: 12, fontWeight: '700', fontFamily: fonts.bold },
  track: { height: 3, borderRadius: 2, overflow: 'hidden', marginTop: 4, marginLeft: 15 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 10, paddingTop: 10, borderTopWidth: 1 },
  next: { flex: 1, fontSize: 12, fontFamily: fonts.regular },
  link: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  quick: { flexDirection: 'row', gap: 8, marginTop: 10 },
  qbtn: { flex: 1, height: 42, borderRadius: 12, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  qText: { fontSize: 13.5, fontWeight: '800', fontFamily: fonts.extrabold },
  linkText: { fontSize: 10.5, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.6, textTransform: 'uppercase' },
});
