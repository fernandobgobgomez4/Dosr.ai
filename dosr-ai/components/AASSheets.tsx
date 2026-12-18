// Steroid/SARM mode sheets (lab FX1FC5VGTKrscUjT5e7pUy):
// - AASLabsSheet: the markers this mode cares about, latest value each, the
//   lab's typical range, "talk to a doctor" past a guideline line. Never "you have X".
// - PhaseSheet: the user sets their phase (his call 11-04: manual, the app only
//   suggests) and the years of use from before DOSR-AI.
import React, { useMemo, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from './Pressable';
import { useTheme } from '../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TYPE } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { useAppData, useFoodSetup, useStack } from '../lib/AppDataContext';
import { parseLocalDate } from '../lib/dates';
import { BLOODWORK_PANELS, judgeMarker, rangeFor, rangeText, statusColor, statusLabel, type Marker, type MarkerMeta } from '../lib/bloodworkPanels';
import { DemographicsSheet } from './DemographicsSheet';
import { AAS_LAB_IDS, hctNote, PHASE_COLOR, PHASE_LABEL, type Phase } from '../lib/aasMode';
import { useOnAccent } from './nutrition/kit';

const MARKERS: Record<string, Marker> = Object.fromEntries(BLOODWORK_PANELS.flatMap((p) => p.markers).map((m) => [m.id, m]));
const fmtDay = (d: string) => parseLocalDate(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

function Sheet({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, { backgroundColor: colors.scrim }]} onPress={onClose} feel="none">
        <Pressable onPress={(e) => e.stopPropagation()} feel="none" style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Latest value of each marker across all draws (a draw rarely has everything). */
export function useLatestMarkers(ids: readonly string[]) {
  const { bloodworkDraws } = useStack();
  return useMemo(() => {
    const draws = [...(bloodworkDraws || [])].sort((a, b) => (a.date < b.date ? 1 : -1));
    const out: Record<string, { v: number; date: string; meta?: MarkerMeta }> = {};
    ids.forEach((id) => {
      const d = draws.find((x) => typeof x.values?.[id] === 'number');
      // meta = that draw's lab range for this result (E10), so it's judged the way Labs judges it.
      if (d) out[id] = { v: d.values[id], date: d.date, ...(d.meta?.[id] ? { meta: d.meta[id] } : {}) };
    });
    return out;
  }, [bloodworkDraws, ids]);
}

/**
 * Under a hematocrit line when the profile has no sex (E11): those lines are the women's 48/56 so a warning is
 * never missed, and this says how to get your own. Opens the same stats sheet Progress uses. Nothing when set.
 */
export function AddSexLine() {
  const { colors } = useTheme();
  const { setDemographics } = useAppData();
  const { demographics } = useFoodSetup();
  const [open, setOpen] = useState(false);
  if (demographics?.gender) return null;
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" hitSlop={8} style={{ minHeight: 32, justifyContent: 'center' }}>
        <Text style={[styles.w, { color: colors.mutedHi }]}>
          Lines for women until your sex is set · <Text style={{ color: colors.em, fontFamily: fonts.bold }}>Add your sex ›</Text>
        </Text>
      </Pressable>
      {open && (
        <DemographicsSheet
          initial={demographics}
          onClose={() => setOpen(false)}
          onSave={(d) => {
            setDemographics(d);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

export function AASLabsSheet({ onClose }: { onClose: () => void }) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills, by contrast (E14)
  const router = useRouter();
  const latest = useLatestMarkers(AAS_LAB_IDS);
  const sex = useFoodSetup().demographics?.gender ?? undefined;
  const dates = Object.values(latest).map((x) => x.date).sort();
  const last = dates[dates.length - 1];

  return (
    <Sheet onClose={onClose}>
      <Text style={[TYPE.sheetTitle, { color: colors.ink }]}>Steroid / SARM labs</Text>
      <Text style={[styles.sub, { color: colors.mutedHi }]}>
        {last ? `Latest values · newest draw ${fmtDay(last)}` : 'No results yet'} · your lab&apos;s range when the sheet had one, not a diagnosis
      </Text>
      <ScrollView style={{ maxHeight: 420, marginTop: SPACE.sm }}>
        {AAS_LAB_IDS.map((id) => {
          const m = MARKERS[id];
          if (!m) return null;
          const val = latest[id];
          const j = val ? judgeMarker(m, val.v, sex, val.meta) : null;
          const st = j?.status ?? null;
          const hct = id === 'hct' && val ? hctNote(val.v, sex, val.meta) : null;
          const color = hct ? (hct.tone === 'ok' ? colors.green : hct.tone === 'warn' ? colors.amber : colors.red) : st ? statusColor(st) : colors.muted;
          return (
            <View key={id} style={[styles.lab, { borderTopColor: colors.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.n, { color: colors.ink, flexShrink: 1 }]}>{m.name}</Text>
                <Text style={[styles.r, { color: colors.mutedHi }]}>
                  {rangeText(j ?? { status: null, ...(rangeFor(m, sex) ?? { kind: null }) }, m.unit)}
                </Text>
                {!!hct && <AddSexLine />}
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.v, { color: val ? color : colors.muted }]}>{val ? `${val.v} ${m.unit}` : '—'}</Text>
                <Text style={[styles.w, { color: val ? color : colors.muted }]}>{hct ? hct.text : st ? statusLabel(st) : val ? 'not judged' : 'not logged'}</Text>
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
        <Text style={[styles.btnText, { color: onAccent }]}>Add results</Text>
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
      <Text style={[TYPE.sheetTitle, { color: colors.ink }]}>Where are you now?</Text>
      <Text style={[styles.sub, { color: colors.mutedHi }]}>Your charts show each phase, so you can see before, during and after.</Text>
      <View style={{ gap: SPACE.sm, marginTop: SPACE.lg }}>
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
                <Text style={[styles.n, { color: colors.ink }]}>{PHASE_LABEL[o.p]}</Text>
                <Text style={[styles.r, { color: colors.mutedHi }]}>{o.s}</Text>
              </View>
              {on && <Text style={{ color: c, fontFamily: fonts.extrabold }}>✓</Text>}
            </Pressable>
          );
        })}
      </View>
      <View style={[styles.lab, { borderTopColor: colors.border, marginTop: SPACE.lg, alignItems: 'center' }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.n, { color: colors.ink }]}>Years of use before DOSR-AI</Text>
          <Text style={[styles.r, { color: colors.mutedHi }]}>Time on cycle, added up. A rough guess is fine.</Text>
        </View>
        <View style={[styles.stepper, { borderColor: colors.borderHi }]}>
          <Pressable onPress={() => step(-0.5)} style={styles.stepBtn}>
            <Text style={[styles.stepTxt, { color: colors.mutedHi }]}>−</Text>
          </Pressable>
          <Text style={[styles.stepVal, { color: colors.ink }]}>{priorYears}</Text>
          <Pressable onPress={() => step(0.5)} style={styles.stepBtn}>
            <Text style={[styles.stepTxt, { color: colors.mutedHi }]}>+</Text>
          </Pressable>
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' }, // + colors.scrim where it renders (E9)
  sheet: { borderWidth: 1, borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet, padding: SPACE.lg, paddingBottom: 34 /* own geometry: bottom clears the home indicator */ },
  sub: { fontSize: SIZE.sm, fontFamily: fonts.regular, marginTop: 2, lineHeight: 18 },
  lab: { flexDirection: 'row', gap: SPACE.sm, paddingVertical: SPACE.md, borderTopWidth: 1 },
  n: { fontSize: SIZE.sm, fontFamily: fonts.bold },
  r: { fontSize: SIZE.xs, fontFamily: fonts.mono, marginTop: 2 },
  v: { fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.mono },
  w: { fontSize: SIZE.xs, fontFamily: fonts.regular, marginTop: 2 },
  why: { fontSize: SIZE.sm, lineHeight: 18, fontFamily: fonts.regular, marginTop: SPACE.md },
  btn: { marginTop: SPACE.lg, height: 48, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontFamily: fonts.extrabold, fontSize: SIZE.md },
  opt: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.md },
  dot: { width: 10, height: 10, borderRadius: 5 },
  stepper: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: RADIUS.md },
  stepBtn: { paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm },
  stepTxt: { fontSize: SIZE.lg, fontFamily: fonts.extrabold },
  stepVal: { fontSize: 16, fontWeight: '700', fontFamily: fonts.mono, minWidth: 30, textAlign: 'center' }, // own geometry: the stepper's value cell; never shrinks
});
