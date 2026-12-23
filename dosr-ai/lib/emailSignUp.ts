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
// to. If the email step fails, an account this call made is signed out again (local only: it holds
// nothing yet), so the screen is back to no session: the plan stays in the signed-out bucket for the
// next try, sign-in and Apple / Google sign into a returning account as before, and "Not now" makes
// its own. A creator code it may have filed meanwhile is put back on the phone. An invite code is
// filed only once the email step worked. Sign-in for returning users, and the old no-session sign-ups still waiting on a link
// (/verify-email, lib/pendingEmail), are untouched.
import { useCallback } from 'react';
import { supabase } from './supabase';
import { track } from './analytics';
import { haptic } from './haptics';
import { usePersistentState, updatePersistentValue } from './storage';
import { scopedKey } from './localUserId';
import { addEmailToAnonymous, isAnonymous, startAnonymous } from './anonAuth';
import { clearPendingInviteCode, redeemInviteCode } from './referrals';
import { getPendingCreatorCode, getPendingCreatorHandle, restorePendingCreatorCode } from './creatorCode';

export type EmailSignUpResult = { ok: true } | { ok: false; error: string; exists?: boolean };

/** The per-account key SaveProgressSheet reads (usePendingSaveEmail): the address a link went to. */
export const SAVE_EMAIL_KEY = 'saveProgressEmail';

// While an email sign-up runs, the launch gate holds still (app/_layout.tsx): the new session lands
// before the email step answers, and the gate would otherwise move /sign-up on to /onboarding, so a
// refusal ("already has an account") would never be seen.
let inFlight = false;
export const isEmailSignUpInFlight = () => inFlight;

export function useEmailSignUp(screen: 'sign_up' | 'save_plan') {
  const [disclaimerAccepted, setDisclaimerAccepted] = usePersistentState<boolean>('disclaimerAccepted', false);

  return useCallback(
    async (email: string, inviteCode?: string | null): Promise<EmailSignUpResult> => {
      inFlight = true;
      try {
        return await run(email, inviteCode);
      } finally {
        inFlight = false;
      }
    },
    // run is recreated with these each render
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [screen, disclaimerAccepted, setDisclaimerAccepted],
  );

  async function run(email: string, inviteCode?: string | null): Promise<EmailSignUpResult> {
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
      let made = false;
      const creatorCode = await getPendingCreatorCode();
      const creatorHandle = creatorCode ? await getPendingCreatorHandle() : null;
      if (!session) {
        const r = await startAnonymous(undefined, true);
        if (!r.ok) {
          if (!disclaimerAccepted) setDisclaimerAccepted(false); // no account: the agree tap didn't happen
          return fail(r.error.startsWith('Saving without') ? 'Email sign-up isn’t available right now. Use Apple or Google.' : r.error);
        }
        made = true;
        session = (await supabase.auth.getSession()).data.session;
      }
      const userId = session?.user?.id ?? '';
      const r = userId ? await addEmailToAnonymous(email, true) : ({ ok: false, error: 'Couldn’t start your account. Try again in a moment.' } as const);
      if (!r.ok) {
        if (made) {
          await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
          if (creatorCode && !(await getPendingCreatorCode())) await restorePendingCreatorCode(creatorCode, creatorHandle);
          if (!disclaimerAccepted) setDisclaimerAccepted(false);
        }
        return 'exists' in r && r.exists ? fail('That email already has an account. Sign in instead.', true) : fail(r.error);
      }
      // A friend's invite code is filed now (the Apple / Google way): the account is real and keeps the
      // email. Fire and forget; kept for a retry only if the call never got through.
      if (inviteCode)
        redeemInviteCode(inviteCode)
          .then(({ result }) => {
            if (result !== 'offline') clearPendingInviteCode();
          })
          .catch(() => {});
      updatePersistentValue<string>(scopedKey(SAVE_EMAIL_KEY, userId), () => email.trim(), '');
      track('auth', { screen, method: 'email', result: 'ok' });
      haptic('success');
      return { ok: true };
  }
}
