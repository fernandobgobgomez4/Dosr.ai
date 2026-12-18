// Bloodwork Upload — 4-stage bottom sheet (pick → scanning → review/manual).
// Ported from the web BloodworkUploadSheet (App.jsx:11601). File upload accepts
// TXT/CSV lab-portal exports only and runs them through MARKER_PATTERNS on
// device. PDF is deliberately NOT accepted in 1.0: the on-device extractor
// never inflated compressed text streams, so it silently failed on nearly every
// real lab PDF. PDF handling moves to the cloud path (scan-bloodwork) in 1.0.1 —
// until then, photo/screenshot scan is the supported route for a PDF report.
import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Pressable } from './Pressable';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Image } from 'expo-image';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Rect, Stop } from 'react-native-svg';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import { useTheme } from '../lib/ThemeContext';
import { CARD_DEPTH } from '../lib/depth';
import { haptic } from '../lib/haptics';
import { fonts, RADIUS, SIZE, SPACE } from '../lib/theme';
import {
  ALL_MARKERS,
  BLOODWORK_PANELS,
  judgeMarker,
  rangeText,
  type EnrichedMarker,
  type Marker,
  type MarkerMeta,
} from '../lib/bloodworkPanels';
import { roundLab, toOurUnit, unitChoices } from '../lib/labUnits';
import { useFoodSetup } from '../lib/AppDataContext';
import { scanBloodworkPhoto } from '../lib/scanBloodwork';
import { usePersistentState } from '../lib/storage';
import { useLocalUserId, scopedKey } from '../lib/localUserId';
import { localDateStr } from '../lib/dates';
import { Icon } from './Icon';
import { Mascot } from './Mascot';
import { Bounce } from './Bounce';
import { DatePickerField } from './DatePickerField';
import { parseNum } from '../lib/numericField';

import { AppTextInput, fieldStyle, fieldLabel } from './Input';
import { useOnAccent } from './nutrition/kit';
export type BloodworkDraw = {
  id: number;
  date: string;
  label: string;
  /** Results in each marker's own unit (lib/bloodworkPanels.ts), the only numbers any screen judges. */
  values: Record<string, number>;
  source?: string;
  /** Per result, what the sheet printed (E10): its unit and value, the lab's own range, or "unit not
   *  recognised" (kept here only, never in `values`). Draws saved before E10 have none: judged as before. */
  meta?: Record<string, MarkerMeta>;
};

type Stage = 'pick' | 'scanning' | 'review' | 'manual';

// Marker text-pattern map — verbatim from App.jsx:11614. Each marker matches
// common textual representations from US lab providers. Patterns are lenient.
// NOTE: every alternation must be wrapped in (?:…) — a bare `a|b…(\d+)` makes
// the capture group belong to the last branch only, so `a` matches with no value.
const MARKER_PATTERNS: { id: string; patterns: RegExp[] }[] = [
  { id: 'tt',   patterns: [/testosterone[,\s]+total[^0-9-]{0,40}([0-9]{2,4}(?:\.[0-9]+)?)/i, /total\s+testosterone[^0-9-]{0,40}([0-9]{2,4}(?:\.[0-9]+)?)/i] },
  { id: 'ft',   patterns: [/free\s+testosterone[^0-9-]{0,40}([0-9]{1,4}(?:\.[0-9]+)?)/i, /testosterone[,\s]+free[^0-9-]{0,40}([0-9]{1,4}(?:\.[0-9]+)?)/i] },
  { id: 'e2',   patterns: [/estradiol(?:\s+sensitive)?[^0-9-]{0,40}([0-9]{1,3}(?:\.[0-9]+)?)/i, /\bE2\b[^0-9-]{0,30}([0-9]{1,3}(?:\.[0-9]+)?)/i] },
  { id: 'shbg', patterns: [/(?:shbg|sex\s+hormone\s+binding)[^0-9-]{0,40}([0-9]{1,3}(?:\.[0-9]+)?)/i] },
  { id: 'dht',  patterns: [/(?:dihydrotestosterone|\bdht\b)[^0-9-]{0,40}([0-9]{1,3}(?:\.[0-9]+)?)/i] },
  { id: 'prl',  patterns: [/prolactin[^0-9-]{0,40}([0-9]{1,3}(?:\.[0-9]+)?)/i] },
  { id: 'lh',   patterns: [/(?:\blh\b|luteinizing\s+hormone)[^0-9-]{0,40}([0-9]{1,3}(?:\.[0-9]+)?)/i] },
  { id: 'fsh',  patterns: [/(?:\bfsh\b|follicle\s+stimulating)[^0-9-]{0,40}([0-9]{1,3}(?:\.[0-9]+)?)/i] },
  { id: 'prg',  patterns: [/progesterone[^0-9-]{0,40}([0-9]{1,3}(?:\.[0-9]+)?)/i] },
  { id: 'tc',   patterns: [/(?:cholesterol[,\s]+total|total\s+cholesterol)[^0-9-]{0,40}([0-9]{2,4})/i] },
  { id: 'ldl',  patterns: [/\bldl\b(?:\s+cholesterol)?[^0-9-]{0,40}([0-9]{2,3})/i] },
  { id: 'hdl',  patterns: [/\bhdl\b(?:\s+cholesterol)?[^0-9-]{0,40}([0-9]{2,3})/i] },
  { id: 'tg',   patterns: [/triglycerides?[^0-9-]{0,40}([0-9]{2,4})/i] },
  { id: 'alt',  patterns: [/(?:\balt\b|alanine)[^0-9-]{0,40}([0-9]{1,3})/i] },
  { id: 'ast',  patterns: [/(?:\bast\b|aspartate)[^0-9-]{0,40}([0-9]{1,3})/i] },
  { id: 'ggt',  patterns: [/(?:\bggt\b|gamma[\s-]*(?:glutamyl|gt\b))[^0-9-]{0,40}([0-9]{1,3})/i] },
  { id: 'glu',  patterns: [/glucose(?:\s+fasting)?[^0-9-]{0,40}([0-9]{2,3})/i] },
  { id: 'a1c',  patterns: [/(?:hemoglobin\s+a1c|a1c)[^0-9-]{0,40}([0-9]{1,2}(?:\.[0-9]+)?)/i] },
  { id: 'hct',  patterns: [/(?:hematocrit|\bhct\b)[^0-9-]{0,40}([0-9]{2}(?:\.[0-9]+)?)/i] },
  { id: 'hgb',  patterns: [/(?:hemoglobin(?!\s+a1c)|\bhgb\b)[^0-9-]{0,40}([0-9]{1,2}(?:\.[0-9]+)?)/i] },
  { id: 'crp',  patterns: [/(?:\bcrp\b|c-reactive)[^0-9-]{0,40}([0-9]{1,2}(?:\.[0-9]+)?)/i] },
];

