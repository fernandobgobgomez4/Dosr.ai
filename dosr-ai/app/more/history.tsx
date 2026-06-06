// Dose History — every logged dose grouped by day, with stat tiles, an Edit
// Dose sheet, and CSV bulk import. Ported fresh from the web build's
// DoseLogScreen (App.jsx.txt:14193) and its EditDoseModal / CSVImportModal.
import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useTheme } from '../../lib/ThemeContext';
import { useAppData } from '../../lib/AppDataContext';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { haptic } from '../../lib/haptics';
import { fonts } from '../../lib/theme';
import { LIBRARY, CATEGORIES, ROUTES } from '../../lib/compounds';
import type { Dose } from '../../lib/streak';
import { Icon } from '../../components/Icon';
import { Mascot } from '../../components/Mascot';
import { CalendarView } from '../../components/CalendarView';

type CSVRow = {
  date: string;
  time: string;
  peptide: string;
  amount: string;
  unit: string;
  route: string;
  notes: string;
};

const UNITS = ['mcg', 'mg', 'g', 'IU', 'mL'];

const TEMPLATE =
  'date,time,compound,amount,unit,route,notes\n2025-01-15,08:00,BPC-157,250,mcg,SubQ,Morning dose\n2025-01-15,20:00,Ipamorelin,200,mcg,SubQ,Pre-bed';

// ── Free-tier history wall ────────────────────────────────────────────────────
// Entries OLDER than this many days are locked for free users (visible but grayed
// + content obscured). Paid users see everything. (Locked product spec — the same
// 30-day rule is mirrored in components/CalendarView.tsx for the calendar tab.)
const FREE_HISTORY_DAYS = 30;

// Local 'YYYY-MM-DD' for a Date (device-local, NOT UTC) so the wall lines up with
// the user's own calendar. Dose dates are stored in this format, so a lexical
// `date >= cutoff` comparison is correct.
function localDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// Oldest date a FREE user can view in full: local today minus 30 days.
function freeHistoryCutoff(): string {
  const d = new Date();
  d.setDate(d.getDate() - FREE_HISTORY_DAYS);
  return localDateStr(d);
}

// Tolerant CSV parse — naive split (no quoted commas), matches the web build.
function parseCSV(text: string): CSVRow[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) throw new Error('CSV needs a header row + at least one data row.');
  const header = lines[0].split(',').map((h) => h.trim().toLowerCase());
  for (const r of ['date', 'compound']) {
    if (!header.includes(r)) throw new Error(`Missing required column: ${r}`);
  }
  const idx = (col: string) => header.indexOf(col);
  return lines
    .slice(1)
    .map((line) => {
      const cols = line.split(',').map((c) => c.trim());
      return {
        date: cols[idx('date')] || new Date().toISOString().split('T')[0],
        time: idx('time') >= 0 ? cols[idx('time')] || '08:00' : '08:00',
        peptide: cols[idx('compound')] || '',
        amount: idx('amount') >= 0 ? cols[idx('amount')] : '',
        unit: idx('unit') >= 0 ? cols[idx('unit')] : 'mcg',
        route: idx('route') >= 0 ? cols[idx('route')] || 'SubQ' : 'SubQ',
        notes: idx('notes') >= 0 ? cols[idx('notes')] || '' : '',
      };
    })
    .filter((r) => r.peptide);
}

