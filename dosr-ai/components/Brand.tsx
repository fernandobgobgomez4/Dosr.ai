// Brand marks — the DOSR-AI logo and wordmark. Ported from App.jsx.txt:2348+.
import React from 'react';
import { Text } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { fonts } from '../lib/theme';

const BLADE = 'M 0 -36 L 22 -14 L 12 -2 Z';
/** The mark's light-grey blades; also the all-grey mark of the native splash picture (assets/images/splash-icon.png). */
export const MARK_NEUTRAL = '#E8F0EA';

export function DosrLogo({
  size = 96,
  accent = '#5BE49B',
  neutral = MARK_NEUTRAL,
  pupil = '#0B0F0C',
}: {
  size?: number;
  accent?: string;
  neutral?: string;
  pupil?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <G transform="translate(50, 50)">
        {/* Five neutral blades around the iris... */}
        {[0, 60, 120, 180, 240].map((deg) => (
          <Path key={deg} d={BLADE} fill={neutral} rotation={deg} />
        ))}
        {/* ...and the single charged blade at 300°. */}
        <Path d={BLADE} fill={accent} rotation={300} />
        <Circle r={9} fill={pupil} />
        <Circle r={2.5} fill={accent} />
      </G>
    </Svg>
  );
}

// Uppercase "DOSR-AI" wordmark: "DOSR" in the base color, "-AI" in the accent color.
export function DosrWordmark({
  size = 14,
  color = '#E8F0EA',
  accent = '#5BE49B',
}: {
  size?: number;
  color?: string;
  accent?: string;
}) {
  return (
    <Text style={{ fontSize: size, fontWeight: '700', color, letterSpacing: -size * 0.045, fontFamily: fonts.bold }}>
      DOSR
      <Text style={{ color: accent }}>-AI</Text>
    </Text>
  );
}
