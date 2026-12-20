// Dose History — every logged dose grouped by day, with stat tiles, an Edit
// Dose sheet, and CSV bulk import. Ported fresh from the web build's
// DoseLogScreen (App.jsx.txt:14193) and its EditDoseModal / CSVImportModal.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { listLayout } from '../../lib/motionAnims';
import {
  useVials } from '../../lib/useVials';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  SectionList,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Pressable } from '../../components/Pressable';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useTheme, PartScope, useNeutralTheme } from '../../lib/ThemeContext';
import { CARD_DEPTH, heroGlow } from '../../lib/depth';
import { useDoses, useFoodLogs, useLiftSessions, useWaterCount } from '../../lib/AppDataContext';
import { haptic } from '../../lib/haptics';
import { MOTION } from '../../lib/motion';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { LIBRARY, CATEGORIES, ROUTES } from '../../lib/compounds';
import { INJECTION_SITES, takesSpot, siteLogForDose, siteLogIdForDose } from '../../lib/sites';
import { PinsMap } from '../../components/pins/PinsMap';
import { doseKey, legacyDoseKey, sameCompound } from '../../lib/vials';
import { undoable } from '../../lib/dialogs';
import { localDateStr, parseLocalDate, shiftDays } from '../../lib/dates';
import type { Dose } from '../../lib/streak';
import { Backdrop } from '../../components/Backdrop';
import { HistorySwitch } from '../../components/HistorySwitch';
import { HistoryHome } from '../../components/history/HistoryHome';
import { NewHere } from '../../components/NewHere';
import { Icon } from '../../components/Icon';
import { Mascot } from '../../components/Mascot';
import { CalendarView } from '../../components/CalendarView';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { DatePickerField } from '../../components/DatePickerField';
import { TimePickerField } from '../../components/TimePickerField';
import { commaToDot } from '../../lib/numericField';

import { AppTextInput, fieldStyle, fieldLabel } from '../../components/Input';
import { useOnAccent, inkOn } from '../../components/nutrition/kit';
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

// Split one CSV line into fields, honouring RFC-4180 quoting: fields may be
// wrapped in double quotes, contain commas inside the quotes, and use "" for a
// literal quote. Without this, any exported "notes" cell with a comma would
// shift every following column.
function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++; // consume the escaped quote
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

