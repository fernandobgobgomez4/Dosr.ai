// You log with a card open: Kuma jumps up onto the card's top edge, does the move that fits what you
// logged (drinks, eats, flexes) and drops back behind it. Above the card, so he never covers a button.
import React, { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { PANDA_IMG, reactionSteps, usePanda, type PandaStep } from '../Panda';
import { useKumaWearing } from '../KumaCloset';
import { outfitArt } from '../../lib/kumaArt';
import { MOTION } from '../../lib/motion';
import { useCalmMotion } from '../../lib/useCalmMotion';
import { SPACE } from '../../lib/theme';

const H = 92;

export function KumaHop({ top }: { top: number }) {
  const p = usePanda();
  const steps = p?.playing ? reactionSteps(p.playing) : null;
  if (!p || !steps) return null;
  return <Hop key={p.playId} top={top} steps={steps} />;
}

function Hop({ top, steps }: { top: number; steps: PandaStep[] }) {
  const calm = useCalmMotion();
  const proud = outfitArt(useKumaWearing(), 'proud');
  const [i, setI] = useState(0);
  const total = steps.reduce((s, x) => s + x.ms, 0);
  const y = useSharedValue(calm ? 0 : H + 6);
  const o = useSharedValue(calm ? 0 : 1);
  const squash = useSharedValue(0);
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    let at = 0;
    steps.forEach((s, k) => {
      if (k) timers.push(setTimeout(() => setI(k), at));
      at += s.ms;
    });
    if (calm) o.value = withSequence(withTiming(1, { duration: 160 }), withDelay(total - 340, withTiming(0, { duration: 160 })));
    else {
      // Up past the edge, down onto it, a small squash as he lands.
      y.value = withSequence(withTiming(-14, { duration: 240, easing: Easing.out(Easing.cubic) }), withTiming(0, { duration: 130, easing: Easing.in(Easing.quad) }), withDelay(Math.max(0, total - 640), withTiming(H + 6, { duration: 230, easing: Easing.in(Easing.quad) })));
      squash.value = withDelay(350, withSequence(withTiming(1, { duration: 70 }), withSpring(0, MOTION.character.kumaJump)));
    }
    return () => timers.forEach(clearTimeout);
    // One run per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const st = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ translateY: y.value }, { scaleX: 1 + 0.08 * squash.value }, { scaleY: 1 - 0.1 * squash.value }] }));
  const pose = steps[i].pose;
  return (
    // Clipped at the card's edge: he comes from behind it. The art's feet stand 2% above its frame's bottom.
    <View pointerEvents="none" style={{ position: 'absolute', right: SPACE.xl, top: top - H - 20, height: H + 22, width: H + 12, overflow: 'hidden', justifyContent: 'flex-end', alignItems: 'center' }}>
      <Animated.View style={[{ transformOrigin: '50% 100%' }, st]}>
        <Image source={pose === 'proud' && proud ? proud : PANDA_IMG[pose]} style={{ width: H, height: H }} resizeMode="contain" />
      </Animated.View>
    </View>
  );
}
