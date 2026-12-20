// The four "so far" tiles above each onboarding question, grown into the Hand's cards (D8, his pick
// L1-E from lab SQWRKKcTUPFEVjCSoFom4n, 12-18). Each card fills with its part's colour as its answer
// lands: a pour from the bottom with the water line's soft wave (the Fill family: the J card's
// pour timing, MOTION.character.pour), its A K Q J rank top-left and its Hand pip bottom-right.
// Home deals these same four cards, so onboarding teaches the Hand before it's dealt.
// Reduce Motion: no pour, the card is simply full.
import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { Pip, type HandKey } from '../home/TodayHand';
import { useTheme } from '../../lib/ThemeContext';
import { MOTION } from '../../lib/motion';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';

/** `off`: answered, but nothing planned ("Not right now" on dosing): it reads, and stays empty. */
export type FillTile = { k: HandKey; v: string; sub: string; fresh: boolean; off?: boolean };

const RANK: Record<HandKey, string> = { dose: 'A', lift: 'K', food: 'Q', water: 'J' };
// The pour: the J card's 260 ms plus 18 ms a step, over a cup's 8 steps.
const POUR_MS = MOTION.character.pour.ms + MOTION.character.pour.msPerOz * 8;
// How high the colour stands in a full card: high enough to read as filled, low enough that the
// value above it keeps its contrast.
const LEVEL = 0.62;
const WAVE = 'M0 4 Q12.5 0 25 4 T50 4 T75 4 T100 4 T125 4 T150 4 T175 4 T200 4 V8 H0Z';

function Tile({ t, tint }: { t: FillTile; tint: string }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  // Fill means something is planned (Command's call from the lab, 12-18): an "Off" card stays empty.
  const filled = t.v !== '–' && !t.off;
  // Two words take two lines (D4); only then does the sub line reach the pip's corner.
  const twoLines = /\s/.test(t.v.trim());
  // A card already full when the tiles mount (coming back a step) starts full; one that fills now pours.
  const lvl = useSharedValue(filled ? 1 : 0);
  useEffect(() => {
    lvl.value = reduced ? (filled ? 1 : 0) : withTiming(filled ? 1 : 0, { duration: POUR_MS, easing: Easing.out(Easing.cubic) });
  }, [filled, reduced, lvl]);
  // Points, not a percent transform: the well's height, measured, is how far the colour has to rise.
  const h = useSharedValue(0);
  const liquid = useAnimatedStyle(() => ({ opacity: h.value > 0 ? 1 : 0, transform: [{ translateY: (1 - lvl.value) * h.value * LEVEL + (lvl.value > 0 ? 0 : 8) }] }));
  return (
    <View style={[styles.tile, { backgroundColor: colors.card, borderColor: t.fresh && filled ? tint : t.fresh && !t.off ? colors.emLine : filled ? colors.borderHi : colors.border }]}>
      <View style={styles.well} pointerEvents="none" onLayout={(e) => (h.value = e.nativeEvent.layout.height)}>
        <Animated.View style={[styles.liquid, liquid]}>
          <Svg width="100%" height={8} viewBox="0 0 200 8" preserveAspectRatio="none" style={styles.wave}>
            <Path d={WAVE} fill={tint} fillOpacity={0.2} />
          </Svg>
          <View style={[StyleSheet.absoluteFill, { top: 2, backgroundColor: tint, opacity: 0.2 }]} />
        </Animated.View>
      </View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.rank, { color: tint }]}>{RANK[t.k]}</Text>
      {/* D4: 'Build muscle' read 'Build mu…'. Two words get two lines; one word stays on one line; either shrinks
          to fit rather than cut or break a word ('Maintain' on a 375 phone). */}
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={twoLines ? 2 : 1} adjustsFontSizeToFit style={[styles.value, { color: filled ? colors.ink : colors.mutedHi }]}>{t.v}</Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={[styles.sub, twoLines && styles.subClear, { color: colors.mutedHi }]}>{t.sub}</Text>
      <View style={[styles.pip, { opacity: filled ? 1 : 0.5 }]} pointerEvents="none">
        <Pip k={t.k} size={18} filled={filled} color={tint} />
      </View>
    </View>
  );
}

export function FillTiles({ tiles, colors: partColor }: { tiles: FillTile[]; colors: Record<HandKey, string> }) {
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`Your plan so far: ${tiles.map((t) => `${t.sub} ${t.v === '–' ? 'not set' : t.v}`).join(', ')}`}
    >
      {tiles.map((t) => (
        <Tile key={t.k} t={t} tint={partColor[t.k]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: SPACE.sm, marginBottom: SPACE.xl },
  // Own geometry: a Hand card's height on a 4-up row (the lab's 104).
  tile: { flex: 1, minHeight: 104, borderRadius: RADIUS.md, borderWidth: 1, padding: SPACE.sm, gap: 2 /* own geometry: three lines in a small card */, overflow: 'hidden' },
  well: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  liquid: { position: 'absolute', left: 0, right: 0, bottom: 0, height: `${LEVEL * 100}%` },
  wave: { position: 'absolute', left: 0, right: 0, top: -6 },
  rank: { fontSize: SIZE.sm, fontFamily: fonts.black },
  value: { fontSize: SIZE.md, fontFamily: fonts.bold },
  sub: { fontSize: SIZE.xs, lineHeight: 14, fontFamily: fonts.regular },
  // A two-line value pushes the sub line down to the pip: then it ends before the pip's corner (18 + its 6 inset, less
  // the tile's 8 padding, + 2), so a compound name never runs under it. One-line values keep the full width (D4).
  subClear: { paddingRight: 18 /* own geometry: the pip's corner */ },
  pip: { position: 'absolute', right: 6, bottom: 6 },
});
