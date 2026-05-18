// Home tab — daily dashboard. Ported from the web build's Home (App.jsx.txt:3948).
// Reorderable sections (greeting / today / glance / log button), streak flame,
// scheduled-dose list and the dose-logging flow.
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../lib/ThemeContext';
import { useAppData } from '../../lib/AppDataContext';
import { computeStreak, getScheduledToday, type ScheduledItem } from '../../lib/streak';
import { haptic } from '../../lib/haptics';
import { DosrLogo, DosrWordmark } from '../../components/Brand';
import { Icon } from '../../components/Icon';
import { Mascot, MascotCorner } from '../../components/Mascot';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { StreakFlame, StreakDetailModal } from '../../components/StreakFlame';
import { LogModal, type LogModalPrefill } from '../../components/LogModal';
import { ListSkeleton } from '../../components/Skeleton';

// ISO-8601 week key — "YYYY-Www", used to dedupe distinct weeks.
function isoWeekKey(dateStr: string): string | null {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const weekNum = Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(weekNum).padStart(2, '0')}`;
}

export default function HomeScreen() {
  const { colors } = useTheme();
  const { doses, protocols, customCompounds, addDose, userName, homeSections, hydrated } =
    useAppData();

  const [streakOpen, setStreakOpen] = useState(false);
  const [logPrefill, setLogPrefill] = useState<LogModalPrefill | undefined>(undefined);

  const hour = new Date().getHours();
  const greeting =
    hour < 5 ? 'Late night'
    : hour < 12 ? 'Good morning'
    : hour < 17 ? 'Good afternoon'
    : hour < 22 ? 'Good evening'
    : 'Late night';

  const todayStr = new Date().toISOString().split('T')[0];
  const streak = useMemo(() => computeStreak(doses), [doses]);
  const scheduled = useMemo(() => getScheduledToday(protocols), [protocols]);

  const loggedTodaySet = useMemo(
    () => new Set(doses.filter((d) => d.date === todayStr).map((d) => d.peptide)),
    [doses, todayStr],
  );
  const pendingScheduled = scheduled.filter((s) => !loggedTodaySet.has(s.compound));
  const completedScheduled = scheduled.filter((s) => loggedTodaySet.has(s.compound));

  // Cumulative counters for the greeting caption.
  const totalDoses = doses.length;
  const weeksTracked = useMemo(() => {
    const weeks = new Set<string>();
    for (const d of doses) {
      const k = isoWeekKey(d.date);
      if (k) weeks.add(k);
    }
    return weeks.size;
  }, [doses]);
  const cyclesCompleted = useMemo(() => {
    if (!protocols.length) return 0;
    const now = Date.now();
    let n = 0;
    for (const stack of protocols) {
      if (!stack.weeks || !stack.startDate) continue;
      const endMs = new Date(stack.startDate).getTime() + stack.weeks * 7 * 86400000;
      if (isNaN(endMs) || endMs > now) continue;
      const compounds = new Set((stack.items || []).map((i) => i.compound));
      if (doses.some((d) => compounds.has(d.peptide))) n++;
    }
    return n;
  }, [protocols, doses]);

  const slotColor = (slot: string) =>
    slot === 'AM' ? '#fbbf24'
    : slot === 'PM' ? colors.violet
    : slot === 'AM/PM' ? colors.cyan
    : colors.mutedHi;

  const openLog = (prefill?: LogModalPrefill) => {
    haptic('medium');
    setLogPrefill(prefill ?? null);
  };

  // ── Section renderers ──────────────────────────────────────────────────────
  const renderGreeting = () => (
    <View key="greeting" style={styles.greeting}>
      <View style={styles.streakSlot}>
        <StreakFlame count={streak} onPress={() => setStreakOpen(true)} />
      </View>
      <Text style={[styles.greetingKicker, { color: colors.mutedHi }]}>
        {greeting.toUpperCase()}
      </Text>
      <Text style={[styles.greetingName, { color: colors.white }]}>{userName || 'Friend'}</Text>
      <View style={styles.counters}>
        <AnimatedNumber value={totalDoses} style={[styles.counterText, { color: colors.muted }]} />
        <Text style={[styles.counterText, { color: colors.muted }]}> doses · </Text>
        <AnimatedNumber value={weeksTracked} style={[styles.counterText, { color: colors.muted }]} />
        <Text style={[styles.counterText, { color: colors.muted }]}> weeks · </Text>
        <AnimatedNumber value={cyclesCompleted} style={[styles.counterText, { color: colors.muted }]} />
        <Text style={[styles.counterText, { color: colors.muted }]}> cycles</Text>
      </View>
    </View>
  );

  const renderPendingRow = (s: ScheduledItem) => (
    <View key={s.compound} style={[styles.doseRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={[styles.doseCheck, { borderColor: colors.border }]} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.doseName, { color: colors.white }]}>{s.compound}</Text>
        <Text style={[styles.doseMeta, { color: colors.mutedHi }]}>
          {s.dose} · {s.stackName}
        </Text>
      </View>
      {s.slot && s.slot !== 'anytime' && (
        <View style={[styles.slotPill, { borderColor: `${slotColor(s.slot)}55` }]}>
          <Text style={[styles.slotText, { color: slotColor(s.slot) }]}>{s.slot}</Text>
        </View>
      )}
      <Pressable
        onPress={() => openLog({ compound: s.compound, dose: s.dose })}
        style={[styles.logBtnSm, { backgroundColor: colors.emDim, borderColor: colors.emLine }]}
      >
        <Text style={[styles.logBtnSmText, { color: colors.em }]}>Log</Text>
      </Pressable>
    </View>
  );

  const renderCompletedRow = (s: ScheduledItem) => (
    <View
      key={s.compound}
      style={[styles.doseRow, { borderColor: colors.border, opacity: 0.55 }]}
    >
      <View style={[styles.doseCheckDone, { backgroundColor: colors.em }]}>
        <Icon name="check" size={11} color="#000" strokeWidth={3} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.doseNameDone, { color: colors.text }]}>{s.compound}</Text>
        <Text style={[styles.doseMeta, { color: colors.mutedHi }]}>Logged</Text>
      </View>
    </View>
  );

  const renderToday = () => (
    <View key="today">
      <View style={styles.sectionHead}>
        <Text style={[styles.sectionLabel, { color: colors.mutedHi }]}>TODAY</Text>
        {scheduled.length > 0 && (
          <Text style={[styles.sectionCount, { color: colors.mutedHi }]}>
            {completedScheduled.length}/{scheduled.length} done
          </Text>
        )}
      </View>
      {scheduled.length === 0 ? (
        <View style={[styles.restCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Mascot pose="idle" size={84} />
          <Text style={[styles.restTitle, { color: colors.text }]}>
            {protocols.length === 0 ? "I'll help you build your first stack." : 'Looks like a rest day.'}
          </Text>
          <Text style={[styles.restSub, { color: colors.mutedHi }]}>
            {protocols.length === 0
              ? "Tap below to start — I'll keep today's doses here once you do."
              : "I'll be here tomorrow when something's on the calendar."}
          </Text>
        </View>
      ) : (
        <View style={{ gap: 6 }}>
          {pendingScheduled.map(renderPendingRow)}
          {completedScheduled.map(renderCompletedRow)}
        </View>
      )}
    </View>
  );

  const renderGlance = () => (
    <View key="glance" style={[styles.glance, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={[styles.glanceLabel, { color: colors.mutedHi }]}>PENDING</Text>
      <View style={styles.glanceRow}>
        <AnimatedNumber
          value={pendingScheduled.length}
          style={[styles.glanceNum, { color: pendingScheduled.length > 0 ? colors.white : colors.em }]}
        />
        <Text style={[styles.glanceUnit, { color: colors.mutedHi }]}>
          {pendingScheduled.length === 1 ? 'dose' : 'doses'}
        </Text>
      </View>
      <Text style={[styles.glanceNote, { color: pendingScheduled.length > 0 ? colors.mutedHi : colors.em }]}>
        {pendingScheduled.length === 0 ? 'All done for today' : 'remaining today'}
      </Text>
    </View>
  );

  const renderLogButton = () => (
    <Pressable
      key="logbutton"
      onPress={() => openLog()}
      style={[styles.logButton, { backgroundColor: colors.em }]}
    >
      <Icon name="plus" size={26} color="#000" strokeWidth={2.8} />
      <Text style={styles.logButtonText}>Log dose</Text>
    </Pressable>
  );

  const sectionFor = (id: string) => {
    if (id === 'greeting') return renderGreeting();
    if (id === 'today') return renderToday();
    if (id === 'glance') return renderGlance();
    if (id === 'logbutton') return renderLogButton();
    return null;
  };

  const ordered = homeSections.filter((s) => s.visible !== false);

  if (!hydrated) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]} edges={['top']}>
        <ListSkeleton rows={5} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.brandRow}>
          <DosrLogo size={26} accent={colors.em} />
          <DosrWordmark size={14} color={colors.text} accent={colors.em} />
        </View>
        {ordered.map((s) => sectionFor(s.id))}
      </ScrollView>

      <MascotCorner />

      {streakOpen && (
        <StreakDetailModal count={streak} longest={streak} onClose={() => setStreakOpen(false)} />
      )}
      {logPrefill !== undefined && (
        <LogModal
          prefill={logPrefill}
          customCompounds={customCompounds}
          onClose={() => setLogPrefill(undefined)}
          onSave={(d) =>
            addDose({
              peptide: d.peptide,
              amount: d.amount,
              unit: d.unit,
              dose: `${d.amount}${d.unit}`,
              date: d.date,
              time: d.time,
              route: d.route,
              notes: d.notes,
            })
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { padding: 16, gap: 18, paddingBottom: 140 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: -6 },

  greeting: { position: 'relative', paddingTop: 10, paddingBottom: 4, alignItems: 'center', gap: 5 },
  streakSlot: { position: 'absolute', top: 0, right: 0 },
  greetingKicker: { fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  greetingName: { fontSize: 32, fontWeight: '800', letterSpacing: -1 },
  counters: { flexDirection: 'row', alignItems: 'baseline', marginTop: 2 },
  counterText: { fontSize: 10.5, fontWeight: '500' },

  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 9 },
  sectionLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 1.3 },
  sectionCount: { fontSize: 10.5, fontWeight: '500' },

  restCard: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 14, paddingHorizontal: 16, paddingTop: 20, paddingBottom: 24, alignItems: 'center', gap: 8 },
  restTitle: { fontSize: 13, fontWeight: '700', textAlign: 'center' },
  restSub: { fontSize: 11.5, lineHeight: 17, textAlign: 'center' },

  doseRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 11 },
  doseCheck: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5 },
  doseCheckDone: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  doseName: { fontSize: 13, fontWeight: '700' },
  doseNameDone: { fontSize: 12.5, fontWeight: '600', textDecorationLine: 'line-through' },
  doseMeta: { fontSize: 10.5, marginTop: 1 },
  slotPill: { borderWidth: 1, borderRadius: 5, paddingHorizontal: 7, paddingVertical: 2.5 },
  slotText: { fontSize: 9, fontWeight: '700', letterSpacing: 0.6 },
  logBtnSm: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  logBtnSmText: { fontSize: 11, fontWeight: '800' },

  glance: { borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 11 },
  glanceLabel: { fontSize: 9.5, fontWeight: '700', letterSpacing: 1 },
  glanceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 5 },
  glanceNum: { fontSize: 24, fontWeight: '800', letterSpacing: -0.7 },
  glanceUnit: { fontSize: 11, fontWeight: '600' },
  glanceNote: { fontSize: 10, marginTop: 3, fontWeight: '500' },

  logButton: { minHeight: 96, marginVertical: 4, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 6 },
  logButtonText: { color: '#000', fontSize: 18, fontWeight: '900', letterSpacing: -0.4 },
});
