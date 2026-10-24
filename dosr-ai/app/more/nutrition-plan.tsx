// Nutrition v2 — the Plan tab (canvas "Plan tab"). Part 2 wires the phase and
// goals card; the week view, planning the week, pantry and recipes are Parts 3–5
// and show as such, so the screen reads the way it will.
import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { Card, Kicker, RoundButton, Segment } from '../../components/water/parts';
import { SoonTag, round } from '../../components/nutrition/ui';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { useAppData } from '../../lib/AppDataContext';
import { PHASES, useNutrition } from '../../lib/nutritionPlan';

const LB = 2.20462;

export default function NutritionPlanScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { unitSystem } = useAppData();
  const n = useNutrition();
  const metric = unitSystem === 'metric';
  const unit = metric ? 'kg' : 'lb';
  const w = (kg?: number | null) => (kg ? round(metric ? kg : kg * LB) : null);
  const phase = PHASES.find((p) => p.id === n.plan.phase);

  const later: [string, string, string][] = [
    ['This week', 'Every day as a bar against your target', 'Part 3'],
    ['Plan the week', 'Fill the days ahead from your usual week', 'AI · Part 5'],
    ['Pantry', 'What you keep at home', 'Part 4'],
    ['Recipes', 'Meals you make, logged in one tap', 'Part 4'],
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 10, paddingBottom: 138, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <RoundButton icon="chevL" label="Go back" onPress={() => router.back()} />
            <Text style={{ fontSize: 26, fontFamily: fonts.bold, fontWeight: '700', color: colors.white, letterSpacing: -0.9 }}>Nutrition</Text>
          </View>
          <Segment
            options={[
              { id: 'today', label: 'Today' },
              { id: 'plan', label: 'Plan' },
            ]}
            value="plan"
            color={colors.em}
            onChange={(v) => v === 'today' && router.back()}
          />
        </View>

        <Pressable onPress={() => router.push('/more/nutrition-goals')} accessibilityRole="button" feel="dim">
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View>
                <Kicker text="Current phase" />
                <Text style={{ fontSize: 22, fontFamily: fonts.bold, fontWeight: '700', color: colors.white, marginTop: 4 }}>
                  {n.plan.mode === 'own' ? 'Your own numbers' : phase?.l}
                </Text>
              </View>
              <Icon name="chevR" size={15} color={colors.muted} strokeWidth={2.2} />
            </View>
            {n.plan.mode === 'body' && (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {[
                  [w(n.demographics?.weightKg) ?? '—', `${unit} now`],
                  [w(n.plan.goalWeightKg) ?? '—', `${unit} goal`],
                  [n.targets.projected ? new Date(n.targets.projected + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '—', 'at this pace'],
                ].map(([v, l]) => (
                  <View key={String(l)} style={{ flex: 1, padding: 10, borderRadius: 10, backgroundColor: colors.surface }}>
                    <Text style={{ fontSize: 17, fontFamily: fonts.mono, color: colors.white }}>{v}</Text>
                    <Text style={{ fontSize: 10.5, fontFamily: fonts.bold, color: colors.mutedHi }}>{l}</Text>
                  </View>
                ))}
              </View>
            )}
            <Text style={{ fontSize: 12.5, fontFamily: fonts.mono, color: colors.text }}>
              {round(n.targets.cal).toLocaleString()} cal · P {round(n.targets.p)} · C {round(n.targets.c)} · F {round(n.targets.f)}
            </Text>
          </Card>
        </Pressable>

        {later.map(([title, sub, tag]) => (
          <View key={title} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: '#23232b', opacity: 0.7 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14.5, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>{title}</Text>
              <Text style={{ fontSize: 11.5, fontFamily: fonts.regular, color: colors.mutedHi }}>{sub}</Text>
            </View>
            <SoonTag text={tag} />
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
