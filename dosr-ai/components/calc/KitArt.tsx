// Draws the shapes in lib/vialArt.ts with react-native-svg. `ns` keeps each drawing's gradients its own.
import React from 'react';
import { ClipPath, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import type { Shape } from '../../lib/vialArt';

const TAG: Record<Shape['tag'], React.ElementType> = { g: G, rect: Rect, path: Path, ellipse: Ellipse, linearGradient: LinearGradient, stop: Stop, defs: Defs, clipPath: ClipPath };

function draw(s: Shape, ns: string): React.ReactElement {
  const props: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(s.props)) props[k] = k === 'id' ? `${ns}${v}` : typeof v === 'string' ? v.replace('url(#', `url(#${ns}`) : v;
  return React.createElement(TAG[s.tag], props, ...s.children.map((c) => draw(c, ns)));
}

/** Redraws only when the shapes themselves change (callers memo them). */
export const KitArt = React.memo(function KitArt({ shape, ns }: { shape: Shape; ns: string }) {
  return draw(shape, ns);
});
