// A path — its lessons as a numbered trail, because the order is real: each
// leans on the one before. Nothing is locked (safe to explore); the next
// lesson is simply the lit one. Lessons that found you earlier count here, so
// nothing is read twice.
import React from 'react';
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
import { haptic } from '../../../lib/haptics';
import { fonts, TYPE } from '../../../lib/theme';
import { lessonsInPath, PATHS, useLessons } from '../../../lib/learn/content';
import { pathScore, useLearnProgress } from '../../../lib/learn/progress';

export default function PathScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const path = PATHS.find((p) => p.id === id);
  const lessons = lessonsInPath(useLessons(), id ?? '');
  const { stateOf } = useLearnProgress();
  const score = pathScore(lessons, stateOf);
  const nextIdx = lessons.findIndex((l) => stateOf(l) !== 'done');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60, gap: 18 }}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/social'))}
          hitSlop={8}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', minHeight: 36 }}
        >
          <Icon name="chevL" size={15} color={colors.em} strokeWidth={2.4} />
          <Text style={{ fontFamily: fonts.bold, fontSize: 13.5, color: colors.text }}>Learn</Text>
        </Pressable>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <AnimatedRing pct={lessons.length ? (score / lessons.length) * 100 : 0} size={66} stroke={6} color={colors.em}>
            <Text style={{ fontFamily: fonts.mono, fontSize: 13, color: colors.white }}>
              {Math.floor(score)}/{lessons.length}
            </Text>
          </AnimatedRing>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ ...TYPE.kicker, color: colors.em }}>Path</Text>
            <Text style={{ fontFamily: fonts.bold, fontSize: 22, letterSpacing: -0.5, color: colors.white }}>{path?.title ?? 'Path'}</Text>
            <Text style={{ ...TYPE.caption, fontSize: 12, color: colors.mutedHi }}>{path?.blurb}</Text>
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
                    haptic('light');
                    router.push({ pathname: '/learn/[id]', params: st === 'half' ? { id: l.id, at: 'end' } : { id: l.id } });
                  }}
                  style={{ flexDirection: 'row', gap: 12, paddingBottom: last ? 0 : 18 }}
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
                  <View style={{ flex: 1, paddingTop: 4, gap: 2 }}>
                    <Text style={{ ...TYPE.rowTitle, color: st === 'new' && !isNext ? colors.text : colors.white }}>{l.title}</Text>
                    <Text style={{ ...TYPE.caption, color: colors.mutedHi }}>
                      {st === 'half' ? 'Read · do it to finish' : `${l.minutes} min`}
                    </Text>
                    {isNext ? (
                      <View
                        style={{
                          marginTop: 8,
                          alignSelf: 'flex-start',
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                          backgroundColor: colors.em,
                          borderRadius: 10,
                          paddingHorizontal: 12,
                          minHeight: 36,
                        }}
                      >
                        <Text style={{ fontFamily: fonts.bold, fontSize: 12.5, color: '#000' }}>
                          {st === 'half' ? 'Finish it' : 'Start'}
                        </Text>
                        <Icon name="chevR" size={12} color="#000" strokeWidth={2.6} />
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
  );
}
