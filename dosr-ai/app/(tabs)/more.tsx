// More tab — launcher grid for every tool screen. Replaces the web build's
// radial More menu (RadialMoreMenu, App.jsx.txt:18205) with a tap grid.
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';
import { haptic } from '../../lib/haptics';
import { Icon, type IconName } from '../../components/Icon';

type Tool = { route: string; icon: IconName; label: string; sub: string };

const TOOLS: Tool[] = [
  { route: '/more/calc', icon: 'calc', label: 'Calculators', sub: 'Recon, convert, cost' },
  { route: '/more/stacks', icon: 'vial', label: 'Stacks', sub: 'Build & edit protocols' },
  { route: '/more/cycle', icon: 'clock', label: 'Cycle Tracker', sub: 'Start & end dates' },
  { route: '/more/history', icon: 'clock', label: 'Dose History', sub: 'Everything you logged' },
  { route: '/more/sites', icon: 'body', label: 'Injection Sites', sub: 'Rotation tracker' },
  { route: '/more/safety', icon: 'shield', label: 'Safety', sub: 'Symptom check-ins' },
  { route: '/more/progress', icon: 'trend', label: 'Progress', sub: 'Weight & lifts' },
  { route: '/more/labs', icon: 'activity', label: 'Bloodwork', sub: 'Lab markers' },
  { route: '/more/food', icon: 'flask', label: 'Nutrition', sub: 'Macros & water' },
  { route: '/more/assistant', icon: 'spark', label: 'AI Coach', sub: 'Ask anything' },
  { route: '/more/settings', icon: 'edit', label: 'Settings', sub: 'Theme & preferences' },
];

export default function MoreScreen() {
  const { colors } = useTheme();
  const router = useRouter();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={[styles.title, { color: colors.white }]}>More</Text>
        <Text style={[styles.subtitle, { color: colors.mutedHi }]}>
          Every tool in DOSR.AI
        </Text>
        <View style={styles.grid}>
          {TOOLS.map((t) => (
            <Pressable
              key={t.route}
              onPress={() => {
                haptic('light');
                router.push(t.route as any);
              }}
              style={[styles.tile, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <View style={[styles.tileIcon, { backgroundColor: colors.emDim, borderColor: colors.emLine }]}>
                <Icon name={t.icon} size={22} color={colors.em} />
              </View>
              <Text style={[styles.tileLabel, { color: colors.white }]}>{t.label}</Text>
              <Text style={[styles.tileSub, { color: colors.mutedHi }]}>{t.sub}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 120 },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.8 },
  subtitle: { fontSize: 13, marginTop: 2, marginBottom: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '48%', borderWidth: 1, borderRadius: 14, padding: 14, gap: 4 },
  tileIcon: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  tileLabel: { fontSize: 14, fontWeight: '800' },
  tileSub: { fontSize: 11 },
});
