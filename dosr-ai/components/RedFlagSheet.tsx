// "Something feels wrong?" — steroid/SARM mode's red flags (lab FX1FC5VGTKrscUjT5e7pUy).
// Any flag opens a full-screen "Get care now": 911 (or 988 for thoughts of
// self-harm) and a big-text list of what they've been taking to show the ER,
// because it changes how they're treated. Never advice beyond "get care".
import React, { useMemo, useState } from 'react';
import { Linking, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from './Pressable';
import { useTheme } from '../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TYPE, DARK_PALETTE } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { useDoses, useStack } from '../lib/AppDataContext';
import { localDateStr, parseLocalDate } from '../lib/dates';
import { RED_FLAGS } from '../lib/aasMode';

type Stage = { kind: 'list' } | { kind: 'care'; flag: string; mind: boolean } | { kind: 'compounds' };

const fmtDay = (d: string) => parseLocalDate(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export function RedFlagSheet({ onClose }: { onClose: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { doses } = useDoses();
  const { protocols } = useStack();
  const [stage, setStage] = useState<Stage>({ kind: 'list' });

  // Everything in their stacks + anything dosed in the last 90 days, newest first.
  const list = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 90);
    const from = localDateStr(cutoff);
    const byName = new Map<string, { name: string; last?: string; amount?: string; route?: string }>();
    [...(doses || [])]
      .filter((d) => d.date >= from)
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .forEach((d) => {
        if (!byName.has(d.peptide)) byName.set(d.peptide, { name: d.peptide, last: d.date, amount: [d.amount ?? d.dose, d.unit].filter(Boolean).join(' '), route: d.route });
      });
    (protocols || []).forEach((p) => (p.items || []).forEach((i) => !byName.has(i.compound) && byName.set(i.compound, { name: i.compound })));
    return [...byName.values()];
  }, [doses, protocols]);

  const call = (url: string) => {
    haptic('heavy');
    Linking.openURL(url).catch(() => {});
  };

  if (stage.kind === 'list') {
    return (
      <Modal visible transparent animationType="slide" onRequestClose={onClose}>
        <Pressable style={[styles.backdrop, { backgroundColor: colors.scrim }]} onPress={onClose} feel="none">
          <Pressable onPress={(e) => e.stopPropagation()} feel="none" style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[TYPE.sheetTitle, { color: colors.ink }]}>Something feels wrong?</Text>
            <Text style={[styles.sub, { color: colors.mutedHi }]}>Tap what&apos;s happening. If any of these is happening now, don&apos;t wait.</Text>
            {/* own geometry: gap 6 keeps the flag list one tight block */}
            <View style={{ marginTop: SPACE.md, gap: SPACE.sm }}>
              {RED_FLAGS.map((f) => (
                <Pressable
                  key={f.l}
                  onPress={() => {
                    haptic('medium');
                    setStage({ kind: 'care', flag: f.l, mind: !!f.mind });
                  }}
                  style={[styles.flag, { borderColor: colors.border }]}
                >
                  <Text style={[styles.flagText, { color: colors.ink }]}>{f.l}</Text>
                  <Text style={{ color: '#f87171', fontSize: SIZE.md, fontFamily: fonts.bold }}>›</Text>
                </Pressable>
              ))}
            </View>
            <Text style={[styles.sub, { color: colors.mutedHi, marginTop: SPACE.md }]}>
              Something else, but not urgent? Log it in Symptoms and bring it up with your doctor.
            </Text>
          </Pressable>
        </Pressable>
      </Modal>
    );
  }

  return (
    // Same Modal settings as the list stage, so React keeps the one presented modal and
    // only swaps its content (flipping `transparent` mid-presentation is unreliable on
    // iOS). The care view paints its own opaque background.
    <Modal visible transparent animationType="slide" onRequestClose={() => setStage({ kind: 'list' })}>
      <View style={[styles.care, { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 20 }]}>
        {stage.kind === 'care' ? (
          <>
            <Text style={styles.careKick}>{stage.flag.toUpperCase()}</Text>
            <Text style={[styles.careTitle, { color: DARK_PALETTE.ink /* on the fixed #160606 care panel, every look */ }]}>{stage.mind ? "You don't have to handle this alone." : 'Get care now.'}</Text>
            <Text style={styles.careBody}>
              {stage.mind
                ? 'Call or text 988 (US) to reach the Suicide and Crisis Lifeline, any time. If you might act on it, call 911.'
                : "This can be serious. Call 911 or go to the nearest emergency room. Tell them what you've been taking: it changes how they treat you."}
            </Text>
            <View style={{ flex: 1 }} />
            <Pressable onPress={() => call(stage.mind ? 'tel:988' : 'tel:911')} style={[styles.cbtn, { backgroundColor: colors.red }]}>
              <Text style={[styles.cbtnText, { color: '#fff' }]}>{stage.mind ? 'Call 988' : 'Call 911'}</Text>
            </Pressable>
            {stage.mind && (
              <Pressable onPress={() => call('sms:988')} style={[styles.cbtn, { borderWidth: 1, borderColor: 'rgba(239,68,68,0.4)' }]}>
                <Text style={[styles.cbtnText, { color: '#fca5a5' }]}>Text 988</Text>
              </Pressable>
            )}
            <Pressable onPress={() => setStage({ kind: 'compounds' })} style={[styles.cbtn, { borderWidth: 1, borderColor: 'rgba(239,68,68,0.4)' }]}>
              <Text style={[styles.cbtnText, { color: '#fca5a5' }]}>Show my compounds list</Text>
            </Pressable>
            <Pressable onPress={onClose} style={styles.cbtn}>
              <Text style={[styles.cbtnText, { color: '#a1a1aa' }]}>Back</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={styles.careKick}>SHOW THIS TO THE DOCTOR</Text>
            <Text style={[styles.careTitle, { color: DARK_PALETTE.ink /* on the fixed #160606 care panel, every look */, fontSize: SIZE.xxl, fontFamily: fonts.regular }]}>What I&apos;ve been taking</Text>
            <Text style={styles.careBody}>From my DOSR-AI log, last 90 days.</Text>
            <ScrollView style={{ flex: 1, marginTop: SPACE.sm }} contentContainerStyle={{ gap: SPACE.sm }}>
              {list.length === 0 && <Text style={styles.careBody}>Nothing logged.</Text>}
              {list.map((c) => (
                <View key={c.name} style={styles.cRow}>
                  <Text style={[styles.cName, { color: DARK_PALETTE.ink /* on the fixed #160606 care panel, every look */ }]}>{c.name}</Text>
                  <Text style={styles.cMeta}>
                    {c.last ? `Last: ${fmtDay(c.last)}${c.amount ? ` · ${c.amount}` : ''}${c.route ? ` · ${c.route}` : ''}` : 'In my stack, no recent dose logged'}
                  </Text>
                </View>
              ))}
            </ScrollView>
            <Pressable onPress={() => setStage({ kind: 'list' })} style={styles.cbtn}>
              <Text style={[styles.cbtnText, { color: '#a1a1aa' }]}>Back</Text>
            </Pressable>
          </>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' }, // + colors.scrim where it renders (E9)
  sheet: { borderWidth: 1, borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet, padding: SPACE.lg, paddingBottom: 34 /* own geometry: bottom clears the home indicator */ },
  sub: { fontSize: SIZE.sm, fontFamily: fonts.regular, marginTop: 2, lineHeight: 18 },
  flag: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, padding: SPACE.md, borderWidth: 1, borderRadius: RADIUS.md },
  flagText: { flex: 1, fontSize: SIZE.sm, fontFamily: fonts.bold },
  care: { flex: 1, backgroundColor: '#160606', paddingHorizontal: SPACE.xl },
  careKick: { fontSize: SIZE.xs, fontWeight: '800', fontFamily: fonts.mono, letterSpacing: 1.3, color: '#f87171' },
  careTitle: { fontSize: SIZE.xxl, lineHeight: 32, fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: -0.8, marginTop: SPACE.lg, marginBottom: SPACE.sm },
  careBody: { fontSize: SIZE.md, lineHeight: 22, fontFamily: fonts.regular, color: '#fca5a5' },
  cbtn: { height: 54, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center', marginTop: SPACE.md },
  cbtnText: { fontSize: 16 /* own geometry: emergency call label never shrinks */, fontWeight: '900', fontFamily: fonts.black },
  cRow: { borderWidth: 1, borderColor: 'rgba(239,68,68,0.3)', borderRadius: RADIUS.md, padding: SPACE.lg },
  cName: { fontSize: SIZE.xl, fontFamily: fonts.extrabold }, // careTitle and cName take colors.ink where they render (E9)
  cMeta: { fontSize: SIZE.sm, fontFamily: fonts.mono, color: '#fca5a5', marginTop: SPACE.xs },
});
