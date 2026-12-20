// Lesson player — draws any lesson from its data (lib/learn/types.ts). Cards
// one at a time with a pager, then an end screen. The end screen marks the
// lesson read, and when the lesson has an action it's a real button (decision
// 03): pressing it counts as "did it" and takes the user to the screen.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MOTION } from '../../lib/motion';
import { sprung } from '../../lib/motionAnims';
import { BackHandler, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { goTab, isTabPath } from '../../lib/navigation';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { EvidenceBadge, SourceLine } from '../../components/learn/Evidence';
import { CardTitle, LessonScrollLock, ScaleCard, SliderCard, TextCard } from '../../components/learn/LessonCards';
import { CurrentLesson } from '../../components/learn/LearnText';
import { useTheme } from '../../lib/ThemeContext';
import { useOnAccent } from '../../components/nutrition/kit';
import { haptic } from '../../lib/haptics';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { OFF_SHELF, isOffShelf, useLessonsCache } from '../../lib/learn/content';
import { familyById, familyOf } from '../../lib/learn/families';
import { LearnProgressContext, useLearnProgress } from '../../lib/learn/progress';
import { lessonOpened } from '../../lib/lessonOpen';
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
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C5 #3)
  const router = useRouter();
  const { id, at } = useLocalSearchParams<{ id: string; at?: string }>();
  const { lessons, hydrated } = useLessonsCache();
  const learn = useLearnProgress();
  const { markRead, setDid } = learn;
  const found = isOffShelf(id) ? OFF_SHELF[id] : lessons.find((l) => l.id === id);
  const cards = (found?.cards ?? []).filter((c) => DRAWN.has(c.type));
  // A lesson with no card this build can draw (e.g. a future all-figure remote lesson) is
  // "not found" here, rather than opening on the end screen and counting as read (C5 #24).
  const lesson = cards.length ? found : undefined;
  // Start on the end screen when asked and the cards are already here (no flash of card 1).
  const [i, setI] = useState(() => (at === 'end' && cards.length ? cards.length : 0));
  const atEnd = i >= cards.length;
  // "Finish it" on a read lesson opens straight on the end screen, where its action is (Learn audit 11-21).
  const jumped = useRef(false);
  // While a lesson is open, the automatic Pro sheets wait for it to close (D2: a moment card's lesson).
  useEffect(() => lessonOpened(), []);
  useEffect(() => {
    if (at === 'end' && cards.length && !jumped.current) {
      jumped.current = true;
      setI(cards.length);
    }
  }, [at, cards.length]);

  useEffect(() => {
    if (atEnd && lesson) markRead(lesson);
  }, [atEnd, lesson, markRead]);

  // Each card opens at the top: the one ScrollView keeps its offset between cards otherwise (C5 #5).
  const scrollRef = useRef<ScrollView>(null);
  // Off while a finger is on a slider, so a drag never scrolls the page (C5 #17).
  const [scrollLocked, setScrollLocked] = useState(false);
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    setScrollLocked(false);
  }, [i]);

  // Android back steps back one card; on the first card it leaves the lesson (C5 #6).
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (i === 0) return false;
        setI(i - 1);
        return true;
      });
      return () => sub.remove();
    }, [i]),
  );

  const close = () => (router.canGoBack() ? router.back() : router.replace('/social'));

  if (!lesson) {
    // Cold start from a link: the cached remote lessons may not have loaded yet (C5 #22).
    if (!hydrated) {
      return (
        <View style={{ flex: 1, backgroundColor: colors.bg }}>
          <Backdrop />
        </View>
      );
    }
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1, padding: SPACE.lg, gap: SPACE.md }}>
        <Text style={{ ...TYPE.sheetTitle, color: colors.ink }}>Lesson not found</Text>
        <Pressable onPress={close}>
          <Text style={{ ...TYPE.body, color: colors.em }}>Back to Learn</Text>
        </Pressable>
      </SafeAreaView>
      </View>
    );
  }

  // Its home's name (Eat, Lift, ...): the kicker and the "counts toward" line.
  // The run-through and the page guides (C191) count toward no path: their kicker is the app's name.
  const intro = isOffShelf(lesson.id);
  const path = intro ? { title: 'DOSR-AI' } : familyById(familyOf(lesson));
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
        <View style={{ flex: 1, flexDirection: 'row', gap: SPACE.xs }}>
          {Array.from({ length: total }).map((_, k) => ( // index key: static list (pager dots)
            <View key={k} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: k <= i ? colors.em : colors.sub }} />
          ))}
        </View>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: colors.mutedHi }}>
          {Math.min(i + 1, total)}/{total}
        </Text>
      </View>

      <ScrollView ref={scrollRef} scrollEnabled={!scrollLocked} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: SPACE.lg, paddingTop: SPACE.sm, paddingBottom: SPACE.lg, gap: SPACE.lg }}>
        <View style={{ gap: SPACE.sm }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.em }}>
            {path?.title ?? 'Learn'} · {lesson.title}
          </Text>
          {i === 0 ? (
            <Animated.View entering={FadeIn.duration(MOTION.duration.fast)} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
              {intro ? null : <EvidenceBadge evidence={lesson.evidence} />}
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.caption, color: colors.mutedHi }}>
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
                <Icon name="check" size={26} color={onAccent} strokeWidth={3} />
              </Animated.View>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.mutedHi }}>Lesson done</Text>
              <CardTitle>{lesson.title}</CardTitle>
            </View>
            {lesson.action ? (
              <View style={{ backgroundColor: colors.emDim, borderWidth: 1, borderColor: colors.emLine, borderRadius: RADIUS.lg, padding: SPACE.lg, gap: SPACE.sm }}>
                <Text style={{ ...TYPE.kicker, color: colors.em }}>Now do it</Text>
                <Text style={{ ...TYPE.body, color: colors.text }}>
                  {`Try it while it's fresh. It counts toward your ${path?.title ?? ''} path once you do.`}
                </Text>
              </View>
            ) : intro ? null /* "Read it again" is right below (L2 N3) */ : (
              <Text style={{ ...TYPE.body, color: colors.text, textAlign: 'center' }}>
                {`Checked off on your ${path?.title ?? ''} path.`}
              </Text>
            )}
            {/* Opened straight on the end ("Finish it"): the cards are still one tap away. */}
            <Pressable onPress={() => setI(0)} accessibilityRole="button" hitSlop={{ top: 12, bottom: 12, left: 16, right: 16 }} style={{ alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: SPACE.md }}>
              <Text style={{ ...TYPE.body, color: colors.mutedHi }}>Read it again</Text>
            </Pressable>
          </Animated.View>
        ) : (
          <Animated.View key={i} entering={FadeIn.duration(MOTION.duration.nav)} style={{ gap: SPACE.lg }}>
            <LearnProgressContext.Provider value={learn}>
              <CurrentLesson.Provider value={lesson.id}>
                <LessonScrollLock.Provider value={setScrollLocked}>
                  <Card card={cards[i]} />
                </LessonScrollLock.Provider>
              </CurrentLesson.Provider>
            </LearnProgressContext.Provider>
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
                  // A tab (Library) goes back to the tabs already mounted, never a second copy (sweep #3).
                  const to = lesson.action!.route;
                  if (isTabPath(to)) goTab(to);
                  else router.replace(to as Href);
                }}
                style={{ backgroundColor: colors.em, borderRadius: RADIUS.md, minHeight: 50, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.bold, fontSize: SIZE.md, color: onAccent }}>{lesson.action.label}</Text>
              </Pressable>
              <Pressable
                onPress={close}
                style={{ borderRadius: RADIUS.md, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}
              >
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.bold, fontSize: SIZE.sm, color: colors.text }}>Not now</Text>
              </Pressable>
            </>
          ) : (
            <Pressable
              onPress={close}
              style={{ backgroundColor: colors.em, borderRadius: RADIUS.md, minHeight: 50, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.bold, fontSize: SIZE.md, color: onAccent }}>Done</Text>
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
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.bold, fontSize: SIZE.sm, color: colors.text }}>Back</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                haptic('light');
                setI((n) => n + 1);
              }}
              style={{ flex: 2, backgroundColor: colors.em, borderRadius: RADIUS.md, minHeight: 50, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.bold, fontSize: SIZE.md, color: onAccent }}>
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