// ── Edit Dose bottom sheet ───────────────────────────────────────────────────
function EditDoseSheet({
  dose,
  onClose,
  onSave,
}: {
  dose: Dose;
  onClose: () => void;
  onSave: (patch: Partial<Dose>) => void;
}) {
  const { colors } = useTheme();
  const [f, setF] = useState({
    amount: dose.amount ?? '',
    unit: dose.unit ?? 'mcg',
    route: dose.route ?? 'SubQ',
    date: dose.date ?? '',
    time: dose.time ?? '',
    notes: dose.notes ?? '',
  });

  const IS = {
    width: '100%' as const,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 9,
    paddingVertical: 10,
    paddingHorizontal: 12,
    color: colors.white,
    fontSize: 13,
    fontFamily: fonts.regular,
    fontWeight: '500' as const,
  };
  const LS = {
    fontSize: 10,
    color: colors.mutedHi,
    fontWeight: '700' as const,
    fontFamily: fonts.bold,
    letterSpacing: 1,
    textTransform: 'uppercase' as const,
    marginBottom: 5,
  };

  const chip = (label: string, selected: boolean, onPress: () => void) => (
    <Pressable
      key={label}
      onPress={() => {
        haptic('tick');
        onPress();
      }}
      style={{
        backgroundColor: selected ? colors.emDim : colors.bg,
        borderWidth: 1,
        borderColor: selected ? colors.em : colors.border,
        borderRadius: 8,
        paddingVertical: 8,
        paddingHorizontal: 12,
      }}
    >
      <Text
        style={{
          fontSize: 12,
          fontWeight: '700',
          fontFamily: fonts.bold,
          color: selected ? colors.em : colors.text,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: colors.border,
              maxHeight: '85%',
            }}
          >
            <ScrollView
              contentContainerStyle={{ paddingTop: 22, paddingHorizontal: 20, paddingBottom: 28 }}
              keyboardShouldPersistTaps="handled"
            >
              <View
                style={{
                  width: 40,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: colors.border,
                  alignSelf: 'center',
                  marginBottom: 16,
                }}
              />
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  marginBottom: 16,
                }}
              >
                <View>
                  <Text
                    style={{
                      fontSize: 19,
                      fontWeight: '800',
                      color: colors.white,
                      fontFamily: fonts.bold,
                      letterSpacing: -0.475,
                    }}
                  >
                    Edit Dose
                  </Text>
                  <Text
                    style={{ fontSize: 11.5, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular }}
                  >
                    {dose.peptide}
                  </Text>
                </View>
                <Pressable
                  onPress={onClose}
                  style={{
                    backgroundColor: colors.sub,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 9,
                    width: 30,
                    height: 30,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="x" size={13} color={colors.muted} />
                </Pressable>
              </View>

              <View style={{ gap: 11 }}>
                <View>
                  <Text style={LS}>Amount</Text>
                  <TextInput
                    value={f.amount}
                    onChangeText={(v) => setF({ ...f, amount: v })}
                    keyboardType="decimal-pad"
                    placeholderTextColor={colors.muted}
                    style={IS}
                  />
                </View>
                <View>
                  <Text style={LS}>Unit</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {UNITS.map((u) => chip(u, f.unit === u, () => setF({ ...f, unit: u })))}
                  </View>
                </View>
                <View>
                  <Text style={LS}>Route</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {ROUTES.map((r) => chip(r, f.route === r, () => setF({ ...f, route: r })))}
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={LS}>Date</Text>
                    <TextInput
                      value={f.date}
                      onChangeText={(v) => setF({ ...f, date: v })}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={colors.muted}
                      style={IS}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={LS}>Time</Text>
                    <TextInput
                      value={f.time}
                      onChangeText={(v) => setF({ ...f, time: v })}
                      placeholder="HH:MM"
                      placeholderTextColor={colors.muted}
                      style={IS}
                    />
                  </View>
                </View>
                <View>
                  <Text style={LS}>Notes</Text>
                  <TextInput
                    value={f.notes}
                    onChangeText={(v) => setF({ ...f, notes: v })}
                    placeholder="Pre-workout, post-injury, etc."
                    placeholderTextColor={colors.muted}
                    multiline
                    style={[IS, { minHeight: 56, textAlignVertical: 'top' }]}
                  />
                </View>
                <Pressable
                  onPress={() => {
                    haptic('success');
                    onSave(f);
                  }}
                  style={{
                    backgroundColor: colors.em,
                    paddingVertical: 13,
                    borderRadius: 11,
                    alignItems: 'center',
                  }}
                >
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: '800',
                      fontFamily: fonts.bold,
                      color: '#000',
                      letterSpacing: -0.13,
                    }}
                  >
                    Save Changes
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── CSV import bottom sheet ──────────────────────────────────────────────────
function CSVImportSheet({
  onClose,
  onImport,
}: {
  onClose: () => void;
  onImport: (rows: CSVRow[]) => void;
}) {
  const { colors } = useTheme();
  const [stage, setStage] = useState<'pick' | 'preview'>('pick');
  const [rows, setRows] = useState<CSVRow[]>([]);
  const [filename, setFilename] = useState('');
  const [error, setError] = useState('');
  const [showTemplate, setShowTemplate] = useState(false);

  const pickFile = async () => {
    setError('');
    haptic('light');
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
      if (res.canceled) return;
      const asset = res.assets[0];
      setFilename(asset.name);
      const text = await FileSystem.readAsStringAsync(asset.uri);
      const parsed = parseCSV(text);
      if (parsed.length === 0) {
        setError("I couldn't find any valid rows in that CSV. Mind double-checking the file?");
        haptic('error');
        return;
      }
      setRows(parsed);
      setStage('preview');
      haptic('medium');
    } catch (err: any) {
      setError(err?.message || "I couldn't parse that CSV. Try re-exporting it?");
      haptic('error');
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            borderWidth: 1,
            borderColor: colors.border,
            maxHeight: '88%',
          }}
        >
          <ScrollView
            contentContainerStyle={{ paddingTop: 22, paddingHorizontal: 20, paddingBottom: 28 }}
            keyboardShouldPersistTaps="handled"
          >
            <View
              style={{
                width: 40,
                height: 4,
                borderRadius: 2,
                backgroundColor: colors.border,
                alignSelf: 'center',
                marginBottom: 16,
              }}
            />
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                marginBottom: 14,
              }}
            >
              <View>
                <Text
                  style={{
                    fontSize: 11,
                    color: colors.mutedHi,
                    fontWeight: '600',
                    fontFamily: fonts.bold,
                    letterSpacing: 1.1,
                    textTransform: 'uppercase',
                  }}
                >
                  Bulk import
                </Text>
                <Text
                  style={{
                    fontSize: 19,
                    fontWeight: '800',
                    color: colors.white,
                    fontFamily: fonts.bold,
                    letterSpacing: -0.475,
                    marginTop: 2,
                  }}
                >
                  {stage === 'pick' ? 'Upload CSV' : `Review ${rows.length} doses`}
                </Text>
              </View>
              <Pressable
                onPress={onClose}
                style={{
                  backgroundColor: colors.sub,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 9,
                  width: 30,
                  height: 30,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="x" size={13} color={colors.muted} />
              </Pressable>
            </View>

            {stage === 'pick' && (
              <>
                <View
                  style={{
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 11,
                    paddingVertical: 12,
                    paddingHorizontal: 13,
                    marginBottom: 11,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      color: colors.mutedHi,
                      fontWeight: '700',
                      fontFamily: fonts.bold,
                      letterSpacing: 0.88,
                      textTransform: 'uppercase',
                      marginBottom: 6,
                    }}
                  >
                    Required columns
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.text, fontFamily: fonts.mono, lineHeight: 17.6 }}>
                    <Text style={{ color: colors.em, fontWeight: '700' }}>date</Text> ·{' '}
                    <Text style={{ color: colors.em, fontWeight: '700' }}>compound</Text> · time ·
                    amount · unit · route · notes
                  </Text>
                  <Text
                    style={{ fontSize: 10, color: colors.mutedHi, fontFamily: fonts.regular, marginTop: 5, lineHeight: 15 }}
                  >
                    Header row required. <Text style={{ color: colors.em }}>date</Text> and{' '}
                    <Text style={{ color: colors.em }}>compound</Text> are required; others are
                    optional with sensible defaults.
                  </Text>
                </View>

                <Pressable
                  onPress={pickFile}
                  style={{ backgroundColor: colors.em, borderRadius: 11, paddingVertical: 14, alignItems: 'center' }}
                >
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: '800',
                      fontFamily: fonts.bold,
                      color: '#000',
                      letterSpacing: -0.13,
                    }}
                  >
                    Choose CSV file
                  </Text>
                </Pressable>

                {!!error && (
                  <View
                    style={{
                      marginTop: 11,
                      backgroundColor: 'rgba(251,113,133,0.1)',
                      borderWidth: 1,
                      borderColor: 'rgba(251,113,133,0.3)',
                      borderRadius: 9,
                      paddingVertical: 9,
                      paddingHorizontal: 11,
                      flexDirection: 'row',
                      alignItems: 'flex-start',
                      gap: 7,
                    }}
                  >
                    <Icon name="warn" size={12} color="#fb7185" />
                    <Text
                      style={{ flex: 1, fontSize: 11, color: '#fb7185', fontFamily: fonts.regular, fontWeight: '600', lineHeight: 15.4 }}
                    >
                      {error}
                    </Text>
                  </View>
                )}

                <Pressable
                  onPress={() => {
                    haptic('tick');
                    setShowTemplate((s) => !s);
                  }}
                  style={{
                    marginTop: 14,
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 9,
                    paddingVertical: 9,
                    paddingHorizontal: 11,
                  }}
                >
                  <Text style={{ fontSize: 11, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold }}>
                    {showTemplate ? 'Hide example template' : 'Show example template'}
                  </Text>
                  {showTemplate && (
                    <Text
                      style={{
                        fontSize: 10,
                        color: colors.text,
                        fontFamily: fonts.mono,
                        marginTop: 8,
                        lineHeight: 15.5,
                        fontWeight: '500',
                      }}
                    >
                      {TEMPLATE}
                    </Text>
                  )}
                </Pressable>
              </>
            )}

            {stage === 'preview' && (
              <>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 9,
                    paddingVertical: 10,
                    paddingHorizontal: 12,
                    backgroundColor: colors.emDim,
                    borderWidth: 1,
                    borderColor: colors.emLine,
                    borderRadius: 11,
                    marginBottom: 14,
                  }}
                >
                  <Icon name="check" size={14} color={colors.em} strokeWidth={2.5} />
                  <Text style={{ flex: 1, fontSize: 11.5, color: colors.em, fontFamily: fonts.bold, fontWeight: '700' }}>
                    {filename} · {rows.length} valid {rows.length === 1 ? 'row' : 'rows'}
                  </Text>
                </View>

                <View style={{ gap: 5, marginBottom: 14 }}>
                  {rows.slice(0, 50).map((r, i) => (
                    <View
                      key={i}
                      style={{
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: 9,
                        paddingVertical: 9,
                        paddingHorizontal: 11,
                      }}
                    >
                      <View
                        style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
                      >
                        <Text style={{ fontSize: 12, color: colors.white, fontWeight: '700', fontFamily: fonts.bold }}>
                          {r.peptide}
                        </Text>
                        <Text style={{ fontSize: 10.5, color: colors.em, fontWeight: '700', fontFamily: fonts.mono }}>
                          {r.amount}
                          {r.unit}
                        </Text>
                      </View>
                      <Text
                        style={{ fontSize: 10, color: colors.mutedHi, fontFamily: fonts.mono, marginTop: 2, fontWeight: '500' }}
                      >
                        {r.date} · {r.time} · {r.route}
                      </Text>
                    </View>
                  ))}
                  {rows.length > 50 && (
                    <Text
                      style={{
                        fontSize: 10.5,
                        color: colors.mutedHi,
                        textAlign: 'center',
                        paddingVertical: 8,
                        fontFamily: fonts.mono,
                      }}
                    >
                      + {rows.length - 50} more not shown
                    </Text>
                  )}
                </View>

                <View style={{ flexDirection: 'row', gap: 7 }}>
                  <Pressable
                    onPress={() => {
                      haptic('tick');
                      setStage('pick');
                    }}
                    style={{
                      flex: 1,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: 11,
                      paddingVertical: 12,
                      alignItems: 'center',
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '700', fontFamily: fonts.bold, color: colors.text }}>
                      Back
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      haptic('success');
                      onImport(rows);
                    }}
                    style={{ flex: 2, backgroundColor: colors.em, borderRadius: 11, paddingVertical: 12, alignItems: 'center' }}
                  >
                    <Text
                      style={{
                        fontSize: 12.5,
                        fontWeight: '800',
                        fontFamily: fonts.bold,
                        color: '#000',
                        letterSpacing: -0.125,
                      }}
                    >
                      Import {rows.length} {rows.length === 1 ? 'dose' : 'doses'}
                    </Text>
                  </Pressable>
                </View>
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// ── Screen ───────────────────────────────────────────────────────────────────
export default function DoseLogScreen() {
  const { colors } = useTheme();
  const { doses, removeDose, editDose, addDose } = useAppData();
  const { isPaid, presentPaywall } = useRevenueCat();
  // Free-tier history wall cutoff (local today − 30 days). Stable for the session.
  const historyCutoff = useMemo(() => freeHistoryCutoff(), []);
  const [editing, setEditing] = useState<Dose | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [tab, setTab] = useState<'history' | 'calendar'>('history');

  const grouped = useMemo(() => {
    return doses.reduce<Record<string, Dose[]>>((acc, d) => {
      const k = d.date || new Date().toISOString().split('T')[0];
      if (!acc[k]) acc[k] = [];
      acc[k].push(d);
      return acc;
    }, {});
  }, [doses]);
  const sortedDates = Object.keys(grouped).sort().reverse();

  const stats = [
    { l: 'Total', v: doses.length, c: colors.em },
    {
      l: 'This week',
      v: doses.filter((d) => new Date(d.date || 0) > new Date(Date.now() - 7 * 864e5)).length,
      c: colors.cyan,
    },
    {
      l: 'Today',
      v: doses.filter((d) => (d.date || '').startsWith(new Date().toISOString().split('T')[0]))
        .length,
      c: colors.amber,
    },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 120, gap: 13 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 }}>
          <View>
            <Text
              style={{
                fontSize: 11,
                color: colors.mutedHi,
                fontWeight: '600',
                fontFamily: fonts.bold,
                letterSpacing: 1.1,
                textTransform: 'uppercase',
              }}
            >
              History
            </Text>
            <Text
              style={{
                fontSize: 28,
                fontWeight: '800',
                color: colors.white,
                fontFamily: fonts.bold,
                lineHeight: 30.8,
                marginTop: 3,
                letterSpacing: -0.84,
              }}
            >
              Dose Log
            </Text>
          </View>
          <Pressable
            onPress={() => {
              haptic('light');
              setShowImport(true);
            }}
            style={{
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 9,
              paddingVertical: 7,
              paddingHorizontal: 11,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <Icon name="plus" size={11} color={colors.text} strokeWidth={2.2} />
            <Text style={{ fontSize: 11, fontWeight: '700', fontFamily: fonts.bold, color: colors.text, letterSpacing: -0.06 }}>
              Import CSV
            </Text>
          </Pressable>
        </View>

        {/* History / Calendar tab strip */}
        <View
          style={{
            flexDirection: 'row',
            gap: 4,
            backgroundColor: colors.card,
            padding: 4,
            borderRadius: 11,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          {(['history', 'calendar'] as const).map((t) => {
            const active = tab === t;
            return (
              <Pressable
                key={t}
                onPress={() => {
                  haptic('tick');
                  setTab(t);
                }}
                style={{
                  flex: 1,
                  backgroundColor: active ? colors.em : 'transparent',
                  borderRadius: 8,
                  paddingVertical: 9,
                  alignItems: 'center',
                }}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: '700',
                    fontFamily: fonts.bold,
                    color: active ? '#000' : colors.mutedHi,
                  }}
                >
                  {t === 'history' ? 'History' : 'Calendar'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {tab === 'history' && (
          <View style={{ gap: 13 }}>
            {/* Summary stats */}
        <View style={{ flexDirection: 'row', gap: 7 }}>
          {stats.map((s) => (
            <View
              key={s.l}
              style={{
                flex: 1,
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: 11,
                paddingVertical: 10,
                paddingHorizontal: 8,
                alignItems: 'center',
              }}
            >
              <Text
                style={{
                  fontSize: 9,
                  color: colors.mutedHi,
                  fontWeight: '700',
                  fontFamily: fonts.bold,
                  letterSpacing: 0.9,
                  textTransform: 'uppercase',
                }}
              >
                {s.l}
              </Text>
              <Text
                style={{ fontSize: 18, fontWeight: '800', color: s.c, marginTop: 4, fontFamily: fonts.bold, letterSpacing: -0.45 }}
              >
                {s.v}
              </Text>
            </View>
          ))}
        </View>

        {sortedDates.length === 0 ? (
          <View
            style={{
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.border,
              borderStyle: 'dashed',
              borderRadius: 14,
              paddingTop: 22,
              paddingHorizontal: 16,
              paddingBottom: 26,
              alignItems: 'center',
            }}
          >
            <View style={{ marginBottom: 10 }}>
              <Mascot pose="idle" size={84} />
            </View>
            <Text
              style={{ fontSize: 13, color: colors.text, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.13, textAlign: 'center' }}
            >
              Log your first dose and I&apos;ll start from there.
            </Text>
            <Text
              style={{ fontSize: 11.5, color: colors.mutedHi, marginTop: 3, fontFamily: fonts.regular, lineHeight: 17.25, textAlign: 'center' }}
            >
              Use the Log button on Home — everything you record shows up in this history.
            </Text>
          </View>
        ) : (
          sortedDates.map((date) => {
            const locked = !isPaid && date < historyCutoff;
            const dayCount = grouped[date].length;
            // Locked day: header + count stay (you see THAT entries exist), but the
            // content is obscured, Edit/Delete are removed, and the whole group taps
            // through to the paywall.
            if (locked) {
              return (
                <Pressable
                  key={date}
                  onPress={() => {
                    haptic('light');
                    presentPaywall();
                  }}
                  style={{ gap: 7 }}
                >
                  <Text
                    style={{
                      fontSize: 10,
                      color: colors.muted,
                      fontWeight: '700',
                      fontFamily: fonts.bold,
                      letterSpacing: 1.2,
                      textTransform: 'uppercase',
                      paddingLeft: 2,
                    }}
                  >
                    {new Date(date).toLocaleDateString('en-US', {
                      weekday: 'long',
                      month: 'short',
                      day: 'numeric',
                    })}{' '}
                    · {dayCount} dose{dayCount > 1 ? 's' : ''}
                  </Text>
                  <View style={{ gap: 6 }}>
                    {grouped[date].map((d) => (
                      <View
                        key={d.id}
                        style={{
                          backgroundColor: colors.card,
                          borderWidth: 1,
                          borderColor: colors.border,
                          borderRadius: 11,
                          paddingVertical: 11,
                          paddingHorizontal: 12,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 10,
                          opacity: 0.5,
                        }}
                      >
                        <Text style={{ fontSize: 13 }}>🔒</Text>
                        <View style={{ flex: 1, gap: 6 }}>
                          <View style={{ height: 9, width: '55%', borderRadius: 4, backgroundColor: colors.sub }} />
                          <View style={{ height: 8, width: '35%', borderRadius: 4, backgroundColor: colors.sub }} />
                        </View>
                      </View>
                    ))}
                  </View>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      backgroundColor: colors.emDim,
                      borderWidth: 1,
                      borderColor: colors.emLine,
                      borderRadius: 10,
                      paddingVertical: 8,
                    }}
                  >
                    <Text style={{ fontSize: 11 }}>🔒</Text>
                    <Text
                      style={{
                        fontSize: 11.5,
                        color: colors.em,
                        fontWeight: '700',
                        fontFamily: fonts.bold,
                        letterSpacing: 0.3,
                      }}
                    >
                      Unlock with Pro
                    </Text>
                  </View>
                </Pressable>
              );
            }
            return (
            <View key={date} style={{ gap: 7 }}>
              <Text
                style={{
                  fontSize: 10,
                  color: colors.mutedHi,
                  fontWeight: '700',
                  fontFamily: fonts.bold,
                  letterSpacing: 1.2,
                  textTransform: 'uppercase',
                  paddingLeft: 2,
                }}
              >
                {new Date(date).toLocaleDateString('en-US', {
                  weekday: 'long',
                  month: 'short',
                  day: 'numeric',
                })}{' '}
                · {grouped[date].length} dose{grouped[date].length > 1 ? 's' : ''}
              </Text>
              <View style={{ gap: 6 }}>
                {grouped[date].map((d) => {
                  const compound = LIBRARY.find((c) => c.name === d.peptide);
                  const barColor = compound
                    ? CATEGORIES.find((c) => c.id === compound.cat)?.c ?? colors.muted
                    : colors.muted;
                  return (
                    <View
                      key={d.id}
                      style={{
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: 11,
                        paddingVertical: 11,
                        paddingHorizontal: 12,
                        overflow: 'hidden',
                      }}
                    >
                      <View
                        style={{
                          position: 'absolute',
                          left: 0,
                          top: 11,
                          bottom: 11,
                          width: 3,
                          backgroundColor: barColor,
                          borderTopRightRadius: 2,
                          borderBottomRightRadius: 2,
                          opacity: 0.85,
                        }}
                      />
                      <View
                        style={{
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          paddingLeft: 7,
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text
                            style={{
                              fontSize: 13,
                              fontWeight: '700',
                              color: colors.white,
                              fontFamily: fonts.bold,
                              letterSpacing: -0.13,
                            }}
                          >
                            {d.peptide}
                          </Text>
                          <Text
                            style={{
                              fontSize: 10.5,
                              color: colors.mutedHi,
                              marginTop: 2,
                              fontFamily: fonts.mono,
                              fontWeight: '500',
                            }}
                          >
                            {d.amount}
                            {d.unit} · {d.route || 'SubQ'} · {d.time}
                          </Text>
                          {!!d.notes && (
                            <Text
                              style={{
                                fontSize: 10.5,
                                color: colors.text,
                                marginTop: 5,
                                fontFamily: fonts.regular,
                                fontStyle: 'italic',
                                opacity: 0.8,
                              }}
                            >
                              &quot;{d.notes}&quot;
                            </Text>
                          )}
                        </View>
                        <View style={{ flexDirection: 'row', gap: 4 }}>
                          <Pressable onPress={() => setEditing(d)} style={{ padding: 5 }}>
                            <Icon name="edit" size={13} color={colors.mutedHi} strokeWidth={2} />
                          </Pressable>
                          <Pressable
                            onPress={() => {
                              haptic('light');
                              removeDose(d.id);
                            }}
                            style={{ padding: 5 }}
                          >
                            <Icon name="x" size={13} color={colors.muted} />
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
            );
          })
        )}
          </View>
        )}

        {tab === 'calendar' && <CalendarView />}
      </ScrollView>

      {editing && (
        <EditDoseSheet
          dose={editing}
          onClose={() => setEditing(null)}
          onSave={(patch) => {
            editDose(editing.id, patch);
            setEditing(null);
          }}
        />
      )}
      {showImport && (
        <CSVImportSheet
          onClose={() => setShowImport(false)}
          onImport={(rows) => {
            const base = Date.now();
            rows.forEach((r, i) => addDose({ ...r, id: base + i }));
            setShowImport(false);
            haptic('medium');
          }}
        />
      )}
    </SafeAreaView>
  );
}
