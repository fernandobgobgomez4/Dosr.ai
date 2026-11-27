// A lesson's state as one dot (decision 06): empty = new, half-filled = read
// but not done yet, filled with a check = done.
import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Icon } from '../Icon';
import { useTheme } from '../../lib/ThemeContext';
import { useOnAccent } from '../nutrition/kit';
import { fonts, SIZE } from '../../lib/theme';
import type { LessonState } from '../../lib/learn/progress';

export function LessonDot({ state, n, next, size = 30 }: { state: LessonState; n: number; next?: boolean; size?: number }) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C5 #3)
  const r = size / 2;
  if (state === 'done') {
    return (
      <View style={{ width: size, height: size, borderRadius: r, backgroundColor: colors.em, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="check" size={13} color={onAccent} strokeWidth={3} />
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
        borderColor: state === 'half' || next ? colors.em : colors.borderHi,
        backgroundColor: colors.bg,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        ...(next ? { boxShadow: `0px 0px 0px 4px ${colors.emDim}` } : null),
      }}
    >
      {state === 'half' ? (
        <Svg width={size} height={size} style={{ position: 'absolute' }}>
          {/* left half filled */}
          <Path d={`M${r} 0 A${r} ${r} 0 0 0 ${r} ${size} Z`} fill={colors.em} />
        </Svg>
      ) : null}
      <Text style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: state === 'half' ? colors.white : next ? colors.em : colors.mutedHi }}>
        {state === 'half' ? '' : n}
      </Text>
    </View>
  );
}
