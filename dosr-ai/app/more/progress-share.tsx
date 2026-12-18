// Share my week: a clean card of the last 4 weeks in the Progress deck's look (E12: was the old v2
// shutter dial). Strength, Body and Fuel as the deck's cards show them, the DOSR-AI mark at the foot.
// Nothing personal is on it unless switched on here: weight change is off by default, and the Stack
// card (doses) and compounds are never on it.
import React, { useRef, useState } from 'react';
import { ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, DARK_PALETTE } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { useOnAccent } from '../../components/nutrition/kit';
import { Toggle } from '../../components/Toggle';
import { haptic } from '../../lib/haptics';
import { notice } from '../../lib/dialogs';
import { usePrefs } from '../../lib/AppDataContext';
import { dayOffset } from '../../lib/progress/useProgress';
import { trendSeries } from '../../lib/progress/score';
import { NAME, useDeck, type CardData } from '../../components/progress/ProgressDeck';
import { DosrLogo, DosrWordmark } from '../../components/Brand';

type Capture = (ref: React.RefObject<View | null>, opts: { format: 'png'; quality: number }) => Promise<string>;
let captureRef: Capture | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  captureRef = (require('react-native-view-shot') as { captureRef: Capture }).captureRef;
} catch {
  captureRef = null;
}

const LB = 2.20462;
/** The share card's own always-dark ground; the mark's pupil matches it. */
const CARD_BG = '#0b0b0e';

