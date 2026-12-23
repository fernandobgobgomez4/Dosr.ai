// Learn's "Start + Four Decks" (D9, his approved design DOSR-AI-Learn, 12-18): the app's run-through
// as one Start here card, then the four homes as the Hand's cards in a 2 × 2 grid (one row of four
// on a wide screen). The illustrations are his artwork (assets/learn/deck-*.png: resized to about
// 2× display size, their baked backdrop faded at the edges so each card's own tint shows round
// them). Rank, pip, title, count and chevron are drawn by the app, never baked into art.
//
// Colours are the app's: a card is the card surface with its home's part colour laid over it,
// never the design file's estimated hexes.
import React from 'react';
import { Image, Text, View, useWindowDimensions } from 'react-native';
import { Icon } from '../Icon';
import { Pip } from '../home/TodayHand';
import { Pressable } from '../Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { useOnAccent } from '../nutrition/kit';
import { CARD_DEPTH } from '../../lib/depth';
import { fonts, partColors, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { FAMILIES, familyLessons } from '../../lib/learn/families';
import type { Family, LearnFamily, Lesson } from '../../lib/learn/types';

/** Each home's deck art; lesson covers wear it too until a lesson has its own (LessonCover). */
export const DECK_ART: Record<Family, number> = {
  dose: require('../../assets/learn/deck-dose.png'),
  lift: require('../../assets/learn/deck-lift.png'),
  food: require('../../assets/learn/deck-food.png'),
  water: require('../../assets/learn/deck-water.png'),
};
const INTRO_ART = require('../../assets/learn/deck-intro.png');

/** Past this width the four decks sit in one row (the design's desktop layout). */
const WIDE = 680;

/** "How to use DOSR-AI", the first thing on Learn. Read or not it stays: it's how the app works. */
export function StartCard({ lesson, read, onPress }: { lesson: Lesson; read: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const onAccent = useOnAccent();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  // own geometry: the phone-and-cards drawing, sized to sit beside the copy (bigger on a wide screen)
  const art = wide ? 176 : 96;
  return (
    <Pressable
      feel="scale"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Start here: ${lesson.title}, ${lesson.minutes} min${read ? ', read' : ''}`}
      style={{ borderRadius: RADIUS.md, borderWidth: 1, borderColor: `${colors.em}59`, backgroundColor: colors.card, ...CARD_DEPTH, overflow: 'hidden' }}
    >
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: colors.em, opacity: 0.1 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, padding: wide ? SPACE.xl : SPACE.lg }}>
        <View style={{ flex: 1, gap: SPACE.sm }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.em }}>Start here</Text>
          {/* E1 1.1.2: no shrink-to-fit (on a 375 phone it shrank the title to tiny, TestFlight 51). The
              title wraps at full size instead; a word joiner (U+2060, zero-width, drawn by no font) after
              each hyphen keeps DOSR-AI whole. The non-breaking hyphen (U+2011) isn't in Geist. */}
          <Text style={{ fontFamily: fonts.bold, fontSize: wide ? SIZE.xxl : SIZE.xl, lineHeight: wide ? 34 : 26, letterSpacing: -0.5, color: colors.ink }} maxFontSizeMultiplier={TEXT_SCALE_CAP}>
            {lesson.title.replace(/-/g, '-\u2060')}
          </Text>
          <Text style={{ ...TYPE.caption, fontSize: SIZE.sm, lineHeight: 18, color: colors.mutedHi }}>{lesson.summary}</Text>
          <View
            style={{
              alignSelf: 'flex-start',
              flexDirection: 'row',
              alignItems: 'center',
              gap: SPACE.sm,
              backgroundColor: colors.em,
              borderRadius: RADIUS.sm,
              minHeight: 44,
              paddingHorizontal: SPACE.lg,
              marginTop: SPACE.sm,
            }}
          >
            {read ? <Icon name="check" size={13} color={onAccent} strokeWidth={2.6} /> : null}
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.bold, fontSize: SIZE.sm, color: onAccent }}>
              {read ? 'Again' : 'Start'} · {lesson.minutes} min
            </Text>
            <Icon name="chevR" size={12} color={onAccent} strokeWidth={2.4} />
          </View>
        </View>
        <Image source={INTRO_ART} style={{ width: art, height: art * (732 / 752) }} resizeMode="contain" accessibilityIgnoresInvertColors />
      </View>
    </Pressable>
  );
}

function Deck({ f, lessons, isDone, width, onPress }: { f: LearnFamily; lessons: Lesson[]; isDone: (l: Lesson) => boolean; width: number; onPress: () => void }) {
  const { colors, accentKey } = useTheme();
  const tint = partColors(accentKey)[f.id];
  const n = lessons.length;
  const read = lessons.filter(isDone).length;
  const count = read ? `${read}/${n} read` : `${n} lesson${n === 1 ? '' : 's'}`;
  // A card a little taller than wide (the design's 0.9); the art fills the top, its centre a
  // little above the card's, since the drawings carry more empty space at the top.
  const height = Math.round(width / 0.9);
  const artH = Math.round(height * 0.86);
  const artW = Math.round(artH / 1.5);
  return (
    <Pressable
      feel="scale"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${f.title}, ${count}`}
      style={{ width, height, borderRadius: RADIUS.md, borderWidth: 1, borderColor: `${tint}73`, backgroundColor: colors.card, ...CARD_DEPTH, overflow: 'hidden' }}
    >
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: tint, opacity: 0.18 }} />
      <Image
        source={DECK_ART[f.id]}
        style={{ position: 'absolute', width: artW, height: artH, left: (width - artW) / 2, top: Math.round(height * 0.38 - artH / 2) }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
      {/* The Hand card's inner line, as on Home's cards. */}
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: 4, right: 4, top: 4, bottom: 4 /* own geometry: the card's inner line */, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: `${tint}33` }}
      />
      <View style={{ position: 'absolute', left: SPACE.md, top: SPACE.md, alignItems: 'center', gap: SPACE.xs }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.black, fontSize: SIZE.xl, lineHeight: 24, color: tint }}>{f.rank}</Text>
        <Pip k={f.id} size={14} filled color={tint} />
      </View>
      <View style={{ position: 'absolute', left: SPACE.md, right: SPACE.md, bottom: SPACE.md, gap: SPACE.xs }}>
        <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.bold, fontSize: SIZE.lg, letterSpacing: -0.3, color: colors.ink }}>
          {f.title}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontFamily: fonts.mono, fontSize: SIZE.xs, color: tint }}>{count}</Text>
          <Icon name="chevR" size={12} color={tint} strokeWidth={2.4} />
        </View>
      </View>
    </Pressable>
  );
}

/** The four homes as the Hand's cards: 2 × 2 on a phone, one row of four on a wide screen. */
export function DeckGrid({ lessons, isDone, onOpenHome }: { lessons: Lesson[]; isDone: (l: Lesson) => boolean; onOpenHome: (f: LearnFamily) => void }) {
  const { width: screen } = useWindowDimensions();
  // A first guess from the screen (Learn's side padding), so the decks are there on the first frame; layout refines it.
  const [w, setW] = React.useState(screen - SPACE.lg * 2);
  const cols = screen >= WIDE ? 4 : 2;
  const card = w ? Math.floor((w - SPACE.md * (cols - 1)) / cols) : 0;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.md }}>
      {card
        ? FAMILIES.map((f) => {
            const ls = familyLessons(lessons, f).all;
            // A home with nothing in it (lessons still loading) stays off the table, as the shelf's rows did.
            return ls.length ? <Deck key={f.id} f={f} lessons={ls} isDone={isDone} width={card} onPress={() => onOpenHome(f)} /> : null;
          })
        : null}
    </View>
  );
}
