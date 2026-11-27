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
import { DatePickerField } from '../DatePickerField';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SCRIM, SIZE, SPACE, TYPE } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useAppData } from '../../lib/AppDataContext';
import { deleteProgressPhotoCloud } from '../../lib/progressSync';
import { localDateStr } from '../../lib/dates';
import { useWinFeedback } from '../winFeedback';
import { FEEL_LABEL, SIGNAL_INFO, type SignalId, BLADE_BLURB } from '../../lib/progress/copy';
import { BLADE_ORDER, type CheckIn, type Feel } from '../../lib/progress/score';
import { useBodyMeasures } from '../../lib/progress/checkins';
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

/** Copy a picked photo into the app's folder so it survives reloads; returns the new photo's id. */
export async function pickProgressPhoto(
  setProgressPhotos: ReturnType<typeof useAppData>['setProgressPhotos'],
  date: string,
  weightKg: number | null,
  source: 'camera' | 'library',
): Promise<string | null> {
  const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return null;
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };
  const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets?.[0]) return null;
  const asset = res.assets[0];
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
  setProgressPhotos((prev) => [...prev, { id, dataUrl: uri, date, weightKg }]);
  return id;
}

/** Insert or replace a weigh-in for a day. Every weight on this tab goes through here. */
export function useSaveWeight() {
  const { setWeights } = useAppData();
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
  return (
    <Pressable onPress={on ? onPress : undefined} style={[s.btn, { backgroundColor: on ? colors.em : colors.sub }]}>
      <Text style={{ color: on ? '#000' : colors.muted, fontFamily: fonts.extrabold, fontWeight: '800', fontSize: SIZE.md }}>{label}</Text>
    </Pressable>
  );
}

