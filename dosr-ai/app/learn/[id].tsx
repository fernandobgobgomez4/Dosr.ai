// Lesson player — draws any lesson from its data (lib/learn/types.ts). Cards
// one at a time with a pager, then an end screen. The end screen marks the
// lesson read, and when the lesson has an action it's a real button (decision
// 03): pressing it counts as "did it" and takes the user to the screen.
import React, { useEffect, useRef, useState } from 'react';
import { MOTION } from '../../lib/motion';
import { sprung } from '../../lib/motionAnims';
import { ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { EvidenceBadge, SourceLine } from '../../components/learn/Evidence';
import { CardTitle, ScaleCard, SliderCard, TextCard } from '../../components/learn/LessonCards';
import { CurrentLesson } from '../../components/learn/LearnText';
import { useTheme } from '../../lib/ThemeContext';
import { haptic } from '../../lib/haptics';
import { fonts, RADIUS, SIZE, SPACE, TYPE } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { PATHS, useLessons } from '../../lib/learn/content';
import { useLearnProgress } from '../../lib/learn/progress';
import type { LessonCard } from '../../lib/learn/types';

// Card types this build can draw. Anything else (e.g. 'figure') is skipped.
const DRAWN = new Set(['text', 'slider', 'scale']);

function Card({ card }: { card: LessonCard }) {
  switch (card.type) {
    case 'text':
      return <TextCard card={card} />;
    case 'slider':
      return <SliderCard card={card} />;
    case 'scale':
      return <ScaleCard card={card} />;
    default:
      return null;
  }
}

export default function LessonScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { id, at } = useLocalSearchParams<{ id: string; at?: string }>();
  const lessons = useLessons();
  const { markRead, setDid } = useLearnProgress();
  const lesson = lessons.find((l) => l.id === id);
  const cards = (lesson?.cards ?? []).filter((c) => DRAWN.has(c.type));
  // Start on the end screen when asked and the cards are already here (no flash of card 1).
  const [i, setI] = useState(() => (at === 'end' && cards.length ? cards.length : 0));
  const atEnd = i >= cards.length;
  // "Finish it" on a read lesson opens straight on the end screen, where its action is (Learn audit 11-21).
  const jumped = useRef(false);
  useEffect(() => {
    if (at === 'end' && cards.length && !jumped.current) {
      jumped.current = true;
      setI(cards.length);
    }
  }, [at, cards.length]);

  useEffect(() => {
    if (atEnd && lesson) markRead(lesson);
  }, [atEnd, lesson, markRead]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/social'));

  if (!lesson) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1, padding: SPACE.lg, gap: SPACE.md }}>
        <Text style={{ ...TYPE.sheetTitle, color: colors.white }}>Lesson not found</Text>
        <Pressable onPress={close}>
          <Text style={{ ...TYPE.body, color: colors.em }}>Back to Learn</Text>
        </Pressable>
      </SafeAreaView>
      </View>
    );
  }

  const path = PATHS.find((p) => p.id === lesson.path);
  const total = cards.length + 1; // + the end screen

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the fixed
    // Obsidian backdrop sits over it, outside the ScrollView, so it never scrolls with the cards.
    // The top bar and bottom controls sit beside the ScrollView, not over it, so nothing scrolls under them.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
      {/* Top bar: close, pager, count */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingHorizontal: SPACE.lg, paddingTop: SPACE.sm, paddingBottom: SPACE.sm }}>
        <Pressable onPress={close} hitSlop={10} accessibilityLabel="Close lesson" style={{ padding: SPACE.xs }}>
          <Icon name="x" size={18} color={colors.mutedHi} strokeWidth={2.2} />
        </Pressable>
        <View style={{ flex: 1, flexDirection: 'row', gap: 5 }}>
          {Array.from({ length: total }).map((_, k) => ( // index key: static list (pager dots)
            <View key={k} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: k <= i ? colors.em : colors.sub }} />
          ))}
        </View>
        <Text style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: colors.mutedHi }}>
          {Math.min(i + 1, total)}/{total}
        </Text>
      </View>

      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: SPACE.lg, paddingTop: SPACE.sm, paddingBottom: SPACE.lg, gap: SPACE.lg }}>
        <View style={{ gap: SPACE.sm }}>
          <Text style={{ ...TYPE.kicker, color: colors.em }}>
            {path?.title ?? 'Learn'} · {lesson.title}
          </Text>
          {i === 0 ? (
            <Animated.View entering={FadeIn.duration(MOTION.duration.fast)} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
              <EvidenceBadge evidence={lesson.evidence} />
              <Text style={{ ...TYPE.caption, color: colors.mutedHi }}>
                {lesson.minutes} min · {cards.length} cards
              </Text>
            </Animated.View>
          ) : null}
        </View>

        {atEnd ? (
          <Animated.View key="end" entering={FadeInDown.duration(MOTION.duration.nav)} style={{ gap: SPACE.lg, flex: 1 }}>
            <View style={{ alignItems: 'center', gap: SPACE.md, paddingTop: SPACE.lg }}>
              <Animated.View
                entering={sprung(ZoomIn.springify(), MOTION.spring.pop)}
                style={{ width: 54, height: 54, borderRadius: RADIUS.pill, backgroundColor: colors.em, alignItems: 'center', justifyContent: 'center' }}
              >
                <Icon name="check" size={26} color="#000" strokeWidth={3} />
              </Animated.View>
              <Text style={{ ...TYPE.kicker, color: colors.mutedHi }}>Lesson done</Text>
              <CardTitle>{lesson.title}</CardTitle>
            </View>
            {lesson.action ? (
              <View style={{ backgroundColor: colors.emDim, borderWidth: 1, borderColor: colors.emLine, borderRadius: RADIUS.lg, padding: SPACE.lg, gap: SPACE.sm }}>
                <Text style={{ ...TYPE.kicker, color: colors.em }}>Now do it</Text>
                <Text style={{ ...TYPE.body, color: colors.text }}>
                  {`Try it while it's fresh. It counts toward your ${path?.title ?? ''} path once you do.`}
                </Text>
              </View>
            ) : (
              <Text style={{ ...TYPE.body, color: colors.text, textAlign: 'center' }}>
                Checked off on your {path?.title ?? ''} path.
              </Text>
            )}
            {/* Opened straight on the end ("Finish it"): the cards are still one tap away. */}
            <Pressable onPress={() => setI(0)} accessibilityRole="button" hitSlop={{ top: 12, bottom: 12, left: 16, right: 16 }} style={{ alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: SPACE.md }}>
              <Text style={{ ...TYPE.body, color: colors.mutedHi }}>Read it again</Text>
            </Pressable>
          </Animated.View>
        ) : (
          <Animated.View key={i} entering={FadeIn.duration(MOTION.duration.nav)} style={{ gap: 18 }}>
            <CurrentLesson.Provider value={lesson.id}>
              <Card card={cards[i]} />
            </CurrentLesson.Provider>
          </Animated.View>
        )}

        <View style={{ flex: 1 }} />
        {!atEnd ? <SourceLine source={lesson.source} /> : null}
      </ScrollView>

      {/* Bottom controls */}
      <View style={{ paddingHorizontal: SPACE.lg, paddingBottom: SPACE.md, paddingTop: SPACE.sm, gap: SPACE.sm }}>
        {atEnd ? (
          lesson.action ? (
            <>
              <Pressable
                onPress={() => {
                  haptic('success');
                  setDid(lesson.id, true);
                  router.replace(lesson.action!.route as Href);
                }}
                style={{ backgroundColor: colors.em, borderRadius: RADIUS.md, minHeight: 50, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ fontFamily: fonts.bold, fontSize: SIZE.md, color: '#000' }}>{lesson.action.label}</Text>
              </Pressable>
              <Pressable
                onPress={close}
                style={{ borderRadius: RADIUS.md, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}
              >
                <Text style={{ fontFamily: fonts.bold, fontSize: SIZE.sm, color: colors.text }}>Not now</Text>
              </Pressable>
            </>
          ) : (
            <Pressable
              onPress={close}
              style={{ backgroundColor: colors.em, borderRadius: RADIUS.md, minHeight: 50, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={{ fontFamily: fonts.bold, fontSize: SIZE.md, color: '#000' }}>Done</Text>
            </Pressable>
          )
        ) : (
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            <Pressable
              disabled={i === 0}
              onPress={() => setI((n) => Math.max(0, n - 1))}
              style={{
                flex: 1,
                opacity: i === 0 ? 0.45 : 1,
                borderRadius: RADIUS.md,
                minHeight: 50,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.card,
              }}
            >
              <Text style={{ fontFamily: fonts.bold, fontSize: SIZE.sm, color: colors.text }}>Back</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                haptic('light');
                setI((n) => n + 1);
              }}
              style={{ flex: 2, backgroundColor: colors.em, borderRadius: RADIUS.md, minHeight: 50, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={{ fontFamily: fonts.bold, fontSize: SIZE.md, color: '#000' }}>
                {i === cards.length - 1 ? 'Finish lesson' : 'Next'}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </SafeAreaView>
    </View>
  );
}
