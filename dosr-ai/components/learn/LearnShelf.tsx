// Learn's bookshelf (D38, his pick "01 SHELF" from the covers lab LkttUo45kuMXW7NW49f2Hd, 12-10).
// One row per home, each lesson a 2:3 book cover with its title under it. The first row opens
// with the app's own run-through (INTRO_LESSON), the one book that wears the Shutter, followed by
// the older app guides as books (they used to be a list under the homes).
//
// The art slot: every cover is a 2:3 frame (art delivered at 600×900). Until his art lands, the
// placeholder is drawn here in the home's Hand-card colour: a flat field, a hairline frame inset
// like a book's printed border, the card's rank letter, the home's pip as a centred emblem in a
// thin ring, and the lesson's number in mono. The app's own minutes badge sits top-left, so real
// art keeps that corner quiet.
//
// Sharp on purpose (his 12-10 call): covers use RADIUS.sm, the badge is square-cut, no pills.
import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { Icon, type IconName } from '../Icon';
import { Pip } from '../home/TodayHand';
import { Pressable } from '../Pressable';
import { ShutterMark } from '../onboarding/Shutter';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, partColors, RADIUS, SCRIM, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { FAMILIES, familyLessons } from '../../lib/learn/families';
import { INTRO_LESSON } from '../../lib/learn/content';
import { LEARN_GUIDES, type LearnGuide } from '../../lib/learnGuides';
import type { Family, LearnFamily, Lesson } from '../../lib/learn/types';

/** The cover frame in points (2:3, the art's 600×900). */
export const COVER_W = 112;
export const COVER_H = 168;

/** The app's corner badge: minutes (or "GUIDE"), or a tick once read. Square-cut, top-left of every cover. */
function Corner({ ink, done, text }: { ink: string; done: boolean; text: string }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        position: 'absolute',
        left: SPACE.sm,
        top: SPACE.sm,
        height: 20,
        paddingHorizontal: SPACE.sm,
        borderRadius: RADIUS.sm,
        backgroundColor: SCRIM,
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.xs,
      }}
    >
      {done ? <Icon name="check" size={10} color={ink} strokeWidth={2.8} /> : null}
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 0.4, color: done ? ink : colors.white }}>
        {done ? 'READ' : text}
      </Text>
    </View>
  );
}

/** Placeholder art for a home's lesson: deliberate, flat, in the home's card colour. */
function HomeArt({ tint, f, no }: { tint: string; f: LearnFamily; no: number }) {
  const { colors } = useTheme();
  const ring = 58;
  return (
    <View style={{ width: COVER_W, height: COVER_H, backgroundColor: colors.card, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: tint, opacity: 0.16 }} />
      {/* the home's pip as an emblem, centred a little above the middle in a thin ring */}
      <View
        style={{
          position: 'absolute',
          left: (COVER_W - ring) / 2,
          top: COVER_H * 0.42 - ring / 2,
          width: ring,
          height: ring,
          borderRadius: RADIUS.pill,
          borderWidth: 1,
          borderColor: tint,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Pip k={f.id as Family} size={26} filled color={tint} />
      </View>
      {/* a printed border, inset like a book's */}
      <Svg width={COVER_W} height={COVER_H} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
        <Rect x={5.5} y={5.5} width={COVER_W - 11} height={COVER_H - 11} fill="none" stroke={tint} strokeOpacity={0.45} strokeWidth={1} />
      </Svg>
      {/* the card's rank, top-right like a playing card's corner */}
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ position: 'absolute', right: SPACE.md, top: SPACE.sm, fontFamily: fonts.extrabold, fontSize: SIZE.lg, lineHeight: 22, color: tint }}>{f.rank}</Text>
      <Text
        maxFontSizeMultiplier={TEXT_SCALE_CAP}
        style={{ position: 'absolute', left: SPACE.md, bottom: SPACE.md, fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 0.6, color: colors.white }}
      >
        No. {String(no).padStart(2, '0')}
      </Text>
    </View>
  );
}

// A guide's emblem: its category's icon (the Shutter is the run-through's own mark, no one else's).
const GUIDE_ICON: Record<LearnGuide['category'], IconName> = { 'Getting Started': 'flame', Coach: 'msg', Progress: 'trend', Safety: 'shield' };

/** The run-through's cover: the Shutter as its own mark, in the accent. A guide's cover is the
 *  same frame, quieter: its category's icon in a ring and the category instead of START HERE. */