export default function ProgressShare() {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C6 #6)
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { unitSystem } = usePrefs();
  const { P, cards } = useDeck();
  const card = useRef<View>(null);
  const [showScores, setShowScores] = useState(true);
  const [showWeight, setShowWeight] = useState(false);
  const [busy, setBusy] = useState(false);
  const imp = unitSystem === 'imperial';
  const cw = Math.min(width - 32, 380);
  const today = P.input.today!;
  const tr = trendSeries(P.input.weights, dayOffset(today, -35), today);
  const w0 = tr[dayOffset(today, -28)], w1 = tr[today];
  // "in 4 weeks" needs a trend that reaches back 4 weeks and 4 weigh-ins inside them (C6 #1).
  const w28 = P.input.weights.filter((w) => w.date > dayOffset(today, -28) && w.date <= today).length;
  const wChange = w0 != null && w1 != null && w28 >= 4 ? w1 - w0 : null;
  const wNeeds = w0 == null ? 'Shows once your weigh-ins go back 4 weeks' : 'Needs 4 weigh-ins in the last 4 weeks';
  // The Stack card is doses: never on a shared card.
  const areas = cards.filter((c) => c.id !== 'stack');
  const range = `${new Date(Date.now() - 27 * 864e5).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;

  const share = async () => {
    haptic('medium');
    setBusy(true);
    try {
      // A failed capture falls back to the text share instead of doing nothing (C6 #21).
      let uri: string | null = null;
      if (captureRef && card.current) {
        try { uri = await captureRef(card, { format: 'png', quality: 1 }); } catch { uri = null; }
      }
      if (uri) {
        const Sharing = await import('expo-sharing');
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'My week' });
          return;
        }
      }
      const lines = [
        'My last 4 weeks',
        ...areas.filter((c) => c.score != null).map((c) => `${NAME[c.id]} ${showScores ? `${c.score}/100 · ` : ''}${c.status}`),
        showWeight && wChange != null ? `Weight ${wChange <= 0 ? '−' : '+'}${Math.abs(imp ? wChange * LB : wChange).toFixed(1)} ${imp ? 'lb' : 'kg'}` : '',
        'Tracked with DOSR-AI · dosrai.com',
      ].filter(Boolean);
      await Share.share({ message: lines.join('\n') });
    } catch {
      notice({ title: 'Couldn’t share', body: 'Something went wrong opening the share sheet. Try again.', warn: true, action: { label: 'Try again', onPress: () => { void share(); } } });
    } finally {
      setBusy(false);
    }
  };

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the Obsidian backdrop sits over it, outside the ScrollView.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: SPACE.lg, paddingBottom: 120 /* own geometry: scroll-end clearance */, gap: SPACE.md }} showsVerticalScrollIndicator={false}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ alignSelf: 'flex-start', paddingVertical: SPACE.xs }} accessibilityRole="button" accessibilityLabel="Back">
          <Text style={{ color: colors.mutedHi, fontFamily: fonts.semibold, fontSize: SIZE.sm }}>‹ Progress</Text>
        </Pressable>
        <Text style={{ color: colors.ink, fontFamily: fonts.extrabold, fontSize: SIZE.xxl, letterSpacing: -0.5 }}>Share my week</Text>

        {/* the card: always dark, so it looks the same wherever it's posted */}
        <View ref={card} collapsable={false} style={[st.card, { width: cw }]}>
          <View style={st.rowBetween}>
            <Text allowFontScaling={false} style={st.kicker}>MY LAST 4 WEEKS</Text>
            <Text allowFontScaling={false} style={st.kicker}>{range.toUpperCase()}</Text>
          </View>
          <View style={st.areas}>
            {areas.map((c) => <AreaTile key={c.id} c={c} score={showScores} />)}
          </View>
          {!areas.some((c) => c.score != null) && <Text allowFontScaling={false} style={[st.weight, { color: DARK_PALETTE.mutedHi }]}>Log a week of lifts, weigh-ins or meals to fill your card.</Text>}
          {showWeight && wChange != null && (
            <Text allowFontScaling={false} style={st.weight}>Weight {wChange <= 0 ? '−' : '+'}{Math.abs(imp ? wChange * LB : wChange).toFixed(1)} {imp ? 'lb' : 'kg'} in 4 weeks</Text>
          )}
          <View style={[st.rowBetween, st.foot]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
              <DosrLogo size={22} accent={colors.em} neutral={DARK_PALETTE.ink} pupil={CARD_BG} />
              <DosrWordmark size={SIZE.sm} color={DARK_PALETTE.ink} accent={colors.em} />
            </View>
            <Text allowFontScaling={false} style={st.kicker}>DOSRAI.COM</Text>
          </View>
        </View>

        <ShareRow l="Scores" sub="Each card’s number out of 100" v={showScores} set={setShowScores} />
        <ShareRow l="Weight change" sub={wChange == null ? wNeeds : 'Off by default. Your call.'} v={showWeight} set={setShowWeight} disabled={wChange == null} />
        <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: SIZE.xs }}>Compounds and doses are never on the card.</Text>

        <Pressable onPress={busy ? undefined : share} style={[st.btn, { backgroundColor: colors.em, opacity: busy ? 0.6 : 1 }]}>
          <Text style={{ color: onAccent, fontFamily: fonts.extrabold, fontWeight: '800', fontSize: SIZE.md }}>{busy ? 'Preparing…' : 'Share'}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
    </View>
  );
}

/** One area on the card, drawn like its Progress deck card: colour dot, mono name and status, the score. */
function AreaTile({ c, score }: { c: CardData; score: boolean }) {
  const on = c.score != null;
  return (
    <View style={[st.tile, { borderColor: on ? c.color : DARK_PALETTE.border }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
        <View style={[st.dot, { backgroundColor: c.color }]} />
        <Text allowFontScaling={false} style={[st.kicker, { flex: 1, color: DARK_PALETTE.ink }]}>{NAME[c.id].toUpperCase()}</Text>
        {on && <Text allowFontScaling={false} style={[st.kicker, { color: c.color }]}>{c.status!.toUpperCase()}</Text>}
      </View>
      {score && (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: SPACE.xs, marginTop: SPACE.xs }}>
          <Text allowFontScaling={false} style={[st.score, { color: on ? DARK_PALETTE.ink : DARK_PALETTE.muted }]}>{on ? c.score : '—'}</Text>
          <Text allowFontScaling={false} style={[st.kicker, { paddingBottom: SPACE.sm }]}>{on ? '/100' : 'NOT TRACKED YET'}</Text>
        </View>
      )}
    </View>
  );
}

/** One switch row under the card. Module level, so a toggle never remounts the rows (gate rule 10). */
function ShareRow({ l, sub, v, set, disabled }: { l: string; sub: string; v: boolean; set: (b: boolean) => void; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[st.toggle, { borderColor: colors.border, opacity: disabled ? 0.45 : 1 }]}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.ink, fontFamily: fonts.semibold, fontSize: SIZE.md }}>{l}</Text>
        <Text style={{ color: colors.mutedHi, fontFamily: fonts.regular, fontSize: SIZE.sm }}>{sub}</Text>
      </View>
      <Toggle on={v} onToggle={() => { if (!disabled) set(!v); }} />
    </View>
  );
}

const st = StyleSheet.create({
  // The captured share card is a fixed canvas (own geometry): its sizes and spacing stay as drawn.
  // It is always dark, so it reads the static palette C (never the theme); only exact matches moved.
  card: { alignSelf: 'center', backgroundColor: CARD_BG, borderRadius: 22, borderWidth: 1, borderColor: DARK_PALETTE.border, padding: 14 /* own geometry: the share card's corner */ },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kicker: { color: DARK_PALETTE.mutedHi, fontFamily: fonts.mono, fontSize: 9.5, letterSpacing: 1 }, // own geometry: share-card kicker
  areas: { gap: SPACE.sm, marginTop: SPACE.md },
  tile: { borderWidth: 1.5, borderRadius: RADIUS.lg, backgroundColor: DARK_PALETTE.card, padding: SPACE.md },
  dot: { width: 10, height: 10, borderRadius: 5 },
  score: { fontFamily: fonts.mono, fontSize: SIZE.display, lineHeight: 44, fontWeight: '700', letterSpacing: -1.5 },
  weight: { color: DARK_PALETTE.text, fontFamily: fonts.mono, fontSize: 12, textAlign: 'center', marginTop: 10 /* own geometry: share-card line */ },
  foot: { marginTop: SPACE.md, paddingTop: SPACE.sm, borderTopWidth: 1, borderTopColor: DARK_PALETTE.border },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: SPACE.md },
  btn: { marginTop: SPACE.sm, height: 52, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center' },
});
