// Glossary — clinical terms paired with plain-language explanations. Ported
// from the web build (App.jsx.txt:2862+).
//   - <Glossary term="X"/> an inline, tappable, underlined term
//   - <GlossaryText> auto-wraps every recognized term in a plain string
//   - <GlossaryProvider> renders the popover (must wrap the app)
//
// The web build showed a hover tooltip positioned over the term. RN can't
// render an overlay from inside a <Text>, so the definition surfaces as a
// centered popover owned by the provider; terms just call show(term) on tap.
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { useTheme } from '../lib/ThemeContext';
import { haptic } from '../lib/haptics';
import { RADIUS, SCRIM, SIZE, SPACE, fonts } from '../lib/theme';

export const GLOSSARY: Record<string, string> = {
  // Hormones
  SHBG: 'The protein that holds testosterone hostage. Lower SHBG = more free T.',
  HPTA: "Your body's natural testosterone production loop. Cycles can shut it down temporarily.",
  aromatization: 'Your body converting testosterone into estrogen. AIs block this.',
  E2: 'Estradiol — the main estrogen. Important even for guys; too high or too low both cause issues.',
  DHT: 'Dihydrotestosterone — a stronger androgen that drives hair patterns, libido, and prostate growth.',
  LH: "Luteinizing hormone. The brain's signal to the testes to make testosterone.",
  FSH: 'Follicle-stimulating hormone. Drives sperm production; drops alongside LH on cycle.',
  // Cycle support
  TUDCA: 'A bile acid supplement that protects the liver during oral steroid cycles.',
  AI: 'Aromatase inhibitor — blocks the enzyme that turns testosterone into estrogen.',
  SERM: 'Selective estrogen receptor modulator. Blocks estrogen at specific tissues — often used during PCT.',
  PCT: 'Post-cycle therapy. The recovery phase after a cycle to restart your own production.',
  HCG: 'Mimics LH to keep the testes signaling-active during a cycle.',
  gyno: 'Gynecomastia — breast tissue growth from high estrogen. Best prevented, hard to reverse.',
  // Drug classes
  AAS: 'Anabolic-androgenic steroids — synthetic versions of testosterone.',
  SARM: 'Selective androgen receptor modulator. Aims to be muscle-anabolic with fewer AAS side effects.',
  'GLP-1': 'Glucagon-like peptide-1. A gut hormone that suppresses appetite and slows gastric emptying.',
  GIP: 'Gastric inhibitory peptide. Another gut hormone — Tirzepatide hits this AND GLP-1.',
  GHRP: 'Growth hormone-releasing peptide. Triggers a GH pulse from the pituitary.',
  GHRH: 'Growth hormone-releasing hormone analogue. Amplifies natural GH pulses.',
  'IGF-1': 'Insulin-like growth factor-1. The downstream effector of GH; most GH-driven growth comes from this.',
  // Labs / markers
  HCT: "Hematocrit — percentage of blood that's red cells. Climbs on TRT; high HCT thickens blood.",
  ALT: 'Alanine aminotransferase. A liver enzyme that rises when liver cells are stressed.',
  AST: 'Aspartate aminotransferase. Tracks alongside ALT; both rise with liver stress.',
  A1C: 'Glycated hemoglobin. A 3-month rolling average of blood sugar.',
  ApoB: 'Apolipoprotein B. A more accurate cardiovascular risk marker than LDL alone.',
  // Pharmacology
  ester: 'The chain attached to a steroid that controls how fast it releases. Longer ester = longer half-life.',
  'half-life': 'How long it takes your body to clear half a dose. Drives dosing frequency.',
  bioavailability:
    'How much of a dose actually reaches your bloodstream. Oral compounds usually have low bioavailability.',
  TRT: 'Testosterone replacement therapy. A medically managed protocol to restore normal T levels.',
  '5α-reductase': 'The enzyme that converts testosterone into DHT. Finasteride blocks it.',
};

// Sorted longest-first so multi-word terms match before short prefixes.
const GLOSSARY_KEYS = Object.keys(GLOSSARY).sort((a, b) => b.length - a.length);
const GLOSSARY_REGEX = new RegExp(
  `\\b(${GLOSSARY_KEYS.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`,
  'g',
);

