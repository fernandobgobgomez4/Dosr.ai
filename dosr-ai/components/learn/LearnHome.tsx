// Learn tab home (lab v2 section 09, v3 sections 02-06). Top to bottom, smallest
// ask first: today's minute (with Surprise me), lessons that found you from
// your own logs, the paths, then the older app guides and the disclaimer.
//
// Colour is accent only (decision 09): paths are told apart by icon and name.
// No red dots or counters anywhere on Learn (clutter budget, lab section 08).
import React, { useMemo, useRef, useState } from 'react';
import { MOTION } from '../../lib/motion';
import { ScrollView, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { AnimatedRing } from '../AnimatedRing';
import { Icon, type IconName } from '../Icon';
import { Pressable } from '../Pressable';
import { Toggle } from '../Toggle';
import { useTheme } from '../../lib/ThemeContext';
import { useAppData } from '../../lib/AppDataContext';
import { CARD_DEPTH } from '../../lib/depth';
import { EDUCATIONAL_DISCLAIMER } from '../../lib/disclaimers';
import { haptic } from '../../lib/haptics';
import { LEARN_GUIDES } from '../../lib/learnGuides';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { Backdrop } from '../Backdrop';
import { useOnAccent } from '../nutrition/kit';
import { lessonsInPath, PATHS, useLessons } from '../../lib/learn/content';
import { pathScore, useLearnProgress } from '../../lib/learn/progress';
import { foundYou } from '../../lib/learn/triggers';
import { useProfile, type Pillar } from '../../lib/profile';
import type { Lesson } from '../../lib/learn/types';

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
  const { colors } = useTheme();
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
  const { liftSessions } = useAppData();
  const { progress, stateOf, setTermsOff, resetTerms } = useLearnProgress();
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
  const minute: Lesson | undefined = pool.length ? pool[(spin * step) % pool.length] : undefined;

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

        {/* Today's minute: the one solid-accent card on the screen. Flat fill,
            no glow: the colour itself is the emphasis. */}
        {minute ? (
          <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(50)}>
            <View style={{ backgroundColor: colors.em, borderRadius: RADIUS.lg, padding: SPACE.lg, gap: SPACE.md, overflow: 'hidden' }}>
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
                  color: inkAt(onAccent, 0.09),
                }}
              >
                {String(minute.order).padStart(2, '0')}
              </Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: inkAt(onAccent, 0.62) }}>Today&apos;s minute</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: inkAt(onAccent, 0.62) }}>
                  {PATHS.find((p) => p.id === minute.path)?.title}
                </Text>
              </View>
              <Animated.View key={minute.id} entering={FadeIn.duration(MOTION.duration.fast)} style={{ minHeight: 48, gap: SPACE.xs }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: SIZE.xl, lineHeight: 26, letterSpacing: -0.5, color: onAccent }}>
                  {minute.title}
                </Text>
                <Text style={{ ...TYPE.caption, fontSize: SIZE.sm, lineHeight: 18, color: inkAt(onAccent, 0.7) }}>{minute.summary}</Text>
              </Animated.View>
              <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                <Pressable
                  onPress={() => open(minute)}
                  style={{ flex: 1, backgroundColor: onAccent, borderRadius: RADIUS.md, minHeight: 46, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.bold, fontSize: SIZE.sm, color: colors.em }}>Start · {minute.minutes} min</Text>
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
                    borderColor: inkAt(onAccent, 0.28),
                    borderRadius: RADIUS.md,
                    paddingHorizontal: SPACE.md,
                    minHeight: 46,
                  }}
                >
                  <Icon name="rotate" size={14} color={onAccent} strokeWidth={2.2} />
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.bold, fontSize: SIZE.sm, color: onAccent }}>Surprise me</Text>
                </Pressable>
              </View>
            </View>
          </Animated.View>
        ) : null}

        {/* Found you: earned by the user's own logs, and says why */}
        {found.length ? (
          <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(100)} style={{ gap: SPACE.sm }}>
            <Kicker>Found you</Kicker>
            {found.map((l) => (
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
                  borderRadius: RADIUS.lg,
                  paddingVertical: SPACE.md,
                  paddingRight: SPACE.md,
                  paddingLeft: SPACE.lg,
                  overflow: 'hidden',
                }}
              >
                <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, backgroundColor: colors.em }} />
                <View style={{ flex: 1, gap: SPACE.xs }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                    <Icon name="spark" size={11} color={colors.em} strokeWidth={2.2} />
                    <Text style={{ ...TYPE.caption, color: colors.em }}>{l.trigger?.why}</Text>
                  </View>
                  <Text style={{ ...TYPE.rowTitle, fontSize: SIZE.sm, color: colors.white }}>{l.title}</Text>
                </View>
                <Icon name="chevR" size={14} color={colors.em} strokeWidth={2.2} />
              </Pressable>
            ))}
          </Animated.View>
        ) : null}

        {/* Paths */}
        <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(150)} style={{ gap: SPACE.sm }}>
          <Kicker>Paths</Kicker>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm }}>
            {PATHS.map((p) => {
              const ls = lessonsInPath(lessons, p.id);
              const score = pathScore(ls, stateOf);
              const held = !!p.held;
              return (
                <Pressable
                  key={p.id}
                  feel={held ? 'none' : 'scale'}
                  disabled={held}
                  onPress={() => {
                    go({ pathname: '/learn/path/[id]', params: { id: p.id } });
                  }}
                  accessibilityLabel={held ? `${p.title}, ${p.held}` : `${p.title}, ${Math.floor(score)} of ${ls.length} lessons`}
                  style={{
                    width: '48.6%',
                    flexGrow: 1,
                    padding: SPACE.md,
                    gap: SPACE.md,
                    borderRadius: RADIUS.lg,
                    borderWidth: 1,
                    borderStyle: held ? 'dashed' : 'solid',
                    borderColor: held ? colors.borderHi : colors.border,
                    ...(held ? { backgroundColor: 'transparent' } : { backgroundColor: colors.card, ...CARD_DEPTH }),
                  }}
                >
                  {held ? (
                    <View
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: RADIUS.pill,
                        borderWidth: 2,
                        borderStyle: 'dashed',
                        borderColor: colors.borderHi,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon name={p.icon as IconName} size={14} color={colors.muted} strokeWidth={2} />
                    </View>
                  ) : (
                    <AnimatedRing pct={ls.length ? (score / ls.length) * 100 : 0} size={38} stroke={3.5} color={colors.em}>
                      <View style={{ width: 24, height: 24, borderRadius: RADIUS.pill, backgroundColor: colors.emDim, alignItems: 'center', justifyContent: 'center' }}>
                        <Icon name={p.icon as IconName} size={13} color={colors.em} strokeWidth={2.2} />
                      </View>
                    </AnimatedRing>
                  )}
                  <View style={{ gap: SPACE.xs }}>
                    <Text style={{ ...TYPE.rowTitle, fontSize: SIZE.sm, color: held ? colors.mutedHi : colors.white }}>{p.title}</Text>
                    {held ? (
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: colors.mutedHi }}>{p.held}</Text>
                    ) : (
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: colors.mutedHi }}>
                        <Text style={{ color: colors.em }}>{Math.floor(score)}</Text> of {ls.length} lessons
                      </Text>
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </Animated.View>

        {/* The older text guides, kept: they carry the app-use and safety basics */}
        <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(200)} style={{ gap: SPACE.sm }}>
          <Kicker>App guides</Kicker>
          <View style={{ backgroundColor: colors.card, ...CARD_DEPTH, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg }}>
            {LEARN_GUIDES.map((g, k) => (
              <Pressable
                key={g.id}
                feel="dim"
                onPress={() => {
                  go({ pathname: '/learn/guide/[id]', params: { id: g.id } });
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: SPACE.md,
                  paddingVertical: SPACE.md,
                  paddingHorizontal: SPACE.lg,
                  borderTopWidth: k === 0 ? 0 : 1,
                  borderColor: colors.border,
                }}
              >
                <Text style={{ ...TYPE.body, flex: 1, color: colors.text }}>{g.title}</Text>
                <Icon name="chevR" size={14} color={colors.muted} strokeWidth={2.2} />
              </Pressable>
            ))}
          </View>
        </Animated.View>

        {/* Glossary switch. Moves to Settings when Learn is wired in (decision 08). */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: SPACE.md,
            paddingVertical: SPACE.md,
            paddingHorizontal: SPACE.lg,
            borderRadius: RADIUS.lg,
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
