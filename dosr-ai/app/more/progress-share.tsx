// Share my week (Progress tab v2): a clean card of this week's shutter. Nothing
// personal is on it unless switched on here: weight change is off by default,
// and compounds are never on it.
import React, { useRef, useState } from 'react';
import { ScrollView, Share, StyleSheet, Switch, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { C, fonts, RADIUS, SIZE, SPACE } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { haptic } from '../../lib/haptics';
import { useAppData } from '../../lib/AppDataContext';
import { useProgress, dayOffset } from '../../lib/progress/useProgress';
import { statusWord, trendSeries } from '../../lib/progress/score';
import { BladeGlyph, BLADE_NAME, Shutter } from '../../components/progress/Shutter';

type Capture = (ref: React.RefObject<View | null>, opts: { format: 'png'; quality: number }) => Promise<string>;
let captureRef: Capture | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  captureRef = (require('react-native-view-shot') as { captureRef: Capture }).captureRef;
} catch {
  captureRef = null;
}

const LB = 2.20462;

export default function ProgressShare() {
  const { colors } = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { unitSystem } = useAppData();
  const P = useProgress();
  const card = useRef<View>(null);
  const [showScore, setShowScore] = useState(true);
  const [showParts, setShowParts] = useState(true);
  const [showWeight, setShowWeight] = useState(false);
  const [busy, setBusy] = useState(false);
  const imp = unitSystem === 'imperial';
  const cw = Math.min(width - 32, 380);
  const today = P.input.today!;
  const tr = trendSeries(P.input.weights, dayOffset(today, -35), today);
  const w0 = tr[dayOffset(today, -28)], w1 = tr[today];
  const wChange = w0 != null && w1 != null && P.input.weights.length >= 4 ? w1 - w0 : null;
  const active = P.now.blades.filter((b) => b.state !== 'off' && b.score != null);
  const range = `${new Date(Date.now() - 27 * 864e5).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;

  const share = async () => {
    haptic('medium');
    setBusy(true);
    try {
      if (captureRef && card.current) {
        const uri = await captureRef(card, { format: 'png', quality: 1 });
        const Sharing = await import('expo-sharing');
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'My week' });
          return;
        }
      }
      const lines = [
        'My last 4 weeks',
        showScore && P.now.overall != null ? `Overall ${P.now.overall}/100 · ${statusWord(P.now.overall)}` : '',
        ...(showParts ? active.map((b) => `${BLADE_NAME[b.id]} ${Math.round(b.score!)}`) : []),
        showWeight && wChange != null ? `Weight ${wChange <= 0 ? '−' : '+'}${Math.abs(imp ? wChange * LB : wChange).toFixed(1)} ${imp ? 'lb' : 'kg'}` : '',
        'Tracked with DOSR-AI · dosrai.com',
      ].filter(Boolean);
      await Share.share({ message: lines.join('\n') });
    } catch {
      // share sheet dismissed or capture failed: nothing to do
    } finally {
      setBusy(false);
    }
  };

  const Toggle = ({ l, sub, v, set, disabled }: { l: string; sub: string; v: boolean; set: (b: boolean) => void; disabled?: boolean }) => (
    <View style={[st.toggle, { borderColor: colors.border, opacity: disabled ? 0.45 : 1 }]}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.white, fontFamily: fonts.semibold, fontSize: SIZE.md }}>{l}</Text>
        <Text style={{ color: colors.mutedHi, fontFamily: fonts.regular, fontSize: SIZE.sm }}>{sub}</Text>
      </View>
      <Switch value={v} disabled={disabled} onValueChange={(b) => { haptic('tick'); set(b); }} trackColor={{ true: colors.em, false: colors.sub }} thumbColor="#fff" />
    </View>
  );

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the Obsidian backdrop sits over it, outside the ScrollView.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: SPACE.lg, paddingBottom: 120, gap: SPACE.md }} showsVerticalScrollIndicator={false}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ alignSelf: 'flex-start', paddingVertical: SPACE.xs }} accessibilityRole="button" accessibilityLabel="Back">
          <Text style={{ color: colors.mutedHi, fontFamily: fonts.semibold, fontSize: SIZE.sm }}>‹ Progress</Text>
        </Pressable>
        <Text style={{ color: colors.white, fontFamily: fonts.extrabold, fontSize: SIZE.xxl, letterSpacing: -0.5 }}>Share my week</Text>

        {/* the card: always dark, so it looks the same wherever it's posted */}
        <View ref={card} collapsable={false} style={[st.card, { width: cw }]}>
          <View style={st.rowBetween}>
            <Text style={st.kicker}>MY LAST 4 WEEKS</Text>
            <Text style={st.kicker}>{range.toUpperCase()}</Text>
          </View>
          <Shutter
            blades={P.now.blades}
            change={{}}
            focus={null}
            overall={showScore ? P.now.overall : null}
            open={P.now.open}
            onPress={() => {}}
            size={cw - 28}
            still
            card={{ tags: showParts }}
          />
          {showParts && active.length > 0 && (
            <View style={st.parts}>
              {active.map((b) => (
                <View key={b.id} style={st.part}>
                  <BladeGlyph id={b.id} score={b.score} size={14} />
                  <Text style={st.partTxt}>{BLADE_NAME[b.id]}</Text>
                  <Text style={st.partNum}>{Math.round(b.score!)}</Text>
                </View>
              ))}
            </View>
          )}
          {showWeight && wChange != null && (
            <Text style={st.weight}>Weight {wChange <= 0 ? '−' : '+'}{Math.abs(imp ? wChange * LB : wChange).toFixed(1)} {imp ? 'lb' : 'kg'} in 4 weeks</Text>
          )}
          <View style={[st.rowBetween, { marginTop: 12 }]}>
            <Text style={st.brand}>DOSR-AI</Text>
            <Text style={st.kicker}>DOSRAI.COM</Text>
          </View>
        </View>

        <Toggle l="Overall score" sub="The number in the middle" v={showScore} set={setShowScore} disabled={P.now.overall == null} />
        <Toggle l="The six parts" sub="Each part’s score under the dial" v={showParts} set={setShowParts} />
        <Toggle l="Weight change" sub={wChange == null ? 'Needs 4 weigh-ins this month' : 'Off by default. Your call.'} v={showWeight} set={setShowWeight} disabled={wChange == null} />
        <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: SIZE.xs }}>Compounds and doses are never on the card.</Text>

        <Pressable onPress={busy ? undefined : share} style={[st.btn, { backgroundColor: colors.em, opacity: busy ? 0.6 : 1 }]}>
          <Text style={{ color: '#000', fontFamily: fonts.extrabold, fontWeight: '800', fontSize: SIZE.md }}>{busy ? 'Preparing…' : 'Share'}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
    </View>
  );
}

const st = StyleSheet.create({
  // The captured share card is a fixed canvas (own geometry): its sizes and spacing stay as drawn.
  // It is always dark, so it reads the static palette C (never the theme); only exact matches moved.
  card: { alignSelf: 'center', backgroundColor: '#0b0b0e', borderRadius: 22, borderWidth: 1, borderColor: C.border, padding: 14 }, // own geometry: the share card's corner
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kicker: { color: C.mutedHi, fontFamily: fonts.mono, fontSize: 9.5, letterSpacing: 1 }, // own geometry: share-card kicker
  parts: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 4 },
  part: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.card, borderRadius: RADIUS.pill, paddingHorizontal: 9, paddingVertical: 5 },
  partTxt: { color: C.text, fontFamily: fonts.semibold, fontSize: SIZE.xs },
  partNum: { color: C.white, fontFamily: fonts.mono, fontSize: SIZE.xs, fontWeight: '700' },
  weight: { color: C.text, fontFamily: fonts.mono, fontSize: 12, textAlign: 'center', marginTop: 10 }, // own geometry: share-card line
  brand: { color: C.white, fontFamily: fonts.black, fontSize: SIZE.sm, letterSpacing: 1.5 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 10 },
  btn: { marginTop: SPACE.sm, height: 52, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center' },
});
