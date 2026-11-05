// Steroid/SARM mode sheets (lab FX1FC5VGTKrscUjT5e7pUy):
// - AASLabsSheet: the markers this mode cares about, latest value each, the
//   lab's typical range, "talk to a doctor" past a guideline line. Never "you have X".
// - PhaseSheet: the user sets their phase (his call 11-04: manual, the app only
//   suggests) and the years of use from before DOSR-AI.
import React, { useMemo } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from './Pressable';
import { useTheme } from '../lib/ThemeContext';
import { fonts, TYPE } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { useAppData } from '../lib/AppDataContext';
import { parseLocalDate } from '../lib/dates';
import { BLOODWORK_PANELS, markerStatus, statusColor, statusLabel, type Marker } from '../lib/bloodworkPanels';
import { AAS_LAB_IDS, hctNote, PHASE_COLOR, PHASE_LABEL, type Phase } from '../lib/aasMode';

const MARKERS: Record<string, Marker> = Object.fromEntries(BLOODWORK_PANELS.flatMap((p) => p.markers).map((m) => [m.id, m]));
const fmtDay = (d: string) => parseLocalDate(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

function Sheet({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} feel="none">
        <Pressable onPress={(e) => e.stopPropagation()} feel="none" style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Latest value of each marker across all draws (a draw rarely has everything). */
export function useLatestMarkers(ids: readonly string[]) {
  const { bloodworkDraws } = useAppData();
  return useMemo(() => {
    const draws = [...(bloodworkDraws || [])].sort((a, b) => (a.date < b.date ? 1 : -1));
    const out: Record<string, { v: number; date: string }> = {};
    ids.forEach((id) => {
      const d = draws.find((x) => typeof x.values?.[id] === 'number');
      if (d) out[id] = { v: d.values[id], date: d.date };
    });
    return out;
  }, [bloodworkDraws, ids]);
}

export function AASLabsSheet({ onClose }: { onClose: () => void }) {
  const { colors } = useTheme();
  const router = useRouter();
  const latest = useLatestMarkers(AAS_LAB_IDS);
  const dates = Object.values(latest).map((x) => x.date).sort();
  const last = dates[dates.length - 1];

  return (
    <Sheet onClose={onClose}>
      <Text style={[TYPE.sheetTitle, { color: colors.white }]}>Steroid / SARM labs</Text>
      <Text style={[styles.sub, { color: colors.mutedHi }]}>
        {last ? `Latest values · newest draw ${fmtDay(last)}` : 'No results yet'} · typical lab ranges, not a diagnosis
      </Text>
      <ScrollView style={{ maxHeight: 420, marginTop: 8 }}>
        {AAS_LAB_IDS.map((id) => {
          const m = MARKERS[id];
          if (!m) return null;
          const val = latest[id];
          const st = val ? markerStatus(val.v, m.range) : null;
          const hct = id === 'hct' && val ? hctNote(val.v) : null;
          const color = hct ? (hct.tone === 'ok' ? '#10b981' : hct.tone === 'warn' ? '#f59e0b' : '#ef4444') : st ? statusColor(st) : colors.muted;
          return (
            <View key={id} style={[styles.lab, { borderTopColor: colors.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.n, { color: colors.white }]}>{m.name}</Text>
                <Text style={[styles.r, { color: colors.mutedHi }]}>
                  range {m.range[0]}–{m.range[1]} {m.unit}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.v, { color: val ? color : colors.muted }]}>{val ? `${val.v} ${m.unit}` : '—'}</Text>
                <Text style={[styles.w, { color: val ? color : colors.muted }]}>{hct ? hct.text : st ? statusLabel(st) : 'not logged'}</Text>
              </View>
            </View>
          );
        })}
      </ScrollView>
      <Text style={[styles.why, { color: colors.mutedHi }]}>
        Past a guideline line, the app says &quot;talk to a doctor&quot;. It never tells you what you have, and never what to take.
      </Text>
      <Pressable
        onPress={() => {
          onClose();
          router.push('/more/labs' as never);
        }}
        style={[styles.btn, { backgroundColor: colors.em }]}
      >
        <Text style={styles.btnText}>Add results</Text>
      </Pressable>
    </Sheet>
  );
}

export function PhaseSheet({
  phase,
  priorYears,
  onPick,
  onPriorYears,
  onClose,
}: {
  phase: Phase;
  priorYears: number;
  onPick: (p: Phase) => void;
  onPriorYears: (n: number) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const OPTS: { p: Phase; s: string }[] = [
    { p: 'on', s: 'Currently using' },
    { p: 'coming', s: 'Stopped recently, recovering' },
    { p: 'off', s: 'Not using' },
  ];
  const step = (d: number) => {
    haptic('tick');
    onPriorYears(Math.round((priorYears + d) * 2) / 2);
  };
  return (
    <Sheet onClose={onClose}>
      <Text style={[TYPE.sheetTitle, { color: colors.white }]}>Where are you now?</Text>
      <Text style={[styles.sub, { color: colors.mutedHi }]}>Your charts show each phase, so you can see before, during and after.</Text>
      <View style={{ gap: 8, marginTop: 14 }}>
        {OPTS.map((o) => {
          const on = o.p === phase;
          const c = PHASE_COLOR[o.p];
          return (
            <Pressable
              key={o.p}
              onPress={() => {
                haptic('light');
                if (!on) onPick(o.p);
                onClose();
              }}
              style={[styles.opt, { borderColor: on ? c : colors.borderHi, backgroundColor: on ? `${c}1f` : colors.cardHi }]}
            >
              <View style={[styles.dot, { backgroundColor: c }]} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.n, { color: colors.white }]}>{PHASE_LABEL[o.p]}</Text>
                <Text style={[styles.r, { color: colors.mutedHi }]}>{o.s}</Text>
              </View>
              {on && <Text style={{ color: c, fontFamily: fonts.extrabold, fontWeight: '800' }}>✓</Text>}
            </Pressable>
          );
        })}
      </View>
      <View style={[styles.lab, { borderTopColor: colors.border, marginTop: 14, alignItems: 'center' }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.n, { color: colors.white }]}>Years of use before DOSR-AI</Text>
          <Text style={[styles.r, { color: colors.mutedHi }]}>Time on cycle, added up. A rough guess is fine.</Text>
        </View>
        <View style={[styles.stepper, { borderColor: colors.borderHi }]}>
          <Pressable onPress={() => step(-0.5)} style={styles.stepBtn}>
            <Text style={[styles.stepTxt, { color: colors.mutedHi }]}>−</Text>
          </Pressable>
          <Text style={[styles.stepVal, { color: colors.white }]}>{priorYears}</Text>
          <Pressable onPress={() => step(0.5)} style={styles.stepBtn}>
            <Text style={[styles.stepTxt, { color: colors.mutedHi }]}>+</Text>
          </Pressable>
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet: { borderWidth: 1, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18, paddingBottom: 34 },
  sub: { fontSize: 12.5, fontFamily: fonts.regular, marginTop: 2, lineHeight: 17 },
  lab: { flexDirection: 'row', gap: 10, paddingVertical: 10, borderTopWidth: 1 },
  n: { fontSize: 13.5, fontWeight: '700', fontFamily: fonts.bold },
  r: { fontSize: 10.5, fontFamily: fonts.mono, marginTop: 2 },
  v: { fontSize: 13, fontWeight: '700', fontFamily: fonts.mono },
  w: { fontSize: 11, fontFamily: fonts.regular, marginTop: 2 },
  why: { fontSize: 12, lineHeight: 17, fontFamily: fonts.regular, marginTop: 10 },
  btn: { marginTop: 14, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  btnText: { color: '#000', fontFamily: fonts.extrabold, fontWeight: '800', fontSize: 15 },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 12, padding: 12 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  stepper: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 12 },
  stepBtn: { paddingHorizontal: 12, paddingVertical: 8 },
  stepTxt: { fontSize: 18, fontWeight: '800', fontFamily: fonts.extrabold },
  stepVal: { fontSize: 16, fontWeight: '700', fontFamily: fonts.mono, minWidth: 30, textAlign: 'center' },
});
