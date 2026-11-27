// The water vessel drawings shared by the Water screens, Water settings, the
// Home water lite sheet and the nutrition onboarding.
import React from 'react';
import Svg, { Path, Rect } from 'react-native-svg';
import { waterColor } from '../../lib/theme';
import { type WaterButtonKind } from '../../lib/water';

/** The little bottle / glass / cup drawings from the canvas, in water blue. */
export function Vessel({ kind, size = 22 }: { kind: WaterButtonKind; size?: number }) {
  const h = size;
  const w = Math.round(size * 0.8);
  if (kind === 'bottle')
    return (
      <Svg width={w} height={h} viewBox="0 0 18 26">
        <Rect x={5} y={0} width={8} height={5} rx={1.5} fill="#ffffff" />
        <Path d="M3 6 L15 6 L16 24 A2 2 0 0 1 14 26 L4 26 A2 2 0 0 1 2 24 Z" fill={waterColor()} />
      </Svg>
    );
  if (kind === 'glass')
    return (
      <Svg width={w} height={h} viewBox="0 0 18 26">
        <Path d="M2 4 L16 4 L14 24 A2 2 0 0 1 12 26 L6 26 A2 2 0 0 1 4 24 Z" fill={waterColor()} />
      </Svg>
    );
  if (kind === 'cup')
    return (
      <Svg width={Math.round(size * 0.95)} height={h} viewBox="0 0 22 26">
        <Path d="M2 8 L16 8 L15 24 A2 2 0 0 1 13 26 L5 26 A2 2 0 0 1 3 24 Z" fill={waterColor()} />
        <Path d="M16 12 C21 12 21 20 16 20" fill="none" stroke="#ffffff" strokeWidth={2.5} />
      </Svg>
    );
  return (
    <Svg width={w} height={h} viewBox="0 0 24 30">
      <Path d="M12 3 C12 3 4 13 4 19 A8 8 0 0 0 20 19 C20 13 12 3 12 3 Z" fill={waterColor()} />
    </Svg>
  );
}
