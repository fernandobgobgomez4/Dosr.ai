// The food AI's yes (D7): food and kitchen photos, recipe drop-ins and AI meal plans, asked once for all of them.
// How asking and the off switch work: lib/aiConsent.ts.
import { aiAllowed, useAiAsk, type AiAsk } from './aiConsent';

export type FoodAiAsk = AiAsk;
export const foodAiAllowed = (uid: string) => aiAllowed('foodAiConsent', uid);
export const useFoodAiAsk = (): FoodAiAsk => useAiAsk('foodAiConsent', 'Food AI');
