// One part of Progress, opened from its shelf: the same object at the start and today, side by side
// (/more/progress-area?part=dose|lift|food|water). The four tabs switch part in place, so Back always
// returns to the shelves. The detail pages (/more/blade) open from the rows at the bottom.
import React, { useState } from 'react';
import { ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { Backdrop } from '../../components/Backdrop';
import { Pip } from '../../components/home/TodayHand';
import { useHideMascotCorner } from '../../components/Mascot';
import { useKit } from '../../components/nutrition/kit';
import { ArtBar, artGround } from '../../components/parts/PartArt';
import { ART_RATIO, GainArt } from '../../components/progress/GainArt';
import { LogPart, type LogKind } from '../../components/progress/LogPart';
import { EMPTY } from '../../components/progress/ProgressHome';
import { useTheme } from '../../lib/ThemeContext';
import { DARK_PALETTE, fonts, mixColor, PART_ART, partColors, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { useTextScale } from '../../lib/useTextScale';
import { haptic } from '../../lib/haptics';
import { goTab } from '../../lib/navigation';
import { headline, leadOf, pairLabels, readText, useGains, type Gain, type Gains, type LiftGain, type Read } from '../../lib/progress/gains';
import type { PlateUnit } from '../../lib/plates';
import type { HistoryPart } from '../../lib/history';

const PARTS: HistoryPart[] = ['dose', 'lift', 'food', 'water'];
const TAB_NAME: Record<HistoryPart, string> = { dose: 'Doses', lift: 'Training', food: 'Food', water: 'Water' };
const DOORS: Record<HistoryPart, { l: string; go: string }[]> = {
  dose: [{ l: 'Doses on time', go: '/more/blade?id=consistency' }, { l: 'Blood work', go: '/more/blade?id=health' }],
  lift: [{ l: 'Strength', go: '/more/blade?id=strength' }],
  food: [{ l: 'Fuel', go: '/more/blade?id=fuel' }],
  water: [{ l: 'Water', go: '/more/water' }],
};
const cap = { maxFontSizeMultiplier: TEXT_SCALE_CAP };
const BIG = { maxFontSizeMultiplier: 1.1 }; // numbers already this size barely grow with the text setting
const tnum = { fontVariant: ['tabular-nums' as const] };
const T = DARK_PALETTE; // the cards are dark on every look (see artGround), so their words are too

function PartTabs({ g, on, pick }: { g: Gains; on: HistoryPart; pick: (p: HistoryPart) => void }) {
  const kit = useKit();
  const { colors, accentKey } = useTheme();
  const pc = partColors(accentKey);
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: SPACE.sm }}>
      {PARTS.map((p) => {
        const x = leadOf(g, p), h = x ? headline(x) : null, sel = p === on;
        const line = h ? `${h.n}${h.u ? ` ${h.u}` : ''}` : '';
        return (
          <Pressable key={p} onPress={() => { haptic('tick'); pick(p); }} accessibilityRole="tab" accessibilityState={{ selected: sel }} accessibilityLabel={`${TAB_NAME[p]}${line ? `, ${line}` : ', nothing logged yet'}`}
            style={{ flex: 1, minHeight: 58, borderRadius: RADIUS.md, borderWidth: sel ? 1.5 : 1, borderColor: sel ? pc[p] : `${pc[p]}40`, backgroundColor: mixColor(colors.card, pc[p], sel ? 0.24 : 0.07), alignItems: 'center', justifyContent: 'center', gap: SPACE.xs, paddingHorizontal: SPACE.xs }}>
            <Pip k={p} size={18} filled color={pc[p]} />
            <Text {...BIG} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: sel ? kit.white : kit.text, letterSpacing: -0.2, ...tnum }}>{line || TAB_NAME[p]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** One of the pair: the label, the number, the drawing standing on the card's floor. No reading = its outline. */
function Side({ gain, r, label, w, h, now, wide, unit }: { gain: Gain; r: Read | null; label: string; w: number; h: number; now?: boolean; wide: boolean; unit: PlateUnit }) {
  const p = gain.part, c = PART_ART[p], ghost = !r, read = r ?? gain.then;
  const bar = p === 'lift' && (gain as LiftGain).art.kind === 'bar';
  const scale = useTextScale();
  const artH = wide ? h - 24 : h - 84 * Math.min(scale, 1.2) - 16;
  const artW = Math.min(artH * ART_RATIO[p], wide ? w * 0.5 : w * 0.84);
  return (
    <View accessible accessibilityLabel={ghost ? `${label}: nothing yet` : `${label}: ${readText(gain, read)} ${gain.unit}`}
      style={{ width: w, height: h, borderRadius: RADIUS.lg, overflow: 'hidden', borderWidth: now && !ghost ? 1.5 : 1, borderStyle: ghost ? 'dashed' : 'solid', borderColor: ghost ? `${c}80` : now ? c : `${c}40`, backgroundColor: artGround(p, ghost ? 0.05 : now ? 0.24 : 0.12) }}>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: 0, opacity: ghost ? 0.2 : now ? 1 : 0.86 }}>
        {bar ? (
          // The whole bar on its rack, the uprights running off the bottom edge.
          <ArtBar w={w - 3} plates={read.plates} unit={unit} view={[-6, 122, 372, (h / w) * 372]} />
        ) : (
          <View style={wide ? { position: 'absolute', right: SPACE.lg, bottom: 12 } : { position: 'absolute', left: (w - artW) / 2 - (p === 'water' ? 6 : 0), bottom: 16 }}>
            <GainArt p={p} w={artW} gain={gain} r={ghost && p !== 'lift' ? { ...read, f: 0 } : read} unit={unit} />
          </View>
        )}
      </View>
      <View style={wide ? { position: 'absolute', left: SPACE.lg, maxWidth: bar ? w * 0.39 : w * 0.46, top: 0, bottom: bar ? undefined : 0, paddingTop: bar ? SPACE.md : 0, justifyContent: 'center' } : { paddingTop: SPACE.lg, paddingHorizontal: SPACE.sm, alignItems: 'center' }}>
        <Text {...cap} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: now && !ghost ? c : T.mutedHi }}>{label}</Text>
        {!ghost && (
          <Text {...BIG} numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: wide ? SIZE.display : 32 /* own geometry: the pair's number */, lineHeight: wide ? 48 : 42, fontFamily: fonts.extrabold, letterSpacing: -1.2, color: now ? T.ink : T.text, ...tnum }}>
            {readText(gain, read)}<Text style={{ fontSize: SIZE.md, letterSpacing: 0, fontFamily: fonts.semibold, color: T.mutedHi }}>{gain.unit ? ` ${gain.unit}` : ''}</Text>
          </Text>
        )}
      </View>
    </View>
  );
}

