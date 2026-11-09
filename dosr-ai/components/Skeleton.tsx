// Loading skeletons — pulsing placeholders shown while persisted data
// hydrates from AsyncStorage, so screens never flash blank.
import React, { useEffect } from 'react';
import { View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../lib/ThemeContext';
import { stopLoop, useCalmMotion } from '../lib/useCalmMotion';

export function Skeleton({
  width = '100%',
  height,
  radius = 8,
  style,
}: {
  width?: DimensionValue;
  height: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  // Low Power Mode / Reduce Motion: a still placeholder instead of a pulse.
  const calm = useCalmMotion();
  const pulse = useSharedValue(0.45);
  useEffect(() => {
    if (calm) {
      stopLoop(pulse, 0.7);
      return;
    }
    pulse.value = withRepeat(
      withTiming(0.9, { duration: 800, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [calm, pulse]);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));
  return (
    <Animated.View
      style={[{ width, height, borderRadius: radius, backgroundColor: colors.card }, animatedStyle, style]}
    />
  );
}

// Generic data-screen skeleton — two stat tiles plus a list of card rows.
export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <View style={{ padding: 16, gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Skeleton height={62} radius={12} style={{ flex: 1 }} />
        <Skeleton height={62} radius={12} style={{ flex: 1 }} />
      </View>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} height={60} radius={12} />
      ))}
    </View>
  );
}
