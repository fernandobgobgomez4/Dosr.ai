// Bottom sheets for the Progress tab v2: weekly check-in, a past weigh-in, a
// signal's explainer, and "how the score works". Same look as FeelSheet.
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { DatePickerField } from '../DatePickerField';
import { useTheme } from '../../lib/ThemeContext';
import { useOnAccent } from '../nutrition/kit';
import { fonts, RADIUS, SCRIM, SIZE, SPACE, TYPE } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useBodyLogs, usePrefs, useFoodSetup } from '../../lib/AppDataContext';
import { deleteProgressPhotoCloud } from '../../lib/progressSync';
import { localDateStr } from '../../lib/dates';
import { useToday } from '../../lib/useToday';
import { useWinFeedback } from '../winFeedback';
import { FEEL_LABEL, SIGNAL_INFO, type SignalId, BLADE_BLURB } from '../../lib/progress/copy';
import { BLADE_ORDER, trendSeries, type CheckIn, type Feel } from '../../lib/progress/score';
import { useBodyMeasures, type CheckInPatch } from '../../lib/progress/checkins';
import { BladeGlyph, BLADE_NAME } from './Shutter';
import { commaToDot, parseNum } from '../../lib/numericField';

import { AppTextInput, FocusBox } from '../Input';
const LB = 2.20462;

export function PSheet({ title, sub, onClose, children }: { title: string; sub?: string; onClose: () => void; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable style={s.backdrop} onPress={onClose} feel="none">
          <Pressable onPress={(e) => e.stopPropagation()} feel="none" style={[s.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[s.grab, { backgroundColor: colors.borderHi }]} />
            <Text style={[TYPE.sheetTitle, { color: colors.white }]}>{title}</Text>
            {sub ? <Text style={[s.sub, { color: colors.mutedHi }]}>{sub}</Text> : null}
            <ScrollView style={{ maxHeight: 560 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {children}
            </ScrollView>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** The trend weight on a day (the same smoothing the charts draw), or null before the first weigh-in. */
export function weightOnDay(weights: { date: string; kg: number }[], date: string): number | null {
  return trendSeries(weights, date, date)[date] ?? null;
}

/** "2024:03:18 07:41:02" (EXIF DateTimeOriginal) → "2024-03-18"; null when missing, odd or in the future. */
function exifDay(exif: Record<string, unknown> | null | undefined, today: string): string | null {
  const raw = exif?.DateTimeOriginal ?? exif?.DateTimeDigitized ?? exif?.DateTime;
  const m = typeof raw === 'string' ? /^(\d{4})[:-](\d{2})[:-](\d{2})/.exec(raw) : null;
  if (!m) return null;
  const d = `${m[1]}-${m[2]}-${m[3]}`;
  return d > '1990-01-01' && d <= today ? d : null;
}

/** E27 (12-10): a progress photo or a check-in is a log; it keeps the day's flame (lib/useStreak.ts). Said plainly
 *  wherever one is added. */
export function KeepsFlame({ style }: { style?: object }) {
  const { colors } = useTheme();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.sm }, style]}>
      <Icon name="flame" size={14} color={colors.amber} strokeWidth={2.2} />
      <Text style={{ color: colors.mutedHi, fontFamily: fonts.semibold, fontSize: SIZE.xs }}>Keeps your flame</Text>
    </View>
  );
}

export type PickedPhoto = { id: string; date: string; /** false = a library photo with no date in it: ask. */ dated: boolean };

/** Copy a picked photo into the app's folder so it survives reloads. A camera shot is dated `date`; a
 *  library pick takes the day it was taken from its EXIF (C6 #13), with that day's trend weight. */
export async function pickProgressPhoto(
  setProgressPhotos: ReturnType<typeof useBodyLogs>['setProgressPhotos'],
  date: string,
  weightFor: (date: string) => number | null,
  source: 'camera' | 'library',
): Promise<PickedPhoto | null> {
  const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return null;
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8, exif: source === 'library' };
  const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets?.[0]) return null;
  const asset = res.assets[0];
  const taken = source === 'library' ? exifDay(asset.exif, localDateStr()) : null;
  const day = taken ?? date;
  let uri = asset.uri;
  try {
    const ext = (asset.uri.split('.').pop() || 'jpg').split('?')[0];
    const dest = `${FileSystem.documentDirectory}progress_${Date.now()}.${ext}`;
    await FileSystem.copyAsync({ from: asset.uri, to: dest });
    uri = dest;
  } catch {
    // copy failed: keep the picker's URI
  }
  const id = `p_${Date.now()}`;
  setProgressPhotos((prev) => [...prev, { id, dataUrl: uri, date: day, weightKg: weightFor(day), addedAt: date }]);
  return { id, date: day, dated: source === 'camera' || !!taken };
}

