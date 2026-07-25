// Bloodwork Upload — 4-stage bottom sheet (pick → scanning → review/manual).
// Ported from the web BloodworkUploadSheet (App.jsx:11601). RN-friendly PDF
// text extraction: reads as base64, decodes to a latin-1 string, pulls text
// between BT…ET PDF text-stream markers + parenthesized strings as a
// fallback. Works on text-based lab portal exports (Quest, LabCorp, etc.);
// image-only PDFs fall through to manual entry.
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
import * as FileSystem from 'expo-file-system/legacy';
import { useTheme } from '../lib/ThemeContext';
import { haptic } from '../lib/haptics';
import { fonts } from '../lib/theme';
import {
  ALL_MARKERS,
  BLOODWORK_PANELS,
  markerStatus,
} from '../lib/bloodworkPanels';
import { scanBloodworkPhoto } from '../lib/scanBloodwork';
import { usePersistentState } from '../lib/storage';
import { Icon } from './Icon';
import { Mascot } from './Mascot';
import { Bounce } from './Bounce';
import { DatePickerField } from './DatePickerField';

export type BloodworkDraw = {
  id: number;
  date: string;
  label: string;
  values: Record<string, number>;
  source?: string;
};

type Stage = 'pick' | 'scanning' | 'review' | 'manual';

// Marker text-pattern map — verbatim from App.jsx:11614. Each marker matches
// common textual representations from US lab providers. Patterns are lenient.
const MARKER_PATTERNS: { id: string; patterns: RegExp[] }[] = [
  { id: 'tt',   patterns: [/testosterone[,\s]+total[^0-9-]{0,40}([0-9]{2,4}(?:\.[0-9]+)?)/i, /total\s+testosterone[^0-9-]{0,40}([0-9]{2,4}(?:\.[0-9]+)?)/i] },
  { id: 'ft',   patterns: [/free\s+testosterone[^0-9-]{0,40}([0-9]{1,4}(?:\.[0-9]+)?)/i, /testosterone[,\s]+free[^0-9-]{0,40}([0-9]{1,4}(?:\.[0-9]+)?)/i] },
  { id: 'e2',   patterns: [/estradiol(?:\s+sensitive)?[^0-9-]{0,40}([0-9]{1,3}(?:\.[0-9]+)?)/i, /\bE2\b[^0-9-]{0,30}([0-9]{1,3}(?:\.[0-9]+)?)/i] },
  { id: 'shbg', patterns: [/shbg|sex\s+hormone\s+binding[^0-9-]{0,40}([0-9]{1,3}(?:\.[0-9]+)?)/i] },
  { id: 'dht',  patterns: [/dihydrotestosterone|\bdht\b[^0-9-]{0,40}([0-9]{1,3}(?:\.[0-9]+)?)/i] },
  { id: 'prl',  patterns: [/prolactin[^0-9-]{0,40}([0-9]{1,3}(?:\.[0-9]+)?)/i] },
  { id: 'lh',   patterns: [/\blh\b|luteinizing\s+hormone[^0-9-]{0,40}([0-9]{1,3}(?:\.[0-9]+)?)/i] },
  { id: 'fsh',  patterns: [/\bfsh\b|follicle\s+stimulating[^0-9-]{0,40}([0-9]{1,3}(?:\.[0-9]+)?)/i] },
  { id: 'prg',  patterns: [/progesterone[^0-9-]{0,40}([0-9]{1,3}(?:\.[0-9]+)?)/i] },
  { id: 'tc',   patterns: [/cholesterol[,\s]+total|total\s+cholesterol[^0-9-]{0,40}([0-9]{2,4})/i] },
  { id: 'ldl',  patterns: [/\bldl\b(?:\s+cholesterol)?[^0-9-]{0,40}([0-9]{2,3})/i] },
  { id: 'hdl',  patterns: [/\bhdl\b(?:\s+cholesterol)?[^0-9-]{0,40}([0-9]{2,3})/i] },
  { id: 'tg',   patterns: [/triglycerides?[^0-9-]{0,40}([0-9]{2,4})/i] },
  { id: 'alt',  patterns: [/\balt\b|alanine[^0-9-]{0,40}([0-9]{1,3})/i] },
  { id: 'ast',  patterns: [/\bast\b|aspartate[^0-9-]{0,40}([0-9]{1,3})/i] },
  { id: 'ggt',  patterns: [/\bggt\b|gamma[^0-9-]{0,40}([0-9]{1,3})/i] },
  { id: 'glu',  patterns: [/glucose(?:\s+fasting)?[^0-9-]{0,40}([0-9]{2,3})/i] },
  { id: 'a1c',  patterns: [/a1c|hemoglobin\s+a1c[^0-9-]{0,40}([0-9]{1,2}(?:\.[0-9]+)?)/i] },
  { id: 'hct',  patterns: [/hematocrit|\bhct\b[^0-9-]{0,40}([0-9]{2}(?:\.[0-9]+)?)/i] },
  { id: 'hgb',  patterns: [/hemoglobin|\bhgb\b[^0-9-]{0,40}([0-9]{1,2}(?:\.[0-9]+)?)/i] },
  { id: 'crp',  patterns: [/\bcrp\b|c-reactive[^0-9-]{0,40}([0-9]{1,2}(?:\.[0-9]+)?)/i] },
];

