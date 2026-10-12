// Card depth — how a card sits above the background. Picked 10-11 by Fernando
// from four options (canvas https://claude.ai/artifact/GZ4eDFK2UdnM52FzgtQvSp):
//   card — soft gradient: lighter at the top, fading darker, with a faint top
//          highlight and a soft shadow under it, so it reads lit and raised.
//   hero — the ONE most important card on a screen: a faint accent edge and
//          glow. Used once per screen; if everything glows nothing stands out.
// On a near-black ground shadows mostly vanish, so depth comes from light
// (brighter tops and edges) more than from shadow.
//
// Spread over a card's own style, after its backgroundColor/borderColor:
//   const depth = useDepth();
//   <View style={[{ ...layout }, depth.card]} />
// boxShadow and experimental_backgroundImage are drawn by React Native itself
// (new architecture), so this ships by OTA with no native build.
import { useMemo } from 'react';
import type { ViewStyle } from 'react-native';
import { useTheme } from './ThemeContext';

// The light and shadow alone, with no colors: spread right after a card's
// `backgroundColor: colors.card` so the card's own border and selected-state
// colors still win. This is how most screens' inline cards take the depth.
export const CARD_DEPTH: ViewStyle = {
  experimental_backgroundImage:
    'linear-gradient(180deg, rgba(255,255,255,0.045) 0%, rgba(255,255,255,0.012) 55%, rgba(0,0,0,0.05) 100%)',
  boxShadow: 'inset 0px 1px 0px rgba(255,255,255,0.05), 0px 6px 18px rgba(0,0,0,0.4)',
};

/**
 * The hero's glow alone, in any color (`#rrggbb`), for a hero card that keeps
 * its own border, e.g. the calculator answer that turns red when the dose
 * doesn't fit the syringe.
 */
export function heroGlow(hex: string): ViewStyle {
  const n = parseInt(hex.replace('#', ''), 16);
  const rgb = `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
  return { boxShadow: `0px 0px 28px rgba(${rgb},0.12), inset 0px 1px 0px rgba(${rgb},0.10)` };
}

export function useDepth(): { card: ViewStyle; hero: ViewStyle } {
  const { colors, accent } = useTheme();
  return useMemo(
    () => ({
      card: {
        backgroundColor: colors.card,
        borderColor: '#23232b',
        ...CARD_DEPTH,
      },
      hero: {
        backgroundColor: colors.card,
        borderColor: `rgba(${accent.rgb},0.32)`,
        boxShadow: `0px 0px 28px rgba(${accent.rgb},0.12), inset 0px 1px 0px rgba(${accent.rgb},0.10)`,
      },
    }),
    [colors.card, accent.rgb],
  );
}
