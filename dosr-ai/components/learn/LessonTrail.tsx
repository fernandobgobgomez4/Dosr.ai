// A numbered lesson trail: one dot per lesson joined by a line, the next one lit with its Start
// button. Lifted out of the path screen (app/learn/path/[id].tsx) so a compound's Library page
// draws the Dose home's trail with the very same pieces (tunneling lab P1QA1Rh4tMyHhc3vUCNgwd, B).
//
// `held`: lessons whose path is still being re-checked. They stay on the trail and open, with a
// small "Being updated" line, and are never the lit one.
import React, { useRef } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { MOTION } from '../../lib/motion';
import { Icon } from '../Icon';
import { Pressable } from '../Pressable';
import { LessonDot } from './LessonDot';
import { useTheme } from '../../lib/ThemeContext';
import { useOnAccent } from '../nutrition/kit';
import { haptic } from '../../lib/haptics';
import { fonts, onPartInk, partFill, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { useLearnProgress } from '../../lib/learn/progress';
import type { Lesson } from '../../lib/learn/types';

/** `tint`: the Hand area's colour when the trail is one area's path (colour = area, 12-15); accent otherwise. */
export function LessonTrail({ lessons, held, tint }: { lessons: Lesson[]; held?: (l: Lesson) => boolean; tint?: string }) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C5 #3)
  const fill = tint ? partFill(tint) : colors.em;
  const ink = tint ? onPartInk(fill) : onAccent;
  const router = useRouter();
  // One push per 800 ms: a double tap opened the lesson twice (LearnHome does the same).
  const lastPush = useRef(0);
  const { stateOf } = useLearnProgress();
  const nextIdx = lessons.findIndex((l) => stateOf(l) !== 'done' && !held?.(l));

  return (
    <View>
      {lessons.map((l, k) => {
        const st = stateOf(l);
        const isNext = k === nextIdx;
        const last = k === lessons.length - 1;
        const isHeld = !!held?.(l);
        return (
          <Animated.View key={l.id} entering={FadeInDown.duration(MOTION.duration.base).delay(Math.min(k, 6) * 45)}>
            <Pressable
              feel="dim"
              // A held lesson shows, flagged, but doesn't open: held means not yet checked line by line.
              disabled={isHeld}
              onPress={() => {
                if (isHeld || Date.now() - lastPush.current < 800) return;
                lastPush.current = Date.now();
                haptic('light');
                router.push({ pathname: '/learn/[id]', params: st === 'half' ? { id: l.id, at: 'end' } : { id: l.id } });
              }}
              accessibilityRole="button"
              accessibilityLabel={`${l.title}${isHeld ? ', being updated' : ''}`}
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
                    backgroundColor: st === 'done' ? (tint ? `${tint}47` : colors.emLine) : colors.border,
                  }}
                />
              ) : null}
              <LessonDot state={st} n={k + 1} next={isNext && st === 'new'} tint={tint} />
              <View style={{ flex: 1, minWidth: 0, paddingTop: SPACE.xs, gap: SPACE.xs }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowTitle, color: st === 'new' && !isNext ? colors.text : colors.ink }}>{l.title}</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.caption, color: colors.mutedHi }}>
                  {st === 'half' ? 'Read · do it to finish' : `${l.minutes} min`}
                  {isHeld ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.amber }}>{' · Being updated'}</Text> : null}
                </Text>
                {isNext ? (
                  <View
                    style={{
                      marginTop: SPACE.sm,
                      alignSelf: 'flex-start',
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: SPACE.sm,
                      backgroundColor: fill,
                      borderRadius: RADIUS.md,
                      paddingHorizontal: SPACE.md,
                      minHeight: 36,
                    }}
                  >
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.bold, fontSize: SIZE.sm, color: ink }}>
                      {st === 'half' ? 'Finish it' : 'Start'}
                    </Text>
                    <Icon name="chevR" size={12} color={ink} strokeWidth={2.6} />
                  </View>
                ) : null}
              </View>
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}
