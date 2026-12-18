// Learn tab home. Top to bottom, smallest ask first: today's minute (with Surprise me), a few
// lessons picked for you (the ones your own logs found first), then the bookshelf (D38, his pick
// "01 SHELF" from the covers lab, 12-10): the app's own run-through and guides, then one row per
// home in its Hand card's colour (components/learn/LearnShelf.tsx). Then the glossary switch and
// the disclaimer.
//
// New users get "How to use DOSR-AI" as Today's minute until they've run it once; after that a
// small corner link under the title brings it back.
// Sharp on purpose (his 12-10 call): the kit's smaller radii (RADIUS.md cards, RADIUS.sm buttons).
// No red dots or counters anywhere on Learn (clutter budget, lab section 08).
import React, { useMemo, useRef, useState } from 'react';
import { MOTION } from '../../lib/motion';
import { ScrollView, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { Icon } from '../Icon';
import { Pressable } from '../Pressable';
import { Toggle } from '../Toggle';
import { useTheme } from '../../lib/ThemeContext';
import { useLiftSessions } from '../../lib/AppDataContext';
import { CARD_DEPTH } from '../../lib/depth';
import { EDUCATIONAL_DISCLAIMER } from '../../lib/disclaimers';
import { haptic } from '../../lib/haptics';
import { faintInk, fonts, onPartInk, partColors, partFill, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { Backdrop } from '../Backdrop';
import { useOnAccent } from '../nutrition/kit';
import { INTRO_LESSON, PATHS, useLessons } from '../../lib/learn/content';
import { familyById, familyOf } from '../../lib/learn/families';
import { useLearnProgress } from '../../lib/learn/progress';
import { LearnShelf } from './LearnShelf';
import { foundYou } from '../../lib/learn/triggers';
import { useProfile, type Pillar } from '../../lib/profile';
import type { Lesson } from '../../lib/learn/types';
import { FirstOpenAsk } from '../FirstOpenAsk';

const OPEN_PATHS = PATHS.filter((p) => !p.held);

// The paths each onboarding pick opens on ("which Learn path opens first", onboarding's promise).
const PILLAR_PATHS: Record<Pillar, string[]> = { lift: ['lifting', 'splits'], food: ['nutrition', 'hydration'], cmpd: ['peptides'] };

/** The on-accent ink at an alpha, for the Today's-minute card's faint text and lines. */
function inkAt(hex: string, a: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function Kicker({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginTop: SPACE.sm }}>
      <View style={{ width: 10, height: 3, borderRadius: 2, backgroundColor: colors.em }} />
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.mutedHi }}>{children}</Text>
    </View>
  );
}

