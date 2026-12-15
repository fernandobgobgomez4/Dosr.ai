// Sparkline — a lift's top-weight trend in a few pixels. Progress is drawn in
// the accent; a stall never gets a second hue (it would vanish under the Amber
// or Crimson accents): it goes grey with a dashed flat tail (canvas board 4).
import React from 'react';
import Svg, { Polyline } from 'react-native-svg';
import { useTheme } from '../../lib/ThemeContext';

export function Sparkline({
  values,
  width,
  height,
  stalling = false,
  color,
}: {
  values: number[];
  width: number;
  height: number;
  stalling?: boolean;
  /** The line's colour (the lift pages pass lift red, E19); unset = the accent. */
  color?: string;
}) {
  const { colors } = useTheme();
  if (values.length < 2) return <Svg width={width} height={height} />;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = 2;
  const pts = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (width - pad * 2);
    const y = hi === lo ? height / 2 : height - pad - ((v - lo) / (hi - lo)) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const body = stalling ? pts.slice(0, -3) : pts;
  const tail = pts.slice(stalling ? -4 : -1);
  return (
    <Svg width={width} height={height} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Polyline
        points={body.join(' ')}
        fill="none"
        stroke={stalling ? colors.muted : color ?? colors.em}
        strokeWidth={1.6}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {stalling && (
        <Polyline
          points={tail.join(' ')}
          fill="none"
          stroke={colors.mutedHi}
          strokeWidth={1.6}
          strokeDasharray="2 3"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}
    </Svg>
  );
}
