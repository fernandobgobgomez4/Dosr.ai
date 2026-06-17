// Log Dose modal — bottom sheet for recording an administration. Ported from
// the web build (App.jsx.txt:4888). The web <input type="date"> is now a native
// date picker (@react-native-community/datetimepicker); time remains a plain
// TextInput.
import React, { useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTheme } from '../lib/ThemeContext';
import { haptic } from '../lib/haptics';
import { fonts } from '../lib/theme';
import { LIBRARY, CATEGORIES, ROUTES, type Compound } from '../lib/compounds';
import type { CustomCompound, Protocol } from '../lib/AppDataContext';
import { Icon } from './Icon';
import { Sparkles } from './Sparkles';
import { DatePickerField } from './DatePickerField';
import { TimePickerField, nowHHMM } from './TimePickerField';
import { INJECTION_SITES } from '../lib/sites';

const UNITS = ['mcg', 'mg', 'g', 'IU', 'mL'];

export type LogModalPrefill = { compound?: string; dose?: string } | null;

type LogForm = {
  peptide: string;
  amount: string;
  unit: string;
  date: string;
  time: string;
  route: string;
  siteId?: string; // chosen injection site (SubQ/IM only) — also logs to Sites
  notes: string;
};

export function LogModal({
  onClose,
  onSave,
  customCompounds = [],
  protocols = [],
  prefill = null,
}: {
  onClose: () => void;
  onSave: (dose: LogForm & { id: number }) => void;
  customCompounds?: CustomCompound[];
  protocols?: Protocol[];
  prefill?: LogModalPrefill;
}) {
  const { colors } = useTheme();
  const t0 = new Date();
  const today = `${t0.getFullYear()}-${String(t0.getMonth() + 1).padStart(2, '0')}-${String(t0.getDate()).padStart(2, '0')}`;

  const parsedPrefill = useMemo(() => {
    if (!prefill) return {};
    const m = prefill.dose?.match(/(\d+(?:\.\d+)?)\s*(mcg|mg|g|IU|mL)/i);
    const all = [...LIBRARY, ...customCompounds];
    const c = prefill.compound ? all.find((x) => x.name === prefill.compound) : null;
    return {
      peptide: prefill.compound || '',
      amount: m ? m[1] : '',
      unit: m ? m[2] : 'mcg',
      // Default the route to how the compound is defined (its library/custom
      // route), not always SubQ.
      route: (c as any)?.route || 'SubQ',
    };
  }, [prefill, customCompounds]);

  const [f, setF] = useState<LogForm>({
    peptide: '',
    amount: '',
    unit: 'mcg',
    date: today,
    time: nowHHMM(),
    route: 'SubQ',
    notes: '',
    ...parsedPrefill,
  });
  const [done, setDone] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState('');

  const set = (k: keyof LogForm) => (v: string) => setF((p) => ({ ...p, [k]: v }));

  const allCompounds: (Compound | CustomCompound)[] = useMemo(
    () => [...LIBRARY, ...customCompounds],
    [customCompounds],
  );
  const filtered = useMemo(() => {
    if (!search) return allCompounds.slice(0, 40);
    const q = search.toLowerCase();
    return allCompounds
      .filter(
        (c: any) =>
          c.name.toLowerCase().includes(q) || (c.cls || '').toLowerCase().includes(q),
      )
      .slice(0, 30);
  }, [search, allCompounds]);

  const pickCompound = (c: any) => {
    haptic('light');
    setF((p) => ({ ...p, peptide: c.name, unit: c.unit || p.unit, route: c.route || p.route }));
    setPickerOpen(false);
    setSearch('');
  };

  // Compounds from the user's saved stacks (each carries the dose they set when
  // adding it). Picking one auto-fills the dose + the compound's route.
  const stackPicks = useMemo(
    () =>
      (protocols || []).flatMap((pr) =>
        (pr.items || [])
          .filter((it) => it && it.compound)
          .map((it) => ({ compound: it.compound, dose: it.dose || '', stackName: pr.name })),
      ),
    [protocols],
  );
  const pickStackItem = (compound: string, dose: string) => {
    haptic('light');
    const m = dose.match(/(\d+(?:\.\d+)?)\s*(mcg|mg|g|IU|mL)/i);
    const c = allCompounds.find((x) => x.name === compound);
    setF((p) => ({
      ...p,
      peptide: compound,
      amount: m ? m[1] : p.amount,
      unit: m ? m[2] : (c as any)?.unit || p.unit,
      route: (c as any)?.route || p.route,
    }));
    setPickerOpen(false);
    setSearch('');
  };

  const save = () => {
    if (!f.peptide || !f.amount) return;
    haptic('double');
    setDone(true);
    // Let the celebration land — confetti runs 1.8s; close just after it
    // settles instead of cutting it off mid-air.
    setTimeout(() => {
      onSave({ id: Date.now(), ...f });
      onClose();
    }, 2000);
  };

  const selected = f.peptide ? allCompounds.find((c) => c.name === f.peptide) : null;
  const canSave = !!f.peptide && !!f.amount;

  // Guard accidental dismissal (backdrop tap / hardware back) when the form has
  // unsaved input. After a successful save (`done`) we close without prompting.
  const isDirty = !!f.peptide || !!f.amount || !!f.notes.trim();
  const requestClose = () => {
    if (done || !isDirty) {
      onClose();
      return;
    }
    Alert.alert(
      'Discard this log?',
      'You have unsaved changes. Closing now will lose what you entered.',
      [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: onClose },
      ],
    );
  };

  // Category metadata for the selected-compound card's accent stripe + kicker.
  const selMeta = selected ? CATEGORIES.find((cat) => cat.id === (selected as any).cat) : null;
  const selColor = selected
    ? (selected as any).custom
      ? colors.violet
      : selMeta?.c || colors.em
    : colors.em;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={requestClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={styles.backdrop} onPress={requestClose}>
          <Pressable
            style={[
              styles.sheet,
              pickerOpen && styles.sheetTall,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={[styles.grabber, { backgroundColor: colors.border }]} />

            {pickerOpen ? (
              <View style={{ flex: 1 }}>
                <View style={styles.pickerHeader}>
                  <Pressable
                    onPress={() => setPickerOpen(false)}
                    hitSlop={8}
                    style={[styles.pickerBack, { backgroundColor: colors.sub, borderColor: colors.border }]}
                  >
                    <Icon name="chevL" size={18} color={colors.mutedHi} />
                  </Pressable>
                  <View
                    style={[styles.searchBox, { backgroundColor: colors.bg, borderColor: colors.border }]}
                  >
                    <Icon name="search" size={16} color={colors.mutedHi} />
                    <TextInput
                      autoFocus
                      value={search}
                      onChangeText={setSearch}
                      placeholder="Search compounds…"
                      placeholderTextColor={colors.muted}
                      style={[styles.searchInput, { color: colors.white }]}
                    />
                    {!!search && (
                      <Pressable onPress={() => setSearch('')} hitSlop={8}>
                        <Icon name="x" size={14} color={colors.muted} />
                      </Pressable>
                    )}
                  </View>
                </View>
                <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 12 }}>
                {!search && stackPicks.length > 0 && (
                  <>
                    <Text style={[styles.sectionLabel, { color: colors.mutedHi }]}>From your stacks</Text>
                    {stackPicks.map((it, i) => (
                      <Pressable
                        key={`${it.stackName}-${it.compound}-${i}`}
                        onPress={() => pickStackItem(it.compound, it.dose)}
                        style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border }]}
                      >
                        <View style={[styles.dot, { backgroundColor: colors.em }]} />
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.rowName, { color: colors.white }]}>{it.compound}</Text>
                          <Text style={[styles.rowMeta, { color: colors.mutedHi }]}>{it.stackName}</Text>
                        </View>
                        {!!it.dose && <Text style={[styles.rowDose, { color: colors.em }]}>{it.dose}</Text>}
                      </Pressable>
                    ))}
                    <Text style={[styles.sectionLabel, { color: colors.mutedHi }]}>Full library</Text>
                  </>
                )}
                {filtered.map((c: any) => {
                  const meta = CATEGORIES.find((cat) => cat.id === c.cat);
                  const dot = c.custom ? colors.violet : meta?.c || colors.muted;
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() => pickCompound(c)}
                      style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border }]}
                    >
                      <View style={[styles.dot, { backgroundColor: dot }]} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowName, { color: colors.white }]}>{c.name}</Text>
                        <Text style={[styles.rowMeta, { color: colors.mutedHi }]}>
                          {(meta?.l || c.cat)} · {c.cls} · {c.unit}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
                {filtered.length === 0 && (
                  <Text style={[styles.empty, { color: colors.muted }]}>
                    No compounds match &quot;{search}&quot;
                  </Text>
                )}
              </ScrollView>
            </View>
          ) : done ? (
            <View style={styles.doneWrap}>
              <View style={styles.confetti} pointerEvents="none">
                <Sparkles count={20} duration={1800} colors={[colors.em, colors.emHi, '#fbbf24', colors.cyan]} />
              </View>
              <View style={[styles.checkCircle, { backgroundColor: colors.em }]}>
                <Icon name="check" size={28} color="#000" strokeWidth={3} />
              </View>
              <Text style={[styles.doneTitle, { color: colors.white }]}>Nice work!</Text>
              <Text style={[styles.doneSub, { color: colors.em }]}>+1 dose · streak extended</Text>
            </View>
          ) : (
            <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 540 }}>
              <View style={styles.header}>
                <View>
                  <Text style={[styles.title, { color: colors.white }]}>Log Dose</Text>
                  <Text style={[styles.subtitle, { color: colors.mutedHi }]}>
                    Record your administration
                  </Text>
                </View>
                <Pressable
                  onPress={onClose}
                  hitSlop={6}
                  style={[styles.closeX, { backgroundColor: colors.sub, borderColor: colors.border }]}
                >
                  <Icon name="x" size={14} color={colors.muted} />
                </Pressable>
              </View>

              {/* Compound picker — empty CTA vs. selected card with category accent */}
              {!selected ? (
                <Pressable
                  onPress={() => setPickerOpen(true)}
                  style={[styles.emptyCompound, { backgroundColor: colors.cardHi, borderColor: colors.emLine }]}
                >
                  <View style={[styles.compoundIcon, { backgroundColor: colors.emDim, borderColor: colors.emLine }]}>
                    <Icon name="vial" size={20} color={colors.em} strokeWidth={2} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.compoundName, { color: colors.white }]}>Pick a compound</Text>
                    <Text style={[styles.compoundMeta, { color: colors.mutedHi }]}>
                      200+ compounds — peptides, SARMs, GLP-1s, vitamins
                    </Text>
                  </View>
                  <Icon name="chevR" size={15} color={colors.mutedHi} />
                </Pressable>
              ) : (
                <View style={[styles.selCompound, { backgroundColor: colors.cardHi, borderColor: `${selColor}66` }]}>
                  <View style={[styles.selStripe, { backgroundColor: selColor }]} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.selKicker, { color: selColor }]}>
                      {selMeta?.l || (selected as any).cat}
                    </Text>
                    <Text style={[styles.selName, { color: colors.white }]}>{selected.name}</Text>
                    <Text style={[styles.selMeta, { color: colors.mutedHi }]}>
                      {selected.cls} · {selected.unit}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => setPickerOpen(true)}
                    hitSlop={6}
                    style={[styles.changeBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                  >
                    <Text style={[styles.changeText, { color: colors.text }]}>Change</Text>
                  </Pressable>
                </View>
              )}

              {/* Dose amount + unit */}
              <Text style={[styles.label, { color: colors.mutedHi }]}>DOSE</Text>
              <View style={[styles.doseRow, { backgroundColor: colors.bg, borderColor: colors.border }]}>
                <TextInput
                  value={f.amount}
                  onChangeText={set('amount')}
                  placeholder="0"
                  placeholderTextColor={colors.muted}
                  keyboardType="decimal-pad"
                  style={[styles.doseInput, { color: colors.white }]}
                />
                <View style={[styles.unitGroup, { backgroundColor: colors.surface }]}>
                  {UNITS.map((u) => {
                    const active = f.unit === u;
                    return (
                      <Pressable
                        key={u}
                        onPress={() => setF((p) => ({ ...p, unit: u }))}
                        hitSlop={6}
                        style={[styles.unitPill, active && { backgroundColor: colors.em }]}
                      >
                        <Text style={[styles.unitText, { color: active ? '#000' : colors.mutedHi }]}>
                          {u}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Route */}
              <Text style={[styles.label, { color: colors.mutedHi }]}>ROUTE</Text>
              <View style={styles.routeGrid}>
                {ROUTES.slice(0, 8).map((r) => {
                  const active = f.route === r;
                  return (
                    <Pressable
                      key={r}
                      onPress={() => setF((p) => ({ ...p, route: r, siteId: undefined }))}
                      hitSlop={6}
                      style={[
                        styles.routePill,
                        {
                          backgroundColor: active ? colors.emDim : colors.bg,
                          borderColor: active ? colors.emLine : colors.border,
                        },
                      ]}
                    >
                      <Text style={[styles.routeText, { color: active ? colors.em : colors.mutedHi }]}>
                        {r}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Injection site — only for SubQ / IM, optional. Logging with a
                  site also records it on the Sites page + that site's history. */}
              {(f.route === 'SubQ' || f.route === 'IM') && (
                <>
                  <Text style={[styles.label, { color: colors.mutedHi }]}>INJECTION SITE (OPTIONAL)</Text>
                  <View style={styles.siteGrid}>
                    {INJECTION_SITES.filter((s) => s.route === f.route).map((s) => {
                      const active = f.siteId === s.id;
                      return (
                        <Pressable
                          key={s.id}
                          onPress={() => setF((p) => ({ ...p, siteId: active ? undefined : s.id }))}
                          hitSlop={6}
                          style={[
                            styles.sitePill,
                            {
                              backgroundColor: active ? colors.emDim : colors.bg,
                              borderColor: active ? colors.emLine : colors.border,
                            },
                          ]}
                        >
                          <Text
                            numberOfLines={1}
                            style={[styles.siteText, { color: active ? colors.em : colors.mutedHi }]}
                          >
                            {s.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              )}

              {/* Date + time — tap to pick, no typing. Time defaults to now. */}
              <View style={styles.dtRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: colors.mutedHi }]}>DATE</Text>
                  <DatePickerField value={f.date} onChange={set('date')} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: colors.mutedHi }]}>TIME</Text>
                  <TimePickerField value={f.time} onChange={set('time')} />
                </View>
              </View>

              {/* Notes */}
              <Text style={[styles.label, { color: colors.mutedHi }]}>NOTES (OPTIONAL)</Text>
              <TextInput
                value={f.notes}
                onChangeText={set('notes')}
                placeholder="Pre-workout, post-injury, batch ref…"
                placeholderTextColor={colors.muted}
                multiline
                style={[
                  styles.notes,
                  { backgroundColor: colors.bg, borderColor: colors.border, color: colors.white },
                ]}
              />

              <Pressable
                onPress={save}
                disabled={!canSave}
                style={[
                  styles.saveBtn,
                  { backgroundColor: canSave ? colors.em : colors.sub },
                ]}
              >
                {canSave && <Icon name="check" size={15} color="#000" strokeWidth={3} />}
                <Text style={[styles.saveText, { color: canSave ? '#000' : colors.muted }]}>
                  {!f.peptide ? 'Pick a compound first' : !f.amount ? 'Enter a dose' : 'Save dose'}
                </Text>
              </Pressable>
            </ScrollView>
          )}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 32 },
  // Picker mode: a tall sheet so the search stays pinned at the top and a long
  // list of compounds is visible above the keyboard (KeyboardAvoidingView lifts
  // it clear).
  sheetTall: { height: '88%', paddingBottom: 12 },
  grabber: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  title: { fontSize: 20, fontWeight: '800', letterSpacing: -0.4, fontFamily: fonts.bold },
  subtitle: { fontSize: 12, marginTop: 2, fontFamily: fonts.regular },
  closeX: { width: 40, height: 40, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pickerHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  pickerBack: { width: 40, height: 44, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  searchBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderRadius: 11, paddingHorizontal: 13, minHeight: 44 },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 15, fontFamily: fonts.regular },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 13, marginBottom: 7 },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  rowName: { fontSize: 14, fontWeight: '700', fontFamily: fonts.bold },
  rowMeta: { fontSize: 11, marginTop: 2, fontFamily: fonts.regular },
  rowDose: { fontSize: 11.5, fontFamily: fonts.mono, fontWeight: '700' },
  sectionLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', marginTop: 8, marginBottom: 8, fontFamily: fonts.bold },
  empty: { padding: 24, textAlign: 'center', fontSize: 12, fontFamily: fonts.regular },
  emptyCompound: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderStyle: 'dashed', borderRadius: 14, padding: 14, marginBottom: 14 },
  compoundIcon: { width: 42, height: 42, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  compoundName: { fontSize: 13, fontWeight: '800', fontFamily: fonts.bold },
  compoundMeta: { fontSize: 11, marginTop: 2, fontFamily: fonts.regular },
  selCompound: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, paddingVertical: 13, paddingLeft: 17, paddingRight: 14, marginBottom: 14, overflow: 'hidden' },
  selStripe: { position: 'absolute', left: 0, top: 13, bottom: 13, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  selKicker: { fontSize: 9.5, fontWeight: '700', letterSpacing: 1.14, textTransform: 'uppercase', fontFamily: fonts.bold },
  selName: { fontSize: 15.5, fontWeight: '800', letterSpacing: -0.23, marginTop: 2, fontFamily: fonts.bold },
  selMeta: { fontSize: 10.5, marginTop: 2, fontFamily: fonts.regular },
  changeBtn: { borderWidth: 1, borderRadius: 9, paddingVertical: 12, paddingHorizontal: 16, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  changeText: { fontSize: 14, fontWeight: '700', fontFamily: fonts.bold },
  label: { fontSize: 10, fontWeight: '700', letterSpacing: 1, marginBottom: 6, marginTop: 4, fontFamily: fonts.bold },
  doseRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 11, paddingLeft: 14, paddingRight: 4, paddingVertical: 4, marginBottom: 4 },
  doseInput: { flex: 1, fontSize: 24, fontWeight: '800', paddingVertical: 10, fontFamily: fonts.bold },
  unitGroup: { flexDirection: 'row', gap: 3, borderRadius: 8, padding: 3 },
  unitPill: { borderRadius: 6, paddingHorizontal: 12, paddingVertical: 9 },
  unitText: { fontSize: 11, fontWeight: '800', fontFamily: fonts.bold },
  routeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 4 },
  routePill: { width: '23.5%', borderWidth: 1, borderRadius: 8, paddingVertical: 9, alignItems: 'center' },
  routeText: { fontSize: 11, fontWeight: '700', fontFamily: fonts.bold },
  siteGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 4 },
  sitePill: { width: '48.5%', borderWidth: 1, borderRadius: 8, paddingVertical: 9, paddingHorizontal: 12 },
  siteText: { fontSize: 10.5, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.05 },
  dtRow: { flexDirection: 'row', gap: 9 },
  dtBox: { flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderRadius: 11, paddingHorizontal: 11 },
  dtInput: { flex: 1, fontSize: 12.5, fontWeight: '600', paddingVertical: 10, fontFamily: fonts.mono },
  notes: { borderWidth: 1, borderRadius: 9, padding: 11, fontSize: 13, minHeight: 56, textAlignVertical: 'top', fontFamily: fonts.regular },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 13, paddingVertical: 16, minHeight: 52, marginTop: 14 },
  saveText: { fontSize: 15, fontWeight: '800', fontFamily: fonts.bold },
  doneWrap: { alignItems: 'center', paddingVertical: 32, gap: 14 },
  confetti: { position: 'absolute', top: 60, left: '50%', width: 0, height: 0 },
  checkCircle: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  doneTitle: { fontSize: 18, fontWeight: '800', letterSpacing: -0.4, fontFamily: fonts.bold },
  doneSub: { fontSize: 12, fontWeight: '600', fontFamily: fonts.bold },
});
