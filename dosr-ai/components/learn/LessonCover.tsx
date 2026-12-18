// A lesson's cover at any width, always 2:3 (the art is 1024×1536, vault Learn-Cover-Prompts-12-18).
// Until his art for a lesson lands in lib/learn/covers.ts, the placeholder is drawn in the lesson's
// home colour: a flat field, a printed border inset like a book's, the home's pip in a thin ring,
// and (large enough) the card's rank and the lesson's number. The top-left fifth stays plain on
// both, so the shelf's minutes badge has a quiet corner.
// Used by the shelf (LearnShelf), Today's minute (LearnHome) and Moment cards (MomentCard).
import React from 'react';
import { Image, Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { Pip } from '../home/TodayHand';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, partColors, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { coverFor } from '../../lib/learn/covers';
import type { Family, LearnFamily } from '../../lib/learn/types';

/** The art's shape: width × 1.5. */
export const coverHeight = (w: number) => Math.round(w * 1.5);

/** The placeholder art, drawn in the home's colour. `no` shows from 96 pt wide up; under 72 it drops the ring. */
export function HomeArt({ tint, f, no, width }: { tint: string; f: LearnFamily; no?: number; width: number }) {
  const { colors } = useTheme();
  const h = coverHeight(width);
  const big = width >= 96;
  const ring = Math.round(width * 0.52);
  const inset = width >= 72 ? 5.5 : 3.5;
  return (
    <View style={{ width, height: h, backgroundColor: colors.card, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: tint, opacity: 0.16 }} />
      <View
        style={{
          position: 'absolute',
          left: (width - ring) / 2,
          top: h * 0.42 - ring / 2,
          width: ring,
          height: ring,
          borderRadius: RADIUS.pill,
          borderWidth: width >= 72 ? 1 : 0,
          borderColor: tint,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Pip k={f.id as Family} size={width >= 72 ? Math.round(ring * 0.45) : Math.round(width * 0.4)} filled color={tint} />
      </View>
      <Svg width={width} height={h} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
        <Rect x={inset} y={inset} width={width - inset * 2} height={h - inset * 2} fill="none" stroke={tint} strokeOpacity={0.45} strokeWidth={1} />
      </Svg>
      {big ? (
        <>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ position: 'absolute', right: SPACE.md, top: SPACE.sm, fontFamily: fonts.extrabold, fontSize: SIZE.lg, lineHeight: 22, color: tint }}>{f.rank}</Text>
          {no != null ? (
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ position: 'absolute', left: SPACE.md, bottom: SPACE.md, fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 0.6, color: colors.ink }}>
              No. {String(no).padStart(2, '0')}
            </Text>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

/** A lesson's cover: his art when it's in, else the placeholder. */
export function LessonCover({ id, f, no, width }: { id: string; f: LearnFamily; no?: number; width: number }) {
  const { accentKey } = useTheme();
  const art = coverFor(id);
  if (art) return <Image source={art} style={{ width, height: coverHeight(width) }} resizeMode="cover" accessibilityIgnoresInvertColors />;
  return <HomeArt tint={partColors(accentKey)[f.id]} f={f} no={no} width={width} />;
}
