// Email account creation, shared by the sign-up screen and onboarding's "Save your plan" sheet.
//
// E5 (C19, 1.1.3): an email sign-up gets a real, syncing account at once, the anonymous account
// "Not now" already makes (lib/anonAuth.ts), and the email goes onto that same account with
// updateUser. The confirmation link only finishes it: same user id, every row and the RevenueCat id
// stay put, and nothing waits on the inbox. Before this, signUp() returned no session, so nothing
// synced until the link was tapped, and 50 of 61 email sign-ups (Jul-Nov) never got in.
//
// No password here: Supabase lets an anonymous user set one only once the email is confirmed. The
// address is kept per account (SaveProgressSheet's pending email), so once the link lands, Home
// and Settings ask for a password with the same Save your progress sheet.
//
// An email that already has an account is refused (updateUser answers email_exists): never switched
// to. Sign-in for returning users, and the old no-session sign-ups still waiting on a link
// (/verify-email, lib/pendingEmail), are untouched.
import { useCallback } from 'react';
import { supabase } from './supabase';
import { track } from './analytics';
import { haptic } from './haptics';
import { usePersistentState, updatePersistentValue } from './storage';
import { scopedKey } from './localUserId';
import { addEmailToAnonymous, isAnonymous, startAnonymous } from './anonAuth';
import { clearPendingInviteCode } from './referrals';
import { getPendingCreatorCode } from './creatorCode';

export type EmailSignUpResult = { ok: true } | { ok: false; error: string; exists?: boolean };

/** The per-account key SaveProgressSheet reads (usePendingSaveEmail): the address a link went to. */
export const SAVE_EMAIL_KEY = 'saveProgressEmail';

export function useEmailSignUp(screen: 'sign_up' | 'save_plan') {
  const [disclaimerAccepted, setDisclaimerAccepted] = usePersistentState<boolean>('disclaimerAccepted', false);

  return useCallback(
    async (email: string, inviteCode?: string | null): Promise<EmailSignUpResult> => {
      // Tapping the agree line's button is the disclaimer acceptance. Accepted before the account's
      // session lands, so the launch gate never jumps to /disclaimer and takes the plan with it
      // (the order SavePlanSheet's sign-in and "Not now" use).
      if (!disclaimerAccepted) setDisclaimerAccepted(true);
      const fail = (error: string, exists = false): EmailSignUpResult => {
        haptic('error');
        track('auth', { screen, method: 'email', result: 'failed' });
        return exists ? { ok: false, error, exists } : { ok: false, error };
      };
      let { data: { session } } = await supabase.auth.getSession();
      // A saved account is already signed in: nothing to create (these screens don't show then).
      if (session && !isAnonymous(session)) return fail('You’re already signed in.');
      if (!session) {
        // A friend's or creator's code rides in the new account's metadata, as signUp carried it
        // (migrations 0030 / 0040 file it when the account is created).
        const creatorCode = await getPendingCreatorCode();
        const meta = { ...(inviteCode ? { referral_code: inviteCode } : {}), ...(creatorCode ? { creator_code: creatorCode } : {}) };
        const r = await startAnonymous(Object.keys(meta).length ? meta : undefined, true);
        if (!r.ok) {
          if (!disclaimerAccepted) setDisclaimerAccepted(false); // no account: the agree tap didn't happen
          return fail(r.error);
        }
        if (inviteCode) clearPendingInviteCode();
        session = (await supabase.auth.getSession()).data.session;
      }
      const userId = session?.user?.id;
      if (!userId) return fail('Couldn’t start your account. Try again in a moment.');
      // The account now exists and syncs. A retry after an error below reuses it (no second account).
      const r = await addEmailToAnonymous(email, true);
      if (!r.ok) return r.exists ? fail('That email already has an account. Sign in instead.', true) : fail(r.error);
      updatePersistentValue<string>(scopedKey(SAVE_EMAIL_KEY, userId), () => email.trim(), '');
      track('auth', { screen, method: 'email', result: 'ok' });
      haptic('success');
      return { ok: true };
    },
    [screen, disclaimerAccepted, setDisclaimerAccepted],
  );
}
