// The Hand on a page (Lifts, Nutrition; his 12-26 ask): the same card as Home, one tap to log, and the logger
// opens in place from the card. Each card stands alone, so two of them never make a "Royal hand" here.
import React, { useState } from 'react';
import { View } from 'react-native';
import { QuadGhost, quadClose, quadFlush, quadTap } from './QuadCard';
import { PlayedCard, TodayHand, type CardRect, type HandKey, type HandPart, type PlayedPour } from './TodayHand';

/** A card in a single row of the Hand. */
export const PAGE_CARD_W = 112;

export type PageCard = Omit<HandPart, 'onTap' | 'onHold'> & {
  /** What a tap does in place of opening the logger (a live workout goes back to Gym Mode). */
  instead?: () => void;
  onHold?: () => void;
};
const noop = () => {};

/** `hand(key)` draws the card; `open` says which logger is up, and `above` is what it grows from. The page draws
 *  the logger, and `ghost` under it, beside its scroll view, never inside it. */
export function usePageHand(cards: PageCard[]) {
  const [at, setAt] = useState<{ key: HandKey; rect: CardRect } | null>(null);
  const hand = (key: HandKey) => {
    const c = cards.find((x) => x.key === key);
    if (!c) return null;
    const { instead, onHold, ...face } = c;
    return (
      <View style={{ width: PAGE_CARD_W }}>
        <TodayHand
          parts={[{ ...face, onTap: instead ?? noop, onHold: onHold ?? noop }]}
          day={0}
          dealt
          onPlayRect={(_, rect, then) => {
            quadFlush();
            if (instead) instead();
            else quadTap({ ...face, onTap: noop, onHold: noop }, rect, () => setAt({ key, rect }));
            return true;
          }}
        />
      </View>
    );
  };
  const part = at && cards.find((x) => x.key === at.key);
  const above = (pour?: PlayedPour) => (at && part ? <PlayedCard still part={{ ...part, onTap: noop, onHold: noop }} rect={at.rect} pour={pour} /> : undefined);
  return { hand, ghost: <QuadGhost />, open: at?.key ?? null, above, close: (then: () => void = noop) => quadClose(() => { setAt(null); then(); }) };
}