/** Remove a photo for good (an Undo with no 5 s window): the entry, the local file and the cloud copy,
 *  or the next pull brings it back (11-19). Shared by the check-in and the free photo sheet. */
export function dropProgressPhoto(photos: ReturnType<typeof useBodyLogs>['progressPhotos'], setProgressPhotos: ReturnType<typeof useBodyLogs>['setProgressPhotos'], id: string) {
  const p = photos.find((x) => x.id === id);
  setProgressPhotos((prev) => prev.filter((x) => x.id !== id));
  if (!p) return;
  if (p.dataUrl.startsWith('file://')) FileSystem.deleteAsync(p.dataUrl, { idempotent: true }).catch(() => {});
  void deleteProgressPhotoCloud(p);
}

/** Move a photo to the day it was really taken, with that day's weight. */
export function redateProgressPhoto(setProgressPhotos: ReturnType<typeof useBodyLogs>['setProgressPhotos'], id: string, date: string, weightKg: number | null) {
  setProgressPhotos((prev) => prev.map((p) => (p.id === id ? { ...p, date, weightKg } : p)));
}

/** Insert or replace a weigh-in for a day. Every weight on this tab goes through here. */
export function useSaveWeight() {
  const { setWeights } = useBodyLogs();
  return (kg: number, date: string) =>
    setWeights((prev) => [...prev.filter((w) => w.date !== date), { date, kg: Math.round(kg * 100) / 100 }].sort((a, b) => a.date.localeCompare(b.date)));
}

