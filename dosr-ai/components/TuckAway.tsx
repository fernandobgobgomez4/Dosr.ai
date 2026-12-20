// Something that floats over the bottom of a tab beside Kuma (the Gym Mode and rest pills) and tucks away
// with him while the list scrolls, so neither sits on a control (C175 A, lib/kumaTuck).
import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { useKumaTuckStyle, useKumaTucked } from '../lib/kumaTuck';

export function TuckAway({ style, children }: { style: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const tuck = useKumaTuckStyle();
  const tucked = useKumaTucked();
  return (
    <Animated.View pointerEvents={tucked ? 'none' : 'box-none'} style={[style, tuck]}>
      {children}
    </Animated.View>
  );
}
