// "Ask first", and the off switch (Settings, Account), for everything that goes to Anthropic through our server:
// the food AI, Kuma's chat and lab photo scans (D7, D9). One answer per feature, per account, under dosr_, so
// deleting the account wipes it. The lock is at each feature's one route to the server, whatever a screen does:
// call() in lib/nutritionAi.ts, getCloudCoachReply() in lib/useKumaChat.ts, scanBloodworkPhoto() in lib/scanBloodwork.ts.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard } from 'react-native';
import { scopedKey } from './localUserId';
import { readPersistentValue, usePersistentState } from './storage';
import { haptic } from './haptics';
import { useSession } from './SessionContext';
import { notice } from './dialogs';

/** Each cloud AI feature's saved answer. Its one route to our server checks it with aiAllowed. */
export type AiFeature = 'foodAiConsent' | 'aiCoachConsent' | 'bloodworkScanConsent';
/** true = "I Agree", false = turned off in Settings, null = never asked. Every reader of these keys must use null
 *  as its default: the storage cache is shared, so a `false` default would read as "turned off". */
export type AiAnswer = boolean | null;

/** Has this account said yes? Read from storage, so it's right before any screen has loaded. No account, no yes. */
export const aiAllowed = async (feature: AiFeature, uid: string) => !!uid && (await readPersistentValue<AiAnswer>(scopedKey(feature, uid), null)) === true;

export type AiAsk = {
  uid: string;
  /** Signed in. Our server refuses cloud AI without it (onboarding before the account, an email not
   *  confirmed yet), so its buttons aren't shown then (D8). */
  available: boolean;
  /** Said yes, and loaded. */
  allowed: boolean;
  /** False until the saved answer is read: show neither the question nor the camera yet. */
  loaded: boolean;
  /** The question is open: show that feature's consent words. */
  asking: boolean;
  /** Signed out: says what's missing and returns true. Fill and Plan the week check it before the paywall. */
  needsAccount: () => boolean;
  /** Runs `go` if they've said yes, else asks first and runs it on "I Agree". */
  ask: (go: () => void) => void;
  agree: () => void;
  dismiss: () => void;
  /** Settings › Account: the next use asks again. */
  turnOff: () => void;
};

/** `name` is what the "needs your account" notice calls it. */
export function useAiAsk(feature: AiFeature, name: string): AiAsk {
  // One source for both: signed in, and as whom, as Kuma's yes.
  const uid = useSession().session?.user?.id ?? '';
  const available = !!uid;
  const [granted, setGranted, loaded] = usePersistentState<AiAnswer>(scopedKey(feature, uid), null);
  const [asking, setAsking] = useState(false);
  const held = useRef<(() => void) | null>(null);
  const dismiss = useCallback(() => {
    held.current = null;
    setAsking(false);
  }, []);
  // Leaving the screen, or another account signing in, with the question open is a "Not now".
  useEffect(() => dismiss, [uid, dismiss]);
  const needsAccount = () => {
    if (!available) notice({ title: `${name} needs your account`, body: 'Confirm your email or sign in, then try again.', icon: 'lock' });
    return !available;
  };
  return {
    uid,
    available,
    allowed: available && loaded && granted === true,
    loaded,
    asking,
    needsAccount,
    ask: (go) => {
      if (needsAccount()) return;
      void aiAllowed(feature, uid).then((yes) => {
        if (yes) return go();
        Keyboard.dismiss(); // the question is never behind it
        held.current = go;
        setAsking(true);
      });
    },
    agree: () => {
      haptic('success');
      if (available) setGranted(true); // never on the signed-out bucket: the next person on this phone is asked themselves
      const go = held.current;
      dismiss();
      go?.();
    },
    dismiss,
    turnOff: () => setGranted(false),
  };
}
