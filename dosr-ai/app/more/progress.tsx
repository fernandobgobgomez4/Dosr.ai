// Progress — body-weight trend and lift PRs. Ported from the web build's
// ProgressScreen (App.jsx.txt:16782).
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../lib/ThemeContext';
import { usePersistentState } from '../../lib/storage';
import { haptic } from '../../lib/haptics';
import {
  Card,
  EmptyState,
  PrimaryButton,
  ScreenScroll,
  Segmented,
  SectionLabel,
  StatTile,
  TextField,
} from '../../components/ui';
import { ListSkeleton } from '../../components/Skeleton';

type Weight = { id: number; date: string; value: number };
type Lift = { id: number; date: string; exercise: string; weight: number; reps: number };

const num = (s: string) => {
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
};

function WeightTab({ unit }: { unit: string }) {
  const { colors } = useTheme();
  const [weights, setWeights, hydrated] = usePersistentState<Weight[]>('weights', []);
  const [value, setValue] = useState('');

  const sorted = useMemo(() => [...weights].sort((a, b) => b.id - a.id), [weights]);
  const latest = sorted[0]?.value;
  const first = sorted[sorted.length - 1]?.value;
  const change = latest != null && first != null ? latest - first : 0;

  const add = () => {
    if (num(value) <= 0) return;
    haptic('medium');
    setWeights((prev) => [
      ...prev,
      { id: Date.now(), date: new Date().toISOString().split('T')[0], value: num(value) },
    ]);
    setValue('');
  };

  if (!hydrated) return <ListSkeleton rows={4} />;

  return (
    <View style={{ gap: 12 }}>
      {latest != null && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <StatTile label="Current" value={`${latest} ${unit}`} accent />
          <StatTile label="Change" value={`${change >= 0 ? '+' : ''}${change.toFixed(1)} ${unit}`} />
          <StatTile label="Entries" value={`${weights.length}`} />
        </View>
      )}
      <Card>
        <View style={{ gap: 12 }}>
          <TextField
            label={`BODY WEIGHT (${unit})`}
            value={value}
            onChangeText={setValue}
            keyboardType="decimal-pad"
            placeholder="0"
          />
          <PrimaryButton label="Log weight" icon="plus" onPress={add} />
        </View>
      </Card>
      <SectionLabel>History</SectionLabel>
      {sorted.length === 0 ? (
        <EmptyState icon="trend" title="No weigh-ins" sub="Log a weight every few days to see a real trend." />
      ) : (
        sorted.map((w) => (
          <Card key={w.id} style={styles.row}>
            <Text style={[styles.rowDate, { color: colors.mutedHi }]}>
              {new Date(w.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
            </Text>
            <Text style={[styles.rowVal, { color: colors.white }]}>
              {w.value} {unit}
            </Text>
          </Card>
        ))
      )}
    </View>
  );
}

function LiftsTab({ unit }: { unit: string }) {
  const { colors } = useTheme();
  const [lifts, setLifts, hydrated] = usePersistentState<Lift[]>('lifts', []);
  const [exercise, setExercise] = useState('');
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');

  const prs = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of lifts) {
      const prev = map.get(l.exercise) ?? 0;
      if (l.weight > prev) map.set(l.exercise, l.weight);
    }
    return [...map.entries()];
  }, [lifts]);

  const add = () => {
    if (!exercise.trim() || num(weight) <= 0) return;
    haptic('medium');
    setLifts((prev) => [
      ...prev,
      {
        id: Date.now(),
        date: new Date().toISOString().split('T')[0],
        exercise: exercise.trim(),
        weight: num(weight),
        reps: Math.round(num(reps)) || 1,
      },
    ]);
    setExercise('');
    setWeight('');
    setReps('');
  };

  const sorted = [...lifts].sort((a, b) => b.id - a.id);

  if (!hydrated) return <ListSkeleton rows={4} />;

  return (
    <View style={{ gap: 12 }}>
      {prs.length > 0 && (
        <View style={{ gap: 6 }}>
          <SectionLabel>Personal records</SectionLabel>
          {prs.map(([ex, w]) => (
            <Card key={ex} style={styles.row}>
              <Text style={[styles.rowVal, { color: colors.white, flex: 1 }]}>{ex}</Text>
              <Text style={[styles.prVal, { color: colors.em }]}>
                {w} {unit}
              </Text>
            </Card>
          ))}
        </View>
      )}
      <Card>
        <View style={{ gap: 12 }}>
          <TextField label="EXERCISE" value={exercise} onChangeText={setExercise} placeholder="Bench press" />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <TextField label={`WEIGHT (${unit})`} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" placeholder="0" />
            </View>
            <View style={{ flex: 1 }}>
              <TextField label="REPS" value={reps} onChangeText={setReps} keyboardType="number-pad" placeholder="0" />
            </View>
          </View>
          <PrimaryButton label="Log lift" icon="plus" onPress={add} />
        </View>
      </Card>
      <SectionLabel>Recent lifts</SectionLabel>
      {sorted.length === 0 ? (
        <EmptyState icon="activity" title="No lifts logged" sub="Track lifts to watch strength climb alongside your protocol." />
      ) : (
        sorted.map((l) => (
          <Card key={l.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowVal, { color: colors.white }]}>{l.exercise}</Text>
              <Text style={[styles.rowDate, { color: colors.mutedHi }]}>
                {new Date(l.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
              </Text>
            </View>
            <Text style={[styles.prVal, { color: colors.text }]}>
              {l.weight} {unit} × {l.reps}
            </Text>
          </Card>
        ))
      )}
    </View>
  );
}

