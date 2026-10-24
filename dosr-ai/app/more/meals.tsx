// Nutrition v2 — Today's meals (canvas "Meals"): the day as a timeline. Done
// meals collapse to what you ate, the current one is the hero, the rest show
// their plan. Tap any meal → its plate.
import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { Header, RoundButton } from '../../components/water/parts';
import { MacroBar, PlateArt, PrimaryButton, SecondaryButton, SoonTag, round } from '../../components/nutrition/ui';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { MACROS, timeLabel, useNutrition, type MealState } from '../../lib/nutritionPlan';

export default function MealsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const n = useNutrition();
  const open = (m: MealState) => router.push({ pathname: '/more/plate', params: { meal: m.id } });
  const spare = Math.max(0, n.targets.cal - n.eaten.cal - n.meals.filter((m) => m.status !== 'done').reduce((s, m) => s + Math.max(0, m.target.cal - m.eaten.cal), 0));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <Header
        title="Today's meals"
        sub={`${round(n.eaten.cal).toLocaleString()} / ${round(n.targets.cal).toLocaleString()} cal`}
        onBack={() => router.back()}
        right={<RoundButton icon="edit" label="Edit meal schedule" onPress={() => router.push('/more/nutrition-goals')} />}
      />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 6, paddingBottom: 150, gap: 10 }}>
        {n.meals.map((m) => {
          if (m.status === 'done') {
            return (
              <Pressable key={m.id} onPress={() => open(m)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
                <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: colors.em, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="check" size={13} color="#070709" strokeWidth={3} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontFamily: fonts.bold, fontWeight: '700', color: colors.mutedHi }}>
                    {m.label} <Text style={{ color: colors.muted }}>· {timeLabel(m.time)}</Text>
                  </Text>
                  <Text style={{ fontSize: 11.5, fontFamily: fonts.regular, color: colors.muted }} numberOfLines={1}>
                    {m.items.map((i) => i.food.name).join(', ')} · {round(m.eaten.cal)} cal
                  </Text>
                </View>
              </Pressable>
            );
          }
          if (m.status === 'now') {
            const gap = MACROS.map((x) => ({ x, g: m.target[x.k] - m.eaten[x.k] })).sort((a, b) => b.g - a.g)[0];
            return (
              <Pressable key={m.id} onPress={() => open(m)} accessibilityRole="button" feel="dim" style={{ gap: 12, padding: 16, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.emLine, boxShadow: `0px 0px 28px ${colors.emDim}` }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View>
                    <Text style={{ fontSize: 12, fontFamily: fonts.bold, color: colors.mutedHi }}>Now · {timeLabel(m.time)}</Text>
                    <Text style={{ fontSize: 20, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>{m.label}</Text>
                  </View>
                  {gap.g > 2 && (
                    <View style={{ paddingVertical: 6, paddingHorizontal: 10, borderRadius: 9, backgroundColor: colors.sub, borderWidth: 1, borderColor: colors.borderHi }}>
                      <Text style={{ fontSize: 11.5, fontFamily: fonts.bold, color: gap.x.color }}>{round(gap.g)} g {gap.x.l.toLowerCase()} to go</Text>
                    </View>
                  )}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <PlateArt target={m.target} eaten={m.eaten} width={110} />
                  <View style={{ flex: 1, gap: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <MacroBar value={m.eaten.cal} goal={m.target.cal} color={colors.em} height={14} />
                      </View>
                      <Text style={{ fontSize: 13, fontFamily: fonts.mono, color: colors.em }}>
                        {round(m.eaten.cal)}
                        <Text style={{ fontSize: 11, color: colors.mutedHi }}>/{round(m.target.cal)}</Text>
                      </Text>
                    </View>
                    <PrimaryButton label={m.items.length ? 'Continue' : 'Build this plate'} onPress={() => open(m)} style={{ height: 42 }} />
                  </View>
                </View>
              </Pressable>
            );
          }
          return (
            <Pressable key={m.id} onPress={() => open(m)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: '#23232b', opacity: m.status === 'missed' ? 0.7 : 1 }}>
              <PlateArt target={m.target} eaten={m.eaten} width={52} />
              <View style={{ flex: 1, gap: 3 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ fontSize: 15, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>{m.label}</Text>
                  <Text style={{ fontSize: 12, fontFamily: fonts.mono, color: colors.mutedHi }}>
                    {m.status === 'missed' ? 'skipped? ' : ''}
                    {timeLabel(m.time)}
                  </Text>
                </View>
                <Text style={{ fontSize: 12, fontFamily: fonts.mono, color: colors.mutedHi }}>
                  {round(m.target.cal)} cal ·{' '}
                  {MACROS.map((x) => (
                    <Text key={x.k} style={{ color: x.color }}>
                      {x.letter} {round(m.target[x.k])}{' '}
                    </Text>
                  ))}
                </Text>
              </View>
              <Icon name="chevR" size={14} color={colors.muted} strokeWidth={2.2} />
            </Pressable>
          );
        })}
        {spare > 40 && (
          <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.muted, textAlign: 'center', marginTop: 4 }}>
            {round(spare)} cal not planned into a meal yet
          </Text>
        )}
      </ScrollView>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 34, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.border, flexDirection: 'row', gap: 8 }}>
        <SecondaryButton label="+ Add a meal" onPress={() => router.push('/more/nutrition-goals')} style={{ flex: 1, height: 48 }} />
        <View style={{ flex: 1, height: 48, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: 0.7 }}>
          <Text style={{ fontSize: 13, fontFamily: fonts.bold, fontWeight: '700', color: colors.mutedHi }}>Fill the rest</Text>
          <SoonTag text="AI · Part 5" />
        </View>
      </View>
    </SafeAreaView>
  );
}
