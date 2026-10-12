// Bounce — the press feel of components/Pressable plus a haptic on a completed
// press, for action buttons that should buzz. The shrink and dim come from
// Pressable so every button in the app presses the same way (10-11: there were
// two press components, at 0.94 and 0.96, side by side on the same screens).
import React from 'react';
import { haptic, type HapticIntensity } from '../lib/haptics';
import { Pressable, type PressableProps } from './Pressable';

type BounceProps = PressableProps & {
  // Haptic fired on a completed press. Pass null to silence (e.g. destructive
  // actions that fire their own haptic, or rapidly-repeated controls).
  haptic?: HapticIntensity | null;
};

export function Bounce({ haptic: hapticStyle = 'light', onPress, ...rest }: BounceProps) {
  return (
    <Pressable
      {...rest}
      onPress={(e) => {
        if (hapticStyle) haptic(hapticStyle);
        onPress?.(e);
      }}
    />
  );
}
