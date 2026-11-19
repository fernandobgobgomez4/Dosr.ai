// Auth deep-link handling for standalone (App Store / TestFlight) builds.
//
// Flow: signUp is called with `emailRedirectTo: getAuthRedirectUri()`. Supabase
// emails a verification link; tapping it verifies the address server-side and
// redirects to `dosrai://auth-callback#access_token=…&refresh_token=…` (the
// implicit flow — our client uses the default flowType, tokens land in the URL
// fragment). The app receives that deep link, we extract the tokens and call
// `supabase.auth.setSession`, which signs the user in and fires
// onAuthStateChange so the rest of the app (SessionContext) updates.
//
// Password recovery uses the same deep-link path but Supabase appends
// `type=recovery` to the URL. createSessionFromUrl surfaces that type so
// SessionContext can set recoveryPending, and the startup gate routes to
// /reset-password instead of the tabs.
//
// The custom URL scheme `dosrai` is declared in app.json (`expo.scheme`),
// which Expo turns into the iOS CFBundleURLTypes / Android intent-filter at
// prebuild/EAS-build time. This does NOT work in Expo Go (which owns the
// `exp://` scheme) — it requires a standalone/dev build.
import * as Linking from 'expo-linking';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

// The deep link Supabase redirects back to after the user taps the email link.
// In a standalone build this resolves to `dosrai://auth-callback`.
export function getAuthRedirectUri(): string {
  return Linking.createURL('auth-callback');
}

// Pull key/value pairs from BOTH the query string (?a=b) and the URL fragment
// (#a=b). Supabase's implicit-flow links return tokens in the fragment, which
// Linking.parse() doesn't expose — so we parse the raw URL ourselves.
export function extractParams(url: string): Record<string, string> {
  const out: Record<string, string> = {};
  const add = (segment?: string) => {
    if (!segment) return;
    for (const pair of segment.split('&')) {
      if (!pair) continue;
      const eq = pair.indexOf('=');
      const key = eq >= 0 ? pair.slice(0, eq) : pair;
      const val = eq >= 0 ? pair.slice(eq + 1) : '';
      try {
        out[decodeURIComponent(key)] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  };
  const hash = url.indexOf('#');
  const q = url.indexOf('?');
  if (q >= 0) add(url.slice(q + 1, hash >= 0 ? hash : undefined));
  if (hash >= 0) add(url.slice(hash + 1));
  return out;
}

// Complete the auth flow from an incoming deep-link URL.
//   • Returns { session, type } when the URL carried valid tokens. `type` is
//     the Supabase-appended token kind ('recovery', 'signup', etc.) or null.
//   • Returns null when the URL has no auth payload (a normal app deep link).
//   • Throws on an explicit auth error (e.g. an expired/invalid link) so the
//     caller can surface it.
//
// Two payload shapes are supported so the same handler works whether Supabase
// is configured for the implicit flow (tokens land in the URL fragment as
// access_token/refresh_token) or the PKCE flow (a single `code` arrives in
// the query and is traded for a session via exchangeCodeForSession).
/** True when Supabase sent the user back with an error instead of tokens (expired / used link). */
export function urlHasAuthError(url: string | null | undefined): boolean {
  if (!url) return false;
  const p = extractParams(url);
  return !!(p.error || p.error_code);
}

export async function createSessionFromUrl(
  url: string,
): Promise<{ session: Session | null; type: string | null } | null> {
  const params = extractParams(url);

  if (params.error || params.error_code) {
    throw new Error(params.error_description || params.error_code || params.error);
  }

  const { access_token, refresh_token, code, type = null } = params;

  if (access_token && refresh_token) {
    const { data, error } = await supabase.auth.setSession({ access_token, refresh_token });
    if (error) throw error;
    return { session: data.session, type };
  }

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return { session: data.session, type };
  }

  return null;
}
