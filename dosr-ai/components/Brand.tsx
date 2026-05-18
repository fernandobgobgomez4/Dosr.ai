// Brand marks — the DOSR.AI logo and wordmark. Ported from App.jsx.txt:2348+.
import React from 'react';
import { Text } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

const BLADE = 'M 0 -36 L 22 -14 L 12 -2 Z';

export function DosrLogo({
  size = 96,
  accent = '#5BE49B',
  neutral = '#E8F0EA',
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

// Uppercase "DOSR" with a mono lowercase ".ai" suffix in the accent color.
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
    <Text style={{ fontSize: size, fontWeight: '700', color, letterSpacing: -size * 0.045 }}>
      DOSR
      <Text
        style={{
          fontSize: size * 0.42,
          fontWeight: '500',
          color: accent,
          // TODO: use the Geist Mono family once fonts are loaded via expo-font.
        }}
      >
        {'  .ai'}
      </Text>
    </Text>
  );
}
