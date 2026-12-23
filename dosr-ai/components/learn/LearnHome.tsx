// Learn tab home: "Start + Four Decks" (D9, his approved design DOSR-AI-Learn, 12-18). Top to
// bottom: the title and lessons count; Start here ("How to use DOSR-AI"); Your hand, the four homes
// as the Hand's illustrated cards (2 × 2, one row on a wide screen) with the DOSR-AI guides link;
// the compounds "how far in" ask (compound trackers only); Picked for you (D6 Moment cards, with Surprise me, which is where Today's minute went); then the
// glossary switch and the disclaimer. Cards: components/learn/LearnDecks.tsx.
//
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
import { useDoses, useLiftSessions, useStack } from '../../lib/AppDataContext';
import { EDUCATIONAL_DISCLAIMER } from '../../lib/disclaimers';
import { haptic } from '../../lib/haptics';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { Backdrop } from '../Backdrop';
import { INTRO_LESSON, PATHS, useLessons } from '../../lib/learn/content';
import { useLearnProgress } from '../../lib/learn/progress';
import { DeckGrid, StartCard } from './LearnDecks';
import { MomentCard } from './MomentCard';
import { doseFound, type Moment } from '../../lib/learn/moments';
import { foundYou } from '../../lib/learn/triggers';
import { useProfile, type Pillar } from '../../lib/profile';
import type { Lesson } from '../../lib/learn/types';
import { FirstOpenAsk } from '../FirstOpenAsk';

import { kumaScrolled } from '../../lib/kumaTuck';
const OPEN_PATHS = PATHS.filter((p) => !p.held);

// The paths each onboarding pick opens on ("which Learn path opens first", onboarding's promise).
const PILLAR_PATHS: Record<Pillar, string[]> = { lift: ['lifting', 'splits'], food: ['nutrition', 'hydration'], cmpd: ['peptides'] };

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
  const { colors } = useTheme();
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
  const { doses } = useDoses();
  const { customCompounds } = useStack();
  const { progress, hydrated: learnHydrated, stateOf, setTermsOff, resetTerms } = useLearnProgress();
  const [profile] = useProfile();

  const openLessons = useMemo(() => lessons.filter((l) => OPEN_PATHS.some((p) => p.id === l.path)), [lessons]);

  // What your own logs found (D6 Moment cards): a lift trigger, or a lesson your dose log earned
  // (a shot, a GLP-1, an anabolic). Each says why.
  const foundMoments = useMemo<Moment[]>(
    () =>
      [
        ...doseFound(openLessons, doses ?? [], customCompounds ?? [], progress.read),
        ...foundYou(openLessons, liftSessions, progress.read).map((l) => ({ lesson: l, why: l.trigger?.why ?? '' })),
      ].slice(0, 2),
    [openLessons, doses, customCompounds, liftSessions, progress.read],
  );
  const found = useMemo(() => foundMoments.map((m) => m.lesson), [foundMoments]);
  const whyOf = (l: Lesson) => foundMoments.find((m) => m.lesson === l)?.why;

  // The lessons in your order: the next unread in path order, so a new user starts at the
  // beginning, skipping any already showing as found.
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
  // Picked for you: what your own logs found always first, then the next lessons in your order.
  // Surprise me (it used to sit on Today's minute) deals the next ones into the slots left, wrapping
  // round. It shows only when there's more to deal than fits.
  const rest = useMemo(() => pool.filter((l) => !found.includes(l)), [pool, found]);
  const slots = Math.max(0, 3 - found.length);
  const canSurprise = rest.length > slots && slots > 0;
  const picks = useMemo(() => {
    const at = rest.length ? (spin * slots) % rest.length : 0;
    return [...found, ...[...rest.slice(at), ...rest.slice(0, at)].slice(0, slots)].slice(0, 3);
  }, [found, rest, slots, spin]);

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
        // Kuma tucks away while this scrolls (C175 A, lib/kumaTuck).
        onScroll={kumaScrolled}
        scrollEventThrottle={48}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInDown.duration(MOTION.duration.base)} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: SPACE.md }}>
          <View style={{ flex: 1 }}>
            {/* No "Educational" kicker (L2 N1): the line at the bottom already says it. */}
            <Text style={{ fontSize: SIZE.xxl, fontFamily: fonts.bold, color: colors.ink, lineHeight: 31, letterSpacing: -0.84 }}>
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
        {/* Start here (D9, his "Start + Four Decks"): the app's run-through, first, for everyone. */}
        <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(50)}>
          <StartCard lesson={INTRO_LESSON} read={learnHydrated && !!progress.read[INTRO_LESSON.id]} onPress={() => open(INTRO_LESSON)} />
        </Animated.View>

        {/* Your Hand: the four homes as the Hand's cards, each opening its path. The app guides
            (and their safety pages) sit behind the link on the right. */}
        <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(100)} style={{ gap: SPACE.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, marginVertical: -SPACE.sm }}>
            <Kicker>Your hand</Kicker>
            <Pressable
              feel="dim"
              onPress={() => go('/learn/guides')}
              hitSlop={{ left: 8 }}
              accessibilityRole="button"
              accessibilityLabel="DOSR-AI guides"
              style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, minHeight: 44, marginTop: SPACE.sm }}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.bold, fontSize: SIZE.sm, color: colors.em }}>DOSR-AI guides</Text>
              <Icon name="chevR" size={12} color={colors.em} strokeWidth={2.4} />
            </Pressable>
          </View>
          <DeckGrid lessons={lessons} isDone={(l) => stateOf(l) === 'done'} onOpenHome={(f) => go({ pathname: '/learn/path/[id]', params: { id: f.id } })} />
        </Animated.View>

        {/* E6: "How far in" moved here from setup; asked only of someone tracking compounds. E1 1.1.2:
            it sits between your Hand and Picked for you (his TestFlight 51 note). */}
        {profile.focus.includes('cmpd') && <FirstOpenAsk ask="cmpd" />}

        {/* Picked for you: lessons your own logs found (saying why), then the next in your order
            (Today's minute folded in here, D9). Surprise me deals the next three. Moment cards (D6). */}
        {picks.length ? (
          <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(150)} style={{ gap: SPACE.sm }}>
            {/* D2 (1.1.2): Surprise me sits beside the kicker, on the left, clear of Kuma's bottom-right peek
                (it sat under him on a 390 x 844 phone). Kuma's lane on other tabs is still his call (C2). */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 44, marginVertical: -SPACE.sm }}>
              <Kicker>Picked for you</Kicker>
              {canSurprise ? (
              <Pressable
                feel="dim"
                onPress={() => {
                  haptic('tick');
                  setSpin((n) => n + 1);
                }}
                hitSlop={{ left: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Surprise me with other lessons"
                style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, minHeight: 44, marginTop: SPACE.sm }}
              >
                <Icon name="rotate" size={13} color={colors.em} strokeWidth={2.2} />
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.bold, fontSize: SIZE.sm, color: colors.em }}>Surprise me</Text>
              </Pressable>
              ) : null}
            </View>
            <Animated.View key={spin} entering={FadeIn.duration(MOTION.duration.fast)} style={{ gap: SPACE.sm }}>
              {picks.map((l) => (
                <MomentCard key={l.id} lesson={l} why={whyOf(l)} onPress={() => open(l)} />
              ))}
            </Animated.View>
          </Animated.View>
        ) : null}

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
