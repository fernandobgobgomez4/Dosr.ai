// Radial particle burst — spawns N short-lived dots at the parent's center,
// each flying outward 60-120px and fading. Ported from the web build's
// Sparkles (App.jsx.txt:2813): CSS keyframes become Reanimated timings.
// The host element needs `position: relative` (or this fills it absolutely).
import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useCalmMotion } from '../lib/useCalmMotion';
import { ACCENTS, livePalette } from '../lib/theme';

type ParticleData = {
  id: number;
  dx: number;
  dy: number;
  size: number;
  color: string;
  delay: number;
};

function Particle({ p, duration }: { p: ParticleData; duration: number }) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withDelay(
      p.delay,
      withTiming(1, { duration, easing: Easing.out(Easing.cubic) }),
    );
  }, [duration, p.delay, progress]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.15, 1], [0, 1, 0]),
    transform: [
      { translateX: p.dx * progress.value },
      { translateY: p.dy * progress.value },
      { scale: 1 - progress.value * 0.5 },
    ],
  }));

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: '50%',
          top: '50%',
          width: p.size,
          height: p.size,
          marginLeft: -p.size / 2,
          marginTop: -p.size / 2,
          borderRadius: p.size / 2,
          backgroundColor: p.color,
        },
        animatedStyle,
      ]}
    />
  );
}

type SparklesProps = {
  count?: number;
  duration?: number;
  colors?: string[];
};

export function Sparkles({
  count = 20,
  duration = 1500,
  colors = [ACCENTS.amber.hi, livePalette().green, livePalette().violet, livePalette().ink],
}: SparklesProps) {
  // Low Power Mode / Reduce Motion: the burst still plays, with a third of the dots.
  const calm = useCalmMotion();
  // Particle params are generated once per mount; re-mount the component to replay.
  const particles = useRef<ParticleData[] | undefined>(undefined);
  if (!particles.current) {
    particles.current = Array.from({ length: calm ? Math.ceil(count / 3) : count }, (_, i) => {
      const angle = Math.random() * Math.PI * 2;
      const distance = 60 + Math.random() * 60;
      return {
        id: i,
        dx: Math.cos(angle) * distance,
        dy: Math.sin(angle) * distance,
        size: 4 + Math.random() * 6,
        color: colors[Math.floor(Math.random() * colors.length)],
        delay: Math.random() * 120,
      };
    });
  }

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {particles.current.map((p) => (
        <Particle key={p.id} p={p} duration={duration} />
      ))}
    </View>
  );
}
