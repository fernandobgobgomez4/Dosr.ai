// "Ask first" for the food AI (D7, build 55): food and kitchen photos, recipe drop-ins and AI meal plans
// go to Anthropic through our nutrition-ai function, so the first one of any kind asks, once for all of
// them. Kept like Kuma's and the lab scan's yes: per account under dosr_, so deleting the account wipes it.
// The lock itself is call() in lib/nutritionAi.ts: without a yes here nothing is sent, whatever a screen does.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard } from 'react-native';
import { scopedKey, useLocalUserId } from './localUserId';
import { readPersistentValue, usePersistentState } from './storage';
import { haptic } from './haptics';
import { useSession } from './SessionContext';
import { notice } from './dialogs';

const keyOf = (uid: string) => scopedKey('foodAiConsent', uid);

/** Has this account said yes? Read from storage, so it's right before any screen has loaded. No account, no yes. */
export const foodAiAllowed = async (uid: string) => !!uid && (await readPersistentValue<boolean>(keyOf(uid), false)) === true;

export type FoodAiAsk = {
  uid: string;
  /** Signed in. Our server refuses the food AI without it (onboarding before the account, an email not
   *  confirmed yet), so its buttons aren't shown then (D8). */
  available: boolean;
  /** Said yes, and loaded. */
  allowed: boolean;
  /** False until the saved answer is read: show neither the question nor the camera yet. */
  loaded: boolean;
  /** The question is open: show <FoodAiConsent>. */
  asking: boolean;
  /** Runs `go` if they've said yes, else asks first and runs it on "I Agree". */
  ask: (go: () => void) => void;
  agree: () => void;
  dismiss: () => void;
  /** Settings › Account: the next use asks again. */
  turnOff: () => void;
};

export function useFoodAiAsk(): FoodAiAsk {
  // The account on this phone, as the lab scan's yes: it holds offline and before an email is confirmed.
  const { userId: uid, hydrated } = useLocalUserId();
  const available = !!useSession().session;
  const [granted, setGranted, saved] = usePersistentState<boolean>(keyOf(uid), false);
  const loaded = hydrated && saved;
  const [asking, setAsking] = useState(false);
  const held = useRef<(() => void) | null>(null);
  const dismiss = useCallback(() => {
    held.current = null;
    setAsking(false);
  }, []);
  // Leaving the screen, or another account signing in, with the question open is a "Not now".
  useEffect(() => dismiss, [uid, dismiss]);
  return {
    uid,
    available,
    allowed: loaded && !!uid && granted === true,
    loaded,
    asking,
    ask: (go) => {
      // Fill and Plan the week can still be opened: say what's missing instead of asking for nothing.
      if (!available) return notice({ title: 'Food AI needs your account', body: 'Confirm your email or sign in, then try again.', icon: 'lock' });
      void foodAiAllowed(uid).then((yes) => {
        if (yes) return go();
        Keyboard.dismiss(); // the question is never behind it
        held.current = go;
        setAsking(true);
      });
    },
    agree: () => {
      haptic('success');
      if (uid) setGranted(true); // never on the signed-out bucket: the next person on this phone is asked themselves
      const go = held.current;
      dismiss();
      go?.();
    },
    dismiss,
    turnOff: () => setGranted(false),
  };
}
