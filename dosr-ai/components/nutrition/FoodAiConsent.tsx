// The one question before the first food AI use (lib/foodAiConsent.ts): once for photos, recipes and meal
// plans together. Keep the words true to what lib/nutritionAi.ts sends.
import React from 'react';
import { AiConsent } from '../AiConsent';
import type { FoodAiAsk } from '../../lib/foodAiConsent';
import { Sheet } from './kit';

export function FoodAiConsent({ onAgree, onDismiss }: { onAgree: () => void; onDismiss: () => void }) {
  return (
    <AiConsent
      onAgree={onAgree}
      onDismiss={onDismiss}
      title="Food AI uses cloud AI"
      body="To read your food, DOSR-AI sends your food and kitchen photos, and the recipe links, text or screenshots you add, to Anthropic, a third-party AI provider, through our secure server. To plan meals, it sends your targets, meal and training times, foods, recipes, pantry, what you don't eat, and your food notes and habits."
      fine="It's sent only to read your food and plan your meals. Typing, search and barcodes work without it. You can turn it off in Settings, under Account."
    />
  );
}

/** The question over a full page (Fill, Plan the week). */
export function FoodAiAskSheet({ ask }: { ask: FoodAiAsk }) {
  if (!ask.asking) return null;
  return (
    <Sheet onClose={ask.dismiss} top="full">
      <FoodAiConsent onAgree={ask.agree} onDismiss={ask.dismiss} />
    </Sheet>
  );
}
