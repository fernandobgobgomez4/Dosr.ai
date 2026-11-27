// The address a pending signup was created with, plus the shared resend path.
//
// `supabase.auth.signUp()` returns a user but NO session while email
// confirmation is on, so `session.user.email` is unreadable for the entire
// pre-confirmation window — which is exactly the window where the app needs to
// say WHICH inbox to check, and exactly where `supabase.auth.resend()` needs
// that address as its only input (it takes no session).
//
// Stored as `dosr_pendingEmail` (usePersistentState applies the `dosr_`
// prefix) and cleared by SessionContext the moment a confirmed session lands,
// so a confirmed user can never be shown a stale prompt.
import { scopedKey, useLocalUserId } from './localUserId';
import { useCallback, useEffect, useState } from 'react';
import { usePersistentState } from './storage';
import { supabase } from './supabase';
import { haptic } from './haptics';
import { authMessage } from './authErrors';

// Supabase enforces a minimum interval between confirmation sends per user
// (60s by default). A faster call comes back as a rate-limit error, so the UI
// blocks the press rather than surfacing a failure the user can do nothing
// about.
export const RESEND_COOLDOWN_S = 60;

/**
 * Which email link this phone asked for last: a password reset or a sign-up confirmation. An expired
 * link can't say which it was, so auth-callback reads this to offer the RIGHT new link (audit 11-18).
 */
export function useLastAuthLink() {
  return usePersistentState<'recovery' | 'signup' | ''>('lastAuthLink', '');
}

// The "first step" card an email sign-up tapped before confirming (audit 11-18 #5): JSON of
// the route, '' = none. They go to /verify-email first; app/_layout.tsx opens it on their
// first Home with a session, then clears it.
// Per local user, so an email sign-up that never confirms can't hand its first step to
// another account signing in on this phone. Returns [value, set, hydrated].
export function usePendingFirstStep() {
  const { userId, hydrated } = useLocalUserId();
  const [v, set, h] = usePersistentState<string>(scopedKey('pendingFirstStep', userId), '');
  return [v, set, h && hydrated] as const;
}

export function usePendingEmail() {
  return usePersistentState<string>('pendingEmail', '');
}

// When a confirmation email was last sent, as an epoch millisecond stamp.
//
// PERSISTED, not component state: the interval belongs to Supabase's rate
// limiter, which does not care that the app was killed. Holding it in useState
// meant a relaunch reset the countdown to zero, re-enabled the button, and
// handed the user a raw 429 instead of a countdown. Written by every path that
// causes an email to go out — including signUp(), which sends one itself.
export function useConfirmationSentAt() {
  return usePersistentState<number>('lastConfirmSentAt', 0);
}

export type ResendState = 'idle' | 'sending' | 'sent' | 'error';

export function useResendConfirmation() {
  const [state, setState] = useState<ResendState>('idle');
  const [error, setError] = useState('');
  const [sentAt, setSentAt, sentAtHydrated] = useConfirmationSentAt();

  // Re-read the clock once a second while a cooldown is running. `sentAt` is
  // the source of truth; this only drives the re-render that ticks the label.
  const [now, setNow] = useState(() => Date.now());

  const elapsedMs = sentAt ? now - sentAt : Number.POSITIVE_INFINITY;
  // Clamped: a device clock that moved backwards would otherwise strand the
  // button for an arbitrary length of time.
  const cooldown = Math.min(
    RESEND_COOLDOWN_S,
    Math.max(0, Math.ceil((RESEND_COOLDOWN_S * 1000 - elapsedMs) / 1000)),
  );

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(t);
  }, [cooldown, now]);

  // Until storage answers, `sentAt` reads 0 and the cooldown computes to zero —
  // which would re-open the very gap this hook exists to close. Stay disabled
  // through that window.
  const [, setLastLink] = useLastAuthLink();
  const canResend = sentAtHydrated && cooldown === 0 && state !== 'sending';

  const resend = useCallback(
    async (address: string) => {
      const target = address.trim();
      if (!target || !canResend) return;
      haptic('light');
      setState('sending');
      setError('');
      const { error: err } = await supabase.auth.resend({ type: 'signup', email: target });
      if (!err) setLastLink('signup');
      if (err) {
        // No cooldown on failure: a network blip should be retryable straight
        // away, and Supabase's own interval error is self-limiting.
        haptic('error');
        setState('error');
        setError(authMessage(err));
        return;
      }
      haptic('success');
      setState('sent');
      setSentAt(Date.now());
      setNow(Date.now());
    },
    [canResend, setSentAt, setLastLink],
  );

  // Label shared by every resend affordance so the surfaces can't drift.
  const label =
    state === 'sending'
      ? 'Sending…'
      : cooldown > 0
        ? `Resend in ${cooldown}s`
        : state === 'sent'
          ? 'Email sent ✓'
          : 'Resend email';

  return { resend, state, cooldown, canResend, error, label };
}
