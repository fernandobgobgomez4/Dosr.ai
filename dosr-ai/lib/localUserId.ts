// The stable per-account id used to namespace on-device data — available
// even before email confirmation, which has no session to key on.
//
// AppDataContext needs this INSIDE its own provider body, to build each
// field's storage key. But AppDataProvider sits OUTSIDE SessionProvider in
// the app tree (SessionProvider's own body calls useAppData(), so it must be
// the descendant) — so this can't be sourced from useSession(). It tracks
// the Supabase session independently instead, the same getSession +
// onAuthStateChange pair SessionContext.tsx uses, just for the uid. A second
// listener on the same client is normal — Supabase supports many.
//
// Falls back to pendingSignupUserId — the id supabase.auth.signUp() handed
// back, persisted locally before any session exists (see onboardingFlag.ts,
// which established this exact fallback first, for the `onboarded` flag).
// The two never disagree for one account: signUp() and a later confirmation
// resolve to the same id.
import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { usePendingSignupUserId } from './onboardingFlag';

// The last session id any instance saw. A screen opened later starts from it instead of '' (the
// signed-out bucket), so its first paint reads this account's settings: Settings used to open with
// the reminders OFF and flip them on a moment later, and a tap in that moment was lost (S2). The
// app-wide providers keep a listener mounted, so this stays current through sign-in and sign-out.
let lastSessionUserId = '';
let lastSessionLoaded = false;

export function useLocalUserId() {
  const [sessionUserId, setSessionUserId] = useState(lastSessionUserId);
  const [sessionLoaded, setSessionLoaded] = useState(lastSessionLoaded);
  const [pendingSignupUserId, , pendingHydrated] = usePendingSignupUserId();

  useEffect(() => {
    let active = true;
    const seen = (id: string) => {
      lastSessionUserId = id;
      lastSessionLoaded = true;
      setSessionUserId(id);
      setSessionLoaded(true);
    };
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      seen(data.session?.user?.id ?? '');
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      seen(s?.user?.id ?? '');
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const userId = sessionUserId || pendingSignupUserId;
  // `signedIn`: the id comes from a session, not an email sign-up still waiting on its link.
  return { userId, hydrated: sessionLoaded && pendingHydrated, signedIn: !!sessionUserId };
}

// A namespaced storage key, or a shared "signed out" bucket when no identity
// is known yet. Never returns the bare `base` — a key that's sometimes flat
// and sometimes namespaced is how a second account inherits the first one's
// data.
export function scopedKey(base: string, userId: string) {
  return `${base}:${userId || '_none'}`;
}