/** The weekly check-in: weight, waist, photo, feel. 30 seconds. */
export function CheckInSheet({ last, onSave, onClose }: { last?: CheckIn; onSave: (c: Omit<CheckIn, 'date'>) => void; onClose: () => void }) {
  const { colors } = useTheme();
  const { unitSystem, weights, progressPhotos, setProgressPhotos } = useAppData();
  const saveWeight = useSaveWeight();
  const win = useWinFeedback();
  const imp = unitSystem === 'imperial';
  const [w, setW] = useState('');
  const [waist, setWaist] = useState('');
  const [feel, setFeel] = useState<Feel | null>(null);
  const [photoId, setPhotoId] = useState<string | null>(null);
  // Undo here is final (no 5 s window): drop the local file and the cloud copy too, or the
  // next pull brings the photo back (11-19).
  const undoPhoto = (id: string) => {
    const p = progressPhotos.find((x) => x.id === id);
    setProgressPhotos((prev) => prev.filter((x) => x.id !== id));
    if (!p) return;
    if (p.dataUrl.startsWith('file://')) FileSystem.deleteAsync(p.dataUrl, { idempotent: true }).catch(() => {});
    void deleteProgressPhotoCloud(p);
  };
  const today = localDateStr();
  const lastKg = weights.length ? weights[weights.length - 1].kg : null;

  const kg = parseNum(w) > 0 ? (imp ? parseNum(w) / LB : parseNum(w)) : null;
  const waistNum = parseNum(waist) > 0 ? (imp ? parseNum(waist) : parseNum(waist) / 2.54) : null;
  const sane = (kg == null || (kg > 25 && kg < 350)) && (waistNum == null || (waistNum > 18 && waistNum < 80));
  const any = kg != null || waistNum != null || feel != null || photoId != null;

  const save = () => {
    if (kg != null) saveWeight(kg, today);
    onSave({ weightKg: kg ?? undefined, waistIn: waistNum ? Math.round(waistNum * 10) / 10 : undefined, feel: feel ?? undefined, photoId: photoId ?? undefined });
    haptic('success');
    win.small({ title: 'Checked in', body: 'Your shutter just updated' });
    onClose();
  };

  return (
    <PSheet title="Weekly check-in" sub="Four quick things. Skip any you don't have." onClose={onClose}>
      <View style={{ flexDirection: 'row', gap: SPACE.md, marginTop: SPACE.lg }}>
        <Field label="WEIGHT" unit={imp ? 'lb' : 'kg'} value={w} onChange={setW} placeholder={lastKg ? (imp ? lastKg * LB : lastKg).toFixed(1) : '—'} />
        <Field label="WAIST" unit={imp ? 'in' : 'cm'} value={waist} onChange={setWaist} placeholder={last?.waistIn ? (imp ? last.waistIn : last.waistIn * 2.54).toFixed(1) : '—'} />
      </View>
      <Text style={[s.hint, { color: colors.muted }]}>Waist: tape at the belly button, relaxed, after breathing out.</Text>

      <Text style={[s.label, { color: colors.mutedHi, marginTop: SPACE.lg }]}>HOW DID THIS WEEK FEEL?</Text>
      {/* own geometry: five feel buttons share the row, gap kept */}
      <View style={{ flexDirection: 'row', gap: 6 }}>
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

      <Text style={[s.label, { color: colors.mutedHi, marginTop: SPACE.lg }]}>PHOTO · ONLY YOU CAN SEE IT</Text>
      {photoId ? (
        <View style={[s.row, { borderColor: colors.emLine, backgroundColor: colors.emDim }]}>
          <Text style={{ color: colors.emHi, fontFamily: fonts.semibold, fontSize: SIZE.sm, flex: 1 }}>Photo added to your time-lapse</Text>
          <Pressable onPress={() => { const id = photoId; undoPhoto(id); setPhotoId(null); }} hitSlop={8}><Text style={{ color: colors.mutedHi, fontFamily: fonts.semibold, fontSize: 12 }}>Undo</Text></Pressable>{/* own geometry: fixed 46px row */}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
          {(['camera', 'library'] as const).map((src) => (
            <Pressable key={src} onPress={async () => { const id = await pickProgressPhoto(setProgressPhotos, today, kg ?? lastKg, src); if (id) setPhotoId(id); }} style={[s.row, { flex: 1, borderColor: colors.border, backgroundColor: colors.card, justifyContent: 'center' }]}>
              <Text style={{ color: colors.text, fontFamily: fonts.semibold, fontSize: SIZE.sm }}>{src === 'camera' ? 'Take photo' : 'From library'}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {!sane && <Text style={[s.hint, { color: colors.amber }]}>That number looks off. Check the unit.</Text>}
      <PrimaryBtn label="Save check-in" on={any && sane} onPress={save} />
    </PSheet>
  );
}

/** A weigh-in on a past day (the "Missing something?" fix for Body). */
export function PastWeighInSheet({ onClose }: { onClose: () => void }) {
  const { unitSystem } = useAppData();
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
  const { unitSystem, demographics } = useAppData();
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

export function SignalSheet({ id, value, onClose }: { id: SignalId; value: string | null; onClose: () => void }) {
  const { colors } = useTheme();
  const info = SIGNAL_INFO[id];
  return (
    <PSheet title={info.title} onClose={onClose}>
      <Text style={[s.big, { color: value ? colors.white : colors.muted }]}>{value ?? 'Locked'}</Text>
      {!value && <Text style={[s.body, { color: colors.amber }]}>{info.unlock}</Text>}
      <Text style={[s.body, { color: colors.text }]}>{info.what}</Text>
      <View style={[s.kv, { borderColor: colors.border }]}>
        <Text style={[s.label, { color: colors.mutedHi }]}>HEALTHY ZONE</Text>
        <Text style={[s.body, { color: colors.text, marginTop: 0 }]}>{info.zone}</Text>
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
        ['Gaps', 'Missing a few days never lowers a score. After a while a blade says “Out of date” and keeps its last score.'],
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
  sheet: { borderWidth: 1, borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet, padding: SPACE.lg, paddingBottom: 34 }, // paddingBottom: own geometry, home-indicator clearance
  grab: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: SPACE.md },
  sub: { fontSize: SIZE.sm, fontFamily: 'Geist-Regular', marginTop: 2 },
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
