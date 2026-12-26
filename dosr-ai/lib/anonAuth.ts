// Anonymous accounts (E6 / C110, 12-17). "Not now" on Save your plan makes a Supabase session with no
// email (signInAnonymously), so someone who skips the account ask still gets everything an account
// gives: sync, the coach, purchases, a creator code filed at once (creator_redeem's 3-day window starts
// here). Saving it later never moves data: Apple / Google LINK their identity to this same user
// (linkIdentity, lib/socialAuth.ts) and email is added to it (updateUser), so the user id, every row,
// and the RevenueCat app user id (= the Supabase id, lib/RevenueCatContext) all stay the same.
//
// What's lost: an anonymous account has no way back in. Sign out, delete the app, or change phones
// without saving it, and it's gone (the server keeps the orphan until Supabase's anonymous cleanup).
// Sign-out warns first (components/settings/Account.tsx); Settings and a Home card a week in offer to save it.
//
// Dashboard (his steps): Authentication → Sign In / Providers → "Allow anonymous sign-ins" ON, and
// "Allow manual linking" ON (linkIdentity needs it); Rate limits → anonymous sign-ins 30 an hour per IP.
import { useSession } from './SessionContext';
import { supabase } from './supabase';
import { getAuthRedirectUri } from './authDeepLink';
import { authMessage } from './authErrors';
import { track } from './analytics';
import type { Session } from '@supabase/supabase-js';

export const isAnonymous = (s: Session | null | undefined): boolean => s?.user?.is_anonymous === true;

/** True while the signed-in account is anonymous (not saved to Apple, Google or a confirmed email). */
export function useIsAnonymous(): boolean {
  const { session } = useSession();
  return isAnonymous(session);
}

/**
 * "Not now": an account with no email. Never throws. `data` rides in the new account's metadata (an
 * invite or creator code, lib/emailSignUp). `quiet`: the email sign-up's first step, tracked there as
 * an email sign-up, not as a "Not now".
 */
export async function startAnonymous(data?: Record<string, string>, quiet = false): Promise<{ ok: true } | { ok: false; error: string; code?: string }> {
  try {
    const { error } = await supabase.auth.signInAnonymously(data ? { options: { data } } : undefined);
    if (error) {
      if (!quiet) track('auth', { screen: 'save_plan', method: 'anonymous', result: 'failed' });
      // Switched off on the server (his dashboard step not done yet), or rate-limited.
      return {
        ok: false,
        code: error.code,
        error:
          error.code === 'anonymous_provider_disabled'
            ? 'Saving without an account isn’t available yet. Use Apple, Google or email for now.'
            : authMessage(error),
      };
    }
    if (!quiet) track('auth', { screen: 'save_plan', method: 'anonymous', result: 'ok' });
    return { ok: true };
  } catch {
    return { ok: false, error: 'No connection. Try again in a moment.' };
  }
}

/**
 * Save an anonymous account with an email: Supabase sends a confirmation link to it. Once tapped, the
 * account is no longer anonymous (same id). A password can only be set after that (Supabase's rule for
 * anonymous users), so the Save card asks for one then (`setAccountPassword`).
 */
export async function addEmailToAnonymous(email: string, quiet = false): Promise<{ ok: true } | { ok: false; error: string; exists?: boolean }> {
  let error;
  try {
    ({ error } = await supabase.auth.updateUser({ email: email.trim() }, { emailRedirectTo: getAuthRedirectUri() }));
  } catch {
    return { ok: false, error: 'No connection. Try again in a moment.' };
  }
  if (!error) {
    if (!quiet) track('auth', { screen: 'save_progress', method: 'email', result: 'ok' });
    return { ok: true };
  }
  if (!quiet) track('auth', { screen: 'save_progress', method: 'email', result: 'failed' });
  if (error.code === 'email_exists' || /already (been )?registered/i.test(error.message))
    return {
      ok: false,
      exists: true,
      error: 'That email already has a DOSR-AI account. This one stays as it is: use another email, or Apple / Google.',
    };
  return { ok: false, error: authMessage(error) };
}

export async function setAccountPassword(password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await supabase.auth.updateUser({ password });
  return error ? { ok: false, error: authMessage(error) } : { ok: true };
}

/** The message for an Apple / Google identity that already belongs to another account (never switched to silently). */
export const IDENTITY_TAKEN =
  'That account is already used by another DOSR-AI account. Nothing changed here: this phone’s progress stays put. Save it with a different sign-in, or sign out (this progress is lost) and sign in to that one.';
