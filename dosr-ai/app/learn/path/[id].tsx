// A path — its lessons as a numbered trail, because the order is real: each
// leans on the one before. Nothing is locked (safe to explore); the next
// lesson is simply the lit one. Lessons that found you earlier count here, so
// nothing is read twice.
import React, { useRef } from 'react';
import { MOTION } from '../../../lib/motion';
import { ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { AnimatedRing } from '../../../components/AnimatedRing';
import { Icon } from '../../../components/Icon';
import { Pressable } from '../../../components/Pressable';
import { LessonDot } from '../../../components/learn/LessonDot';
import { useTheme } from '../../../lib/ThemeContext';
import { useOnAccent } from '../../../components/nutrition/kit';
import { haptic } from '../../../lib/haptics';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../../lib/theme';
import { Backdrop } from '../../../components/Backdrop';
import { lessonsInPath, PATHS, useLessons } from '../../../lib/learn/content';
import { pathScore, useLearnProgress } from '../../../lib/learn/progress';

export default function PathScreen() {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C5 #3)
  const router = useRouter();
  // One push per 800 ms: a double tap opened the lesson twice (LearnHome does the same).
  const lastPush = useRef(0);
  const { id } = useLocalSearchParams<{ id: string }>();
  const path = PATHS.find((p) => p.id === id);
  const lessons = lessonsInPath(useLessons(), id ?? '');
  const { stateOf } = useLearnProgress();
  const score = pathScore(lessons, stateOf);
  const nextIdx = lessons.findIndex((l) => stateOf(l) !== 'done');
  const close = () => (router.canGoBack() ? router.back() : router.replace('/social'));

  // An unknown id (a stale or deep link) or a held path: say so instead of an empty
  // "Path" page with a 0/0 ring (C5 #25). Same shape as the player's "Lesson not found".
  if (!path || path.held) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1, padding: SPACE.lg, gap: SPACE.md }}>
        <Text style={{ ...TYPE.sheetTitle, color: colors.white }}>{path ? path.title : 'Path not found'}</Text>
        {path?.held ? <Text style={{ ...TYPE.body, color: colors.mutedHi }}>{path.held}</Text> : null}
        <Pressable onPress={close} accessibilityRole="button" style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ ...TYPE.body, color: colors.em }}>Back to Learn</Text>
        </Pressable>
      </SafeAreaView>
      </View>
    );
  }

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the fixed
    // Obsidian backdrop sits over it, outside the ScrollView, so it never scrolls with the trail.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: SPACE.lg, paddingBottom: SPACE.xl * 2, gap: SPACE.lg }}>
        <Pressable
          onPress={close}
          hitSlop={8}
          style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, alignSelf: 'flex-start', minHeight: 36 }}
        >
          <Icon name="chevL" size={15} color={colors.em} strokeWidth={2.4} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.bold, fontSize: SIZE.sm, color: colors.text }}>Learn</Text>
        </Pressable>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
          <AnimatedRing pct={lessons.length ? (score / lessons.length) * 100 : 0} size={66} stroke={6} color={colors.em}>
            <Text style={{ fontFamily: fonts.mono, fontSize: SIZE.sm, color: colors.white }}>
              {Math.floor(score)}/{lessons.length}
            </Text>
          </AnimatedRing>
          <View style={{ flex: 1, gap: SPACE.xs }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.em }}>Path</Text>
            <Text style={{ fontFamily: fonts.bold, fontSize: SIZE.xl, letterSpacing: -0.5, color: colors.white }}>{path?.title ?? 'Path'}</Text>
            <Text style={{ ...TYPE.caption, fontSize: SIZE.sm, lineHeight: 18, color: colors.mutedHi }}>{path?.blurb}</Text>
          </View>
        </View>

        <View>
          {lessons.map((l, k) => {
            const st = stateOf(l);
            const isNext = k === nextIdx;
            const last = k === lessons.length - 1;
            return (
              <Animated.View key={l.id} entering={FadeInDown.duration(MOTION.duration.base).delay(Math.min(k, 6) * 45)}>
                <Pressable
                  feel="dim"
                  onPress={() => {
                    if (Date.now() - lastPush.current < 800) return;
                    lastPush.current = Date.now();
                    haptic('light');
                    router.push({ pathname: '/learn/[id]', params: st === 'half' ? { id: l.id, at: 'end' } : { id: l.id } });
                  }}
                  style={{ flexDirection: 'row', gap: SPACE.md, paddingBottom: last ? 0 : SPACE.lg }}
                >
                  {!last ? (
                    <View
                      style={{
                        position: 'absolute',
                        left: 14,
                        top: 30,
                        bottom: 0,
                        width: 2,
                        backgroundColor: st === 'done' ? colors.emLine : colors.border,
                      }}
                    />
                  ) : null}
                  <LessonDot state={st} n={k + 1} next={isNext && st === 'new'} />
                  <View style={{ flex: 1, paddingTop: SPACE.xs, gap: SPACE.xs }}>
                    <Text style={{ ...TYPE.rowTitle, color: st === 'new' && !isNext ? colors.text : colors.white }}>{l.title}</Text>
                    <Text style={{ ...TYPE.caption, color: colors.mutedHi }}>
                      {st === 'half' ? 'Read · do it to finish' : `${l.minutes} min`}
                    </Text>
                    {isNext ? (
                      <View
                        style={{
                          marginTop: SPACE.sm,
                          alignSelf: 'flex-start',
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: SPACE.sm,
                          backgroundColor: colors.em,
                          borderRadius: RADIUS.md,
                          paddingHorizontal: SPACE.md,
                          minHeight: 36,
                        }}
                      >
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.bold, fontSize: SIZE.sm, color: onAccent }}>
                          {st === 'half' ? 'Finish it' : 'Start'}
                        </Text>
                        <Icon name="chevR" size={12} color={onAccent} strokeWidth={2.6} />
                      </View>
                    ) : null}
                  </View>
                </Pressable>
              </Animated.View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
    </View>
  );
}