function IntroArt({ guide }: { guide?: LearnGuide['category'] }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: COVER_W, height: COVER_H, backgroundColor: colors.card, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: colors.em, opacity: 0.12 }} />
      <Svg width={COVER_W} height={COVER_H} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
        <Rect x={5.5} y={5.5} width={COVER_W - 11} height={COVER_H - 11} fill="none" stroke={colors.em} strokeOpacity={0.55} strokeWidth={1} />
      </Svg>
      {guide ? (
        <View style={{ width: 58, height: 58, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: colors.em, alignItems: 'center', justifyContent: 'center', marginTop: -SPACE.lg }}>
          <Icon name={GUIDE_ICON[guide]} size={24} color={colors.em} strokeWidth={2} />
        </View>
      ) : (
        <ShutterMark size={64} lit={6} />
      )}
      <Text
        maxFontSizeMultiplier={TEXT_SCALE_CAP}
        style={{ position: 'absolute', left: 0, right: 0, bottom: SPACE.md, textAlign: 'center', fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 1.2, color: colors.em }}
      >
        {guide ? guide.toUpperCase() : 'START HERE'}
      </Text>
    </View>
  );
}

function Book({ title, badge, done, label, onPress, ink, children }: { title: string; badge: string; done: boolean; label: string; onPress: () => void; ink: string; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <Pressable feel="scale" onPress={onPress} style={{ width: COVER_W, gap: SPACE.sm }} accessibilityRole="button" accessibilityLabel={label}>
      <View style={{ width: COVER_W, height: COVER_H, borderRadius: RADIUS.sm, overflow: 'hidden', borderWidth: 1, borderColor: colors.border }}>
        {children}
        <Corner ink={ink} done={done} text={badge} />
      </View>
      <Text numberOfLines={2} maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowSub, fontFamily: fonts.bold, color: colors.white, minHeight: 36 }}>
        {title}
      </Text>
    </Pressable>
  );
}

function RowHead({ pip, title, count, onPress }: { pip: React.ReactNode; title: string; count: string; onPress?: () => void }) {
  const { colors } = useTheme();
  const inner = (
    <>
      {pip}
      <Text style={{ ...TYPE.rowTitle, color: colors.white, flex: 1 }}>{title}</Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: colors.mutedHi }}>
        {count}
      </Text>
      {onPress ? <Icon name="chevR" size={12} color={colors.mutedHi} strokeWidth={2.2} /> : null}
    </>
  );
  const row = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: SPACE.sm, minHeight: 44 };
  return onPress ? (
    <Pressable feel="dim" onPress={onPress} style={row} accessibilityRole="button" accessibilityLabel={`${title}, ${count}`}>
      {inner}
    </Pressable>
  ) : (
    <View style={row}>{inner}</View>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -SPACE.lg }} contentContainerStyle={{ paddingHorizontal: SPACE.lg, gap: SPACE.md }}>
      {children}
    </ScrollView>
  );
}

export function LearnShelf({
  lessons,
  isDone,
  onOpen,
  onOpenHome,
  onOpenGuide,
}: {
  lessons: Lesson[];
  isDone: (l: Lesson) => boolean;
  onOpen: (l: Lesson) => void;
  onOpenHome: (f: LearnFamily) => void;
  onOpenGuide: (g: LearnGuide) => void;
}) {
  const { colors, accentKey } = useTheme();
  const part = partColors(accentKey);
  const introDone = isDone(INTRO_LESSON);
  return (
    <View style={{ gap: SPACE.xl }}>
      <View style={{ gap: SPACE.sm }}>
        <RowHead pip={<ShutterMark size={14} lit={6} core={false} />} title="DOSR-AI" count={`${1 + LEARN_GUIDES.length}`} />
        <Row>
          <Book title={INTRO_LESSON.title} badge={`${INTRO_LESSON.minutes} MIN`} done={introDone} ink={colors.em} onPress={() => onOpen(INTRO_LESSON)} label={`${INTRO_LESSON.title}, ${INTRO_LESSON.minutes} min${introDone ? ', read' : ''}`}>
            <IntroArt />
          </Book>
          {LEARN_GUIDES.map((g) => (
            <Book key={g.id} title={g.title} badge="GUIDE" done={false} ink={colors.em} onPress={() => onOpenGuide(g)} label={`${g.title}, app guide`}>
              <IntroArt guide={g.category} />
            </Book>
          ))}
        </Row>
      </View>
      {FAMILIES.map((f) => {
        const tint = part[f.id];
        const ls = familyLessons(lessons, f).all;
        if (!ls.length) return null;
        const read = ls.filter(isDone).length;
        return (
          <View key={f.id} style={{ gap: SPACE.sm }}>
            <RowHead pip={<Pip k={f.id as Family} size={14} filled color={tint} />} title={f.title} count={`${read}/${ls.length}`} onPress={() => onOpenHome(f)} />
            <Row>
              {ls.map((l, k) => {
                const done = isDone(l);
                return (
                  <Book key={l.id} title={l.title} badge={`${l.minutes} MIN`} done={done} ink={tint} onPress={() => onOpen(l)} label={`${l.title}, ${l.minutes} min${done ? ', read' : ''}`}>
                    <HomeArt tint={tint} f={f} no={k + 1} />
                  </Book>
                );
              })}
            </Row>
          </View>
        );
      })}
    </View>
  );
}
