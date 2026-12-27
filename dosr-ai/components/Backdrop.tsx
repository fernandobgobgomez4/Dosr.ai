// The app background (Fernando 11-26, A1 lab XfPPuxoZf4WSTKEk7QCDVA): Obsidian.
//   <Backdrop />             every screen: three cut-glass facets off the top-right, one accent edge
//   <Backdrop kind="iris" /> the full DOSR-AI mark as dark glass, for the big moments only
// Sits absolutely behind the screen's content (put it first, inside a screen whose own
// backgroundColor is transparent). Static: one SVG, no animation, so it never repaints on scroll.
// Dark, and Midnight in its own true black with sharper edges (Fernando 12-26). Light keeps its flat background.
import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Polygon, Polyline, Rect, Stop } from 'react-native-svg';
import { BACKDROP, type BackdropKind, DARK_PALETTE } from '../lib/theme';
import { useNeutralTheme } from '../lib/ThemeContext';

// Same blade as the logo (components/Brand.tsx); the charged one sits at 300 degrees.
const BLADE = 'M 0 -36 L 22 -14 L 12 -2 Z';
const BLADE_EDGE = 'M 0 -36 L 22 -14';
const ANGLES = [0, 60, 120, 180, 240, 300];
// The phone-shaped canvas both designs were drawn on; xMaxYMin slice pins the top-right on any screen.
const VIEW = '0 0 440 956';

function Obsidian({ accent, midnight }: { accent: string; midnight: boolean }) {
  const { facets, edgeOpacity, inkEdge } = midnight ? BACKDROP.midnight : BACKDROP.obsidian;
  const base = midnight ? BACKDROP.midnight.base : BACKDROP.base;
  return (
    <>
      <Defs>
        <LinearGradient id="obF1" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={facets[0][0]} />
          <Stop offset="1" stopColor={facets[0][1]} />
        </LinearGradient>
        <LinearGradient id="obF2" x1="1" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={facets[1][0]} />
          <Stop offset="1" stopColor={facets[1][1]} />
        </LinearGradient>
        <LinearGradient id="obF3" x1="0" y1="1" x2="1" y2="0">
          <Stop offset="0" stopColor={facets[2][0]} />
          <Stop offset="1" stopColor={facets[2][1]} />
        </LinearGradient>
      </Defs>
      <Rect width="440" height="956" fill={base} />
      <Polygon points="520,-120 120,330 470,200" fill="url(#obF1)" />
      <Polygon points="520,-120 470,200 560,520" fill="url(#obF2)" />
      <Polygon points="520,-120 -80,60 120,330" fill="url(#obF3)" />
      <Polyline points="120,330 470,200" fill="none" stroke={accent} strokeOpacity={edgeOpacity} strokeWidth={1.4} />
      <Polyline points="-80,60 520,-120" fill="none" stroke={DARK_PALETTE.ink} strokeOpacity={inkEdge} strokeWidth={1} />
    </>
  );
}

function Iris({ accent, low }: { accent: string; low?: boolean }) {
  const { tones, cx, scale } = BACKDROP.iris;
  const cy = low ? BACKDROP.iris.lowCy : BACKDROP.iris.cy;
  return (
    <>
      <Defs>
        <LinearGradient id="irSheen" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={DARK_PALETTE.ink} stopOpacity={0.07} />
          <Stop offset="0.5" stopColor={DARK_PALETTE.ink} stopOpacity={0} />
        </LinearGradient>
        <LinearGradient id="irCharged" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={accent} stopOpacity={0.16} />
          <Stop offset="1" stopColor={DARK_PALETTE.bg} />
        </LinearGradient>
      </Defs>
      <Rect width="440" height="956" fill={BACKDROP.base} />
      <G transform={`translate(${cx} ${cy}) scale(${scale})`}>
        {ANGLES.map((deg, i) => {
          const charged = deg === 300;
          return (
            <G key={deg} rotation={deg}>
              <Path d={BLADE} fill={charged ? 'url(#irCharged)' : tones[i % tones.length]} />
              <Path d={BLADE} fill="url(#irSheen)" />
              <Path
                d={BLADE_EDGE}
                fill="none"
                stroke={charged ? accent : DARK_PALETTE.ink}
                strokeOpacity={charged ? 0.5 : 0.06}
                strokeWidth={1.2}
                vectorEffect="non-scaling-stroke"
              />
            </G>
          );
        })}
        <Circle r={9} fill={BACKDROP.base} />
        <Circle r={9} fill="none" stroke={DARK_PALETTE.ink} strokeOpacity={0.05} vectorEffect="non-scaling-stroke" />
        <Circle r={2.5} fill={accent} fillOpacity={0.35} />
      </G>
    </>
  );
}

/** low: Iris centred low (behind the lower half), for screens with their own logo up top. */
function BackdropImpl({ kind = 'obsidian', low }: { kind?: BackdropKind; low?: boolean }) {
  const { accent, themeKey } = useNeutralTheme(); // the edge is chrome: the user's accent (E20)
  const midnight = themeKey === 'midnight';
  // The big logo stays Dark's own; Midnight keeps plain black behind it.
  if (themeKey !== 'dark' && !(midnight && kind === 'obsidian')) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox={VIEW} preserveAspectRatio="xMaxYMin slice">
        {kind === 'iris' ? <Iris accent={accent.base} low={low} /> : <Obsidian accent={accent.base} midnight={midnight} />}
      </Svg>
    </View>
  );
}

export const Backdrop = memo(BackdropImpl);