/** Nothing logged here yet: the outline of what it will hold, and the one tap that starts it. */
function EmptyArea({ p, h, w, unit, onLog }: { p: HistoryPart; h: number; w: number; unit: PlateUnit; onLog: () => void }) {
  const c = PART_ART[p];
  const artH = h - 132;
  return (
    <Pressable onPress={() => { haptic('light'); onLog(); }} accessibilityRole="button" accessibilityLabel={`${EMPTY[p].name}: nothing logged yet. ${EMPTY[p].log}`}
      style={{ height: h, borderRadius: RADIUS.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: `${c}80`, backgroundColor: artGround(p, 0.08), alignItems: 'center', justifyContent: 'space-evenly', paddingVertical: SPACE.md }}>
      <View style={{ opacity: 0.36 }}><GainArt p={p} w={Math.min(artH * ART_RATIO[p], w * 0.7)} gain={null} r={null} unit={unit} /></View>
      <View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: c, paddingHorizontal: SPACE.xl }}>
        <Icon name="plus" size={14} color={c} strokeWidth={2.6} />
        <Text {...cap} style={{ fontSize: SIZE.md, fontFamily: fonts.bold, color: c }}>{EMPTY[p].log}</Text>
      </View>
    </Pressable>
  );
}

export default function ProgressArea() {
  const kit = useKit();
  const { colors, accentKey } = useTheme();
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const params = useLocalSearchParams<{ part?: string }>();
  const g = useGains();
  const [part, setPart] = useState<HistoryPart>(PARTS.find((p) => p === params.part) ?? 'lift');
  const [liftId, setLiftId] = useState<string | null>(null);
  const [log, setLog] = useState<LogKind | null>(null);
  // The pair fills the screen down to the bar: Kuma's corner would sit on it.
  const focused = useIsFocused();
  useHideMascotCorner(focused);
  const pc = partColors(accentKey);
  const W = Math.min(width, 480) - 2 * SPACE.lg;
  const gain = (part === 'lift' ? g.lifts.find((l) => l.id === liftId) : null) ?? leadOf(g, part);
  const chips = part === 'lift' && g.lifts.length > 1;
  const wide = part === 'food' || part === 'lift';
  // The pair takes what the phone has left between the headline and the tab bar.
  const room = height - 84 - (chips ? 352 : 296);
  const halfW = (W - SPACE.sm) / 2;
  const pairH = Math.max(270, Math.min(room, part === 'dose' ? 100 + halfW * 0.84 * (338 / 184) : 470));
  const size = wide ? { w: W, h: (pairH - SPACE.sm) / 2 } : { w: halfW, h: pairH };
  const h = gain ? headline(gain) : null;
  const labels = gain ? pairLabels(gain, g.today) : null;
  const onLog = () => (part === 'water' ? router.push('/more/water' as Href) : setLog(part));
  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the Obsidian backdrop sits over it, outside the ScrollView.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.sm, paddingBottom: 120 /* own geometry: scroll-end clearance */, gap: SPACE.md }} showsVerticalScrollIndicator={false}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : goTab('/progress'))} hitSlop={8} accessibilityRole="button" accessibilityLabel="Back to Progress" style={{ alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' }}>
            <Text {...cap} style={{ color: colors.mutedHi, fontFamily: fonts.semibold, fontSize: SIZE.md }}>‹ Progress</Text>
          </Pressable>
          <PartTabs g={g} on={part} pick={setPart} />
          {!g.P.hydrated ? null : gain && h && labels ? (
            <>
              <View>
                <Text {...cap} numberOfLines={1} style={{ fontSize: SIZE.lg, fontFamily: fonts.bold, letterSpacing: -0.3, color: kit.white }}>
                  {gain.name}
                  {part === 'dose' && <Text style={{ fontSize: SIZE.sm, letterSpacing: 0, fontFamily: fonts.semibold, color: colors.mutedHi }}>{gain.w >= 28 ? '  in 4 weeks' : gain.now ? '  in a week' : '  this week'}</Text>}
                </Text>
                <View style={{ minHeight: 68, flexDirection: 'row', alignItems: 'baseline', gap: SPACE.sm }}>
                  {/* own geometry: the page's one number, big only when it is a gain */}
                  <Text {...BIG} numberOfLines={1} style={{ fontSize: h.up ? 60 : 44, lineHeight: h.up ? 68 : 60, fontFamily: fonts.extrabold, letterSpacing: h.up ? -2.6 : -1.6, color: h.up ? pc[part] : kit.white, ...tnum }}>{h.n}</Text>
                  {!!h.u && <Text {...cap} style={{ fontSize: SIZE.xl, letterSpacing: -0.4, fontFamily: fonts.bold, color: h.up ? pc[part] : colors.mutedHi }}>{h.u}</Text>}
                </View>
              </View>
              <View style={{ flexDirection: wide ? 'column' : 'row', gap: SPACE.sm }}>
                <Side gain={gain} r={gain.then} label={labels[0]} {...size} wide={wide} unit={g.unit} />
                <Side gain={gain} r={gain.now} label={labels[1]} {...size} wide={wide} unit={g.unit} now />
              </View>
              {chips && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -SPACE.lg }} contentContainerStyle={{ gap: SPACE.sm, paddingHorizontal: SPACE.lg }}>
                  {g.lifts.map((l) => {
                    const sel = l.id === (gain as LiftGain).id, x = headline(l);
                    return (
                      <Pressable key={l.id} onPress={() => { haptic('tick'); setLiftId(l.id); }} accessibilityRole="button" accessibilityState={{ selected: sel }} accessibilityLabel={`${l.name}, ${x.n} ${x.u}`} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, borderWidth: 1, borderColor: sel ? pc.lift : kit.line, backgroundColor: sel ? mixColor(colors.card, pc.lift, 0.2) : kit.card }}>
                        <Text {...cap} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: sel ? kit.white : kit.text }}>{l.name}</Text>
                        <Text {...cap} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: x.up ? pc.lift : colors.mutedHi, ...tnum }}>{x.n}</Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}
            </>
          ) : <EmptyArea p={part} h={Math.max(300, Math.min(440, height - 84 - 230))} w={W} unit={g.unit} onLog={onLog} />}
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            {DOORS[part].map((d) => (
              <Pressable key={d.l} onPress={() => { haptic('light'); router.push(d.go as Href); }} accessibilityRole="button" accessibilityLabel={`${d.l}. Open`} style={{ flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, borderWidth: 1, borderColor: kit.line2, backgroundColor: kit.card }}>
                <Text {...cap} numberOfLines={1} style={{ flex: 1, fontSize: SIZE.sm, fontFamily: fonts.bold, color: kit.white }}>{d.l}</Text>
                <Icon name="chevR" size={13} color={colors.mutedHi} strokeWidth={2.2} />
              </Pressable>
            ))}
          </View>
        </ScrollView>
        {log && <LogPart part={log} onClose={() => setLog(null)} />}
      </SafeAreaView>
    </View>
  );
}
