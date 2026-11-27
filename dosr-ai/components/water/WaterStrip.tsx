// The Food page's water card under the Nutrition v2 preview (canvas "Today",
// water strip): today's total, the pace line, two quick-log buttons, and a tap
// anywhere else opens the Water screen.
import React from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { useTheme } from '../../lib/ThemeContext';
import { CARD_DEPTH } from '../../lib/depth';
import { fonts, RADIUS, SIZE, SPACE, waterColor } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { dayFraction, fmt, toUnit, useWater } from '../../lib/water';

export function WaterStrip() {
  const router = useRouter();
  const { colors } = useTheme();
  const w = useWater();
  const { plan, totalOz, goalOz, behindOz } = w;
  const pct = goalOz > 0 ? Math.min(1, totalOz / goalOz) : 0;
  const pace = dayFraction(new Date(), plan);
  const quick = [...plan.buttons].sort((a, b) => a.oz - b.oz).slice(0, 2);

  return (
    <Pressable
      onPress={() => router.push('/more/water')}
      accessibilityRole="button"
      accessibilityLabel={`Water, ${fmt(totalOz, plan.units)} of ${fmt(goalOz, plan.units)}. Open water`}
      feel="none"
      style={{
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: RADIUS.lg,
        paddingVertical: SPACE.md,
        paddingHorizontal: SPACE.lg,
        gap: SPACE.md,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View>
          <Text style={{ fontSize: SIZE.sm, color: colors.white, fontWeight: '700', fontFamily: fonts.bold }}>Water</Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.xs, marginTop: 2 }}>
            <Text style={{ fontSize: SIZE.xl, fontFamily: fonts.bold, fontWeight: '700', color: waterColor(), letterSpacing: -0.8 }}>
              {toUnit(totalOz, plan.units).toLocaleString()}
            </Text>
            <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>/ {fmt(goalOz, plan.units)}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
          {behindOz >= 8 && totalOz < goalOz && (
            <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.bold, color: colors.text }}>{fmt(behindOz, plan.units)} behind</Text>
          )}
          <Icon name="chevR" size={15} color={colors.muted} strokeWidth={2.2} />
        </View>
      </View>
      <View style={{ height: 18, justifyContent: 'center' }}>
        <View style={{ height: 10, borderRadius: 5, backgroundColor: colors.surface, overflow: 'hidden' }}>
          <View style={{ width: `${pct * 100}%`, height: '100%', borderRadius: 5, backgroundColor: waterColor() }} />
        </View>
        {totalOz < goalOz && pace > 0 && pace < 1 && (
          <View style={{ position: 'absolute', left: `${pace * 100}%`, top: 0, bottom: 0, width: 3, marginLeft: -1.5, borderRadius: 2, backgroundColor: colors.white }} />
        )}
      </View>
      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
        {quick.map((b) => (
          <Pressable
            key={b.id}
            onPress={() => {
              haptic('medium');
              w.log(b.oz);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Log ${b.label}, ${fmt(b.oz, plan.units)}`}
            style={{ flex: 1, height: 40, borderRadius: RADIUS.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: waterColor() }}>+{fmt(b.oz, plan.units)}</Text>
          </Pressable>
        ))}
      </View>
    </Pressable>
  );
}