// Tolerant CSV parse. Strips a UTF-8 BOM (Excel/Sheets exports prepend one,
// which otherwise corrupts the first header cell and fails the required-column
// check) and uses splitCsvLine so quoted commas don't break alignment.
// Required columns: date + compound; the rest are optional with defaults.
function parseCSV(text: string): CSVRow[] {
  const clean = text.replace(/^﻿/, '');
  const lines = clean.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) throw new Error('CSV needs a header row + at least one data row.');
  const header = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  for (const r of ['date', 'compound']) {
    if (!header.includes(r)) throw new Error(`Missing required column: ${r}`);
  }
  const idx = (col: string) => header.indexOf(col);
  return lines
    .slice(1)
    .map((line) => {
      const cols = splitCsvLine(line);
      const at = (col: string) => (idx(col) >= 0 ? cols[idx(col)] : undefined);
      return {
        date: at('date') || localDateStr(),
        time: at('time') || '08:00',
        peptide: at('compound') || '',
        amount: at('amount') ?? '',
        unit: at('unit') || 'mcg',
        route: at('route') || 'SubQ',
        notes: at('notes') ?? '',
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
  const onAccent = useOnAccent(); // ink on accent fills, by contrast (E14)
  const [f, setF] = useState({
    amount: dose.amount ?? '',
    unit: dose.unit ?? 'mcg',
    route: dose.route ?? 'SubQ',
    date: dose.date ?? '',
    time: dose.time ?? '',
    notes: dose.notes ?? '',
  });

  const IS = { ...fieldStyle(colors), width: '100%' as const };
  const LS = fieldLabel(colors);

  const chip = (label: string, selected: boolean, onPress: () => void) => (
    <Pressable
      key={label}
      onPress={() => {
        haptic('tick');
        onPress();
      }}
      hitSlop={6}
      style={{
        backgroundColor: selected ? colors.emDim : colors.bg,
        borderWidth: 1,
        borderColor: selected ? colors.em : colors.border,
        borderRadius: RADIUS.sm,
        paddingVertical: SPACE.sm,
        paddingHorizontal: SPACE.md,
      }}
    >
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
        style={{
          fontSize: SIZE.sm,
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
        <View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: RADIUS.sheet,
              borderTopRightRadius: RADIUS.sheet,
              borderWidth: 1,
              borderColor: colors.border,
              maxHeight: '85%',
            }}
          >
            <ScrollView
              contentContainerStyle={{ paddingTop: SPACE.xl, paddingHorizontal: 20 /* own geometry: screen gutter */, paddingBottom: 28 /* own geometry: scroll-end clearance */ }}
              keyboardShouldPersistTaps="handled"
            >
              <View
                style={{
                  width: 40,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: colors.border,
                  alignSelf: 'center',
                  marginBottom: SPACE.lg,
                }}
              />
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  marginBottom: SPACE.lg,
                }}
              >
                <View>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.lg,
                      fontWeight: '800',
                      color: colors.ink,
                      fontFamily: fonts.extrabold,
                      letterSpacing: -0.475,
                    }}
                  >
                    Edit Dose
                  </Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{ fontSize: SIZE.xs, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular }}
                  >
                    {dose.peptide}
                  </Text>
                </View>
                <Pressable
                  onPress={onClose}
                  hitSlop={6}
                  style={{
                    backgroundColor: colors.sub,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: RADIUS.md,
                    width: 36,
                    height: 36,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="x" size={13} color={colors.muted} />
                </Pressable>
              </View>

              <View style={{ gap: SPACE.md }}>
                <View>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Amount</Text>
                  <AppTextInput
                    maxLength={8}
                    value={f.amount}
                    onChangeText={(v) => setF({ ...f, amount: commaToDot(v) })}
                    keyboardType="decimal-pad"
                    placeholderTextColor={colors.muted}
                    style={IS}
                  />
                </View>
                <View>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Unit</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm }}>
                    {UNITS.map((u) => chip(u, f.unit === u, () => setF({ ...f, unit: u })))}
                  </View>
                </View>
                <View>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Route</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm }}>
                    {ROUTES.map((r) => chip(r, f.route === r, () => setF({ ...f, route: r })))}
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: SPACE.md }}>
                  <View style={{ flex: 1 }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Date</Text>
                    <DatePickerField value={f.date} onChange={(v) => setF({ ...f, date: v })} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Time</Text>
                    <TimePickerField value={f.time} onChange={(v) => setF({ ...f, time: v })} />
                  </View>
                </View>
                <View>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Notes</Text>
                  <AppTextInput
                    maxLength={1000}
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
                    paddingVertical: SPACE.lg,
                    minHeight: 52,
                    borderRadius: RADIUS.md,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.md,
                      fontWeight: '800',
                      fontFamily: fonts.extrabold,
                      color: onAccent,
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
  const onAccent = useOnAccent(); // ink on accent fills, by contrast (E14)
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
      <View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: RADIUS.sheet,
            borderTopRightRadius: RADIUS.sheet,
            borderWidth: 1,
            borderColor: colors.border,
            maxHeight: '88%',
          }}
        >
          <ScrollView
            contentContainerStyle={{ paddingTop: SPACE.xl, paddingHorizontal: 20 /* own geometry: screen gutter */, paddingBottom: 28 /* own geometry: scroll-end clearance */ }}
            keyboardShouldPersistTaps="handled"
          >
            <View
              style={{
                width: 40,
                height: 4,
                borderRadius: 2,
                backgroundColor: colors.border,
                alignSelf: 'center',
                marginBottom: SPACE.lg,
              }}
            />
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                marginBottom: SPACE.lg,
              }}
            >
              <View>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  style={{
                    fontSize: SIZE.xs,
                    color: colors.mutedHi,
                    fontWeight: '600',
                    fontFamily: fonts.semibold,
                    letterSpacing: 1.1,
                    textTransform: 'uppercase',
                  }}
                >
                  Bulk import
                </Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  style={{
                    fontSize: SIZE.lg,
                    fontWeight: '800',
                    color: colors.ink,
                    fontFamily: fonts.extrabold,
                    letterSpacing: -0.475,
                    marginTop: 2,
                  }}
                >
                  {stage === 'pick' ? 'Upload CSV' : `Review ${rows.length} doses`}
                </Text>
              </View>
              <Pressable
                onPress={onClose}
                hitSlop={6}
                style={{
                  backgroundColor: colors.sub,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: RADIUS.md,
                  width: 36,
                  height: 36,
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
                    ...CARD_DEPTH,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: RADIUS.md,
                    paddingVertical: SPACE.md,
                    paddingHorizontal: SPACE.md,
                    marginBottom: SPACE.md,
                  }}
                >
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.xs,
                      color: colors.mutedHi,
                      fontWeight: '700',
                      fontFamily: fonts.bold,
                      letterSpacing: 0.88,
                      textTransform: 'uppercase',
                      marginBottom: SPACE.sm,
                    }}
                  >
                    Required columns
                  </Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.text, fontFamily: fonts.mono, lineHeight: 17.6 }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.em, fontWeight: '700', fontFamily: fonts.bold }}>date</Text> ·{' '}
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.em, fontWeight: '700', fontFamily: fonts.bold }}>compound</Text> · time ·
                    amount · unit · route · notes
                  </Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.regular, marginTop: SPACE.xs, lineHeight: 15 }}
                  >
                    Header row required. <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.em }}>date</Text> and{' '}
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.em }}>compound</Text> are required; others are
                    optional with sensible defaults.
                  </Text>
                </View>

                <Pressable
                  onPress={pickFile}
                  style={{ backgroundColor: colors.em, borderRadius: RADIUS.md, paddingVertical: SPACE.lg, minHeight: 52, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.md,
                      fontWeight: '800',
                      fontFamily: fonts.extrabold,
                      color: onAccent,
                      letterSpacing: -0.13,
                    }}
                  >
                    Choose CSV file
                  </Text>
                </Pressable>

                {!!error && (
                  <View
                    style={{
                      marginTop: SPACE.md,
                      backgroundColor: 'rgba(239,68,68,0.1)',
                      borderWidth: 1,
                      borderColor: 'rgba(239,68,68,0.3)',
                      borderRadius: RADIUS.md,
                      paddingVertical: SPACE.sm,
                      paddingHorizontal: SPACE.md,
                      flexDirection: 'row',
                      alignItems: 'flex-start',
                      gap: SPACE.sm,
                    }}
                  >
                    <Icon name="warn" size={12} color={colors.red} />
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                      style={{ flex: 1, fontSize: SIZE.xs, color: colors.red, fontFamily: fonts.semibold, fontWeight: '600', lineHeight: 15.4 }}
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
                    marginTop: SPACE.lg,
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: RADIUS.md,
                    paddingVertical: SPACE.md,
                    paddingHorizontal: SPACE.lg,
                    minHeight: 44,
                    justifyContent: 'center',
                  }}
                >
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold }}>
                    {showTemplate ? 'Hide example template' : 'Show example template'}
                  </Text>
                  {showTemplate && (
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                      style={{
                        fontSize: SIZE.xs,
                        color: colors.text,
                        fontFamily: fonts.mono,
                        marginTop: SPACE.sm,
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
                    gap: SPACE.sm,
                    paddingVertical: SPACE.md,
                    paddingHorizontal: SPACE.md,
                    backgroundColor: colors.emDim,
                    borderWidth: 1,
                    borderColor: colors.emLine,
                    borderRadius: RADIUS.md,
                    marginBottom: SPACE.lg,
                  }}
                >
                  <Icon name="check" size={14} color={colors.em} strokeWidth={2.5} />
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.xs, color: colors.em, fontFamily: fonts.bold, fontWeight: '700' }}>
                    {filename} · {rows.length} valid {rows.length === 1 ? 'row' : 'rows'}
                  </Text>
                </View>

                <View style={{ gap: SPACE.xs, marginBottom: SPACE.lg }}>
                  {rows.slice(0, 50).map((r, i) => ( // index key: items have no identity (CSV preview rows)
                    <View
                      key={i}
                      style={{
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: RADIUS.md,
                        paddingVertical: SPACE.sm,
                        paddingHorizontal: SPACE.md,
                      }}
                    >
                      <View
                        style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
                      >
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.ink, flexShrink: 1, fontWeight: '700', fontFamily: fonts.bold }}>
                          {r.peptide}
                        </Text>
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.em, fontWeight: '700', fontFamily: fonts.mono }}>
                          {r.amount}
                          {r.unit}
                        </Text>
                      </View>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                        style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, marginTop: 2, fontWeight: '500' }}
                      >
                        {r.date} · {r.time} · {r.route}
                      </Text>
                    </View>
                  ))}
                  {rows.length > 50 && (
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                      style={{
                        fontSize: SIZE.xs,
                        color: colors.mutedHi,
                        textAlign: 'center',
                        paddingVertical: SPACE.sm,
                        fontFamily: fonts.mono,
                      }}
                    >
                      + {rows.length - 50} more not shown
                    </Text>
                  )}
                </View>

                <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                  <Pressable
                    onPress={() => {
                      haptic('tick');
                      setStage('pick');
                    }}
                    style={{
                      flex: 1,
                      backgroundColor: colors.card,
                      ...CARD_DEPTH,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: RADIUS.md,
                      paddingVertical: SPACE.lg,
                      minHeight: 52,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontWeight: '700', fontFamily: fonts.bold, color: colors.text }}>
                      Back
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      haptic('success');
                      onImport(rows);
                    }}
                    style={{ flex: 2, backgroundColor: colors.em, borderRadius: RADIUS.md, paddingVertical: SPACE.lg, minHeight: 52, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                      style={{
                        fontSize: SIZE.md,
                        fontWeight: '800',
                        fontFamily: fonts.extrabold,
                        color: onAccent,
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

// ── History list rows ────────────────────────────────────────────────────────
// The History tab is a SectionList (one section = one day) so only the days
// on screen are built (B2 #4). Every piece of a day is its own top-level,
// memoised component; the spacing the old ScrollView got from `gap` is
// reproduced with margins/padding of 7 under a day's title, 6 between rows,
// 13 between days. (The free 30-day lock is gone since D20: history is free for everyone.)
// key = the date, so a day keeps its cells when days above it come or go (SectionList keys cells
// by section.key, else by position, which remounts every later day on delete/undo).
type DaySection = { key: string; date: string; data: Dose[]; first: boolean; last: boolean };

// Every list cell (day header, row, footer) is an Animated.View with the list layout transition,
// so rows below a delete slide up as they did in the old ScrollView. Same thing Reanimated's
// itemLayoutAnimation does for FlatList (library.tsx), which SectionList doesn't have.
function LayoutCell({ children, style, onLayout }: { children?: React.ReactNode; style?: StyleProp<ViewStyle>; onLayout?: (e: LayoutChangeEvent) => void }) {
  return (
    <Animated.View layout={listLayout()} style={style} onLayout={onLayout}>
      {children}
    </Animated.View>
  );
}

const DAY_GAP = 13;
const NO_SECTIONS: DaySection[] = [];

function dayLabel(date: string, count: number) {
  return `${parseLocalDate(date).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  })} · ${count} dose${count > 1 ? 's' : ''}`;
}

const DayHeader = React.memo(function DayHeader({ date, count }: { date: string; count: number }) {
  const { colors } = useTheme();
  return (
    <View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
        style={{
          fontSize: SIZE.xs,
          color: colors.mutedHi,
          fontWeight: '700',
          fontFamily: fonts.bold,
          letterSpacing: 1.2,
          textTransform: 'uppercase',
          paddingLeft: 2,
        }}
      >
        {dayLabel(date, count)}
      </Text>
    </View>
  );
});

const DayFooter = React.memo(function DayFooter({ last }: { last: boolean }) {
  return <View style={{ height: last ? 0 : DAY_GAP }} />;
});

const DoseRow = React.memo(function DoseRow({
  dose: d,
  first,
  hero,
  onEdit,
  onDelete,
  seen,
}: {
  dose: Dose;
  first: boolean;
  hero: boolean;
  onEdit: (d: Dose) => void;
  onDelete: (d: Dose) => void;
  seen: Set<number>;
}) {
  const { colors } = useTheme();
  // A row fades up only the first time it shows on this screen. Coming back from Calendar, or
  // scrolling back to rows the list had dropped, doesn't replay it (remount audit #5, #11).
  const [enter] = useState(() => !seen.has(d.id));
  useEffect(() => {
    seen.add(d.id);
  }, [seen, d.id]);
  const compound = LIBRARY.find((c) => c.name === d.peptide);
  const barColor = compound ? CATEGORIES.find((c) => c.id === compound.cat)?.c ?? colors.muted : colors.muted;
  const siteName = d.site ? INJECTION_SITES.find((s) => s.id === d.site)?.name : null;
  return (
    <Animated.View
      entering={enter ? FadeInDown.duration(MOTION.duration.base) : undefined}
      exiting={FadeOut.duration(MOTION.duration.fast)}
      layout={listLayout()}
      style={{
        marginTop: first ? 7 : 6,
        backgroundColor: colors.card,
        ...(hero ? heroGlow(colors.em) : CARD_DEPTH),
        borderWidth: 1,
        borderColor: hero ? colors.emLine : colors.border,
        borderRadius: RADIUS.md,
        paddingVertical: SPACE.md,
        paddingHorizontal: SPACE.md,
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
          paddingLeft: SPACE.sm,
        }}
      >
        <View style={{ flex: 1 }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
            style={{
              fontSize: SIZE.sm,
              fontWeight: '700',
              color: colors.ink,
              fontFamily: fonts.bold,
              letterSpacing: -0.13,
            }}
          >
            {d.peptide}
          </Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
            style={{
              fontSize: 11.5, // own geometry: the dose line never shrinks (ladder 11 would), and 13 crowds the row
              color: colors.mutedHi,
              marginTop: 2,
              fontFamily: fonts.mono,
              fontWeight: '500',
            }}
          >
            {d.amount}
            {d.unit} · {d.route || 'SubQ'} · {d.time}
            {siteName ? ` · ${siteName}` : takesSpot(d.route) ? ' · no spot saved' : ''}
          </Text>
          {!!d.notes && (
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{
                fontSize: SIZE.xs,
                color: colors.text,
                marginTop: SPACE.xs,
                fontFamily: fonts.regular,
                fontStyle: 'italic',
                opacity: 0.8,
              }}
            >
              &quot;{d.notes}&quot;
            </Text>
          )}
        </View>
        <View style={{ flexDirection: 'row', gap: SPACE.lg }}>
          <Pressable onPress={() => onEdit(d)} hitSlop={{ top: 12, bottom: 12, left: 12, right: 6 }} accessibilityLabel="Edit dose" style={{ padding: SPACE.sm }}>
            <Icon name="edit" size={13} color={colors.mutedHi} strokeWidth={2} />
          </Pressable>
          <Pressable
            onPress={() => onDelete(d)}
            accessibilityLabel="Delete dose"
            hitSlop={{ top: 12, bottom: 12, left: 6, right: 12 }}
            style={{ padding: SPACE.sm }}
          >
            <Icon name="x" size={13} color={colors.muted} />
          </Pressable>
        </View>
      </View>
    </Animated.View>
  );
});

// ── Screen ───────────────────────────────────────────────────────────────────
// E27 (12-10): the wedge opens History, every log as the binder (free). Pins, the dose log below, is
// the ?tab=pins section of the same route, so the switch, back button and deep links stay one screen.
export default function HistoryScreen() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  // The dose log wears dose green (E21, C47); All history mixes parts and keeps the accent.
  return tab === 'pins' ? (
    <PartScope part="dose">
      <DoseLogScreen />
    </PartScope>
  ) : (
    <AllHistory />
  );
}

function AllHistory() {
  const { colors } = useTheme();
  // Any log at all (dose, lift, food, water ever set) means History already holds their own entries.
  const doseCount = useDoses().doses?.length ?? 0;
  const liftCount = useLiftSessions().liftSessions.length;
  const foodCount = useFoodLogs().nutritionLogs.length;
  const waterSet = !!useWaterCount().waterDate;
  const loggedAny = doseCount + liftCount + foodCount > 0 || waterSet;
  const router = useRouter();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 138 /* own geometry: clears the tab bar */, gap: SPACE.md }} showsVerticalScrollIndicator={false}>
          <View style={{ gap: SPACE.sm }}>
            <Pressable onPress={() => router.back()} hitSlop={6} accessibilityRole="button" accessibilityLabel="Go back" style={{ width: 36, height: 36, borderRadius: RADIUS.md, backgroundColor: colors.sub, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="chevL" size={16} color={colors.muted} strokeWidth={2} />
            </Pressable>
            <View style={{ alignItems: 'center', marginTop: 2 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.semibold, letterSpacing: 1.1, textTransform: 'uppercase' }}>{"Everything you've logged"}</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xxl, fontWeight: '800', color: colors.ink, fontFamily: fonts.extrabold, lineHeight: 30.8, marginTop: SPACE.xs, letterSpacing: -0.84 }}>History</Text>
              <NewHere page="history" logged={loggedAny} />
            </View>
          </View>
          <HistorySwitch active="all" />
          <HistoryHome />
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function DoseLogScreen() {
  const { colors } = useTheme();
  // The Pins | Calendar switch is chrome: the user's accent, not dose green (E21).
  const chrome = useNeutralTheme().colors;
  const router = useRouter();
  const { doses, removeDose, editDose, addDose, setSiteLogs, siteLogs } = useDoses();
  const { giveBackDose, retakeDraw, all: allVials } = useVials();
  const [editing, setEditing] = useState<Dose | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [tab, setTab] = useState<'history' | 'calendar'>('history');
  // Dose ids whose row has already shown (rows fade in once, see DoseRow).
  const [seen] = useState(() => new Set<number>());
  // History → Calendar → History comes back where you were (remount audit #5): the calendar empties
  // the list, so the offset is kept here and put back once the rows are drawn again.
  const listRef = useRef<SectionList<Dose, DaySection>>(null);
  const historyY = useRef(0);
  const restoreY = useRef<number | null>(null);
  const listH = useRef(0);
  const pickTab = (t: 'history' | 'calendar') => {
    if (t === tab) return;
    restoreY.current = t === 'history' ? historyY.current : null;
    setTab(t);
  };

  // D13: a tapped dot on the map shows only that spot's pins (a dose's spot is its own site).
  const [spot, setSpot] = useState<string | null>(null);
  const [mapView, setMapView] = useState<'front' | 'back'>('front');
  const shown = useMemo(() => (spot ? doses.filter((d) => d.site === spot) : doses), [doses, spot]);

  const grouped = useMemo(() => {
    return shown.reduce<Record<string, Dose[]>>((acc, d) => {
      const k = d.date || localDateStr();
      if (!acc[k]) acc[k] = [];
      acc[k].push(d);
      return acc;
    }, {});
  }, [shown]);
  const sortedDates = useMemo(() => Object.keys(grouped).sort().reverse(), [grouped]);
  const sections = useMemo<DaySection[]>(
    () =>
      sortedDates.map((date, i) => ({
        key: date,
        date,
        data: grouped[date],
        first: i === 0,
        last: i === sortedDates.length - 1,
      })),
    [grouped, sortedDates],
  );

  const today = localDateStr();
  const stats = useMemo(() => {
    // Lexical compare on local day-keys — `new Date(d.date)` would read the
    // stored day as UTC midnight and misclassify the 7-day boundary.
    const weekStart = shiftDays(-6);
    let week = 0;
    let todayCount = 0;
    for (const d of doses) {
      const day = d.date || '';
      if (day >= weekStart) week++;
      if (day.startsWith(today)) todayCount++;
    }
    return [
      { l: 'Total', v: doses.length },
      { l: 'This week', v: week },
      { l: 'Today', v: todayCount },
    ];
  }, [doses, today]);

  // Stable handlers so the memoised rows skip re-rendering. Delete reads the
  // latest site logs and vials through refs; it only runs on a tap.
  const siteLogsRef = useRef(siteLogs);
  const vialsRef = useRef(allVials);
  useEffect(() => {
    siteLogsRef.current = siteLogs;
    vialsRef.current = allVials;
  }, [siteLogs, allVials]);

  const onDelete = useCallback(
    (d: Dose) => {
      haptic('light');
      // What Undo needs, read before anything changes.
      const site = siteLogsRef.current.find((l) => l.id === siteLogIdForDose(d.id));
      const vials = vialsRef.current;
      const fromVial = vials.find((v) => v.drew?.includes(doseKey(d))) ?? vials.find((v) => sameCompound(v.compound, d.peptide) && v.drew?.includes(legacyDoseKey(d)));
      const drawKey = fromVial?.drew?.includes(doseKey(d)) ? doseKey(d) : legacyDoseKey(d);
      // One log can take several doses, across vials (C8 #12): Undo puts each one back where it was.
      // A pre-11-19 log (legacy key) always took one dose, from one vial.
      const drawnFrom = !fromVial
        ? []
        : drawKey === doseKey(d)
          ? vials
              .filter((v) => v.drew?.includes(drawKey))
              .map((v) => ({ id: v.id, emptied: v.emptied, count: v.drew!.filter((k) => k === drawKey).length }))
          : [{ id: fromVial.id, emptied: fromVial.emptied, count: 1 }];
      removeDose(d.id);
      // If Undo brings it back, it fades in again like before.
      seen.delete(d.id);
      // A dose drawn from a vial goes back into it.
      giveBackDose(d);
      // Its injection site goes too, so rotation doesn't skip a site never used (audit 11-18 #6).
      setSiteLogs((prev) => prev.filter((l) => l.id !== siteLogIdForDose(d.id)));
      // One tap, then Undo for 5 s (audit 11-21 #4): dose, vial draw and site all come back.
      undoable({
        label: 'Dose deleted',
        restore: () => {
          addDose(d);
          drawnFrom.forEach((v) => retakeDraw(v.id, drawKey, v.emptied, v.count));
          if (site) setSiteLogs((prev) => (prev.some((l) => l.id === site.id) ? prev : [...prev, site]));
        },
      });
    },
    [removeDose, giveBackDose, setSiteLogs, addDose, retakeDraw, seen],
  );

  const renderSectionHeader = useCallback(
    ({ section }: { section: DaySection }) => <DayHeader date={section.date} count={section.data.length} />,
    [],
  );

  const renderItem = useCallback(
    ({ item, index, section }: { item: Dose; index: number; section: DaySection }) => (
      // The top entry is the screen's one hero.
      <DoseRow dose={item} first={index === 0} hero={section.first && index === 0} onEdit={setEditing} onDelete={onDelete} seen={seen} />
    ),
    [onDelete, seen],
  );

  const renderSectionFooter = useCallback(({ section }: { section: DaySection }) => <DayFooter last={section.last} />, []);

  const header = (
    <View style={{ marginBottom: SPACE.md }}>
      <View style={{ gap: SPACE.md }}>
        {/* Header: back + action on one row, the title centred under them (11-10, like Lifts) */}
        <View style={{ gap: SPACE.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: SPACE.md }}>
              <Pressable
                onPress={() => router.back()}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Go back"
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: RADIUS.md,
                  backgroundColor: colors.sub,
                  borderWidth: 1,
                  borderColor: colors.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="chevL" size={16} color={colors.muted} strokeWidth={2} />
              </Pressable>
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
                borderRadius: RADIUS.md,
                paddingVertical: SPACE.md,
                paddingHorizontal: SPACE.lg,
                minHeight: 44,
                flexDirection: 'row',
                alignItems: 'center',
                gap: SPACE.sm,
              }}
            >
              <Icon name="plus" size={13} color={colors.text} strokeWidth={2.2} />
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontWeight: '700', fontFamily: fonts.bold, color: colors.text, letterSpacing: -0.06 }}>
                Import CSV
              </Text>
            </Pressable>
          </View>
          <View style={{ alignItems: 'center', marginTop: 2 }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{
                fontSize: SIZE.xs,
                color: colors.mutedHi,
                fontWeight: '600',
                fontFamily: fonts.semibold,
                letterSpacing: 1.1,
                textTransform: 'uppercase',
              }}
            >
              Every dose, every spot
            </Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{
                fontSize: SIZE.xxl,
                fontWeight: '800',
                color: colors.ink,
                fontFamily: fonts.extrabold,
                lineHeight: 30.8,
                marginTop: SPACE.xs,
                letterSpacing: -0.84,
              }}
            >
              Pins
            </Text>
          </View>
        </View>

        <HistorySwitch active="doses" />

        {/* History / Calendar tab strip */}
        <View
          style={{
            flexDirection: 'row',
            gap: SPACE.xs,
            backgroundColor: colors.card,
            ...CARD_DEPTH,
            padding: SPACE.xs,
            borderRadius: RADIUS.md,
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
                  pickTab(t);
                }}
                style={{
                  flex: 1,
                  backgroundColor: active ? chrome.em : 'transparent',
                  borderRadius: RADIUS.sm,
                  paddingVertical: SPACE.md,
                  minHeight: 44,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  style={{
                    fontSize: SIZE.md,
                    fontWeight: '700',
                    fontFamily: fonts.bold,
                    color: active ? inkOn(chrome.em) : colors.mutedHi,
                  }}
                >
                  {t === 'history' ? 'Pins' : 'Calendar'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {tab === 'history' && <PinsMap selectedId={spot} onSelect={setSpot} count={shown.length} view={mapView} onView={setMapView} />}

        {/* Summary stats */}
        {tab === 'history' && (
          <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(0)} style={{ flexDirection: 'row', gap: SPACE.sm }}>
            {stats.map((s) => (
              <View
                key={s.l}
                style={{
                  flex: 1,
                  backgroundColor: colors.card,
                  ...CARD_DEPTH,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: RADIUS.md,
                  paddingVertical: SPACE.md,
                  paddingHorizontal: SPACE.sm,
                  alignItems: 'center',
                }}
              >
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  style={{
                    fontSize: 9, // own geometry: the label in a three-up stat tile
                    color: colors.mutedHi,
                    fontWeight: '700',
                    fontFamily: fonts.bold,
                    letterSpacing: 0.9,
                    textTransform: 'uppercase',
                  }}
                >
                  {s.l}
                </Text>
                <AnimatedNumber
                  value={s.v}
                  style={{ fontSize: SIZE.lg, fontWeight: '800', color: colors.em, marginTop: SPACE.xs, fontFamily: fonts.extrabold, letterSpacing: -0.45 }}
                />
              </View>
            ))}
          </Animated.View>
        )}
      </View>
    </View>
  );

  const empty =
    tab === 'history' && spot ? (
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.mutedHi, fontFamily: fonts.regular, textAlign: 'center', paddingVertical: SPACE.lg }}>
        No pins saved at {INJECTION_SITES.find((x) => x.id === spot)?.name ?? 'this spot'} yet.
      </Text>
    ) : tab === 'history' ? (
      <Animated.View
        entering={FadeInDown.duration(MOTION.duration.base).delay(55)}
        style={{
          backgroundColor: colors.card,
          ...CARD_DEPTH,
          borderWidth: 1,
          borderColor: colors.border,
          borderStyle: 'dashed',
          borderRadius: RADIUS.lg,
          paddingTop: SPACE.xl,
          paddingHorizontal: SPACE.lg,
          paddingBottom: SPACE.xl,
          alignItems: 'center',
        }}
      >
        <View style={{ marginBottom: SPACE.md }}>
          <Mascot pose="idle" size={84} />
        </View>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
          style={{ fontSize: SIZE.sm, color: colors.text, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.13, textAlign: 'center' }}
        >
          Log your first dose and I&apos;ll start from there.
        </Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
          style={{ fontSize: SIZE.sm, color: colors.mutedHi, marginTop: SPACE.xs, fontFamily: fonts.regular, lineHeight: 17.25, textAlign: 'center' }}
        >
          Use the Log button on Home: every dose shows up here, with the spot you picked.
        </Text>
      </Animated.View>
    ) : null;

  const calendar =
    tab === 'calendar' ? (
      <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(0)}>
        <CalendarView />
      </Animated.View>
    ) : null;

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the Obsidian backdrop sits over it, outside the SectionList.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <SectionList<Dose, DaySection>
        ref={listRef}
        sections={tab === 'history' ? sections : NO_SECTIONS}
        onScroll={(e) => {
          if (tab === 'history' && restoreY.current === null) historyY.current = e.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={64}
        onLayout={(e) => {
          listH.current = e.nativeEvent.layout.height;
        }}
        onScrollBeginDrag={() => {
          restoreY.current = null;
        }}
        onContentSizeChange={(_, h) => {
          const y = restoreY.current;
          // Wait until there's enough list under the offset to scroll to it, or it lands short.
          // 2px of slack: an offset saved mid-bounce can sit just past the true bottom.
          if (tab !== 'history' || y === null || (y > 0 && h + 2 < y + listH.current)) return;
          restoreY.current = null;
          listRef.current?.getScrollResponder()?.scrollTo({ y, animated: false });
        }}
        keyExtractor={(d) => String(d.id)}
        CellRendererComponent={LayoutCell}
        renderItem={renderItem}
        renderSectionHeader={renderSectionHeader}
        renderSectionFooter={renderSectionFooter}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={calendar}
        stickySectionHeadersEnabled={false}
        initialNumToRender={16}
        maxToRenderPerBatch={16}
        windowSize={9}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 138 /* own geometry: scroll-end clearance */ }}
        showsVerticalScrollIndicator={false}
      />

      {editing && (
        <EditDoseSheet
          dose={editing}
          onClose={() => setEditing(null)}
          onSave={(patch) => {
            editDose(editing.id, patch);
            // A re-dated dose moves to another day and fades in there, as before.
            if (patch.date && patch.date !== editing.date) seen.delete(editing.id);
            // Its site entry follows the edit (audit C8 #17), as the Sites page does: re-dated and
            // re-routed with the dose, or dropped when the new route doesn't take that site.
            const after = { ...editing, ...patch };
            const linkId = siteLogIdForDose(editing.id);
            const newSite = after.site ? INJECTION_SITES.find((x) => x.id === after.site) : undefined;
            const fits = !!newSite && newSite.route === after.route;
            setSiteLogs((prev) => {
              if (!prev.some((l) => l.id === linkId)) return prev;
              return fits
                ? prev.map((l) => (l.id === linkId ? siteLogForDose({ ...after, site: newSite!.id }) : l))
                : prev.filter((l) => l.id !== linkId);
            });
            if (after.site && !fits) editDose(editing.id, { site: undefined });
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
    </View>
  );
}
