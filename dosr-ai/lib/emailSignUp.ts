// Email account creation, shared by the sign-up screen and onboarding's "Save your plan" sheet.
//
// E5 (C19, 1.1.2): an email sign-up gets a real, syncing account at once, the anonymous account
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
// its own. Invite and creator codes are filed only once the email step worked (never on a dropped
// account). A refused email still leaves a short-lived anonymous user on the server (migration
// 0041's 30-day cleanup of empty anonymous accounts, once it's scheduled). Sign-in for returning users, and the old no-session sign-ups still waiting on a link
// (/verify-email, lib/pendingEmail), are untouched.
import { useCallback } from 'react';
import { supabase } from './supabase';
import { track } from './analytics';
import { haptic } from './haptics';
import { usePersistentState, updatePersistentValue } from './storage';
import { scopedKey } from './localUserId';
import { addEmailToAnonymous, isAnonymous, startAnonymous } from './anonAuth';
import { clearPendingInviteCode, redeemInviteCode } from './referrals';
import { settleCreatorCode } from './creatorCode';
import { isEmailSignUpInFlight, setEmailSignUpInFlight } from './authFlight';
import { dropLocalSession } from './localSession';

export type EmailSignUpResult = { ok: true } | { ok: false; error: string; exists?: boolean };

/** The per-account key SaveProgressSheet reads (usePendingSaveEmail): the address a link went to. */
export const SAVE_EMAIL_KEY = 'saveProgressEmail';

export function useEmailSignUp(screen: 'sign_up' | 'save_plan') {
  const [disclaimerAccepted, setDisclaimerAccepted] = usePersistentState<boolean>('disclaimerAccepted', false);

  return useCallback(
    async (email: string, inviteCode?: string | null): Promise<EmailSignUpResult> => {
      // The launch gate holds and creator codes wait while this runs (lib/authFlight).
      if (isEmailSignUpInFlight()) return { ok: false, error: 'One sec…' };
      setEmailSignUpInFlight(true);
      let res: EmailSignUpResult;
      try {
        res = await run(email, inviteCode);
      } finally {
        setEmailSignUpInFlight(false);
      }
      // The account stands: file a creator code typed before it (held back while it ran).
      if (res.ok) {
        const { data } = await supabase.auth.getSession();
        void settleCreatorCode(data.session?.user?.id ?? null);
      }
      return res;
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
      if (!session) {
        const r = await startAnonymous(undefined, true);
        if (!r.ok) {
          if (!disclaimerAccepted) setDisclaimerAccepted(false); // no account: the agree tap didn't happen
          return fail(r.code === 'anonymous_provider_disabled' ? 'Email sign-up isn’t available right now. Use Apple or Google.' : r.error);
        }
        made = true;
        session = (await supabase.auth.getSession()).data.session;
      }
      const userId = session?.user?.id ?? '';
      const r = userId ? await addEmailToAnonymous(email, true) : ({ ok: false, error: 'Couldn’t start your account. Try again in a moment.' } as const);
      if (!r.ok) {
        if (made) {
          // Off this phone without asking the server (offline, signOut removes nothing), then a
          // best-effort server logout. The disclaimer goes back only once the session is gone.
          const token = session?.access_token;
          await dropLocalSession();
          if (token) void supabase.auth.admin.signOut(token).catch(() => undefined);
          const gone = !(await supabase.auth.getSession()).data.session;
          if (gone && !disclaimerAccepted) setDisclaimerAccepted(false);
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