// ─── PROVIDER ────────────────────────────────────────────────────────────────
type GlossaryContextValue = { show: (term: string) => void };
const GlossaryContext = createContext<GlossaryContextValue>({ show: () => {} });
const useGlossary = () => useContext(GlossaryContext);

export function GlossaryProvider({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const [term, setTerm] = useState<string | null>(null);

  const show = useCallback((t: string) => {
    if (GLOSSARY[t]) setTerm(t);
  }, []);
  const hide = useCallback(() => setTerm(null), []);

  // Auto-dismiss after 3.5s — matches the web (App.jsx:2913), short enough
  // that a stranded tooltip doesn't cover content the user wants to read.
  useEffect(() => {
    if (!term) return;
    const id = setTimeout(hide, 3500);
    return () => clearTimeout(id);
  }, [term, hide]);

  const value = useMemo(() => ({ show }), [show]);

  return (
    <GlossaryContext.Provider value={value}>
      {children}
      <Modal visible={term != null} transparent animationType="fade" onRequestClose={hide}>
        <Pressable style={styles.backdrop} onPress={hide}>
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.term, { color: colors.em }]}>{term}</Text>
            <Text style={[styles.note, { color: colors.text }]}>{term ? GLOSSARY[term] : ''}</Text>
            <Text style={[styles.hint, { color: colors.mutedHi }]}>Tap anywhere to close</Text>
          </View>
        </Pressable>
      </Modal>
    </GlossaryContext.Provider>
  );
}

// ─── INLINE TERM ─────────────────────────────────────────────────────────────
// Renders a <Text> — safe to nest inside another <Text>. Styled to match the
// web (App.jsx:2920): term reads in the parent text color with a subtle
// dotted accent underline, so it doesn't compete visually inside paragraphs.
// `textDecorationStyle: 'dotted'` and `textDecorationColor` are honoured on
// iOS; Android falls back to a plain solid accent underline.
export function Glossary({ term, children }: { term: string; children?: React.ReactNode }) {
  const { colors } = useTheme();
  const { show } = useGlossary();
  const note = GLOSSARY[term];
  if (!note) return <Text>{children ?? term}</Text>;
  return (
    <Text
      onPress={() => {
        haptic('tick');
        show(term);
      }}
      suppressHighlighting
      style={{
        color: colors.text,
        textDecorationLine: 'underline',
        textDecorationColor: colors.em,
        ...(Platform.OS === 'ios' ? { textDecorationStyle: 'dotted' as const } : null),
      }}
    >
      {children ?? term}
    </Text>
  );
}

// Walks a plain string and replaces every recognized glossary term with a
// <Glossary> instance. Non-string children pass through unchanged. The result
// must be placed inside a <Text> by the caller.
export function GlossaryText({ children }: { children: React.ReactNode }) {
  if (typeof children !== 'string') return <>{children}</>;
  const parts = children.split(GLOSSARY_REGEX);
  return (
    <>
      {parts.map((part, i) => { // index key: items have no identity (text segments)
        // The capturing group puts matched terms at odd indices.
        if (i % 2 === 1 && GLOSSARY[part]) {
          return <Glossary key={i} term={part} />;
        }
        return <Text key={i}>{part}</Text>;
      })}
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: SCRIM,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32, // own geometry: above the scale
  },
  card: {
    width: '100%',
    maxWidth: 320,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACE.lg,
  },
  term: {
    fontSize: SIZE.sm,
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginBottom: SPACE.sm,
    fontFamily: fonts.extrabold,
  },
  note: {
    fontSize: SIZE.md,
    lineHeight: 21,
    fontWeight: '500',
    fontFamily: fonts.medium,
  },
  hint: {
    fontSize: SIZE.xs,
    fontWeight: '600',
    letterSpacing: 0.5,
    marginTop: SPACE.md,
    textAlign: 'center',
    opacity: 0.6,
    fontFamily: fonts.semibold,
  },
});
