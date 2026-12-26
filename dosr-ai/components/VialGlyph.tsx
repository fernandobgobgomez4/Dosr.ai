// VialGlyph: a 3 mL serum vial, his design-kit drawing (12-26, lib/vialArt.ts), the same one the calculator shows.
// Flip-off cap only while sealed; a puncture in the stopper once it's opened; the liquid drops one mark per
// dose; sealed powder shows its cake.
//
// Colour rules (round 6): the liquid takes the page's colour ("yours"); the cap keeps a per-compound colour
// ("what it is"). Warning state is never told by colour alone: the shelf tag carries a "!" badge and stripes.
import React, { useId, useMemo } from 'react';
import Svg, { Text as SvgText } from 'react-native-svg';
import { useTheme } from '../lib/ThemeContext';
import { fonts } from '../lib/theme';
import { left, type Vial } from '../lib/vials';
import { VIAL_BOX, vialArt } from '../lib/vialArt';
import { KitArt } from './calc/KitArt';

// Flip-off cap colours, picked per compound so the same compound always wears
// the same cap. Muted, so the accent liquid stays the loudest thing.
const CAPS = ['#2563eb', '#be185d', '#a16207', '#0f766e', '#7c3aed', '#c2410c', '#d4d4d8', '#15803d'];
export function capColor(compound: string) {
  let h = 0;
  for (const ch of compound.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return CAPS[h % CAPS.length];
}

export function VialGlyph({ vial, height = 96, short }: { vial: Vial; height?: number; short?: string }) {
  const { colors } = useTheme();
  const ns = useId().replace(/[^0-9a-z]/gi, '');
  const sealed = vial.opened === null;
  const n = left(vial);
  const cap = capColor(vial.compound);
  const powder = sealed && vial.form === 'powder';
  const shape = useMemo(
    () => vialArt({ tint: colors.em, level: vial.per > 0 ? n / vial.per : 0, sealed, powder, cap, doses: sealed ? 0 : n, small: height < 72 }),
    [colors.em, n, vial.per, sealed, powder, cap, height],
  );
  return (
    <Svg width={(height * VIAL_BOX.w) / VIAL_BOX.h} height={height} viewBox={`${VIAL_BOX.x} ${VIAL_BOX.y} ${VIAL_BOX.w} ${VIAL_BOX.h}`}>
      <KitArt shape={shape} ns={ns} />
      {short ? (
        // Shrinks to fit the label instead of cutting ("TESTOSTER", Alex 1.0.5).
        <SvgText x={104} y={149} fontSize={Math.min(26, 128 / (Math.min(short.length, 12) * 0.64))} fontFamily={fonts.bold} fill="#f4f4f5" textAnchor="middle">
          {short.slice(0, 12)}
        </SvgText>
      ) : null}
    </Svg>
  );
}
