// Plain words for the handful of Supabase auth errors people actually hit (C4 #31). Supabase's
// own strings ("Invalid login credentials", "Network request failed", "email rate limit
// exceeded") were shown as-is. Anything not listed keeps its original message.
// `where`: only reset-password talks about a reset link; elsewhere an expired session is generic.
export function authMessage(err: { message?: string; status?: number } | null | undefined, where: 'reset' | 'other' = 'other'): string {
  const m = err?.message ?? '';
  if (/network request failed|failed to fetch|fetch failed|network error|load failed/i.test(m)) {
    return "No connection. Try again when you're online.";
  }
  if (err?.status === 429 || /rate limit|too many requests/i.test(m)) {
    return 'Too many tries in a row. Wait a minute, then try again.';
  }
  if (/invalid login credentials/i.test(m)) return "That email and password don't match. Try again, or reset your password.";
  if (/already registered|already been registered/i.test(m)) return 'That email already has an account. Sign in instead.';
  if (/password should be at least|password is too short/i.test(m)) return 'Use at least 6 characters for your password.';
  if (/unable to validate email|invalid email|email address .* is invalid/i.test(m)) return "That email doesn't look right. Check it and try again.";
  if (/should be different from the old password|same password/i.test(m)) return 'Pick a different password from your current one.';
  if (/auth session missing|session.*expired|token.*(expired|invalid)/i.test(m)) {
    return where === 'reset' ? 'This link has expired. Ask for a new reset link.' : 'Your session ran out. Sign in again.';
  }
  return m || 'Something went wrong. Try again.';
}
