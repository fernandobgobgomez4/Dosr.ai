// Safety & Symptoms — daily check-ins for mood, energy and sleep. Ported from
// the web build's SafetyScreen / SymptomsScreen (App.jsx.txt:18147, 7865).
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../lib/ThemeContext';
import { usePersistentState } from '../../lib/storage';
import { haptic } from '../../lib/haptics';
import {
  Card,
  EmptyState,
  PrimaryButton,
  ScreenScroll,
  SectionLabel,
  StatTile,
  TextField,
} from '../../components/ui';
import { ListSkeleton } from '../../components/Skeleton';

type SymptomEntry = {
  id: number;
  date: string;
  mood: number;
  energy: number;
  sleep: number;
  notes: string;
};

const METRICS: { key: 'mood' | 'energy' | 'sleep'; label: string }[] = [
  { key: 'mood', label: 'Mood' },
  { key: 'energy', label: 'Energy' },
  { key: 'sleep', label: 'Sleep' },
];

function Scale({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[styles.scaleLabel, { color: colors.mutedHi }]}>{label.toUpperCase()}</Text>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {[1, 2, 3, 4, 5].map((n) => {
          const active = n <= value;
          return (
            <Pressable
              key={n}
              onPress={() => onChange(n)}
              style={[
                styles.scaleDot,
                {
                  backgroundColor: active ? colors.em : colors.bg,
                  borderColor: active ? colors.em : colors.border,
                },
              ]}
            >
              <Text style={[styles.scaleNum, { color: active ? '#000' : colors.muted }]}>{n}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function SafetyScreen() {
  const { colors } = useTheme();
  const [entries, setEntries, hydrated] = usePersistentState<SymptomEntry[]>('symptomEntries', []);
  const [mood, setMood] = useState(3);
  const [energy, setEnergy] = useState(3);
  const [sleep, setSleep] = useState(3);
  const [notes, setNotes] = useState('');

  const avg = useMemo(() => {
    if (entries.length === 0) return null;
    const recent = entries.slice(-7);
    const mean = (k: 'mood' | 'energy' | 'sleep') =>
      (recent.reduce((s, e) => s + e[k], 0) / recent.length).toFixed(1);
    return { mood: mean('mood'), energy: mean('energy'), sleep: mean('sleep') };
  }, [entries]);

  const save = () => {
    haptic('success');
    setEntries((prev) => [
      ...prev,
      {
        id: Date.now(),
        date: new Date().toISOString().split('T')[0],
        mood,
        energy,
        sleep,
        notes: notes.trim(),
      },
    ]);
    setNotes('');
  };

  const sorted = [...entries].sort((a, b) => b.id - a.id);

  if (!hydrated) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ListSkeleton rows={5} />
      </View>
    );
  }

  return (
    <ScreenScroll>
      {avg && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <StatTile label="Mood 7d" value={avg.mood} accent />
          <StatTile label="Energy 7d" value={avg.energy} />
          <StatTile label="Sleep 7d" value={avg.sleep} />
        </View>
      )}

      <Card>
        <View style={{ gap: 14 }}>
          <Text style={[styles.cardTitle, { color: colors.white }]}>How do you feel today?</Text>
          <Scale label="Mood" value={mood} onChange={setMood} />
          <Scale label="Energy" value={energy} onChange={setEnergy} />
          <Scale label="Sleep" value={sleep} onChange={setSleep} />
          <TextField
            label="NOTES (OPTIONAL)"
            value={notes}
            onChangeText={setNotes}
            placeholder="Side effects, how the stack feels…"
            multiline
          />
          <PrimaryButton label="Save check-in" icon="check" onPress={save} />
        </View>
      </Card>

      <SectionLabel>Recent check-ins</SectionLabel>
      {sorted.length === 0 ? (
        <EmptyState icon="shield" title="No check-ins yet" sub="Daily check-ins reveal patterns over weeks, not minutes." />
      ) : (
        sorted.map((e) => (
          <Card key={e.id} style={styles.entryRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.entryDate, { color: colors.white }]}>
                {new Date(e.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
              </Text>
              {e.notes ? <Text style={[styles.entryNotes, { color: colors.muted }]}>{e.notes}</Text> : null}
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {METRICS.map((m) => (
                <View key={m.key} style={{ alignItems: 'center' }}>
                  <Text style={[styles.entryMetricVal, { color: colors.em }]}>{e[m.key]}</Text>
                  <Text style={[styles.entryMetricLabel, { color: colors.mutedHi }]}>{m.label}</Text>
                </View>
              ))}
            </View>
          </Card>
        ))
      )}
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  cardTitle: { fontSize: 14, fontWeight: '800' },
  scaleLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  scaleDot: { flex: 1, height: 38, borderRadius: 9, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  scaleNum: { fontSize: 13, fontWeight: '800' },
  entryRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  entryDate: { fontSize: 13, fontWeight: '700' },
  entryNotes: { fontSize: 11, marginTop: 2 },
  entryMetricVal: { fontSize: 15, fontWeight: '800' },
  entryMetricLabel: { fontSize: 9, marginTop: 1 },
});
