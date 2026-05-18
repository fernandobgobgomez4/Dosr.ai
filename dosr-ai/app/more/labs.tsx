// Bloodwork — log lab draws and flag markers that drift outside range. Ported
// from the web build's LabsScreen / BloodworkScreen (App.jsx.txt:18184, 10899).
// TODO: PDF lab upload + parsing (web BloodworkUploadSheet) needs a native
// file picker — defer until expo-document-picker is wired in.
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../lib/ThemeContext';
import { usePersistentState } from '../../lib/storage';
import { haptic } from '../../lib/haptics';
import { Card, EmptyState, PrimaryButton, ScreenScroll, SectionLabel, TextField } from '../../components/ui';
import { ListSkeleton } from '../../components/Skeleton';

type Marker = { key: string; label: string; unit: string; lo: number; hi: number };

const MARKERS: Marker[] = [
  { key: 'totalT', label: 'Total Testosterone', unit: 'ng/dL', lo: 264, hi: 916 },
  { key: 'freeT', label: 'Free Testosterone', unit: 'pg/mL', lo: 8.7, hi: 25.1 },
  { key: 'e2', label: 'Estradiol (E2)', unit: 'pg/mL', lo: 7.6, hi: 42.6 },
  { key: 'hct', label: 'Hematocrit', unit: '%', lo: 38.3, hi: 48.6 },
  { key: 'alt', label: 'ALT', unit: 'U/L', lo: 7, hi: 56 },
  { key: 'ast', label: 'AST', unit: 'U/L', lo: 10, hi: 40 },
  { key: 'ldl', label: 'LDL Cholesterol', unit: 'mg/dL', lo: 0, hi: 100 },
  { key: 'hdl', label: 'HDL Cholesterol', unit: 'mg/dL', lo: 40, hi: 90 },
  { key: 'glucose', label: 'Fasting Glucose', unit: 'mg/dL', lo: 70, hi: 99 },
];

type LabDraw = { id: number; date: string; values: Record<string, number> };

export default function LabsScreen() {
  const { colors } = useTheme();
  const [draws, setDraws, hydrated] = usePersistentState<LabDraw[]>('labDraws', []);
  const [form, setForm] = useState<Record<string, string>>({});
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [refreshing, setRefreshing] = useState(false);

  // TODO: re-sync lab data from the backend here once it exists.
  const onRefresh = () => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 600);
  };

  const latest = useMemo(
    () => (draws.length ? [...draws].sort((a, b) => b.id - a.id)[0] : null),
    [draws],
  );

  const save = () => {
    const values: Record<string, number> = {};
    for (const m of MARKERS) {
      const v = parseFloat(form[m.key]);
      if (!isNaN(v)) values[m.key] = v;
    }
    if (Object.keys(values).length === 0) return;
    haptic('success');
    setDraws((prev) => [...prev, { id: Date.now(), date, values }]);
    setForm({});
  };

  if (!hydrated) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ListSkeleton rows={6} />
      </View>
    );
  }

  return (
    <ScreenScroll refreshing={refreshing} onRefresh={onRefresh}>
      {latest && (
        <View style={{ gap: 6 }}>
          <SectionLabel>
            Latest draw · {new Date(latest.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
          </SectionLabel>
          {MARKERS.filter((m) => latest.values[m.key] != null).map((m) => {
            const v = latest.values[m.key];
            const flagged = v < m.lo || v > m.hi;
            return (
              <Card key={m.key} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.markerName, { color: colors.white }]}>{m.label}</Text>
                  <Text style={[styles.markerRange, { color: colors.muted }]}>
                    Range {m.lo}–{m.hi} {m.unit}
                  </Text>
                </View>
                <Text style={[styles.markerVal, { color: flagged ? colors.red : colors.em }]}>
                  {v} {m.unit}
                </Text>
              </Card>
            );
          })}
        </View>
      )}

      <Card>
        <View style={{ gap: 12 }}>
          <Text style={[styles.cardTitle, { color: colors.white }]}>Log a new draw</Text>
          <TextField label="DRAW DATE" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" />
          {MARKERS.map((m) => (
            <TextField
              key={m.key}
              label={`${m.label.toUpperCase()} (${m.unit})`}
              value={form[m.key] ?? ''}
              onChangeText={(v) => setForm((p) => ({ ...p, [m.key]: v }))}
              keyboardType="decimal-pad"
              placeholder="—"
            />
          ))}
          <PrimaryButton label="Save draw" icon="save" onPress={save} />
        </View>
      </Card>

      {draws.length === 0 && (
        <EmptyState icon="activity" title="No bloodwork yet" sub="Log lab values and DOSR flags anything outside the reference range." />
      )}
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  markerName: { fontSize: 13, fontWeight: '700' },
  markerRange: { fontSize: 10.5, marginTop: 2 },
  markerVal: { fontSize: 14, fontWeight: '800' },
  cardTitle: { fontSize: 14, fontWeight: '800' },
});