function Field({ label, unit, value, onChange, placeholder }: { label: string; unit: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <Text style={[s.label, { color: colors.mutedHi }]}>{label}</Text>
      <FocusBox style={[s.input, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <AppTextInput
          value={value}
          onChangeText={(t) => onChange(commaToDot(t).replace(/[^0-9.]/g, '').slice(0, 6))}
          keyboardType="decimal-pad"
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          style={{ flex: 1, color: colors.white, fontFamily: fonts.mono, fontSize: 20 /* own geometry: fixed 52 px field, two share a row */ }}
          maxLength={6}
        />
        <Text style={{ color: colors.mutedHi, fontFamily: fonts.mono, fontSize: 12 }}>{unit}</Text>{/* own geometry: fixed 52px field */}
      </FocusBox>
    </View>
  );
}

function PrimaryBtn({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C6 #6)
  return (
    <Pressable onPress={on ? onPress : undefined} style={[s.btn, { backgroundColor: on ? colors.em : colors.sub }]}>
      <Text style={{ color: on ? onAccent : colors.muted, fontFamily: fonts.extrabold, fontWeight: '800', fontSize: SIZE.md }}>{label}</Text>
    </Pressable>
  );
}

/** The weekly check-in: weight, waist, photo, feel. 30 seconds. With `editing`, the sheet opens
 *  filled in with that check-in and saves back onto its day (C6 #2). */
export function CheckInSheet({ last, editing, onSave, onClose }: { last?: CheckIn; editing?: CheckIn; onSave: (c: CheckInPatch) => void; onClose: () => void }) {
  const { colors } = useTheme();
  const { weights, progressPhotos, setProgressPhotos } = useBodyLogs();
  const { unitSystem } = usePrefs();
  const saveWeight = useSaveWeight();
  const win = useWinFeedback();
  const imp = unitSystem === 'imperial';
  const w0 = editing?.weightKg ? (imp ? editing.weightKg * LB : editing.weightKg).toFixed(1) : '';
  const waist0 = editing?.waistIn ? (imp ? editing.waistIn : editing.waistIn * 2.54).toFixed(1) : '';
  const [w, setW] = useState(w0);
  const [waist, setWaist] = useState(waist0);
  const [feel, setFeel] = useState<Feel | null>(editing?.feel ?? null);
  const [photoId, setPhotoId] = useState<string | null>(editing?.photoId ?? null);
  // A library photo with no date in it: ask when it was taken (C6 #13).
  const [askDate, setAskDate] = useState<string | null>(null);
  // The check-in's own photo is never deleted from here; only a photo added in this sheet has Undo.
  const photoIsOld = !!photoId && photoId === editing?.photoId;
  // Undo here is final (no 5 s window): drop the local file and the cloud copy too, or the
  // next pull brings the photo back (11-19).
  const undoPhoto = (id: string) => {
    dropProgressPhoto(progressPhotos, setProgressPhotos, id);
  };
  const today = useToday();
  const date = editing?.date ?? today;
  const lastKg = weights.length ? weights[weights.length - 1].kg : null;

  // An untouched prefilled field keeps its stored value exactly (no lb/cm round trip).
  const kg = w === w0 && editing?.weightKg ? editing.weightKg : parseNum(w) > 0 ? (imp ? parseNum(w) / LB : parseNum(w)) : null;
  const waistNum = waist === waist0 && editing?.waistIn ? editing.waistIn : parseNum(waist) > 0 ? (imp ? parseNum(waist) : parseNum(waist) / 2.54) : null;
  // A photo is dated when it was taken: a camera shot is today even when editing an old check-in,
  // a library pick its EXIF day. Only the link ties it to the check-in. Its weight is that day's:
  // the typed one on the check-in's own day, otherwise the latest (today) or the trend.
  const photoKg = (d: string) => (d === date && kg != null ? kg : d === today ? lastKg : weightOnDay(weights, d));
  const sane = (kg == null || (kg > 25 && kg < 350)) && (waistNum == null || (waistNum > 18 && waistNum < 80));
  const any = kg != null || waistNum != null || feel != null || photoId != null;

  const save = () => {
    if (kg != null && kg !== editing?.weightKg) saveWeight(kg, date);
    // A field emptied while editing is cleared (null); one that was never there stays unset.
    const clear = <T,>(had: T | undefined) => (had != null ? null : undefined);
    onSave({
      date,
      weightKg: kg ?? clear(editing?.weightKg),
      waistIn: waistNum ? Math.round(waistNum * 10) / 10 : clear(editing?.waistIn),
      feel: feel ?? clear(editing?.feel),
      photoId: photoId ?? clear(editing?.photoId),
    });
    haptic('success');
    win.small({ title: editing ? 'Check-in updated' : 'Checked in', body: 'Your Progress just updated' });
    onClose();
  };

  return (
    <PSheet title={editing ? 'Update check-in' : 'Weekly check-in'} sub={editing ? `From ${fmtCheckInDay(editing.date)}. Change what you need.` : "Four quick things. Skip any you don't have."} onClose={onClose}>
      <View style={{ flexDirection: 'row', gap: SPACE.md, marginTop: SPACE.lg }}>
        <Field label="WEIGHT" unit={imp ? 'lb' : 'kg'} value={w} onChange={setW} placeholder={lastKg ? (imp ? lastKg * LB : lastKg).toFixed(1) : '—'} />
        <Field label="WAIST" unit={imp ? 'in' : 'cm'} value={waist} onChange={setWaist} placeholder={last?.waistIn ? (imp ? last.waistIn : last.waistIn * 2.54).toFixed(1) : '—'} />
      </View>
      <Text style={[s.hint, { color: colors.muted }]}>Waist: tape at the belly button, relaxed, after breathing out.</Text>

      <Text style={[s.label, { color: colors.mutedHi, marginTop: SPACE.lg }]}>HOW DID THIS WEEK FEEL?</Text>
      {/* own geometry: five feel buttons share the row, gap kept */}
      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
        {FEEL_LABEL.map((l, i) => {
          const v = (i + 1) as Feel, on = feel === v;
          return (
            <Pressable key={l} onPress={() => { haptic('tick'); setFeel(on ? null : v); }} style={[s.feel, on ? { backgroundColor: colors.emDim, borderColor: colors.emLine } : { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={{ color: on ? colors.emHi : colors.mutedHi, fontFamily: fonts.mono, fontSize: SIZE.sm, fontWeight: '700' }}>{v}</Text>
              <Text style={{ color: on ? colors.emHi : colors.text, fontFamily: fonts.semibold, fontSize: SIZE.xs }}>{l}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: SPACE.lg, marginBottom: SPACE.sm }}>
        <Text style={[s.label, { color: colors.mutedHi, marginTop: 0, marginBottom: 0 }]}>PHOTO · ONLY YOU CAN SEE IT</Text>
        <KeepsFlame />
      </View>
      {photoId ? (
        <View style={[s.row, { borderColor: colors.emLine, backgroundColor: colors.emDim }]}>
          <Text style={{ color: colors.emHi, fontFamily: fonts.semibold, fontSize: SIZE.sm, flex: 1 }}>{photoIsOld ? 'Photo on this check-in' : 'Photo added to your time-lapse'}</Text>
          <Pressable onPress={() => { const id = photoId; if (!photoIsOld) undoPhoto(id); setPhotoId(null); setAskDate(null); }} hitSlop={8}><Text style={{ color: colors.mutedHi, fontFamily: fonts.semibold, fontSize: 12 }}>{photoIsOld ? 'Remove' : 'Undo'}</Text></Pressable>{/* own geometry: fixed 46px row */}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
          {(['camera', 'library'] as const).map((src) => (
            <Pressable key={src} onPress={async () => { const got = await pickProgressPhoto(setProgressPhotos, today, photoKg, src); if (got) { setPhotoId(got.id); setAskDate(got.dated ? null : got.date); } }} style={[s.row, { flex: 1, borderColor: colors.border, backgroundColor: colors.card, justifyContent: 'center' }]}>
              <Text style={{ color: colors.text, fontFamily: fonts.semibold, fontSize: SIZE.sm }}>{src === 'camera' ? 'Take photo' : 'From library'}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {photoId && askDate != null && (
        <View style={{ marginTop: SPACE.sm }}>
          <Text style={[s.hint, { color: colors.mutedHi, marginBottom: SPACE.sm }]}>This photo has no date in it. When was it taken?</Text>
          <DatePickerField value={askDate} onChange={(d) => { setAskDate(d); redateProgressPhoto(setProgressPhotos, photoId, d, photoKg(d)); }} />
        </View>
      )}
      {!sane && <Text style={[s.hint, { color: colors.amber }]}>That number looks off. Check the unit.</Text>}
      <PrimaryBtn label={editing ? 'Update check-in' : 'Save check-in'} on={any && sane} onPress={save} />
    </PSheet>
  );
}

/** Free account, the deck's photo card (D10, his C21): take and save a progress photo (it keeps the
 *  flame), without the time-lapse. "Compare then and now" is the Pro part: it opens the paywall. */
export function PhotoSheet({ onCompare, onClose }: { onCompare: () => void; onClose: () => void }) {
  const { colors } = useTheme();
  const { weights, progressPhotos, setProgressPhotos } = useBodyLogs();
  const win = useWinFeedback();
  const today = useToday();
  const lastKg = weights.length ? weights[weights.length - 1].kg : null;
  const photoKg = (d: string) => (d === today ? lastKg : weightOnDay(weights, d));
  const [photoId, setPhotoId] = useState<string | null>(null);
  // A library photo with no date in it: ask when it was taken (C6 #13).
  const [askDate, setAskDate] = useState<string | null>(null);
  // Undo is final here, as in the check-in: drop the file and the cloud copy too (11-19).
  const undoPhoto = (id: string) => {
    dropProgressPhoto(progressPhotos, setProgressPhotos, id);
  };
  const done = () => {
    haptic('success');
    win.small({ title: 'Photo saved', body: 'Keeps your flame' });
    onClose();
  };

  return (
    <PSheet title="Progress photo" sub="Same spot, same light, once a week. Only you can see it." onClose={onClose}>
      <View style={{ marginTop: SPACE.lg }}>
        {photoId ? (
          <View style={[s.row, { borderColor: colors.emLine, backgroundColor: colors.emDim }]}>
            <Text style={{ color: colors.emHi, fontFamily: fonts.semibold, fontSize: SIZE.sm, flex: 1 }}>Photo saved</Text>
            <Pressable onPress={() => { undoPhoto(photoId); setPhotoId(null); setAskDate(null); }} hitSlop={8}><Text style={{ color: colors.mutedHi, fontFamily: fonts.semibold, fontSize: SIZE.xs }}>Undo</Text></Pressable>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            {(['camera', 'library'] as const).map((src) => (
              <Pressable key={src} onPress={async () => { haptic('light'); const got = await pickProgressPhoto(setProgressPhotos, today, photoKg, src); if (got) { setPhotoId(got.id); setAskDate(got.dated ? null : got.date); } }} style={[s.row, { flex: 1, borderColor: colors.border, backgroundColor: colors.card, justifyContent: 'center' }]}>
                <Text style={{ color: colors.text, fontFamily: fonts.semibold, fontSize: SIZE.sm }}>{src === 'camera' ? 'Take photo' : 'From library'}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
      {photoId && askDate != null && (
        <View style={{ marginTop: SPACE.sm }}>
          <Text style={[s.hint, { color: colors.mutedHi, marginBottom: SPACE.sm }]}>This photo has no date in it. When was it taken?</Text>
          <DatePickerField value={askDate} onChange={(d) => { setAskDate(d); redateProgressPhoto(setProgressPhotos, photoId, d, photoKg(d)); }} />
        </View>
      )}
      <KeepsFlame style={{ marginTop: SPACE.md }} />
      <PrimaryBtn label="Done" on={!!photoId} onPress={done} />
      <Pressable onPress={() => { haptic('light'); onClose(); onCompare(); }} hitSlop={8} accessibilityRole="button" style={{ alignSelf: 'center', marginTop: SPACE.sm, minHeight: 44, justifyContent: 'center' }}>
        <Text style={{ color: colors.mutedHi, fontFamily: fonts.semibold, fontSize: SIZE.sm }}>Compare your photos then and now ›</Text>
      </Pressable>
    </PSheet>
  );
}

function fmtCheckInDay(d: string) {
  const [y, m, dd] = d.split('-').map(Number);
  return new Date(y, m - 1, dd).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

/** A weigh-in on a past day (the "Missing something?" fix for Body). */
export function PastWeighInSheet({ onClose }: { onClose: () => void }) {
  const { unitSystem } = usePrefs();
  const saveWeight = useSaveWeight();
  const win = useWinFeedback();
  const imp = unitSystem === 'imperial';
  const [date, setDate] = useState(localDateStr());
  const [w, setW] = useState('');
  const kg = parseNum(w) > 0 ? (imp ? parseNum(w) / LB : parseNum(w)) : null;
  const ok = kg != null && kg > 25 && kg < 350;
  return (
    <PSheet title="Add a past weigh-in" sub="It counts on the day you pick. Your trend and score update." onClose={onClose}>
      <View style={{ marginTop: SPACE.lg, gap: SPACE.md }}>
        <DatePickerField value={date} onChange={setDate} />
        <Field label="WEIGHT" unit={imp ? 'lb' : 'kg'} value={w} onChange={setW} placeholder="—" />
      </View>
      <PrimaryBtn label="Save weigh-in" on={ok} onPress={() => { saveWeight(kg!, date); haptic('success'); win.small({ title: 'Weigh-in added', body: date }); onClose(); }} />
    </PSheet>
  );
}

/** Neck (everyone) and hips (women): the tape numbers the body-fat estimate needs. Asked once, re-asked every 3 months. */
export function BodyMeasuresSheet({ onClose }: { onClose: () => void }) {
  const { colors } = useTheme();
  const { unitSystem } = usePrefs();
  const { demographics } = useFoodSetup();
  const { measures, setNeck, setHips } = useBodyMeasures();
  const win = useWinFeedback();
  const imp = unitSystem === 'imperial';
  const female = demographics?.gender === 'female';
  const show = (v?: number) => (v ? (imp ? v : v * 2.54).toFixed(1) : '');
  const [neck, setNeckTxt] = useState(show(measures.neckIn));
  const [hips, setHipsTxt] = useState(show(measures.hipsIn));
  const toIn = (t: string) => { const v = parseNum(t); return v > 0 ? (imp ? v : v / 2.54) : null; };
  const n = toIn(neck), h = toIn(hips);
  const okN = n != null && n > 9 && n < 30;
  const okH = !female || (h != null && h > 25 && h < 80);
  const save = () => {
    setNeck(Math.round(n! * 10) / 10);
    if (female && h != null) setHips(Math.round(h * 10) / 10);
    haptic('success');
    win.small({ title: 'Measurements saved', body: 'Body-fat estimate updated' });
    onClose();
  };
  return (
    <PSheet title="Body measurements" sub={female ? 'Neck and hips. With your waist and height, they give a body-fat estimate.' : 'Your neck. With your waist and height, it gives a body-fat estimate.'} onClose={onClose}>
      <View style={{ flexDirection: 'row', gap: SPACE.md, marginTop: SPACE.lg }}>
        <Field label="NECK" unit={imp ? 'in' : 'cm'} value={neck} onChange={setNeckTxt} placeholder="—" />
        {female && <Field label="HIPS" unit={imp ? 'in' : 'cm'} value={hips} onChange={setHipsTxt} placeholder="—" />}
      </View>
      <Text style={[s.hint, { color: colors.muted }]}>Neck: just below the Adam’s apple, tape sloping slightly down to the front.{female ? ' Hips: around the widest part.' : ''} Stand relaxed, tape snug but not pressing.</Text>
      {((neck && !okN) || (female && hips && !okH)) ? <Text style={[s.hint, { color: colors.amber }]}>That number looks off. Check the unit.</Text> : null}
      <PrimaryBtn label="Save" on={okN && okH} onPress={save} />
      <Text style={[s.hint, { color: colors.muted, marginTop: SPACE.md }]}>We’ll ask again in 3 months. Only you can see it.</Text>
    </PSheet>
  );
}

export function SignalSheet({ id, value, zone, onClose }: { id: SignalId; value: string | null; /** Overrides the zone line (Rate: the person's goal). */ zone?: string; onClose: () => void }) {
  const { colors } = useTheme();
  const info = SIGNAL_INFO[id];
  return (
    <PSheet title={info.title} onClose={onClose}>
      <Text style={[s.big, { color: value ? colors.white : colors.muted }]}>{value ?? 'Locked'}</Text>
      {!value && <Text style={[s.body, { color: colors.amber }]}>{info.unlock}</Text>}
      <Text style={[s.body, { color: colors.text }]}>{info.what}</Text>
      <View style={[s.kv, { borderColor: colors.border }]}>
        <Text style={[s.label, { color: colors.mutedHi }]}>HEALTHY ZONE</Text>
        <Text style={[s.body, { color: colors.text, marginTop: 0 }]}>{zone ?? info.zone}</Text>
      </View>
      <View style={[s.kv, { borderColor: colors.border }]}>
        <Text style={[s.label, { color: colors.mutedHi }]}>SOURCE</Text>
        <Text style={[s.body, { color: colors.mutedHi, marginTop: 0 }]}>{info.source}</Text>
      </View>
    </PSheet>
  );
}

export function ExplainSheet({ onClose }: { onClose: () => void }) {
  const { colors } = useTheme();
  return (
    <PSheet title="How your score works" sub="Six parts of your health, each 0–100, from the last 4 weeks of what you log." onClose={onClose}>
      <View style={{ marginTop: SPACE.md, gap: SPACE.md }}>
        {BLADE_ORDER.map((id) => (
          <View key={id} style={{ flexDirection: 'row', gap: SPACE.md, alignItems: 'flex-start' }}>
            <BladeGlyph id={id} score={70} size={20} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.white, fontFamily: fonts.semibold, fontSize: SIZE.sm }}>{BLADE_NAME[id]}</Text>
              <Text style={{ color: colors.mutedHi, fontFamily: fonts.regular, fontSize: SIZE.sm, lineHeight: 17 }}>{BLADE_BLURB[id]}</Text>
            </View>
          </View>
        ))}
      </View>
      {[
        ['The big number', 'The average of the parts you track. Parts you don’t track are left out, so you are never marked down for them.'],
        ['The thin line', 'Where each blade was a week ago.'],
        ['The amber edge', 'Your focus: the lowest part this week.'],
        ['Gaps', 'A gap never zeroes a part. Parts that count logging days dip until you’re back. After a while a blade says “Out of date” and keeps its last score.'],
        ['Words', '85+ Strong · 70–84 Good · 55–69 Fair · under 55 Low'],
      ].map(([k, v]) => (
        <View key={k} style={[s.kv, { borderColor: colors.border }]}>
          <Text style={[s.label, { color: colors.mutedHi }]}>{k.toUpperCase()}</Text>
          <Text style={[s.body, { color: colors.text, marginTop: 0 }]}>{v}</Text>
        </View>
      ))}
      <Text style={[s.hint, { color: colors.muted, marginTop: SPACE.md }]}>A guide to your habits, not a medical assessment.</Text>
    </PSheet>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: SCRIM, justifyContent: 'flex-end' },
  sheet: { borderWidth: 1, borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet, padding: SPACE.lg, paddingBottom: 34 /* own geometry: home-indicator clearance */ },
  grab: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: SPACE.md },
  sub: { fontSize: SIZE.sm, fontFamily: fonts.regular, marginTop: 2 },
  label: { fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 1, marginBottom: SPACE.sm },
  hint: { fontFamily: fonts.regular, fontSize: SIZE.xs, marginTop: SPACE.sm },
  input: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, height: 52, gap: SPACE.sm },
  feel: { flex: 1, borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, alignItems: 'center', gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: SPACE.lg, height: 46 },
  btn: { marginTop: SPACE.lg, height: 50, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center' },
  big: { fontFamily: fonts.mono, fontSize: SIZE.xxl, fontWeight: '700', marginTop: SPACE.md },
  body: { fontFamily: fonts.regular, fontSize: SIZE.sm, lineHeight: 19, marginTop: SPACE.sm },
  kv: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: SPACE.md, marginTop: SPACE.md },
});
