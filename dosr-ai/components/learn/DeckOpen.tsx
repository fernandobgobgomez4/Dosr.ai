// Inside a Learn deck (build 55): the deck you tapped, opened. Its cover stays at the top with where you are and
// the next lesson, then every lesson in it, so you can read what's there before you pick.
import React, { useRef } from 'react';
import { Image, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';
import { haptic } from '../../lib/haptics';
import { fonts, mixColor, partColors, partFill, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { DECK_ART } from '../../lib/learn/covers';
import { PATHS } from '../../lib/learn/content';
import type { LessonState } from '../../lib/learn/progress';
import type { LearnFamily, Lesson } from '../../lib/learn/types';
import { onPartColor, Pip } from '../home/TodayHand';
import { Icon } from '../Icon';
import { Btn } from '../nutrition/kit';
import { Pressable } from '../Pressable';

export function DeckOpen({ f, guided, shelf, stateOf }: { f: LearnFamily; guided: Lesson[]; shelf: Lesson[]; stateOf: (l: Lesson) => LessonState }) {
  const { colors, accentKey } = useTheme();
  const router = useRouter();
  const lastPush = useRef(0);
  const tint = partColors(accentKey)[f.id];
  const fill = partFill(tint);
  const all = [...guided, ...shelf];
  const read = all.filter((l) => stateOf(l) === 'done').length;
  const next = all.find((l) => stateOf(l) !== 'done');
  const open = (l: Lesson) => {
    if (Date.now() - lastPush.current < 800) return;
    lastPush.current = Date.now();
    haptic('light');
    router.push({ pathname: '/learn/[id]', params: stateOf(l) === 'half' ? { id: l.id, at: 'end' } : { id: l.id } });
  };
  const groups = [
    { title: 'Start here', ls: guided },
    ...PATHS.map((p) => ({ title: p.title, ls: shelf.filter((l) => l.path === p.id) })),
  ].filter((g) => g.ls.length);

  return (
    <View style={{ gap: SPACE.xl }}>
      <View style={{ borderRadius: RADIUS.lg, borderWidth: 1, borderColor: `${tint}73`, backgroundColor: mixColor(colors.card, tint, 0.18), overflow: 'hidden', padding: SPACE.lg }}>
        <Image source={DECK_ART[f.id]} style={{ position: 'absolute', right: SPACE.sm, top: -SPACE.sm, width: 112, height: 168 }} resizeMode="contain" accessibilityIgnoresInvertColors />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.black, fontSize: SIZE.xl, color: tint }}>{f.rank}</Text>
          <Pip k={f.id} size={16} filled color={tint} />
        </View>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} accessibilityRole="header" style={{ fontFamily: fonts.extrabold, fontSize: SIZE.xxl, letterSpacing: -0.8, color: colors.ink, marginTop: SPACE.xl, maxWidth: '62%' }}>{f.title}</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.medium, fontSize: SIZE.md, color: colors.mutedHi, marginTop: SPACE.xs, marginBottom: SPACE.xl }}>{`${read} of ${all.length} read`}</Text>
        {next ? <Btn label={`${read ? 'Next' : 'Start'}: ${next.title}`} onPress={() => open(next)} kind="color" color={fill} textColor={onPartColor(fill)} size="xl" lines={1} /> : null}
      </View>

      {groups.map((g) => (
        <View key={g.title} style={{ gap: SPACE.sm }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} accessibilityRole="header" style={{ fontFamily: fonts.bold, fontSize: SIZE.lg, letterSpacing: -0.3, color: colors.ink }}>{g.title}</Text>
          <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, overflow: 'hidden' }}>
            {g.ls.map((l, i) => {
              const done = stateOf(l) === 'done';
              const lit = l === next;
              return (
                <Pressable key={l.id} feel="dim" onPress={() => open(l)} accessibilityRole="button" accessibilityLabel={done ? `${l.title}, read` : `${l.title}, ${l.minutes} min`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 60, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md, borderTopWidth: i ? 1 : 0, borderColor: colors.border, backgroundColor: lit ? mixColor(colors.card, tint, 0.12) : undefined }}>
                  <View style={{ width: 30, height: 42, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: done || lit ? tint : colors.borderHi, backgroundColor: done ? fill : mixColor(colors.card, tint, 0.1), alignItems: 'center', justifyContent: 'center' }}>
                    {done ? <Icon name="check" size={14} color={onPartColor(fill)} strokeWidth={3} /> : <Pip k={f.id} size={13} filled color={tint} />}
                  </View>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={2} style={{ flex: 1, fontFamily: fonts.semibold, fontSize: SIZE.md, lineHeight: 20, color: done ? colors.mutedHi : colors.ink }}>{l.title}</Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.medium, fontSize: SIZE.sm, color: colors.mutedHi }}>{done ? 'Read' : `${l.minutes} min`}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}