function extractFromText(text: string): Record<string, number> {
  const found: Record<string, number> = {};
  MARKER_PATTERNS.forEach(({ id, patterns }) => {
    for (const p of patterns) {
      const m = text.match(p);
      if (m && m[1]) {
        const val = parseFloat(m[1]);
        if (!isNaN(val) && val > 0) {
          found[id] = val;
          break;
        }
      }
    }
  });
  return found;
}

// Base64 → latin-1 string. Avoids polyfilling Buffer just for this.
function base64ToLatin1(b64: string): string {
  // Standard atob is available in Hermes / Expo.
   
  if (typeof atob === 'function') return atob(b64);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const cleaned = b64.replace(/[^A-Za-z0-9+/=]/g, '');
  let out = '';
  for (let i = 0; i < cleaned.length; ) {
    const e1 = chars.indexOf(cleaned[i++]);
    const e2 = chars.indexOf(cleaned[i++]);
    const e3 = chars.indexOf(cleaned[i++]);
    const e4 = chars.indexOf(cleaned[i++]);
    const c1 = (e1 << 2) | (e2 >> 4);
    const c2 = ((e2 & 15) << 4) | (e3 >> 2);
    const c3 = ((e3 & 3) << 6) | e4;
    out += String.fromCharCode(c1);
    if (e3 !== 64) out += String.fromCharCode(c2);
    if (e4 !== 64) out += String.fromCharCode(c3);
  }
  return out;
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
        marginTop: 6,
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
}: {
  onClose: () => void;
  onSave: (draw: Omit<BloodworkDraw, 'id'>) => void;
  initialStage?: Stage;
}) {
  const { colors } = useTheme();
  const [stage, setStage] = useState<Stage>(initialStage);
  const [filename, setFilename] = useState('');
  const [extracted, setExtracted] = useState<Record<string, number | string>>({});
  // Local (not UTC) today, so the default never shows the wrong day near midnight.
  const [drawDate, setDrawDate] = useState(() => {
    const t = new Date();
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  });
  const [drawLabel, setDrawLabel] = useState('');
  const [scanError, setScanError] = useState('');
  const [panelTab, setPanelTab] = useState<string>('hormones');
  // Captured lab photo (shown during review/manual so you can read off it). Used
  // by the photo-scan flow; the photo itself isn't persisted to the draw.
  const [photoUri, setPhotoUri] = useState<string | null>(null);

  // ── AI scan consent ────────────────────────────────────────────────────────
  // A lab image must NOT be sent to the scan-bloodwork Edge Function (which
  // forwards it to Anthropic) until the user explicitly agrees. Persisted under
  // dosr_bloodworkScanConsent (auto-wiped on account deletion via the dosr_*
  // cleanup, so a re-created account re-prompts). Trust the flag only once
  // `consentHydrated` is true.
  //
  // The consent UI renders INLINE inside this sheet (see the CONSENT stage
  // below), not as its own <Modal>. iOS refuses to present a second modal on
  // top of an already-presented one, so a sibling <Modal> silently never
  // appeared — which also dead-ended both photo buttons, since pickPhoto bails
  // as soon as it asks for consent.
  const [bloodworkScanConsent, setBloodworkScanConsent, consentHydrated] =
    usePersistentState<boolean>('bloodworkScanConsent', false);
  const [showConsent, setShowConsent] = useState(false);
  // Which scan button (camera vs library) the user tapped, so "I Agree" can
  // proceed with that same action without a second tap.
  const [pendingFromCamera, setPendingFromCamera] = useState(false);

  const pickFile = async () => {
    setScanError('');
    haptic('light');
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'text/plain', 'text/csv'],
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
      } else if (ext === 'pdf') {
        const b64 = await FileSystem.readAsStringAsync(asset.uri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        const raw = base64ToLatin1(b64);
        // Extract PDF text-stream content (Begin/End Text markers)
        const btMatches = raw.match(/BT\s+([\s\S]*?)\s+ET/g) || [];
        text = btMatches.map((t) => t.replace(/[^\x20-\x7E\s]/g, ' ')).join(' ');
        // Fallback: parenthesized strings (PDF text literals)
        const parenMatches = raw.match(/\(([\x20-\x7E]{2,})\)/g) || [];
        text += ' ' + parenMatches.map((p) => p.slice(1, -1)).join(' ');
      } else {
        setScanError("I can only read PDF, TXT, or CSV files right now. Try a different format?");
        setStage('pick');
        haptic('error');
        return;
      }

      const found = extractFromText(text);
      if (Object.keys(found).length === 0) {
        setScanError(
          "I couldn't pull any marker values out of that file. Most lab PDFs store their text compressed in a way I can't read yet — try a photo of the report instead, or enter the values by hand.",
        );
        setStage('pick');
        haptic('error');
        return;
      }
      setExtracted(found);
      setStage('review');
      haptic('medium');
    } catch {
      setScanError(
        'Something went wrong reading that file. Try a different export, or enter the values by hand.',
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
            ? 'Camera access is needed to photograph your labs. Enable it in Settings, or upload a PDF / enter manually.'
            : 'Photo access is needed. Enable it in Settings, or upload a PDF / enter manually.',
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
        const dest = `${FileSystem.documentDirectory}lab_${Date.now()}.${ext}`;
        await FileSystem.copyAsync({ from: asset.uri, to: dest });
        uri = dest;
      } catch {
        // keep the picker URI
      }
      setPhotoUri(uri);
      setFilename('Lab photo');
      setStage('scanning');

      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const mime = uri.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
      const result = await scanBloodworkPhoto(base64, mime);

      if (result.source === 'ocr' && Object.keys(result.values).length > 0) {
        setExtracted(result.values);
        setStage('review');
        haptic('medium');
      } else {
        // Proxy not deployed yet (or nothing read) → photo-guided manual entry.
        setExtracted({});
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
  // (the PDF path and manual entry never send) — so this one guard covers every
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
      const num = parseFloat(val);
      return { ...prev, [id]: isNaN(num) ? val : num };
    });
  };

  const save = () => {
    const numValues: Record<string, number> = {};
    Object.entries(extracted).forEach(([k, v]) => {
      const n = typeof v === 'number' ? v : parseFloat(String(v));
      if (!isNaN(n)) numValues[k] = n;
    });
    if (Object.keys(numValues).length === 0) return;
    // Success haptic is owned by the parent's win.small('Draw logged') fired in
    // onSave — firing it here too would double-buzz.
    onSave({
      date: drawDate,
      label: drawLabel.trim() || 'Lab Upload',
      values: numValues,
      source: filename || 'Manual entry',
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
          ? 'Manual Entry'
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

  const LS = {
    fontSize: 10,
    color: colors.mutedHi,
    fontWeight: '700' as const,
    fontFamily: fonts.bold,
    letterSpacing: 1,
    textTransform: 'uppercase' as const,
    marginBottom: 5,
  };
  const IS = {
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

  const selectedPanel = BLOODWORK_PANELS.find((p) => p.id === panelTab) || BLOODWORK_PANELS[0];

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: colors.border,
              maxHeight: '90%',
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
                  marginBottom: 18,
                }}
              />

              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  marginBottom: 18,
                  gap: 10,
                }}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={{
                      fontSize: 20,
                      fontWeight: '800',
                      color: colors.white,
                      fontFamily: fonts.bold,
                      letterSpacing: -0.5,
                    }}
                  >
                    {headerTitle}
                  </Text>
                  <Text
                    style={{
                      fontSize: 12,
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
                    borderRadius: 10,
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
                      borderWidth: 1,
                      borderColor: colors.emLine,
                      borderStyle: 'dashed',
                      borderRadius: 14,
                      paddingVertical: 30,
                      paddingHorizontal: 18,
                      alignItems: 'center',
                      gap: 10,
                      marginBottom: 10,
                    }}
                  >
                    <View
                      style={{
                        width: 54,
                        height: 54,
                        borderRadius: 14,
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
                          fontSize: 14,
                          fontWeight: '800',
                          color: colors.white,
                          fontFamily: fonts.bold,
                          letterSpacing: -0.21,
                        }}
                      >
                        Upload lab file
                      </Text>
                      <Text
                        style={{
                          fontSize: 11,
                          color: colors.mutedHi,
                          marginTop: 3,
                          fontFamily: fonts.regular,
                          lineHeight: 16.5,
                          textAlign: 'center',
                        }}
                      >
                        TXT or CSV exports read reliably. PDFs often{'\n'}
                        can&apos;t be read directly — try a photo if so.
                      </Text>
                    </View>
                  </Pressable>

                  {/* Photo capture — snap or pick a lab report image */}
                  <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
                    <Bounce
                      onPress={() => pickPhoto(true)}
                      style={{
                        flex: 1,
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: 12,
                        paddingVertical: 13,
                        minHeight: 48,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                      }}
                    >
                      <Icon name="camera" size={15} color={colors.em} strokeWidth={2} />
                      <Text style={{ fontSize: 13.5, color: colors.text, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.13 }}>
                        Take a photo
                      </Text>
                    </Bounce>
                    <Bounce
                      onPress={() => pickPhoto(false)}
                      style={{
                        flex: 1,
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: 12,
                        paddingVertical: 13,
                        minHeight: 48,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                      }}
                    >
                      <Icon name="upload" size={15} color={colors.em} strokeWidth={2} />
                      <Text style={{ fontSize: 13.5, color: colors.text, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.13 }}>
                        Choose photo
                      </Text>
                    </Bounce>
                  </View>

                  <Pressable
                    onPress={startManual}
                    style={{
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: 12,
                      paddingVertical: 12,
                      paddingHorizontal: 16,
                      minHeight: 44,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      marginBottom: 10,
                    }}
                  >
                    <Icon name="edit" size={14} color={colors.mutedHi} />
                    <Text
                      style={{
                        fontSize: 14,
                        color: colors.text,
                        fontWeight: '700',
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
                        gap: 8,
                        paddingVertical: 10,
                        paddingHorizontal: 12,
                        backgroundColor: 'rgba(251,113,133,0.08)',
                        borderWidth: 1,
                        borderColor: 'rgba(251,113,133,0.3)',
                        borderRadius: 11,
                        marginBottom: 8,
                      }}
                    >
                      <Icon name="warn" size={13} color="#fb7185" />
                      <Text
                        style={{
                          flex: 1,
                          fontSize: 11,
                          color: '#fb7185',
                          fontFamily: fonts.regular,
                          lineHeight: 15.4,
                          fontWeight: '600',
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
                      gap: 8,
                      paddingVertical: 10,
                      paddingHorizontal: 12,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: 11,
                    }}
                  >
                    <Icon name="info" size={13} color={colors.mutedHi} />
                    <Text
                      style={{
                        flex: 1,
                        fontSize: 11,
                        color: colors.mutedHi,
                        fontFamily: fonts.regular,
                        lineHeight: 16,
                      }}
                    >
                      Reading text straight out of a PDF is limited right now — most lab PDFs store
                      it in a format we can&apos;t extract yet. TXT and CSV exports do work. For a
                      PDF, photographing the report or typing the values in is the reliable route.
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
                      fontSize: 13,
                      color: colors.text,
                      fontFamily: fonts.regular,
                      lineHeight: 20,
                      marginBottom: 10,
                    }}
                  >
                    To read your marker values, the lab photo you choose is sent to Anthropic — a
                    third-party AI provider — through our secure server.
                  </Text>
                  <Text
                    style={{
                      fontSize: 13,
                      color: colors.text,
                      fontFamily: fonts.regular,
                      lineHeight: 20,
                      marginBottom: 10,
                    }}
                  >
                    Only the photo is sent — nothing else about you, such as your name, demographics,
                    or health history.
                  </Text>
                  <Text
                    style={{
                      fontSize: 11.5,
                      color: colors.mutedHi,
                      fontFamily: fonts.regular,
                      lineHeight: 17,
                      marginBottom: 18,
                    }}
                  >
                    Prefer not to? You can enter your results by hand instead.
                  </Text>
                  <Pressable
                    onPress={acceptScanConsent}
                    style={{
                      backgroundColor: colors.em,
                      borderRadius: 12,
                      paddingVertical: 15,
                      minHeight: 50,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 14.5,
                        fontWeight: '800',
                        color: '#000',
                        fontFamily: fonts.bold,
                        letterSpacing: -0.13,
                      }}
                    >
                      I Agree — Analyze Photo
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={dismissScanConsent}
                    style={{
                      paddingVertical: 13,
                      minHeight: 44,
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginTop: 6,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: '700',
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
                <View style={{ alignItems: 'center', paddingVertical: 18, gap: 14 }}>
                  <Mascot pose="scanning" size={108} />
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: '800',
                      color: colors.white,
                      fontFamily: fonts.bold,
                      letterSpacing: -0.21,
                    }}
                  >
                    Reading marker values…
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.mutedHi, fontFamily: fonts.mono }}>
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
                    <Text
                      style={{
                        flex: 1,
                        fontSize: 11.5,
                        color: colors.em,
                        fontFamily: fonts.bold,
                        fontWeight: '700',
                        letterSpacing: -0.115,
                      }}
                    >
                      Found {reviewItems.length} markers · review and edit, then save
                    </Text>
                  </View>

                  <View style={{ gap: 10, marginBottom: 12 }}>
                    <View>
                      <Text style={LS}>Draw date</Text>
                      <DatePickerField value={drawDate} onChange={setDrawDate} />
                    </View>
                    <View>
                      <Text style={LS}>Label (optional)</Text>
                      <TextInput
                        value={drawLabel}
                        onChangeText={setDrawLabel}
                        placeholder="e.g. Mid-cycle"
                        placeholderTextColor={colors.muted}
                        style={IS}
                      />
                    </View>
                  </View>

                  <View style={{ gap: 5, marginBottom: 14 }}>
                    {reviewItems.map(({ id, val, m }) => {
                      const num = typeof val === 'number' ? val : parseFloat(String(val));
                      const status = !isNaN(num) ? markerStatus(num, m.range) : null;
                      const sColor =
                        status === 'low' ||
                        status === 'high' ||
                        status === 'low-far' ||
                        status === 'high-far'
                          ? '#fb7185'
                          : status === 'ok'
                            ? '#10b981'
                            : '#fbbf24';
                      return (
                        <View
                          key={id}
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            paddingVertical: 9,
                            paddingHorizontal: 12,
                            gap: 8,
                            backgroundColor: colors.card,
                            borderWidth: 1,
                            borderColor: colors.border,
                            borderRadius: 9,
                          }}
                        >
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text
                              style={{
                                fontSize: 11.5,
                                color: colors.text,
                                fontWeight: '600',
                                fontFamily: fonts.regular,
                                letterSpacing: -0.115,
                              }}
                            >
                              {m.name}
                            </Text>
                            <Text
                              style={{
                                fontSize: 9.5,
                                color: colors.mutedHi,
                                fontFamily: fonts.mono,
                                marginTop: 1,
                                fontWeight: '500',
                              }}
                            >
                              {m.panelLabel} · ref {m.range[0]}-{m.range[1]} {m.unit}
                            </Text>
                          </View>
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 4,
                              flexShrink: 0,
                            }}
                          >
                            <TextInput
                              value={String(val)}
                              onChangeText={(v) => updateValue(id, v)}
                              keyboardType="decimal-pad"
                              style={{
                                width: 64,
                                textAlign: 'right',
                                backgroundColor: colors.bg,
                                borderWidth: 1,
                                borderColor: `${sColor}55`,
                                borderRadius: 6,
                                paddingVertical: 5,
                                paddingHorizontal: 7,
                                color: sColor,
                                fontSize: 12.5,
                                fontWeight: '700',
                                fontFamily: fonts.mono,
                              }}
                            />
                            <Text
                              style={{
                                fontSize: 9,
                                color: colors.mutedHi,
                                fontWeight: '500',
                                fontFamily: fonts.regular,
                              }}
                            >
                              {m.unit}
                            </Text>
                          </View>
                        </View>
                      );
                    })}
                  </View>

                  <Bounce
                    onPress={save}
                    haptic={null}
                    style={{
                      backgroundColor: colors.em,
                      paddingVertical: 16,
                      minHeight: 52,
                      borderRadius: 12,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 15,
                        fontWeight: '800',
                        fontFamily: fonts.bold,
                        color: '#000',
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
                    <View style={{ marginBottom: 12 }}>
                      <Image
                        source={{ uri: photoUri }}
                        style={{ width: '100%', height: 200, borderRadius: 12, borderWidth: 1, borderColor: colors.border }}
                        contentFit="contain"
                      />
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'flex-start',
                          gap: 8,
                          paddingVertical: 9,
                          paddingHorizontal: 11,
                          backgroundColor: colors.card,
                          borderWidth: 1,
                          borderColor: colors.border,
                          borderRadius: 11,
                          marginTop: 8,
                        }}
                      >
                        <Icon name="info" size={13} color={colors.mutedHi} />
                        <Text style={{ flex: 1, fontSize: 11, color: colors.mutedHi, fontFamily: fonts.regular, lineHeight: 16 }}>
                          Auto-scan reads photos once it&apos;s enabled on the server. For now, type the
                          values off your photo below — only filled-in markers are saved.
                        </Text>
                      </View>
                    </View>
                  )}
                  <View style={{ gap: 10, marginBottom: 12 }}>
                    <View>
                      <Text style={LS}>Draw date</Text>
                      <DatePickerField value={drawDate} onChange={setDrawDate} />
                    </View>
                    <View>
                      <Text style={LS}>Label</Text>
                      <TextInput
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
                    contentContainerStyle={{ gap: 5, paddingBottom: 2 }}
                    style={{ marginBottom: 12 }}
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
                            paddingVertical: 9,
                            paddingHorizontal: 12,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12.5,
                              fontWeight: '700',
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
                      fontSize: 11,
                      color: colors.mutedHi,
                      fontFamily: fonts.regular,
                      marginBottom: 10,
                      lineHeight: 16,
                    }}
                  >
                    Type the values from your lab report. Leave blank what you don&apos;t have — only
                    filled-in markers are saved.
                  </Text>

                  <View style={{ gap: 5, marginBottom: 14 }}>
                    {selectedPanel.markers.map((m) => {
                      const v = extracted[m.id];
                      const hasValue = v !== undefined && v !== null && v !== '';
                      const num = hasValue ? parseFloat(String(v)) : NaN;
                      const status = !isNaN(num) ? markerStatus(num, m.range) : null;
                      const sColor =
                        status === 'low' ||
                        status === 'high' ||
                        status === 'low-far' ||
                        status === 'high-far'
                          ? '#fb7185'
                          : status === 'ok'
                            ? '#10b981'
                            : status
                              ? '#fbbf24'
                              : colors.mutedHi;
                      return (
                        <View
                          key={m.id}
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            paddingVertical: 8,
                            paddingHorizontal: 12,
                            gap: 8,
                            backgroundColor: hasValue ? colors.card : 'transparent',
                            borderWidth: 1,
                            borderColor: hasValue ? `${sColor}55` : colors.border,
                            borderRadius: 9,
                          }}
                        >
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text
                              style={{
                                fontSize: 11.5,
                                color: hasValue ? colors.text : colors.mutedHi,
                                fontWeight: '600',
                                fontFamily: fonts.regular,
                                letterSpacing: -0.115,
                              }}
                            >
                              {m.name}
                            </Text>
                            <Text
                              style={{
                                fontSize: 9.5,
                                color: colors.mutedHi,
                                fontFamily: fonts.mono,
                                marginTop: 1,
                              }}
                            >
                              ref {m.range[0]}-{m.range[1]} {m.unit}
                            </Text>
                          </View>
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 4,
                              flexShrink: 0,
                            }}
                          >
                            <TextInput
                              value={hasValue ? String(v) : ''}
                              onChangeText={(val) => updateValue(m.id, val)}
                              keyboardType="decimal-pad"
                              placeholder="—"
                              placeholderTextColor={colors.muted}
                              style={{
                                width: 60,
                                textAlign: 'right',
                                backgroundColor: colors.bg,
                                borderWidth: 1,
                                borderColor: colors.border,
                                borderRadius: 6,
                                paddingVertical: 5,
                                paddingHorizontal: 7,
                                color: sColor,
                                fontSize: 12.5,
                                fontWeight: '700',
                                fontFamily: fonts.mono,
                              }}
                            />
                            <Text
                              style={{
                                fontSize: 9,
                                color: colors.mutedHi,
                                fontWeight: '500',
                                fontFamily: fonts.regular,
                              }}
                            >
                              {m.unit}
                            </Text>
                          </View>
                        </View>
                      );
                    })}
                  </View>

                  <Bounce
                    onPress={save}
                    haptic={null}
                    disabled={Object.keys(extracted).length === 0}
                    style={{
                      backgroundColor: Object.keys(extracted).length === 0 ? colors.card : colors.em,
                      borderWidth: Object.keys(extracted).length === 0 ? 1 : 0,
                      borderColor: colors.border,
                      paddingVertical: 16,
                      minHeight: 52,
                      borderRadius: 12,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 15,
                        fontWeight: '800',
                        fontFamily: fonts.bold,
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
