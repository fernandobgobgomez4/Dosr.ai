// A lesson's state as one dot (decision 06): empty = new, half-filled = read
// but not done yet, filled with a check = done.
import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Icon } from '../Icon';
import { useTheme } from '../../lib/ThemeContext';
import { useOnAccent } from '../nutrition/kit';
import { fonts, onPartInk, partFill, SIZE } from '../../lib/theme';
import type { LessonState } from '../../lib/learn/progress';

/** `tint`: the Hand area's colour (dose, lift, food, water) when the lesson belongs to one; colour = area (12-15). */
export function LessonDot({ state, n, next, size = 30, tint }: { state: LessonState; n: number; next?: boolean; size?: number; tint?: string }) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C5 #3)
  const line = tint ?? colors.em;
  const fill = tint ? partFill(tint) : colors.em;
  const ink = tint ? onPartInk(fill) : onAccent;
  const r = size / 2;
  if (state === 'done') {
    return (
      <View style={{ width: size, height: size, borderRadius: r, backgroundColor: fill, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="check" size={13} color={ink} strokeWidth={3} />
      </View>
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: r,
        borderWidth: 1.5,
        borderColor: state === 'half' || next ? line : colors.borderHi,
        backgroundColor: colors.bg,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        ...(next ? { boxShadow: `0px 0px 0px 4px ${tint ? `${tint}1a` : colors.emDim}` } : null),
      }}
    >
      {state === 'half' ? (
        <Svg width={size} height={size} style={{ position: 'absolute' }}>
          {/* left half filled */}
          <Path d={`M${r} 0 A${r} ${r} 0 0 0 ${r} ${size} Z`} fill={fill} />
        </Svg>
      ) : null}
      <Text style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: state === 'half' ? colors.ink : next ? line : colors.mutedHi }}>
        {state === 'half' ? '' : n}
      </Text>
    </View>
  );
}
