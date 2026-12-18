// Sign in with Apple + Google (11-10, build 28 / 1.0.5).
//
// Both are NATIVE sheets that hand back an ID token, which Supabase swaps for a
// session with signInWithIdToken. No web redirect, no deep link. The session
// that lands is an ordinary Supabase session, so everything downstream is the
// same path an email user takes after signInWithPassword: SessionContext's
// onAuthStateChange picks it up, useLocalUserId switches the storage namespace,
// RevenueCat logs in on the session change, the cloud pulls run, and the
// StartupGate in app/_layout.tsx sends a not-yet-onboarded account to
// /onboarding. Provider emails arrive already verified (email_confirmed_at is
// set), so verify-email and its banner never show for these accounts.
//
// Apple: a random nonce goes to Apple SHA-256 hashed; the raw one goes to
// Supabase, which hashes it and checks it against the token. Apple sends the
// person's name ONLY on the very first authorisation, and never inside the
// token, so it is written to user_metadata.full_name here (Google's token
// carries the name and Supabase fills full_name itself). With "Hide my email"
// the address is an @privaterelay.appleid.com relay; nothing in the app needs
// the real one.
//
// The native modules are required lazily so the web build (`expo start --web`,
// used to check layout) never loads them, and older native builds without them
// can still run this JS (the buttons just don't render: see socialAvailable).
//
// Client IDs come from EXPO_PUBLIC_ env vars (.env locally, EAS env for builds).
// They are not secrets, but they are per-environment, so they stay out of code.
import { Platform } from 'react-native';
import { supabase } from './supabase';
import { IDENTITY_TAKEN, isAnonymous } from './anonAuth';

export type SocialResult =
  | { status: 'ok' }
  | { status: 'cancelled' }
  | { status: 'error'; message: string };

const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '';
const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '';

// Is the native module in THIS binary? A JS update can reach a build that
// predates these packages; requiring a missing native module throws.
// E6 / C110: an anonymous account (Save your plan's "Not now") LINKS the identity to the same user, so
// nothing moves. An identity that already belongs to another account is refused, never switched to:
// switching would strand this phone's progress (lib/anonAuth.ts).
// `link` (Save your progress): link only, never sign in. With no readable anonymous session (a failed
// refresh, a dropped connection) it stops with an error instead of falling through to a sign-in that
// would leave this phone's progress behind.
async function idTokenAuth(creds: { provider: 'apple' | 'google'; token: string; nonce?: string }, link: boolean): Promise<SocialResult> {
  const { data, error: sessionError } = await supabase.auth.getSession();
  if (link && (sessionError || !isAnonymous(data.session)))
    return { status: 'error', message: 'Couldn’t reach your account just now. Check your connection and try again.' };
  if (isAnonymous(data.session)) {
    const { error } = await supabase.auth.linkIdentity(creds);
    if (!error) return { status: 'ok' };
    if (error.code === 'identity_already_exists') return { status: 'error', message: IDENTITY_TAKEN };
    if (error.code === 'manual_linking_disabled') return { status: 'error', message: 'Saving with Apple or Google isn’t switched on yet. Try email for now.' };
    return { status: 'error', message: error.message };
  }
  const { error } = await supabase.auth.signInWithIdToken(creds);
  return error ? { status: 'error', message: error.message } : { status: 'ok' };
}

function tryRequire<T>(name: 'apple' | 'google'): T | null {
  try {
    // Lazy on purpose (see header): a static import would load the native module at startup.
    return name === 'apple'
      ? // eslint-disable-next-line @typescript-eslint/no-require-imports
        (require('expo-apple-authentication') as T)
      : // eslint-disable-next-line @typescript-eslint/no-require-imports
        (require('@react-native-google-signin/google-signin') as T);
  } catch {
    return null;
  }
}

type AppleModule = typeof import('expo-apple-authentication');
type GoogleModule = typeof import('@react-native-google-signin/google-signin');

// Apple's module, for its native button. Null off iOS or in a binary without it.
export function appleModule(): AppleModule | null {
  return Platform.OS === 'ios' ? tryRequire<AppleModule>('apple') : null;
}

// Apple shows on iOS only (Apple's own button, Apple's own sheet). Google shows
// wherever its client IDs are set. App Store rule 4.8: on iOS, Apple must be
// offered wherever Google is, so Google on iOS requires Apple too.
export async function socialAvailable(): Promise<{ apple: boolean; google: boolean }> {
  if (Platform.OS === 'web') return { apple: false, google: false };
  let apple = false;
  if (Platform.OS === 'ios') {
    const mod = tryRequire<AppleModule>('apple');
    try {
      apple = !!mod && (await mod.isAvailableAsync());
    } catch {
      apple = false;
    }
  }
  const googleConfigured =
    !!GOOGLE_WEB_CLIENT_ID && (Platform.OS !== 'ios' || !!GOOGLE_IOS_CLIENT_ID) && !!tryRequire<GoogleModule>('google');
  const google = googleConfigured && (Platform.OS !== 'ios' || apple);
  return { apple, google };
}

