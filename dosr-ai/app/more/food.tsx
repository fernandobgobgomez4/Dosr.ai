// Nutrition — food logging, macro totals vs goals, water tracking. Ported
// from the web build's NutritionScreen (App.jsx.txt:9905).
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../lib/ThemeContext';
import { usePersistentState } from '../../lib/storage';
import { haptic } from '../../lib/haptics';
import { Card, EmptyState, PrimaryButton, ScreenScroll, SectionLabel, TextField } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { ListSkeleton } from '../../components/Skeleton';

type FoodLog = { id: number; date: string; name: string; cal: number; p: number; c: number; f: number };
type Goals = { cal: number; p: number; c: number; f: number };

const num = (s: string) => {
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
};
const todayStr = () => new Date().toISOString().split('T')[0];

function Ring({ label, value, goal, unit }: { label: string; value: number; goal: number; unit: string }) {
  const { colors } = useTheme();
  const pct = goal > 0 ? Math.min(100, (value / goal) * 100) : 0;
  const over = value > goal && goal > 0;
  return (
    <View style={[styles.macro, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={[styles.macroLabel, { color: colors.mutedHi }]}>{label}</Text>
      <Text style={[styles.macroVal, { color: over ? colors.amber : colors.white }]}>
        {Math.round(value)}
        <Text style={[styles.macroGoal, { color: colors.muted }]}>
          /{goal}{unit}
        </Text>
      </Text>
      <View style={[styles.track, { backgroundColor: colors.bg }]}>
        <View
          style={[styles.fill, { width: `${pct}%`, backgroundColor: over ? colors.amber : colors.em }]}
        />
      </View>
    </View>
  );
}

export default function FoodScreen() {
  const { colors } = useTheme();
  const [logs, setLogs, hydrated] = usePersistentState<FoodLog[]>('nutritionLogs', []);
  const [goals, setGoals] = usePersistentState<Goals>('nutritionGoals', {
    cal: 2200,
    p: 165,
    c: 220,
    f: 70,
  });
  const [water, setWater] = usePersistentState<{ id: number; date: string }[]>('water', []);
  const [editGoals, setEditGoals] = useState(false);
  const [goalForm, setGoalForm] = useState<Record<string, string>>({});

  const [name, setName] = useState('');
  const [cal, setCal] = useState('');
  const [p, setP] = useState('');
  const [c, setC] = useState('');
  const [f, setF] = useState('');

  const today = todayStr();
  const todayLogs = useMemo(() => logs.filter((l) => l.date === today), [logs, today]);
  const totals = useMemo(
    () =>
      todayLogs.reduce(
        (acc, l) => ({ cal: acc.cal + l.cal, p: acc.p + l.p, c: acc.c + l.c, f: acc.f + l.f }),
        { cal: 0, p: 0, c: 0, f: 0 },
      ),
    [todayLogs],
  );
  const waterToday = water.filter((w) => w.date === today).length;

  const addFood = () => {
    if (!name.trim()) return;
    haptic('medium');
    setLogs((prev) => [
      ...prev,
      { id: Date.now(), date: today, name: name.trim(), cal: num(cal), p: num(p), c: num(c), f: num(f) },
    ]);
    setName('');
    setCal('');
    setP('');
    setC('');
    setF('');
  };

  const saveGoals = () => {
    haptic('success');
    setGoals({
      cal: num(goalForm.cal) || goals.cal,
      p: num(goalForm.p) || goals.p,
      c: num(goalForm.c) || goals.c,
      f: num(goalForm.f) || goals.f,
    });
    setEditGoals(false);
  };

  if (!hydrated) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ListSkeleton rows={5} />
      </View>
    );
  }

  return (
    <ScreenScroll>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Ring label="CAL" value={totals.cal} goal={goals.cal} unit="" />
        <Ring label="PROTEIN" value={totals.p} goal={goals.p} unit="g" />
        <Ring label="CARBS" value={totals.c} goal={goals.c} unit="g" />
        <Ring label="FAT" value={totals.f} goal={goals.f} unit="g" />
      </View>

      <Pressable
        onPress={() => {
          setGoalForm({
            cal: String(goals.cal),
            p: String(goals.p),
            c: String(goals.c),
            f: String(goals.f),
          });
          setEditGoals((v) => !v);
        }}
      >
        <Text style={[styles.editGoals, { color: colors.mutedHi }]}>
          {editGoals ? 'Cancel' : 'Edit macro goals'}
        </Text>
      </Pressable>
      {editGoals && (
        <Card>
          <View style={{ gap: 10 }}>
            {(['cal', 'p', 'c', 'f'] as const).map((k) => (
              <TextField
                key={k}
                label={{ cal: 'CALORIES', p: 'PROTEIN (g)', c: 'CARBS (g)', f: 'FAT (g)' }[k]}
                value={goalForm[k] ?? ''}
                onChangeText={(v) => setGoalForm((pr) => ({ ...pr, [k]: v }))}
                keyboardType="number-pad"
              />
            ))}
            <PrimaryButton label="Save goals" icon="save" onPress={saveGoals} />
          </View>
        </Card>
      )}

      {/* Water */}
      <Card style={styles.waterRow}>
        <Icon name="droplet" size={20} color={colors.cyan} filled />
        <View style={{ flex: 1 }}>
          <Text style={[styles.waterTitle, { color: colors.white }]}>Water</Text>
          <Text style={[styles.waterSub, { color: colors.mutedHi }]}>{waterToday} cups today</Text>
        </View>
        <Pressable
          onPress={() => {
            haptic('light');
            setWater((prev) => [...prev, { id: Date.now(), date: today }]);
          }}
          style={[styles.waterBtn, { backgroundColor: colors.emDim, borderColor: colors.emLine }]}
        >
          <Icon name="plus" size={14} color={colors.em} strokeWidth={2.6} />
        </Pressable>
      </Card>

      {/* Add food */}
      <Card>
        <View style={{ gap: 10 }}>
          <Text style={[styles.cardTitle, { color: colors.white }]}>Log food</Text>
          <TextField label="FOOD" value={name} onChangeText={setName} placeholder="Chicken & rice" />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <TextField label="CAL" value={cal} onChangeText={setCal} keyboardType="number-pad" placeholder="0" />
            </View>
            <View style={{ flex: 1 }}>
              <TextField label="P" value={p} onChangeText={setP} keyboardType="number-pad" placeholder="0" />
            </View>
            <View style={{ flex: 1 }}>
              <TextField label="C" value={c} onChangeText={setC} keyboardType="number-pad" placeholder="0" />
            </View>
            <View style={{ flex: 1 }}>
              <TextField label="F" value={f} onChangeText={setF} keyboardType="number-pad" placeholder="0" />
            </View>
          </View>
          <PrimaryButton label="Add to today" icon="plus" onPress={addFood} />
        </View>
      </Card>

      <SectionLabel>Today&apos;s log</SectionLabel>
      {todayLogs.length === 0 ? (
        <EmptyState icon="flask" title="Nothing logged today" sub="Add meals to track macros against your goals." />
      ) : (
        todayLogs.map((l) => (
          <Card key={l.id} style={styles.foodRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.foodName, { color: colors.white }]}>{l.name}</Text>
              <Text style={[styles.foodMacros, { color: colors.mutedHi }]}>
                {l.cal} cal · {l.p}p · {l.c}c · {l.f}f
              </Text>
            </View>
            <Pressable
              onPress={() => {
                haptic('soft');
                setLogs((prev) => prev.filter((x) => x.id !== l.id));
              }}
              hitSlop={8}
              style={[styles.del, { borderColor: colors.border }]}
            >
              <Icon name="x" size={13} color={colors.muted} />
            </Pressable>
          </Card>
        ))
      )}
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  macro: { flex: 1, borderWidth: 1, borderRadius: 12, padding: 9, gap: 5 },
  macroLabel: { fontSize: 8.5, fontWeight: '700', letterSpacing: 0.5 },
  macroVal: { fontSize: 15, fontWeight: '800' },
  macroGoal: { fontSize: 9, fontWeight: '600' },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 2 },
  editGoals: { fontSize: 12, fontWeight: '600', textAlign: 'center', marginTop: -4 },
  waterRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  waterTitle: { fontSize: 13.5, fontWeight: '700' },
  waterSub: { fontSize: 11, marginTop: 1 },
  waterBtn: { width: 34, height: 34, borderRadius: 9, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 14, fontWeight: '800' },
  foodRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  foodName: { fontSize: 13, fontWeight: '700' },
  foodMacros: { fontSize: 11, marginTop: 2 },
  del: { width: 30, height: 30, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
