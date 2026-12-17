// Email account creation, shared by the sign-up screen and onboarding's "Save your plan" sheet
// (12-06). Moved here from app/sign-up.tsx unchanged; the caller decides where to go next.
import { useCallback } from 'react';
import { supabase } from './supabase';
import { track } from './analytics';
import { authMessage } from './authErrors';
import { haptic } from './haptics';
import { usePersistentState } from './storage';
import { usePendingSignupUserId } from './onboardingFlag';
import { useConfirmationSentAt, useLastAuthLink, usePendingEmail } from './pendingEmail';
import { getAuthRedirectUri } from './authDeepLink';
import { clearPendingInviteCode } from './referrals';
import { getPendingCreatorCode } from './creatorCode';

export type EmailSignUpResult = { ok: true } | { ok: false; error: string; exists?: boolean };

export function useEmailSignUp(screen: 'sign_up' | 'save_plan') {
  const [, setDisclaimerAccepted] = usePersistentState<boolean>('disclaimerAccepted', false);
  const [, setPendingSignupUserId] = usePendingSignupUserId();
  const [, setPendingEmail] = usePendingEmail();
  const [, setLastLink] = useLastAuthLink();
  const [, setConfirmSentAt] = useConfirmationSentAt();

  return useCallback(
    async (email: string, password: string, inviteCode?: string | null): Promise<EmailSignUpResult> => {
      // A creator's code typed on the welcome screen rides along too (migration 0040's trigger).
      const creatorCode = await getPendingCreatorCode();
      const meta = { ...(inviteCode ? { referral_code: inviteCode } : {}), ...(creatorCode ? { creator_code: creatorCode } : {}) };
      const { data, error: authError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        // Confirmation email links back into the app via the dosrai:// scheme.
        // The friend's code rides in the sign-up metadata; the server files the
        // referral when the account is created (migration 0030 trigger).
        options: { emailRedirectTo: getAuthRedirectUri(), ...(Object.keys(meta).length ? { data: meta } : {}) },
      });
      if (authError) {
        haptic('error');
        track('auth', { screen, method: 'email', result: 'failed' });
        return { ok: false, error: authMessage(authError) };
      }
      // An email that already has an account: Supabase answers with a stand-in user that has no
      // identities and sends no email (scripts/rls-audit/phase1-create-users.mjs). Going on would
      // run onboarding under a fake id and promise an email that never comes (audit 11-18 #1).
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        haptic('error');
        track('auth', { screen, method: 'email', result: 'failed' });
        return { ok: false, error: 'That email already has an account. Sign in instead.', exists: true };
      }
      // Email confirmation is on, so this returns a user but NO session. Keep the
      // id: it's the only thing identifying this account until the user confirms,
      // and it's what onboarding completion gets filed under in the meantime
      // (lib/onboardingFlag.ts).
      if (data.user?.id) setPendingSignupUserId(data.user.id);
      if (inviteCode) clearPendingInviteCode();
      // The address itself, kept for the whole pre-confirmation window: it is the
      // only way to name the inbox or to call resend() before a session exists.
      setPendingEmail(email.trim());
      setLastLink('signup');
      // signUp sends the first confirmation email itself, so Supabase's per-user
      // interval starts NOW. Record it or the first Resend the user reaches —
      // on /verify-email, after onboarding — would be enabled and fail.
      setConfirmSentAt(Date.now());
      // Tapping the agree line's button is the disclaimer acceptance.
      setDisclaimerAccepted(true);
      track('auth', { screen, method: 'email', result: 'ok' });
      haptic('success');
      return { ok: true };
    },
    [screen, setDisclaimerAccepted, setPendingSignupUserId, setPendingEmail, setLastLink, setConfirmSentAt],
  );
}
