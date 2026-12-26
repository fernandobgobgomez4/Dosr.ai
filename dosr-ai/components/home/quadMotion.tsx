// What the open Hand card and the Hand under it share: how far open it is, and which card it came from.
// Its own file so TodayHand and QuadCard don't import each other's motion in a circle.
import React from 'react';
import Animated, { makeMutable, useAnimatedStyle } from 'react-native-reanimated';

/** 0 = a card in the Hand, 1 = open. */
export const quadP = makeMutable(0);
/** 0 = the card's own face, 1 = its logger is drawn. The card moves before the logger is ready, so the face waits for it. */
export const quadIn = makeMutable(0);
/** The open card ('' = none). */
export const quadKey = makeMutable('');
/** Its cell in the 2x2, so the others step away from it. */
export const quadCell = makeMutable({ c: 0, r: 0 });
/** 1 = the open card starts above the Hand, so the greeting would peek out behind it. */
export const quadOver = makeMutable(0);

/** The other three cards step outward and fade; the tapped one is drawn by the growing card itself. */
export function QuadAway({ k, c, r, children }: { k: string; c: number; r: number; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => {
    const t = quadKey.value;
    if (!t || t === k) return { opacity: t ? 0 : 1, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] };
    const a = Math.min(1, quadP.value);
    return { opacity: Math.max(0, 1 - 1.5 * a), transform: [{ translateX: Math.sign(c - quadCell.value.c) * 40 * a }, { translateY: Math.sign(r - quadCell.value.r) * 40 * a }, { scale: 1 - 0.1 * a }] };
  }, [k, c, r]);
  return <Animated.View style={style}>{children}</Animated.View>;
}