export function LearnHome() {
  const { colors, accentKey } = useTheme();
  const part = partColors(accentKey);
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C5 #3)
  const router = useRouter();
  // A double tap pushed the lesson twice (the slide-in takes ~350 ms), so Done landed on a second
  // copy of the same lesson. One push per 800 ms.
  const lastPush = useRef(0);
  const go = (href: Href) => {
    if (Date.now() - lastPush.current < 800) return;
    lastPush.current = Date.now();
    haptic('light');
    router.push(href);
  };
  const lessons = useLessons();
  const { liftSessions } = useLiftSessions();
  const { progress, hydrated: learnHydrated, stateOf, setTermsOff, resetTerms } = useLearnProgress();
  const [profile] = useProfile();

  const openLessons = useMemo(() => lessons.filter((l) => OPEN_PATHS.some((p) => p.id === l.path)), [lessons]);

  const found = useMemo(() => foundYou(openLessons, liftSessions, progress.read).slice(0, 2), [openLessons, liftSessions, progress.read]);

  // Today's minute: the next unread lesson in path order, so a new user starts
  // at the beginning, skipping any already showing under Found you. Surprise me
  // steps through the rest in a shuffled order.
  const pool = useMemo(() => {
    // Their onboarding picks first, in the order they tapped them (first-run inspection #5), then
    // the paths' own order (lifting, splits, nutrition, …, anabolics last), not alphabetical:
    // alphabetical put steroid blood work first for every new user (Learn audit 11-21).
    const mine = profile.focus.flatMap((f) => PILLAR_PATHS[f] ?? []);
    const pathRank = (id: string) => (mine.includes(id) ? mine.indexOf(id) : mine.length + OPEN_PATHS.findIndex((p) => p.id === id));
    // "So Learn starts at your level": in a path they came for, level 1 starts past its first
    // lesson and level 2 past its first two. Those wait at the end, never hidden.
    const pillarOf = (id: string) => profile.focus.find((f) => PILLAR_PATHS[f]?.includes(id));
    const behind = (l: Lesson) => {
      const f = pillarOf(l.path);
      return f != null && l.order <= (profile.level[f] ?? 0) ? 1 : 0;
    };
    const ordered = [...openLessons].sort((a, b) => behind(a) - behind(b) || pathRank(a.path) - pathRank(b.path) || a.order - b.order);
    const unread = ordered.filter((l) => !progress.read[l.id]);
    const fresh = unread.filter((l) => !found.includes(l));
    return fresh.length ? fresh : unread.length ? unread : ordered;
  }, [openLessons, progress.read, found, profile.focus, profile.level]);
  const [spin, setSpin] = useState(0);
  // Surprise me walks every lesson: a step that shares no factor with the pool size (a fixed 7
  // only cycled 1-4 lessons when the pool was 7, 14, 21 or 28).
  const step = useMemo(() => {
    const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
    return [7, 5, 3, 11, 13, 1].find((k) => gcd(k, pool.length) === 1) ?? 1;
  }, [pool.length]);
  // Run once (D38): until the app's run-through is read it is Today's minute; Surprise me still moves on.
  // New users only (his "new users run it once"): someone who has read any lesson already knows
  // their way around, and waits for hydration so a returning user never flashes "Start here".
  const introDue = learnHydrated && Object.keys(progress.read).length === 0;
  const minute: Lesson | undefined = introDue && spin === 0 ? INTRO_LESSON : pool.length ? pool[(spin * step) % pool.length] : undefined;
  const isIntro = minute?.id === INTRO_LESSON.id;
  // Colour = area (12-15): a Hand-area lesson's card wears that area's colour; the intro keeps the accent.
  const minuteFill = minute && !isIntro ? partFill(part[familyOf(minute)]) : colors.em;
  const minuteInk = minute && !isIntro ? onPartInk(minuteFill) : onAccent;
  // Picked for you: what your own logs found first, then the next lessons in your order.
  const picks = useMemo(
    () => [...found, ...pool.filter((l) => l.id !== minute?.id && !found.includes(l))].slice(0, 3),
    [found, pool, minute?.id],
  );

  const doneCount = openLessons.filter((l) => stateOf(l) === 'done').length;
  const knownCount = Object.keys(progress.known).length;

  const open = (l: Lesson) => {
    go({ pathname: '/learn/[id]', params: { id: l.id } });
  };

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the fixed
    // Obsidian backdrop sits over it, outside the ScrollView, so it never scrolls or re-renders with it.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.lg, paddingBottom: 130 /* own geometry: scroll-end clearance */, gap: SPACE.md }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInDown.duration(MOTION.duration.base)} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: SPACE.md }}>
          <View style={{ flex: 1 }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.em }}>Educational</Text>
            <Text style={{ fontSize: SIZE.xxl, fontFamily: fonts.bold, color: colors.white, lineHeight: 31, marginTop: SPACE.xs, letterSpacing: -0.84 }}>
              Learn
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.bold, fontSize: SIZE.xl, lineHeight: 26, letterSpacing: -0.6, color: colors.em, fontVariant: ['tabular-nums'] }}>
              {doneCount}
              <Text style={{ fontSize: SIZE.sm, color: colors.mutedHi, fontFamily: fonts.regular }}>/{openLessons.length}</Text>
            </Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.caption, color: colors.mutedHi }}>
              {knownCount ? `lessons · ${knownCount} words` : 'lessons'}
            </Text>
          </View>
        </Animated.View>
        {learnHydrated && !introDue ? (
          <Pressable
            onPress={() => open(INTRO_LESSON)}
            hitSlop={{ left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="Run through DOSR-AI again"
            style={{ alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.xs, minHeight: 44, marginTop: -SPACE.md }}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.caption, color: colors.mutedHi }}>
              Forget how something works? <Text style={{ color: colors.em, fontFamily: fonts.bold }}>Run through DOSR-AI again</Text>
            </Text>
            <Icon name="chevR" size={11} color={colors.em} strokeWidth={2.4} />
          </Pressable>
        ) : null}

        {/* Today's minute: the one solid card on the screen, in its lesson's area colour. Flat fill,
            no glow: the colour itself is the emphasis. */}
        {minute ? (
          <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(50)}>
            <View style={{ backgroundColor: minuteFill, borderRadius: RADIUS.md, padding: SPACE.lg, gap: SPACE.md, overflow: 'hidden' }}>
              {/* The lesson's number, big and faint in the corner: character without an asset */}
              <Text
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  right: -6,
                  top: -22,
                  fontFamily: fonts.bold,
                  // own geometry: the faint watermark number, cropped by the card's corner
                  fontSize: 120,
                  lineHeight: 130,
                  letterSpacing: -6,
                  color: inkAt(minuteInk, 0.09),
                }}
              >
                {isIntro ? '01' : String(minute.order).padStart(2, '0')}
              </Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: faintInk(minuteInk, 0.62) }}>{isIntro ? 'Start here' : 'Today\'s minute'}</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: faintInk(minuteInk, 0.62) }}>
                  {isIntro ? 'DOSR-AI' : familyById(familyOf(minute))?.title}
                </Text>
              </View>
              <Animated.View key={minute.id} entering={FadeIn.duration(MOTION.duration.fast)} style={{ minHeight: 48, gap: SPACE.xs }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: SIZE.xl, lineHeight: 26, letterSpacing: -0.5, color: minuteInk }}>
                  {minute.title}
                </Text>
                <Text style={{ ...TYPE.caption, fontSize: SIZE.sm, lineHeight: 18, color: faintInk(minuteInk, 0.7) }}>{minute.summary}</Text>
              </Animated.View>
              <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                <Pressable
                  onPress={() => open(minute)}
                  style={{ flex: 1, backgroundColor: minuteInk, borderRadius: RADIUS.sm, minHeight: 46, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.bold, fontSize: SIZE.sm, color: minuteFill }}>Start · {minute.minutes} min</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    haptic('tick');
                    setSpin((s) => s + 1);
                  }}
                  accessibilityLabel="Surprise me with another lesson"
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: SPACE.sm,
                    borderWidth: 1.5,
                    borderColor: inkAt(minuteInk, 0.28),
                    borderRadius: RADIUS.sm,
                    paddingHorizontal: SPACE.md,
                    minHeight: 46,
                  }}
                >
                  <Icon name="rotate" size={14} color={minuteInk} strokeWidth={2.2} />
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.bold, fontSize: SIZE.sm, color: minuteInk }}>Surprise me</Text>
                </Pressable>
              </View>
            </View>
          </Animated.View>
        ) : null}

        {/* Picked for you: lessons your own logs found (saying why), then the next in your order */}
        {picks.length ? (
          <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(100)} style={{ gap: SPACE.sm }}>
            <Kicker>Picked for you</Kicker>
            {picks.map((l) => (
              <Pressable
                key={l.id}
                feel="dim"
                onPress={() => open(l)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: SPACE.md,
                  backgroundColor: colors.card,
                  ...CARD_DEPTH,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: RADIUS.md,
                  paddingVertical: SPACE.md,
                  paddingRight: SPACE.md,
                  paddingLeft: SPACE.lg,
                  overflow: 'hidden',
                }}
              >
                <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, backgroundColor: part[familyOf(l)] }} />
                <View style={{ flex: 1, gap: SPACE.xs }}>
                  {found.includes(l) ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                      <Icon name="spark" size={11} color={part[familyOf(l)]} strokeWidth={2.2} />
                      <Text style={{ ...TYPE.caption, color: part[familyOf(l)] }}>{l.trigger?.why}</Text>
                    </View>
                  ) : (
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: colors.mutedHi }}>
                      {(familyById(familyOf(l))?.title ?? '').toUpperCase()} · {l.minutes} MIN
                    </Text>
                  )}
                  <Text style={{ ...TYPE.rowTitle, fontSize: SIZE.sm, color: colors.white }}>{l.title}</Text>
                </View>
                <Icon name="chevR" size={14} color={part[familyOf(l)]} strokeWidth={2.2} />
              </Pressable>
            ))}
          </Animated.View>
        ) : null}

        {/* E6: "How far in" moved here from setup; asked only of someone tracking compounds. */}
        {profile.focus.includes('cmpd') && <FirstOpenAsk ask="cmpd" />}

        {/* The bookshelf: the app's own row first, then one row per home */}
        <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(150)} style={{ gap: SPACE.md }}>
          <Kicker>Shelf</Kicker>
          <LearnShelf
            lessons={lessons}
            isDone={(l) => (l.id === INTRO_LESSON.id ? !!progress.read[l.id] : stateOf(l) === 'done')}
            onOpen={open}
            onOpenHome={(f) => go({ pathname: '/learn/path/[id]', params: { id: f.id } })}
            onOpenGuide={(g) => go({ pathname: '/learn/guide/[id]', params: { id: g.id } })}
          />
        </Animated.View>

        {/* Glossary switch. Moves to Settings when Learn is wired in (decision 08). */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: SPACE.md,
            paddingVertical: SPACE.md,
            paddingHorizontal: SPACE.lg,
            borderRadius: RADIUS.md,
            borderWidth: 1,
            borderColor: colors.border,
            marginTop: SPACE.sm,
          }}
        >
          <View style={{ flex: 1, gap: SPACE.xs }}>
            <Text style={{ ...TYPE.rowTitle, fontSize: SIZE.sm, color: colors.white }}>Underline new words</Text>
            <Text style={{ ...TYPE.caption, color: colors.mutedHi }}>
              {Object.keys(progress.known).length} learned. Tap an underlined word for its meaning.
            </Text>
          </View>
          <Toggle on={!progress.termsOff} onToggle={() => setTermsOff(!progress.termsOff)} />
        </View>
        {Object.keys(progress.known).length ? (
          <Pressable onPress={resetTerms} hitSlop={{ left: 16, right: 16 }} style={{ alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingVertical: SPACE.sm }}>
            <Text style={{ ...TYPE.caption, color: colors.mutedHi, textDecorationLine: 'underline' }}>Show learned words again</Text>
          </Pressable>
        ) : null}

        <View style={{ flexDirection: 'row', gap: SPACE.sm, paddingHorizontal: SPACE.xs, marginTop: SPACE.xs }}>
          <Icon name="info" size={13} color={colors.mutedHi} strokeWidth={2} />
          <Text style={{ ...TYPE.caption, flex: 1, color: colors.mutedHi }}>{EDUCATIONAL_DISCLAIMER}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
    </View>
  );
}