function extractFromText(text: string): Record<string, number> {
  const found: Record<string, number> = {};
  MARKER_PATTERNS.forEach(({ id, patterns }) => {
    for (const p of patterns) {
      const m = text.match(p);
      if (m && m[1]) {
        const val = parseNum(m[1]);
        if (!isNaN(val) && val > 0) {
          found[id] = val;
          break;
        }
      }
    }
  });
  return found;
}

// Reanimated shimmer band — same approach as the Interactions scan modal.
function ShimmerBar() {
  const { colors } = useTheme();
  const TRACK = 200;
  const BAND = 100;
  const x = useSharedValue(-BAND);
  React.useEffect(() => {
    x.value = withRepeat(withTiming(TRACK, { duration: 1200, easing: Easing.linear }), -1);
  }, [x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View
      style={{
        width: TRACK,
        height: 4,
        backgroundColor: colors.sub,
        borderRadius: 2,
        overflow: 'hidden',
        marginTop: SPACE.sm,
      }}
    >
      <Animated.View style={[{ width: BAND, height: 4 }, style]}>
        <Svg width={BAND} height={4}>
          <Defs>
            <SvgLinearGradient id="bwShimmer" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={colors.em} stopOpacity={0} />
              <Stop offset="0.5" stopColor={colors.em} stopOpacity={1} />
              <Stop offset="1" stopColor={colors.em} stopOpacity={0} />
            </SvgLinearGradient>
          </Defs>
          <Rect width={BAND} height={4} fill="url(#bwShimmer)" />
        </Svg>
      </Animated.View>
    </View>
  );
}

export function BloodworkUploadSheet({
  onClose,
  onSave,
  initialStage = 'pick',
  editing,
}: {
  onClose: () => void;
  onSave: (draw: Omit<BloodworkDraw, 'id'>) => void;
  initialStage?: Stage;
  /** A saved draw to fix (audit C8 #8): opens on manual entry with its date, label and values. */
  editing?: BloodworkDraw;
}) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills, by contrast (E14)
  const [stage, setStage] = useState<Stage>(editing ? 'manual' : initialStage);
  const [filename, setFilename] = useState(() => (editing?.source && editing.source !== 'Manual entry' ? editing.source : ''));
  // Values as typed or read, each in `units[id]` ('' = the marker's own unit). A result saved "unit not
  // recognised" comes back as printed, so it can be fixed (E10).
  const [extracted, setExtracted] = useState<Record<string, number | string>>(() => {
    const out: Record<string, number | string> = { ...(editing?.values ?? {}) };
    for (const [id, mt] of Object.entries(editing?.meta ?? {})) if (mt.unjudged && mt.raw != null) out[id] = mt.raw;
    return out;
  });
  const [units, setUnits] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(editing?.meta ?? {}).filter(([, mt]) => mt.unjudged && mt.unit).map(([id, mt]) => [id, mt.unit!])),
  );
  // The lab's own range per result, in the same unit as the value beside it (`units[id]`): converted together
  // with the value, so fixing a misread unit fixes both.
  const [labRange, setLabRange] = useState<Record<string, { low?: number; high?: number }>>(() =>
    Object.fromEntries(
      Object.entries(editing?.meta ?? {})
        .filter(([, mt]) => !mt.unjudged && (mt.low != null || mt.high != null))
        .map(([id, mt]) => [id, { low: mt.low, high: mt.high }]),
    ),
  );
  const { demographics } = useFoodSetup();
  const sex = demographics?.gender ?? undefined;
  // Local (not UTC) today, so the default never shows the wrong day near midnight.
  const [drawDate, setDrawDate] = useState(() => editing?.date ?? localDateStr());
  const [drawLabel, setDrawLabel] = useState(editing?.label ?? '');
  const [scanError, setScanError] = useState('');
  const [panelTab, setPanelTab] = useState<string>('hormones');
  // Captured lab photo (shown during review/manual so you can read off it). Used
  // by the photo-scan flow; the photo itself isn't persisted to the draw.
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  // The lab photo's working copy lives in the cache and is deleted when the sheet closes (C8 #36:
  // copies piled up in documentDirectory forever, health documents outside any draw).
  const photoCopy = React.useRef<string | null>(null);
  const dropPhotoCopy = () => {
    const old = photoCopy.current;
    photoCopy.current = null;
    if (old) FileSystem.deleteAsync(old, { idempotent: true }).catch(() => {});
  };
  React.useEffect(() => () => dropPhotoCopy(), []);

  // ── AI scan consent ────────────────────────────────────────────────────────
  // A lab image must NOT be sent to the scan-bloodwork Edge Function (which
  // forwards it to Anthropic) until the user explicitly agrees. Persisted under
  // dosr_bloodworkScanConsent:${userId} — a person's consent, not a device's,
  // so a second account on a shared device gets its own prompt (auto-wiped on
  // account deletion via the dosr_* cleanup too, so a re-created account
  // re-prompts). Trust the flag only once `consentHydrated` is true.
  //
  // The consent UI renders INLINE inside this sheet (see the CONSENT stage
  // below), not as its own <Modal>. iOS refuses to present a second modal on
  // top of an already-presented one, so a sibling <Modal> silently never
  // appeared — which also dead-ended both photo buttons, since pickPhoto bails
  // as soon as it asks for consent.
  const { userId } = useLocalUserId();
  const [bloodworkScanConsent, setBloodworkScanConsent, consentHydrated] =
    usePersistentState<boolean>(scopedKey('bloodworkScanConsent', userId), false);
  const [showConsent, setShowConsent] = useState(false);
  // Which scan button (camera vs library) the user tapped, so "I Agree" can
  // proceed with that same action without a second tap.
  const [pendingFromCamera, setPendingFromCamera] = useState(false);

  const pickFile = async () => {
    setScanError('');
    haptic('light');
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['text/plain', 'text/csv'],
        copyToCacheDirectory: true,
      });
      if (res.canceled) return;
      const asset = res.assets[0];
      setFilename(asset.name);
      setStage('scanning');

      const ext = asset.name.toLowerCase().split('.').pop();
      let text = '';

      if (ext === 'txt' || ext === 'csv') {
        text = await FileSystem.readAsStringAsync(asset.uri);
      } else {
        // Still reachable: some Android providers ignore the MIME filter above.
        setScanError(
          "I can only read TXT or CSV exports as files. For a PDF or a paper report, take a photo or screenshot of it instead.",
        );
        setStage('pick');
        haptic('error');
        return;
      }

      const found = extractFromText(text);
      if (Object.keys(found).length === 0) {
        setScanError(
          "I couldn't pull any marker values out of that file. Take a photo or screenshot of the report instead — that reads far more reliably — or enter the values by hand.",
        );
        setStage('pick');
        haptic('error');
        return;
      }
      setExtracted(found);
      setUnits({});
      setLabRange({});
      setStage('review');
      haptic('medium');
    } catch {
      setScanError(
        'Something went wrong reading that file. Take a photo or screenshot of the report instead, or enter the values by hand.',
      );
      setStage('pick');
      haptic('error');
    }
  };

  // Snap or pick a photo of a paper/screen lab report, then try the vision-OCR
  // proxy. If the proxy isn't deployed (or finds nothing), fall back to manual
  // entry with the photo shown so the values are easy to copy across.
  const startPhotoScan = async (fromCamera: boolean) => {
    setScanError('');
    haptic('light');
    try {
      const perm = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setScanError(
          fromCamera
            ? 'Camera access is needed to photograph your labs. Enable it in Settings, or upload a CSV / enter manually.'
            : 'Photo access is needed to pick a lab image. Enable it in Settings, or upload a CSV / enter manually.',
        );
        haptic('error');
        return;
      }
      const res = fromCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.7, mediaTypes: ['images'] })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.7, mediaTypes: ['images'] });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];

      // Persist the capture so the URI survives the flow.
      let uri = asset.uri;
      try {
        const ext = (asset.uri.split('.').pop() || 'jpg').split('?')[0];
        const dest = `${FileSystem.cacheDirectory}lab_${Date.now()}.${ext}`;
        await FileSystem.copyAsync({ from: asset.uri, to: dest });
        dropPhotoCopy();
        photoCopy.current = dest;
        uri = dest;
      } catch {
        // keep the picker URI
      }
      setPhotoUri(uri);
      setFilename('Lab photo');
      setStage('scanning');

      // Flaky scans (queue #11): a full-size phone photo often went over the
      // function's 5 MB cap once base64'd, and library photos can be HEIC
      // labelled as JPEG; both came back "unavailable". Send a 1600 px wide
      // JPEG instead: small, always a real JPEG, still sharp enough for lab text.
      const small = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: 1600 } }], {
        compress: 0.8,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      });
      const result = await scanBloodworkPhoto(small.base64 ?? '', 'image/jpeg');

      if (result.source === 'ocr' && Object.keys(result.values).length > 0) {
        // Each value and its printed range stay as printed, in the printed unit; both convert at judge/save time.
        const vals: Record<string, number> = {};
        const us: Record<string, string> = {};
        const rs: Record<string, { low?: number; high?: number }> = {};
        for (const [id, r] of Object.entries(result.values)) {
          vals[id] = r.value;
          if (r.unit) us[id] = r.unit;
          if (r.low != null || r.high != null) rs[id] = { ...(r.low != null ? { low: r.low } : {}), ...(r.high != null ? { high: r.high } : {}) };
        }
        setExtracted(vals);
        setUnits(us);
        setLabRange(rs);
        setStage('review');
        haptic('medium');
      } else {
        // Proxy not deployed yet (or nothing read) → photo-guided manual entry.
        setExtracted({});
        setUnits({});
        setLabRange({});
        setStage('manual');
        haptic('tick');
      }
    } catch {
      setScanError('Something went wrong with that photo. Try again, or enter the values by hand.');
      setStage('pick');
      haptic('error');
    }
  };

  // Consent chokepoint: BOTH scan buttons (Take a photo / Choose photo) call
  // pickPhoto, and pickPhoto is the ONLY path that reaches scanBloodworkPhoto
  // (file upload and manual entry never send) — so this one guard covers every
  // send path. If consent isn't granted yet (or hasn't hydrated), swap the sheet
  // to the inline consent panel and bail: no camera/library launch and no file
  // read happen.
  const pickPhoto = (fromCamera: boolean) => {
    if (!consentHydrated || !bloodworkScanConsent) {
      setPendingFromCamera(fromCamera);
      setShowConsent(true);
      return;
    }
    startPhotoScan(fromCamera);
  };

  // "I Agree": record consent, drop the consent panel, then proceed with the
  // scan the user originally started — calling startPhotoScan directly so we
  // don't re-read the not-yet-committed flag through pickPhoto's guard.
  const acceptScanConsent = () => {
    haptic('success');
    setBloodworkScanConsent(true);
    setShowConsent(false);
    startPhotoScan(pendingFromCamera);
  };

  // "Not now": return to the pick screen WITHOUT granting consent and WITHOUT
  // scanning. Declining is not agreeing.
  const dismissScanConsent = () => {
    haptic('tick');
    setShowConsent(false);
  };

  const startManual = () => {
    haptic('tick');
    setExtracted({});
    setUnits({});
    setLabRange({});
    setFilename('');
    setPhotoUri(null);
    setStage('manual');
  };

  const updateValue = (id: string, val: string) => {
    setExtracted((prev) => {
      if (val === '') {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      const num = parseNum(val);
      return { ...prev, [id]: isNaN(num) ? val : num };
    });
  };

  // Hand entry's unit switch: the next unit this marker is printed in (the typed number stays; it's now in that
  // unit). A unit read off a sheet that isn't in the list joins the cycle so it can be picked back.
  const cycleUnit = (id: string) => {
    haptic('tick');
    setUnits((prev) => {
      const list = unitChoices(id);
      if (list.length < 2 && !prev[id]) return prev;
      const cur = prev[id] ?? list[0] ?? '';
      const opts = list.some((u) => u.toLowerCase() === cur.toLowerCase()) ? list : [...list, cur];
      const at = opts.findIndex((u) => u.toLowerCase() === cur.toLowerCase());
      const next = opts[(at + 1) % opts.length] ?? '';
      const out = { ...prev };
      if (!next || next === list[0]) delete out[id];
      else out[id] = next;
      return out;
    });
  };

  const save = () => {
    // E10: each value goes into `values` in the marker's own unit. A unit we can't convert is kept only as
    // printed (meta, unjudged), never guessed into `values`.
    const numValues: Record<string, number> = {};
    const meta: Record<string, MarkerMeta> = {};
    Object.entries(extracted).forEach(([k, v]) => {
      const n = typeof v === 'number' ? v : parseNum(String(v));
      if (isNaN(n)) return;
      const unit = units[k];
      const ours = toOurUnit(k, n, unit);
      if (ours == null) {
        meta[k] = { raw: n, ...(unit ? { unit } : {}), unjudged: true };
        return;
      }
      const converted = unit && ours !== n;
      numValues[k] = converted ? roundLab(ours) : n;
      const r = rangeInOurUnit(k, labRange[k], unit);
      if (converted || r) meta[k] = { ...(converted ? { unit, raw: n } : {}), ...(r?.low != null ? { low: r.low } : {}), ...(r?.high != null ? { high: r.high } : {}) };
    });
    if (Object.keys(numValues).length === 0 && Object.keys(meta).length === 0) return;
    // Success haptic is owned by the parent's win.small('Draw logged') fired in
    // onSave — firing it here too would double-buzz.
    onSave({
      date: drawDate,
      label: drawLabel.trim() || 'Lab Upload',
      values: numValues,
      source: filename || 'Manual entry',
      ...(Object.keys(meta).length ? { meta } : {}),
    });
    onClose();
  };

  const reviewItems = useMemo(
    () =>
      Object.entries(extracted)
        .map(([id, val]) => ({
          id,
          val,
          m: ALL_MARKERS.find((x) => x.id === id),
        }))
        .filter((x): x is { id: string; val: number | string; m: (typeof ALL_MARKERS)[number] } => !!x.m),
    [extracted],
  );

  const headerTitle = showConsent
    ? 'AI Bloodwork Analysis'
    : stage === 'pick'
      ? 'Add Lab Results'
      : stage === 'scanning'
        ? 'Reading…'
        : stage === 'manual'
          ? editing ? 'Edit draw' : 'Manual Entry'
          : 'Review Extracted';
  const headerSub = showConsent
    ? 'Before we scan your photo'
    : stage === 'pick'
      ? 'Upload a file, snap a photo, or enter manually'
      : stage === 'scanning'
        ? filename
        : stage === 'manual'
          ? 'Type values from your lab report'
          : `${reviewItems.length} markers detected`;

  const LS = fieldLabel(colors);
  const IS = { ...fieldStyle(colors) };

  const selectedPanel = BLOODWORK_PANELS.find((p) => p.id === panelTab) || BLOODWORK_PANELS[0];

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: RADIUS.sheet,
              borderTopRightRadius: RADIUS.sheet,
              borderWidth: 1,
              borderColor: colors.border,
              maxHeight: '90%',
            }}
          >
            <ScrollView
              // own geometry: 20 side gutter and 28 bottom are the sheet's frame (4 off the scale either way)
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
                  gap: SPACE.md,
                }}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={{
                      fontSize: SIZE.xl,
                      color: colors.ink,
                      fontFamily: fonts.extrabold,
                      letterSpacing: -0.5,
                    }}
                  >
                    {headerTitle}
                  </Text>
                  <Text
                    style={{
                      fontSize: SIZE.xs, // one line that can carry a count: steps down, never up
                      color: colors.mutedHi,
                      marginTop: 2,
                      fontFamily: fonts.regular,
                    }}
                    numberOfLines={1}
                  >
                    {headerSub}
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
                    width: 40,
                    height: 40,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="x" size={14} color={colors.muted} />
                </Pressable>
              </View>

              {/* ── PICK stage ─────────────────────────────────────────── */}
              {stage === 'pick' && !showConsent && (
                <>
                  <Pressable
                    onPress={pickFile}
                    style={{
                      backgroundColor: colors.card,
                      ...CARD_DEPTH,
                      borderWidth: 1,
                      borderColor: colors.emLine,
                      borderStyle: 'dashed',
                      borderRadius: RADIUS.lg,
                      paddingVertical: 30, // own geometry: the drop zone's tall frame
                      paddingHorizontal: SPACE.lg,
                      alignItems: 'center',
                      gap: SPACE.md,
                      marginBottom: SPACE.md,
                    }}
                  >
                    <View
                      style={{
                        width: 54,
                        height: 54,
                        borderRadius: RADIUS.lg,
                        backgroundColor: colors.emDim,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon name="save" size={24} color={colors.em} strokeWidth={1.8} />
                    </View>
                    <View style={{ alignItems: 'center' }}>
                      <Text
                        style={{
                          fontSize: SIZE.md,
                          color: colors.ink,
                          fontFamily: fonts.extrabold,
                          letterSpacing: -0.21,
                        }}
                      >
                        Upload lab file
                      </Text>
                      <Text
                        style={{
                          fontSize: SIZE.xs,
                          color: colors.mutedHi,
                          marginTop: SPACE.xs,
                          fontFamily: fonts.regular,
                          lineHeight: 16.5,
                          textAlign: 'center',
                        }}
                      >
                        TXT or CSV exports only. For a PDF or a{'\n'}
                        paper report, use the photo scan below.
                      </Text>
                    </View>
                  </Pressable>

                  {/* Photo capture — snap or pick a lab report image */}
                  {/* own geometry: two-up photo buttons, gap 10 and label size kept */}
                  <View style={{ flexDirection: 'row', gap: SPACE.md, marginBottom: SPACE.md }}>
                    <Bounce
                      onPress={() => pickPhoto(true)}
                      style={{
                        flex: 1,
                        backgroundColor: colors.card,
                        ...CARD_DEPTH,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: RADIUS.md,
                        paddingVertical: SPACE.md,
                        minHeight: 48,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: SPACE.sm,
                      }}
                    >
                      <Icon name="camera" size={15} color={colors.em} strokeWidth={2} />
                      <Text style={{ fontSize: 13.5, color: colors.text, fontFamily: fonts.bold, letterSpacing: -0.13 }}>
                        Take a photo
                      </Text>
                    </Bounce>
                    <Bounce
                      onPress={() => pickPhoto(false)}
                      style={{
                        flex: 1,
                        backgroundColor: colors.card,
                        ...CARD_DEPTH,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: RADIUS.md,
                        paddingVertical: SPACE.md,
                        minHeight: 48,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: SPACE.sm,
                      }}
                    >
                      <Icon name="upload" size={15} color={colors.em} strokeWidth={2} />
                      <Text style={{ fontSize: 13.5, color: colors.text, fontFamily: fonts.bold, letterSpacing: -0.13 }}>
                        Choose photo
                      </Text>
                    </Bounce>
                  </View>

                  <Pressable
                    onPress={startManual}
                    style={{
                      backgroundColor: colors.card,
                      ...CARD_DEPTH,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: RADIUS.md,
                      paddingVertical: SPACE.md,
                      paddingHorizontal: SPACE.lg,
                      minHeight: 44,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: SPACE.sm,
                      marginBottom: SPACE.md,
                    }}
                  >
                    <Icon name="edit" size={14} color={colors.mutedHi} />
                    <Text
                      style={{
                        fontSize: SIZE.md,
                        color: colors.text,
                        fontFamily: fonts.bold,
                        letterSpacing: -0.14,
                      }}
                    >
                      Or enter values manually
                    </Text>
                  </Pressable>

                  {!!scanError && (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'flex-start',
                        gap: SPACE.sm,
                        paddingVertical: SPACE.md,
                        paddingHorizontal: SPACE.md,
                        backgroundColor: 'rgba(239,68,68,0.08)',
                        borderWidth: 1,
                        borderColor: 'rgba(239,68,68,0.3)',
                        borderRadius: RADIUS.md,
                        marginBottom: SPACE.sm,
                      }}
                    >
                      <Icon name="warn" size={13} color={colors.red} />
                      <Text
                        style={{
                          flex: 1,
                          fontSize: SIZE.xs,
                          color: colors.red,
                          fontFamily: fonts.semibold,
                          lineHeight: 15.4,
                        }}
                      >
                        {scanError}
                      </Text>
                    </View>
                  )}

                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'flex-start',
                      gap: SPACE.sm,
                      paddingVertical: SPACE.md,
                      paddingHorizontal: SPACE.md,
                      backgroundColor: colors.card,
                      ...CARD_DEPTH,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: RADIUS.md,
                    }}
                  >
                    <Icon name="info" size={13} color={colors.mutedHi} />
                    <Text
                      style={{
                        flex: 1,
                        fontSize: SIZE.xs,
                        color: colors.mutedHi,
                        fontFamily: fonts.regular,
                        lineHeight: 16,
                      }}
                    >
                      File upload reads TXT and CSV lab exports. PDF isn&apos;t supported yet. For a
                      PDF, a paper report, or a portal screenshot, take a clear photo of it — that
                      path reads reliably — or type the values in.
                    </Text>
                  </View>
                </>
              )}

              {/* ── CONSENT panel ──────────────────────────────────────────
                  Rendered inline, swapped in place of the pick content, rather
                  than as a nested <Modal> — a second modal stacked on this
                  already-presented sheet never presents on iOS. The gate itself
                  is unchanged: nothing is captured or sent until "I Agree". */}
              {showConsent && (
                <>
                  <Text
                    style={{
                      fontSize: SIZE.sm,
                      color: colors.text,
                      fontFamily: fonts.regular,
                      lineHeight: 20,
                      marginBottom: SPACE.md,
                    }}
                  >
                    To read your marker values, the lab photo you choose is sent to Anthropic — a
                    third-party AI provider — through our secure server.
                  </Text>
                  <Text
                    style={{
                      fontSize: SIZE.sm,
                      color: colors.text,
                      fontFamily: fonts.regular,
                      lineHeight: 20,
                      marginBottom: SPACE.md,
                    }}
                  >
                    Only the photo is sent — nothing else about you, such as your name, demographics,
                    or health history.
                  </Text>
                  <Text
                    style={{
                      fontSize: SIZE.xs,
                      color: colors.mutedHi,
                      fontFamily: fonts.regular,
                      lineHeight: 17,
                      marginBottom: SPACE.lg,
                    }}
                  >
                    Prefer not to? You can enter your results by hand instead.
                  </Text>
                  <Pressable
                    onPress={acceptScanConsent}
                    style={{
                      backgroundColor: colors.em,
                      borderRadius: RADIUS.md,
                      paddingVertical: SPACE.lg,
                      minHeight: 50,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: SIZE.md,
                        color: onAccent,
                        fontFamily: fonts.extrabold,
                        letterSpacing: -0.13,
                      }}
                    >
                      I Agree — Analyze Photo
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={dismissScanConsent}
                    style={{
                      paddingVertical: SPACE.md,
                      minHeight: 44,
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginTop: SPACE.sm,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: SIZE.sm,
                        color: colors.mutedHi,
                        fontFamily: fonts.bold,
                      }}
                    >
                      Not now
                    </Text>
                  </Pressable>
                </>
              )}

              {/* ── SCANNING stage ─────────────────────────────────────── */}
              {stage === 'scanning' && (
                <View style={{ alignItems: 'center', paddingVertical: SPACE.lg, gap: SPACE.md }}>
                  <Mascot pose="scanning" size={108} />
                  <Text
                    style={{
                      fontSize: SIZE.md,
                      color: colors.ink,
                      fontFamily: fonts.extrabold,
                      letterSpacing: -0.21,
                    }}
                  >
                    Reading marker values…
                  </Text>
                  <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono }}>
                    {filename}
                  </Text>
                  <ShimmerBar />
                </View>
              )}

              {/* ── REVIEW stage ───────────────────────────────────────── */}
              {stage === 'review' && (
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
                    <Text
                      style={{
                        flex: 1,
                        fontSize: SIZE.sm,
                        color: colors.em,
                        fontFamily: fonts.bold,
                        letterSpacing: -0.115,
                      }}
                    >
                      Found {reviewItems.length} markers · review and edit, then save
                    </Text>
                  </View>

                  <View style={{ gap: SPACE.md, marginBottom: SPACE.md }}>
                    <View>
                      <Text style={LS}>Draw date</Text>
                      <DatePickerField value={drawDate} onChange={setDrawDate} />
                    </View>
                    <View>
                      <Text style={LS}>Label (optional)</Text>
                      <AppTextInput
                        maxLength={80}
                        value={drawLabel}
                        onChangeText={setDrawLabel}
                        placeholder="e.g. Mid-cycle"
                        placeholderTextColor={colors.muted}
                        style={IS}
                      />
                    </View>
                  </View>

                  <View style={{ gap: SPACE.xs, marginBottom: SPACE.lg }}>
                    {reviewItems.map(({ id, val, m }) => (
                      <EntryRow
                        key={id}
                        m={m}
                        sub={m.panelLabel}
                        val={val}
                        unit={units[id]}
                        lab={rangeInOurUnit(id, labRange[id], units[id])}
                        sex={sex}
                        onChange={(v) => updateValue(id, v)}
                        onUnit={() => cycleUnit(id)}
                      />
                    ))}
                  </View>

                  <Bounce
                    onPress={save}
                    haptic={null}
                    style={{
                      backgroundColor: colors.em,
                      paddingVertical: SPACE.lg,
                      minHeight: 52,
                      borderRadius: RADIUS.md,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: SIZE.md,
                        fontFamily: fonts.extrabold,
                        color: onAccent,
                        letterSpacing: -0.135,
                      }}
                    >
                      Save to history
                    </Text>
                  </Bounce>
                </>
              )}

              {/* ── MANUAL stage ───────────────────────────────────────── */}
              {stage === 'manual' && (
                <>
                  {/* If we got here from a photo, show it so the values are easy
                      to read off while typing. */}
                  {photoUri && (
                    <View style={{ marginBottom: SPACE.md }}>
                      <Image
                        source={{ uri: photoUri }}
                        style={{ width: '100%', height: 200, borderRadius: RADIUS.md, borderWidth: 1, borderColor: colors.border }}
                        contentFit="contain"
                      />
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'flex-start',
                          gap: SPACE.sm,
                          paddingVertical: SPACE.sm,
                          paddingHorizontal: SPACE.md,
                          backgroundColor: colors.card,
                          ...CARD_DEPTH,
                          borderWidth: 1,
                          borderColor: colors.border,
                          borderRadius: RADIUS.md,
                          marginTop: SPACE.sm,
                        }}
                      >
                        <Icon name="info" size={13} color={colors.mutedHi} />
                        <Text style={{ flex: 1, fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.regular, lineHeight: 16 }}>
                          Couldn&apos;t read this photo. Type the values off it below, or try a sharper
                          shot. Only filled-in markers are saved.
                        </Text>
                      </View>
                    </View>
                  )}
                  <View style={{ gap: SPACE.md, marginBottom: SPACE.md }}>
                    <View>
                      <Text style={LS}>Draw date</Text>
                      <DatePickerField value={drawDate} onChange={setDrawDate} />
                    </View>
                    <View>
                      <Text style={LS}>Label</Text>
                      <AppTextInput
                        maxLength={80}
                        value={drawLabel}
                        onChangeText={setDrawLabel}
                        placeholder="e.g. Mid-cycle"
                        placeholderTextColor={colors.muted}
                        style={IS}
                      />
                    </View>
                  </View>

                  {/* Panel selector */}
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    // own geometry: the panel chips keep their size, corners and 5 gap
                    contentContainerStyle={{ gap: SPACE.xs, paddingBottom: 2 }}
                    style={{ marginBottom: SPACE.md }}
                  >
                    {BLOODWORK_PANELS.map((p) => {
                      const active = panelTab === p.id;
                      return (
                        <Pressable
                          key={p.id}
                          onPress={() => {
                            haptic('tick');
                            setPanelTab(p.id);
                          }}
                          hitSlop={6}
                          style={{
                            backgroundColor: active ? `${p.color}22` : colors.card,
                            borderWidth: 1,
                            borderColor: active ? `${p.color}55` : colors.border,
                            borderRadius: 8,
                            paddingVertical: SPACE.sm,
                            paddingHorizontal: 12,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12.5, // own geometry: chip label
                              fontFamily: fonts.bold,
                              color: active ? p.color : colors.mutedHi,
                            }}
                          >
                            {p.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  <Text
                    style={{
                      fontSize: SIZE.xs,
                      color: colors.mutedHi,
                      fontFamily: fonts.regular,
                      marginBottom: SPACE.md,
                      lineHeight: 16,
                    }}
                  >
                    Type the values from your lab report. Leave blank what you don&apos;t have — only
                    filled-in markers are saved.
                  </Text>

                  <View style={{ gap: SPACE.xs, marginBottom: SPACE.lg }}>
                    {selectedPanel.markers.map((m) => (
                      <EntryRow
                        key={m.id}
                        m={m}
                        val={extracted[m.id]}
                        unit={units[m.id]}
                        lab={rangeInOurUnit(m.id, labRange[m.id], units[m.id])}
                        sex={sex}
                        onChange={(v) => updateValue(m.id, v)}
                        onUnit={() => cycleUnit(m.id)}
                      />
                    ))}
                  </View>

                  <Bounce
                    onPress={save}
                    haptic={null}
                    disabled={Object.keys(extracted).length === 0}
                    style={{
                      backgroundColor: Object.keys(extracted).length === 0 ? colors.card : colors.em,
                      borderWidth: Object.keys(extracted).length === 0 ? 1 : 0,
                      borderColor: colors.border,
                      paddingVertical: SPACE.lg,
                      minHeight: 52,
                      borderRadius: RADIUS.md,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: SIZE.md,
                        fontFamily: fonts.extrabold,
                        color: Object.keys(extracted).length === 0 ? colors.mutedHi : '#000',
                        letterSpacing: -0.135,
                      }}
                    >
                      {Object.keys(extracted).length === 0
                        ? 'Enter at least one value'
                        : `Save ${Object.keys(extracted).length} marker${Object.keys(extracted).length === 1 ? '' : 's'}`}
                    </Text>
                  </Bounce>
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** A printed range in the value's unit → the marker's own unit; edges whose unit can't be converted drop out. */
function rangeInOurUnit(id: string, r: { low?: number; high?: number } | undefined, unit: string | undefined) {
  if (!r) return undefined;
  const low = r.low != null ? toOurUnit(id, r.low, unit) : null;
  const high = r.high != null ? toOurUnit(id, r.high, unit) : null;
  if (low == null && high == null) return undefined;
  return { ...(low != null ? { low: roundLab(low) } : {}), ...(high != null ? { high: roundLab(high) } : {}) };
}

/**
 * One result in review or hand entry (E10, one row for both: they were two copies). The value is in `unit`
 * ('' = the marker's own); it's converted to judge it, against the lab's printed range when there is one.
 * The unit beside the box is a switch when the marker is printed in more than one unit. A unit we can't
 * convert is saved as printed and left unjudged, and the row says so.
 */
function EntryRow({
  m,
  sub,
  val,
  unit,
  lab,
  sex,
  onChange,
  onUnit,
}: {
  m: Marker | EnrichedMarker;
  sub?: string;
  val: number | string | undefined;
  unit: string | undefined;
  lab: { low?: number; high?: number } | undefined;
  sex: string | undefined;
  onChange: (v: string) => void;
  onUnit: () => void;
}) {
  const { colors } = useTheme();
  const hasValue = val !== undefined && val !== null && val !== '';
  const num = hasValue ? (typeof val === 'number' ? val : parseNum(String(val))) : NaN;
  const ours = !isNaN(num) ? toOurUnit(m.id, num, unit) : null;
  const unknownUnit = !isNaN(num) && ours == null;
  const j = judgeMarker(m, ours ?? NaN, sex, lab);
  const status = ours != null ? j.status : null;
  const sColor =
    status === 'low' || status === 'high' || status === 'low-far' || status === 'high-far'
      ? colors.red
      : status === 'ok'
        ? colors.green
        : status
          ? '#fbbf24'
          : colors.mutedHi;
  // Typed or read in another unit: the converted value leads the line, so the range beside it is in the same unit.
  const conv = unit && ours != null && ours !== num ? `= ${roundLab(ours)} ${m.unit} · ` : '';
  const line = unknownUnit ? `${unit ?? 'Unit'} not recognised · saved, not judged` : `${conv}${rangeText(j, m.unit)}`;
  const switchable = unitChoices(m.id).length > 1 || !!unit;
  const shownUnit = unit || m.unit;
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: SPACE.sm,
        paddingHorizontal: SPACE.md,
        gap: SPACE.sm,
        backgroundColor: hasValue ? colors.card : 'transparent',
        borderWidth: 1,
        borderColor: hasValue ? `${sColor}55` : colors.border,
        borderRadius: RADIUS.md,
      }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: SIZE.xs, color: hasValue ? colors.text : colors.mutedHi, fontFamily: fonts.semibold, letterSpacing: -0.115 }}>{m.name}</Text>
        <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, marginTop: 1 }}>
          {sub ? `${sub} · ` : ''}
          {line}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 }}>
        <AppTextInput
          maxLength={8}
          value={hasValue ? String(val) : ''}
          onChangeText={onChange}
          keyboardType="decimal-pad"
          placeholder="—"
          placeholderTextColor={colors.muted}
          style={{
            width: 64,
            textAlign: 'right',
            backgroundColor: colors.bg,
            borderWidth: 1,
            borderColor: hasValue ? `${sColor}55` : colors.border,
            // own geometry: the fixed-width value box; lab values never shrink
            borderRadius: RADIUS.sm,
            paddingVertical: SPACE.xs,
            paddingHorizontal: SPACE.sm,
            color: sColor,
            fontSize: 12.5,
            fontWeight: '700',
            fontFamily: fonts.mono,
          }}
        />
        <Pressable
          onPress={switchable ? onUnit : undefined}
          disabled={!switchable}
          hitSlop={8}
          accessibilityRole={switchable ? 'button' : undefined}
          accessibilityLabel={switchable ? `Unit ${shownUnit}. Tap for another unit` : undefined}
          style={{ minWidth: 34, minHeight: 28, justifyContent: 'center' }}
        >
          <Text
            style={{
              fontSize: 9, // own geometry: unit beside the fixed-width value box (units never shrink)
              color: unit ? colors.text : colors.mutedHi,
              fontFamily: fonts.medium,
              textDecorationLine: switchable ? 'underline' : 'none',
              textDecorationStyle: 'dotted',
              textDecorationColor: colors.mutedHi,
            }}
          >
            {shownUnit}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
