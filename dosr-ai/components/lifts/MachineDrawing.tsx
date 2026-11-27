// MachineDrawing — the side-on drawing of the machine a lift is done on, so the
// Log a lift sheet shows what you're actually using (Fernando's rule for
// machines, 2026-09-24). The SVG is the approved canvas drawing, recoloured
// with the user's accent; see lib/machineDrawings.ts.
import React from 'react';
import { Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, SIZE, SPACE } from '../../lib/theme';
import { MACHINE_DRAWINGS } from '../../lib/machineDrawings';
import type { MachineFamily } from '../../lib/liftLoaders';

export function MachineDrawing({ family, name, caption = true }: { family: MachineFamily; name: string; caption?: boolean }) {
  const { colors } = useTheme();
  const d = MACHINE_DRAWINGS[family];
  const [, , w, h] = d.viewBox.split(' ').map(Number);
  const xml =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${d.viewBox}" fill="none">` +
    d.svg.replace(/__ACCENT__/g, colors.em).replace(/__LIT__/g, `${colors.em}8c`) +
    '</svg>';
  return (
    <View style={{ gap: SPACE.xs }}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${name}: ${d.how}`}
        style={{ width: '100%', aspectRatio: w / h }}
      >
        <SvgXml xml={xml} width="100%" height="100%" />
      </View>
      {caption && (
        <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.regular, textAlign: 'center' }}>
          {d.how}
        </Text>
      )}
    </View>
  );
}
