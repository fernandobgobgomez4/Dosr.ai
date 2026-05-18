// Dose History — every logged dose grouped by day, with search, delete and
// pull-to-refresh. Ported from the web build's HistoryScreen / DoseLogScreen
// (App.jsx.txt:18112, 14193).
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTheme } from '../../lib/ThemeContext';
import { useAppData } from '../../lib/AppDataContext';
import { haptic } from '../../lib/haptics';
import { Card, EmptyState, ScreenScroll, SectionLabel, StatTile } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { ListSkeleton } from '../../components/Skeleton';
import type { Dose } from '../../lib/streak';

function dayLabel(date: string) {
  const d = new Date(date);
  const today = new Date().toISOString().split('T')[0];
  const yest = new Date(Date.now() - 86400000).toISOString().split('T')[0];
  if (date === today) return 'Today';
  if (date === yest) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export default function HistoryScreen() {
  const { colors } = useTheme();
  const { doses, removeDose, hydrated } = useAppData();
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  // Data is on-device, so "refresh" just re-confirms the view.
  // TODO: re-sync from the backend here once it exists.
  const onRefresh = () => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 600);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return doses;
    return doses.filter(
      (d) =>
        d.peptide.toLowerCase().includes(q) ||
        (d.notes ?? '').toLowerCase().includes(q) ||
        (d.route ?? '').toLowerCase().includes(q),
    );
  }, [doses, query]);

  const groups = useMemo(() => {
    const byDay = new Map<string, Dose[]>();
    [...filtered]
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
      .forEach((d) => {
        const list = byDay.get(d.date) || [];
        list.push(d);
        byDay.set(d.date, list);
      });
    return [...byDay.entries()];
  }, [filtered]);

  if (!hydrated) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ListSkeleton rows={6} />
      </View>
    );
  }

  return (
    <ScreenScroll refreshing={refreshing} onRefresh={onRefresh}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <StatTile label="Total doses" value={`${doses.length}`} accent />
        <StatTile label="Days logged" value={`${groups.length}`} />
      </View>

      <View style={[styles.searchBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Icon name="search" size={15} color={colors.mutedHi} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search compound, route or notes…"
          placeholderTextColor={colors.muted}
          style={{ flex: 1, color: colors.white, fontSize: 14, paddingVertical: 10 }}
        />
        {query.length > 0 && (
          <Pressable onPress={() => setQuery('')} hitSlop={8}>
            <Icon name="x" size={14} color={colors.muted} />
          </Pressable>
        )}
      </View>

      {groups.length === 0 ? (
        <EmptyState
          icon="clock"
          title={query ? 'No matching doses' : 'No doses yet'}
          sub={
            query
              ? 'Try a different compound name or clear the search.'
              : 'Logged doses from Home will show up here, grouped by day.'
          }
        />
      ) : (
        groups.map(([date, list]) => (
          <View key={date} style={{ gap: 6 }}>
            <SectionLabel>{dayLabel(date)}</SectionLabel>
            {list.map((d) => (
              <Card key={d.id} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.name, { color: colors.white }]}>{d.peptide}</Text>
                  <Text style={[styles.meta, { color: colors.mutedHi }]}>
                    {d.dose || `${d.amount ?? ''}${d.unit ?? ''}`}
                    {d.route ? ` · ${d.route}` : ''}
                    {d.time ? ` · ${d.time}` : ''}
                  </Text>
                  {d.notes ? <Text style={[styles.notes, { color: colors.muted }]}>{d.notes}</Text> : null}
                </View>
                <Pressable
                  onPress={() => {
                    haptic('soft');
                    removeDose(d.id);
                  }}
                  hitSlop={8}
                  style={[styles.del, { borderColor: colors.border }]}
                >
                  <Icon name="x" size={13} color={colors.muted} />
                </Pressable>
              </Card>
            ))}
          </View>
        ))
      )}
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 11, paddingHorizontal: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontSize: 13.5, fontWeight: '700' },
  meta: { fontSize: 11, marginTop: 2 },
  notes: { fontSize: 11, marginTop: 3, fontStyle: 'italic' },
  del: { width: 30, height: 30, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
