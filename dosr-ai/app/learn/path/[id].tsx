// A path — its lessons as a numbered trail, because the order is real: each
// leans on the one before. Nothing is locked (safe to explore); the next
// lesson is simply the lit one. Lessons that found you earlier count here, so
// nothing is read twice.
//
// A home (dose, lift, food, water: lib/learn/families.ts) opens here too: its guided path
// as the trail (its ring and kicker in the Hand card's colour, the trail itself accent like the
// lab), then a shelf with the rest of its lessons.
// The old path ids still open, so a saved link keeps working.
import React, { useRef } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AnimatedRing } from '../../../components/AnimatedRing';
import { Icon } from '../../../components/Icon';
import { Pressable } from '../../../components/Pressable';
import { DeckOpen } from '../../../components/learn/DeckOpen';
import { LessonTrail } from '../../../components/learn/LessonTrail';
import { useTheme } from '../../../lib/ThemeContext';
import { haptic } from '../../../lib/haptics';
import { CARD_DEPTH } from '../../../lib/depth';
import { fonts, partColors, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../../lib/theme';
import { Backdrop } from '../../../components/Backdrop';
import { lessonsInPath, PATHS, useLessons } from '../../../lib/learn/content';
import { familyById, familyLessons } from '../../../lib/learn/families';
import type { Lesson } from '../../../lib/learn/types';
import { pathScore, useLearnProgress } from '../../../lib/learn/progress';

export default function PathScreen() {
  const { colors, accentKey } = useTheme();
  const router = useRouter();
  // One push per 800 ms: a double tap opened the lesson twice (LearnHome does the same).
  const lastPush = useRef(0);
  const { id } = useLocalSearchParams<{ id: string }>();
  const fam = familyById(id);
  const path = fam ? undefined : PATHS.find((p) => p.id === id);
  const all = useLessons();
  const split = fam ? familyLessons(all, fam) : null;
  const lessons = split ? split.guided : lessonsInPath(all, id ?? '');
  const shelf: Lesson[] = split ? split.shelf : [];
  const ringLessons = split ? split.all : lessons;
  const tint = fam ? partColors(accentKey)[fam.id] : colors.em;
  const { stateOf } = useLearnProgress();
  const score = pathScore(ringLessons, stateOf);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/social'));

  // An unknown id (a stale or deep link) or a held path: say so instead of an empty
  // "Path" page with a 0/0 ring (C5 #25). Same shape as the player's "Lesson not found".
  if (!fam && (!path || path.held)) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1, padding: SPACE.lg, gap: SPACE.md }}>
        <Text style={{ ...TYPE.sheetTitle, color: colors.ink }}>{path ? path.title : 'Path not found'}</Text>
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

        {fam && split ? <DeckOpen f={fam} guided={split.guided} shelf={split.shelf} stateOf={stateOf} /> : (<>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
          <AnimatedRing pct={ringLessons.length ? (score / ringLessons.length) * 100 : 0} size={66} stroke={6} color={tint}>
            <Text style={{ fontFamily: fonts.mono, fontSize: SIZE.sm, color: colors.ink }}>
              {Math.floor(score)}/{ringLessons.length}
            </Text>
          </AnimatedRing>
          <View style={{ flex: 1, gap: SPACE.xs }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: tint }}>{fam ? `${fam.rank} · Home` : 'Path'}</Text>
            <Text style={{ fontFamily: fonts.bold, fontSize: SIZE.xl, letterSpacing: -0.5, color: colors.ink }}>{fam?.title ?? path?.title ?? 'Path'}</Text>
            <Text style={{ ...TYPE.caption, fontSize: SIZE.sm, lineHeight: 18, color: colors.mutedHi }}>{fam?.blurb ?? path?.blurb}</Text>
          </View>
        </View>

        <LessonTrail lessons={lessons} tint={fam ? tint : undefined} />

        {shelf.length && fam ? (
          <View style={{ gap: SPACE.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
              <View style={{ width: 10, height: 3, borderRadius: 2, backgroundColor: tint }} />
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.mutedHi }}>{`More in ${fam.title}`}</Text>
            </View>
            <View style={{ backgroundColor: colors.card, ...CARD_DEPTH, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg }}>
              {shelf.map((l, k) => {
                const st = stateOf(l);
                return (
                  <Pressable
                    key={l.id}
                    feel="dim"
                    onPress={() => {
                      if (Date.now() - lastPush.current < 800) return;
                      lastPush.current = Date.now();
                      haptic('light');
                      router.push({ pathname: '/learn/[id]', params: st === 'half' ? { id: l.id, at: 'end' } : { id: l.id } });
                    }}
                    accessibilityLabel={st === 'done' ? `${l.title}, done` : `${l.title}, ${l.minutes} min`}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: SPACE.md,
                      minHeight: 44,
                      paddingVertical: SPACE.md,
                      paddingHorizontal: SPACE.lg,
                      borderTopWidth: k === 0 ? 0 : 1,
                      borderColor: colors.border,
                    }}
                  >
                    <Text style={{ ...TYPE.body, flex: 1, color: colors.text }}>{l.title}</Text>
                    {st === 'done' ? (
                      <Icon name="check" size={14} color={tint} strokeWidth={2.6} />
                    ) : (
                      <Icon name="chevR" size={14} color={colors.muted} strokeWidth={2.2} />
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
        </>)}
      </ScrollView>
    </SafeAreaView>
    </View>
  );
}
