// VialGlyph — a 3 mL serum vial, drawn the way the real one looks (vial lab
// round 2): flip-off cap only while sealed; aluminium crimp; grey stopper with
// a puncture once it's mixed; label band; a clear window where the liquid
// level drops one hairline per dose. Sealed powder shows its cake.
//
// Colour rules (round 6): the liquid takes the user's accent ("yours"); the
// cap keeps a per-compound colour ("what it is"). Warning state is never told
// by colour alone — the shelf tag carries a "!" badge and stripes.
import React from 'react';
import Svg, { Circle, ClipPath, Defs, G, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../lib/ThemeContext';
import { fonts } from '../lib/theme';
import { left, type Vial } from '../lib/vials';

// Flip-off cap colours, picked per compound so the same compound always wears
// the same cap. Muted, so the accent liquid stays the loudest thing.
const CAPS = ['#2563eb', '#be185d', '#a16207', '#0f766e', '#7c3aed', '#c2410c', '#d4d4d8', '#15803d'];
export function capColor(compound: string) {
  let h = 0;
  for (const ch of compound.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return CAPS[h % CAPS.length];
}

const W = 40;
const H = 96;
// glass body
const BX = 4;
const BW = 32;
const BTOP = 30;
const BBOT = 92;
// the clear window the liquid shows through (below the label band)
const FILL_TOP = 38;
const FILL_BOT = 89;

export function VialGlyph({ vial, height = 96, short }: { vial: Vial; height?: number; short?: string }) {
  const { colors } = useTheme();
  const sealed = vial.opened === null;
  const n = left(vial);
  const frac = vial.per > 0 ? n / vial.per : 0;
  const liquidTop = FILL_BOT - (FILL_BOT - FILL_TOP) * frac;
  const clipId = `vg-${vial.id}`;
  const cap = capColor(vial.compound);
  const lines = !sealed && vial.per <= 60 ? Array.from({ length: n }, (_, i) => FILL_BOT - ((FILL_BOT - FILL_TOP) / vial.per) * (i + 1)) : [];
  const powder = sealed && vial.form === 'powder';

  return (
    <Svg width={(height * W) / H} height={height} viewBox={`0 0 ${W} ${H}`}>
      <Defs>
        <ClipPath id={clipId}>
          <Path d={`M${BX} ${BTOP + 4} Q${BX} ${BTOP} ${BX + 4} ${BTOP} H${BX + BW - 4} Q${BX + BW} ${BTOP} ${BX + BW} ${BTOP + 4} V${BBOT - 5} Q${BX + BW} ${BBOT} ${BX + BW - 5} ${BBOT} H${BX + 5} Q${BX} ${BBOT} ${BX} ${BBOT - 5} Z`} />
        </ClipPath>
        <LinearGradient id={`${clipId}-g`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#ffffff" stopOpacity={0.1} />
          <Stop offset="0.25" stopColor="#ffffff" stopOpacity={0.02} />
          <Stop offset="0.8" stopColor="#ffffff" stopOpacity={0.0} />
          <Stop offset="1" stopColor="#ffffff" stopOpacity={0.08} />
        </LinearGradient>
      </Defs>

      {/* cap: flip-off while sealed, stopper once it's been mixed */}
      {sealed ? (
        <Rect x={9} y={2} width={22} height={10} rx={3} fill={cap} />
      ) : (
        <G>
          <Rect x={11} y={7} width={18} height={6} rx={2} fill="#4b5563" />
          <Circle cx={20} cy={10} r={1.3} fill="#1f2937" />
        </G>
      )}
      {/* aluminium crimp */}
      <Rect x={10} y={12} width={20} height={9} rx={1.5} fill="#9ca3af" />
      <Line x1={10} y1={16.5} x2={30} y2={16.5} stroke="#6b7280" strokeWidth={0.6} />
      {/* neck + shoulder */}
      <Path d={`M13 21 V25 Q${BX} 26 ${BX} ${BTOP + 4} H${BX + BW} Q${BX + BW} 26 27 25 V21 Z`} fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.22)" strokeWidth={0.8} />

      <G clipPath={`url(#${clipId})`}>
        <Rect x={BX} y={BTOP} width={BW} height={BBOT - BTOP} fill="rgba(255,255,255,0.04)" />
        {powder ? (
          // freeze-dried cake at the bottom
          <Path d={`M${BX} ${BBOT - 9} Q20 ${BBOT - 13} ${BX + BW} ${BBOT - 9} V${BBOT} H${BX} Z`} fill="#e5e7eb" opacity={0.85} />
        ) : (
          frac > 0 && <Rect x={BX} y={liquidTop} width={BW} height={BBOT - liquidTop} fill={colors.em} opacity={0.78} />
        )}
        {!powder && frac > 0 && <Line x1={BX} y1={liquidTop} x2={BX + BW} y2={liquidTop} stroke={colors.emHi ?? colors.em} strokeWidth={1} />}
        {/* one hairline per dose left */}
        {lines.map((y, i) => ( // index key: static list (ticks)
          <Line key={i} x1={BX + BW - 7} y1={y} x2={BX + BW - 2} y2={y} stroke="rgba(0,0,0,0.45)" strokeWidth={0.6} />
        ))}
        {/* label band */}
        <Rect x={BX} y={BTOP + 1} width={BW} height={FILL_TOP - BTOP - 1} fill="#f4f4f5" />
        {short ? (
          // Shrinks to fit the 32-wide band instead of cutting ("TESTOSTER", Alex 1.0.5).
          <SvgText x={20} y={BTOP + 6.6} fontSize={Math.min(4.6, 29 / (Math.min(short.length, 12) * 0.62))} fontFamily={fonts.bold} fill="#18181b" textAnchor="middle">
            {short.slice(0, 12)}
          </SvgText>
        ) : null}
        <Rect x={BX} y={BTOP} width={BW} height={BBOT - BTOP} fill={`url(#${clipId}-g)`} />
      </G>
      <Path
        d={`M${BX} ${BTOP + 4} Q${BX} ${BTOP} ${BX + 4} ${BTOP} H${BX + BW - 4} Q${BX + BW} ${BTOP} ${BX + BW} ${BTOP + 4} V${BBOT - 5} Q${BX + BW} ${BBOT} ${BX + BW - 5} ${BBOT} H${BX + 5} Q${BX} ${BBOT} ${BX} ${BBOT - 5} Z`}
        fill="none"
        stroke="rgba(255,255,255,0.3)"
        strokeWidth={0.9}
      />
    </Svg>
  );
}
