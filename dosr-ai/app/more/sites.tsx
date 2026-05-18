// Injection Sites — rotation tracker. Ported from the web build's
// SiteTrackerScreen (App.jsx.txt:12357). The web BodyMap SVG is replaced with
// a tappable site list; rotation logic (rest days) is preserved.
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../lib/ThemeContext';
import { usePersistentState } from '../../lib/storage';
import { haptic } from '../../lib/haptics';
import { Card, EmptyState, ScreenScroll, SectionLabel } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { ListSkeleton } from '../../components/Skeleton';

type SiteLog = { id: number; siteId: string; date: string };

const SITES = [
  { id: 'abdomen-l', label: 'Abdomen — Left' },
  { id: 'abdomen-r', label: 'Abdomen — Right' },
  { id: 'thigh-l', label: 'Thigh — Left' },
  { id: 'thigh-r', label: 'Thigh — Right' },
  { id: 'glute-l', label: 'Glute — Left' },
  { id: 'glute-r', label: 'Glute — Right' },
  { id: 'delt-l', label: 'Delt — Left' },
  { id: 'delt-r', label: 'Delt — Right' },
];

const REST_DAYS = 7; // recommended rest before reusing a site

function daysSince(date: string) {
  return Math.floor((Date.now() - new Date(date).getTime()) / 86400000);
}

export default function SitesScreen() {
  const { colors } = useTheme();
  const [logs, setLogs, hydrated] = usePersistentState<SiteLog[]>('siteLogs', []);

  const lastUsed = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of logs) {
      const prev = map.get(l.siteId);
      if (!prev || l.date > prev) map.set(l.siteId, l.date);
    }
    return map;
  }, [logs]);

  const logSite = (siteId: string) => {
    haptic('medium');
    setLogs((prev) => [
      ...prev,
      { id: Date.now(), siteId, date: new Date().toISOString().split('T')[0] },
    ]);
  };

  // Recommend the site that has rested longest.
  const recommended = useMemo(() => {
    let best: string | null = null;
    let bestDays = -1;
    for (const s of SITES) {
      const last = lastUsed.get(s.id);
      const d = last ? daysSince(last) : 999;
      if (d > bestDays) {
        bestDays = d;
        best = s.id;
      }
    }
    return best;
  }, [lastUsed]);

  if (!hydrated) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ListSkeleton rows={6} />
      </View>
    );
  }

  return (
    <ScreenScroll>
      <Card>
        <Text style={[styles.recoLabel, { color: colors.mutedHi }]}>NEXT RECOMMENDED SITE</Text>
        <Text style={[styles.recoSite, { color: colors.em }]}>
          {SITES.find((s) => s.id === recommended)?.label ?? '—'}
        </Text>
        <Text style={[styles.recoNote, { color: colors.muted }]}>
          Rotate sites and rest each one ~{REST_DAYS} days to avoid scar tissue.
        </Text>
      </Card>

      <SectionLabel>All sites</SectionLabel>
      {SITES.map((s) => {
        const last = lastUsed.get(s.id);
        const since = last ? daysSince(last) : null;
        const rested = since == null || since >= REST_DAYS;
        return (
          <Card key={s.id} style={styles.row}>
            <View
              style={[
                styles.statusDot,
                { backgroundColor: rested ? colors.em : colors.amber },
              ]}
            />
            <View style={{ flex: 1 }}>
              <Text style={[styles.siteName, { color: colors.white }]}>{s.label}</Text>
              <Text style={[styles.siteMeta, { color: colors.mutedHi }]}>
                {since == null
                  ? 'Never used'
                  : since === 0
                    ? 'Used today'
                    : `${since} day${since === 1 ? '' : 's'} rest`}
              </Text>
            </View>
            <Pressable
              onPress={() => logSite(s.id)}
              style={[styles.logBtn, { backgroundColor: colors.emDim, borderColor: colors.emLine }]}
            >
              <Icon name="plus" size={13} color={colors.em} strokeWidth={2.6} />
              <Text style={[styles.logBtnText, { color: colors.em }]}>Log</Text>
            </Pressable>
          </Card>
        );
      })}

      {logs.length === 0 && (
        <EmptyState icon="rotate" title="Start rotating" sub="Log an injection site each time you dose to keep tissue healthy." />
      )}
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  recoLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  recoSite: { fontSize: 20, fontWeight: '800', marginTop: 4, letterSpacing: -0.4 },
  recoNote: { fontSize: 12, marginTop: 6, lineHeight: 17 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  statusDot: { width: 9, height: 9, borderRadius: 5 },
  siteName: { fontSize: 13.5, fontWeight: '700' },
  siteMeta: { fontSize: 11, marginTop: 1 },
  logBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  logBtnText: { fontSize: 11, fontWeight: '800' },
});