// ── Apple ──────────────────────────────────────────────────────────────────
export async function signInWithApple(link = false): Promise<SocialResult> {
  const Apple = tryRequire<AppleModule>('apple');
  if (!Apple) return { status: 'error', message: 'Sign in with Apple needs the latest app update.' };
  const Crypto = await import('expo-crypto');

  const rawNonce = Crypto.randomUUID() + Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);

  let credential: Awaited<ReturnType<AppleModule['signInAsync']>>;
  try {
    credential = await Apple.signInAsync({
      requestedScopes: [
        Apple.AppleAuthenticationScope.FULL_NAME,
        Apple.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
  } catch (e: unknown) {
    if ((e as { code?: string })?.code === 'ERR_REQUEST_CANCELED') return { status: 'cancelled' };
    return { status: 'error', message: errText(e, 'Apple sign-in did not finish. Try again.') };
  }
  if (!credential.identityToken) {
    return { status: 'error', message: 'Apple did not return a sign-in token. Try again.' };
  }

  const res = await idTokenAuth({ provider: 'apple', token: credential.identityToken, nonce: rawNonce }, link);
  if (res.status !== 'ok') return res;

  // First authorisation only: keep the name Apple will never send again.
  // Best-effort; a missing name just means onboarding's name field starts blank.
  const fullName = [credential.fullName?.givenName, credential.fullName?.familyName]
    .filter(Boolean)
    .join(' ')
    .trim();
  // Awaited (one quick call) so onboarding, which mounts next, already sees it.
  if (fullName) {
    const { error: e } = await supabase.auth.updateUser({
      data: { full_name: fullName, given_name: credential.fullName?.givenName ?? '' },
    });
    if (e) console.warn('[auth] apple name save failed:', e.message);
  }
  return { status: 'ok' };
}

// ── Google ─────────────────────────────────────────────────────────────────
let googleConfigured = false;

function configureGoogle(G: GoogleModule) {
  if (googleConfigured) return;
  G.GoogleSignin.configure({
    // The web client ID makes the returned idToken's audience one Supabase knows.
    webClientId: GOOGLE_WEB_CLIENT_ID,
    ...(Platform.OS === 'ios' ? { iosClientId: GOOGLE_IOS_CLIENT_ID } : {}),
    scopes: ['email', 'profile'],
  });
  googleConfigured = true;
}

export async function signInWithGoogle(link = false): Promise<SocialResult> {
  const G = tryRequire<GoogleModule>('google');
  if (!G || !GOOGLE_WEB_CLIENT_ID) {
    return { status: 'error', message: 'Google sign-in is not set up in this build.' };
  }
  configureGoogle(G);

  let idToken: string | null = null;
  try {
    if (Platform.OS === 'android') await G.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const res = await G.GoogleSignin.signIn();
    if (!G.isSuccessResponse(res)) return { status: 'cancelled' };
    idToken = res.data.idToken;
  } catch (e: unknown) {
    if (G.isErrorWithCode(e)) {
      if (e.code === G.statusCodes.SIGN_IN_CANCELLED) return { status: 'cancelled' };
      if (e.code === G.statusCodes.IN_PROGRESS) return { status: 'cancelled' };
      if (e.code === G.statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        return { status: 'error', message: 'Google Play services is needed for Google sign-in.' };
      }
    }
    return { status: 'error', message: errText(e, 'Google sign-in did not finish. Try again.') };
  }
  if (!idToken) return { status: 'error', message: 'Google did not return a sign-in token. Try again.' };

  // No nonce: Google's iOS SDK puts its own in the token, which is why the
  // Supabase Google provider has "Skip nonce check" on.
  return idTokenAuth({ provider: 'google', token: idToken }, link);
}

// Forget the Google account on this phone so the next "Continue with Google"
// shows the account picker again instead of silently reusing the last one.
// Called on sign-out and account deletion. Never throws.
export async function signOutSocial(): Promise<void> {
  if (Platform.OS === 'web') return;
  const G = tryRequire<GoogleModule>('google');
  if (!G || !GOOGLE_WEB_CLIENT_ID) return;
  try {
    configureGoogle(G);
    await G.GoogleSignin.signOut();
  } catch {
    // not signed in with Google — nothing to forget
  }
}

// The first name a provider gave us, for onboarding's name field. '' when none
// (Apple after the first authorisation, or a name the person withheld).
export function providerFirstName(meta: Record<string, unknown> | undefined): string {
  if (!meta) return '';
  const given = typeof meta.given_name === 'string' ? meta.given_name.trim() : '';
  if (given) return given;
  const full =
    (typeof meta.full_name === 'string' && meta.full_name) || (typeof meta.name === 'string' && meta.name) || '';
  return full.trim().split(/\s+/)[0] ?? '';
}

function errText(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}