type Measurement = { id: number; date: string; values: Record<string, number> };

const MEASURE_FIELDS = [
  { key: 'waist', label: 'Waist' },
  { key: 'chest', label: 'Chest' },
  { key: 'arms', label: 'Arms' },
  { key: 'thighs', label: 'Thighs' },
  { key: 'hips', label: 'Hips' },
  { key: 'neck', label: 'Neck' },
];

function MeasurementsTab({ unit }: { unit: string }) {
  const { colors } = useTheme();
  const [entries, setEntries, hydrated] = usePersistentState<Measurement[]>('measurements', []);
  const [form, setForm] = useState<Record<string, string>>({});

  const sorted = useMemo(() => [...entries].sort((a, b) => b.id - a.id), [entries]);
  const latest = sorted[0];
  const first = sorted[sorted.length - 1];

  const save = () => {
    const values: Record<string, number> = {};
    for (const f of MEASURE_FIELDS) {
      const v = num(form[f.key]);
      if (v > 0) values[f.key] = v;
    }
    if (Object.keys(values).length === 0) return;
    haptic('success');
    setEntries((prev) => [
      ...prev,
      { id: Date.now(), date: new Date().toISOString().split('T')[0], values },
    ]);
    setForm({});
  };

  if (!hydrated) return <ListSkeleton rows={4} />;

  return (
    <View style={{ gap: 12 }}>
      {latest && (
        <Card>
          <Text style={[styles.measHead, { color: colors.white }]}>
            Latest · {new Date(latest.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
          </Text>
          {MEASURE_FIELDS.filter((f) => latest.values[f.key] != null).map((f) => {
            const v = latest.values[f.key];
            const base = first && first.id !== latest.id ? first.values[f.key] : undefined;
            const delta = base != null ? v - base : null;
            return (
              <View key={f.key} style={styles.measRow}>
                <Text style={[styles.measLabel, { color: colors.text }]}>{f.label}</Text>
                <Text style={[styles.measVal, { color: colors.white }]}>
                  {v} {unit}
                </Text>
                {delta != null && (
                  <Text style={[styles.measDelta, { color: delta >= 0 ? colors.em : colors.amber }]}>
                    {delta >= 0 ? '+' : ''}
                    {delta.toFixed(1)}
                  </Text>
                )}
              </View>
            );
          })}
        </Card>
      )}
      <Card>
        <View style={{ gap: 10 }}>
          <Text style={[styles.measHead, { color: colors.white }]}>Log measurements ({unit})</Text>
          {MEASURE_FIELDS.map((f) => (
            <TextField
              key={f.key}
              label={f.label.toUpperCase()}
              value={form[f.key] ?? ''}
              onChangeText={(v) => setForm((p) => ({ ...p, [f.key]: v }))}
              keyboardType="decimal-pad"
              placeholder="0"
            />
          ))}
          <PrimaryButton label="Save measurements" icon="save" onPress={save} />
        </View>
      </Card>
      {entries.length === 0 && (
        <EmptyState
          icon="body"
          title="No measurements yet"
          sub="Log waist, chest, arms and more to track body composition over time."
        />
      )}
    </View>
  );
}

export default function ProgressScreen() {
  const [unitSystem] = usePersistentState<string>('unitSystem', 'metric');
  const weightUnit = unitSystem === 'imperial' ? 'lb' : 'kg';
  const lengthUnit = unitSystem === 'imperial' ? 'in' : 'cm';
  const [tab, setTab] = useState('weight');
  const [refreshing, setRefreshing] = useState(false);

  // TODO: re-sync progress data from the backend here once it exists.
  const onRefresh = () => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 600);
  };

  return (
    <ScreenScroll refreshing={refreshing} onRefresh={onRefresh}>
      <Segmented
        options={[
          { key: 'weight', label: 'Weight' },
          { key: 'lifts', label: 'Lifts' },
          { key: 'measure', label: 'Measure' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'weight' && <WeightTab unit={weightUnit} />}
      {tab === 'lifts' && <LiftsTab unit={weightUnit} />}
      {tab === 'measure' && <MeasurementsTab unit={lengthUnit} />}
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowDate: { fontSize: 11, marginTop: 1 },
  rowVal: { fontSize: 13.5, fontWeight: '700' },
  prVal: { fontSize: 14, fontWeight: '800' },
  measHead: { fontSize: 14, fontWeight: '800' },
  measRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  measLabel: { flex: 1, fontSize: 13, fontWeight: '600' },
  measVal: { fontSize: 13.5, fontWeight: '800', width: 80, textAlign: 'right' },
  measDelta: { fontSize: 12, fontWeight: '700', width: 52, textAlign: 'right' },
});
