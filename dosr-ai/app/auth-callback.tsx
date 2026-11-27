// Landing route for the `dosrai://auth-callback` deep link used by both
// password recovery and signup email verification. SessionContext's
// Linking.useURL() handler is what actually processes the URL and calls
// setSession / setRecoveryPending — this screen just waits for that to
// finish and forwards accordingly. StartupGate is opted out of routing
// while we sit on /auth-callback so it doesn't bounce us to /sign-in
// before the session lands.
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '../lib/ThemeContext';
import { useSession } from '../lib/SessionContext';
import { useLastAuthLink, usePendingEmail } from '../lib/pendingEmail';
import { DosrLogo } from '../components/Brand';
import { fonts, SIZE, SPACE } from '../lib/theme';
import { Backdrop } from '../components/Backdrop';

// Give createSessionFromUrl plenty of room to finish. If nothing arrives
// by then the link is almost certainly expired/invalid.
const TIMEOUT_MS = 8000;

// After a session appears, wait a beat before forwarding to '/'. That way
// if `recoveryPending` is arriving on the same URL (setSession fires
// onAuthStateChange slightly before the .then() sets recoveryPending) we
// route to /reset-password instead of flashing the tabs.
const RECOVERY_GRACE_MS = 250;

// Long enough to read the confirmation, short enough not to nag. Only ever
// applied to the signup-confirmation case; recovery and plain session arrivals
// keep the 250ms grace.
const CONFIRMED_DWELL_MS = 1600;

export default function AuthCallback() {
  const { colors } = useTheme();
  const router = useRouter();
  const { session, recoveryPending, emailConfirmed, authLinkFailed } = useSession();
  const [pendingEmail, , pendingHydrated] = usePendingEmail();
  const [lastLink] = useLastAuthLink();
  // The expired link was a password reset: offer a new reset link, never a sign-up resend.
  const wasReset = lastLink === 'recovery';
  const offerResend = !!pendingEmail && !wasReset;
  const [timedOut, setTimedOut] = useState(false);

  // Was a signup awaiting confirmation when this screen opened?
  //
  // Captured ONCE, from the first hydrated read, and deliberately during
  // render rather than in an effect: SessionContext clears `dosr_pendingEmail`
  // in its own effect the moment a confirmed session lands, and the ordering
  // between that and anything here is not guaranteed. Reading the live value
  // later would report false and swallow the success state. Latching the first
  // hydrated value is what makes "this was the confirmation moment" answerable
  // after the flag it depends on has already been cleared.
  const awaitedConfirmationRef = useRef<boolean | null>(null);
  if (awaitedConfirmationRef.current === null && pendingHydrated) {
    awaitedConfirmationRef.current = !!pendingEmail;
  }

  // The confirmation moment itself — not merely "a confirmed session exists",
  // which is also true for every ordinary sign-in that lands here.
  const showConfirmed =
    !!session && emailConfirmed && !recoveryPending && awaitedConfirmationRef.current === true;

  useEffect(() => {
    if (recoveryPending) {
      router.replace('/reset-password');
      return;
    }
    if (session) {
      const t = setTimeout(
        () => router.replace('/'),
        showConfirmed ? CONFIRMED_DWELL_MS : RECOVERY_GRACE_MS,
      );
      return () => clearTimeout(t);
    }
    // recoveryPending stays in the deps: if it arrives mid-dwell the effect
    // re-runs, clears this timeout, and routes to /reset-password instead.
  }, [session, recoveryPending, showConfirmed, router]);

  // A link Supabase already marked as expired/used carries `error=` instead of tokens: say so
  // now, not after 8 s of "Signing you in" (audit 11-18 #14). SessionContext reads every
  // incoming link (cold and warm opens); a second useURL() here would miss warm ones.
  const linkFailed = authLinkFailed;
  useEffect(() => {
    if (linkFailed) {
      setTimedOut(true);
      return;
    }
    const t = setTimeout(() => setTimedOut(true), TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [linkFailed]);

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the Obsidian backdrop sits over it, outside the ScrollView.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={styles.root}>
      <View style={styles.center}>
        <DosrLogo size={56} accent={colors.em} />
        {/* `!session` guards the timeout: this branch outranks showConfirmed,
            so without it a session landing inside the last CONFIRMED_DWELL_MS
            before TIMEOUT_MS would overwrite "You're confirmed" with "Link
            expired" mid-read — on a confirmation that actually worked. A
            session existing at all means the callback did its job, and the
            effect above is already routing away. */}
        {!session && timedOut ? (
          <>
            <Text style={[styles.title, { color: colors.white }]}>Link expired</Text>
            <Text style={[styles.sub, { color: colors.mutedHi }]}>
              {offerResend || wasReset
                ? 'This link may have expired or already been used. Send yourself a new one.'
                : 'This link may have expired or already been used. Sign in, or ask for a new link from there.'}
            </Text>
            {/* Waiting on a confirmation: straight to the screen that can resend it (audit 11-18 #2). */}
            <Pressable
              onPress={() => router.replace(wasReset ? '/forgot-password' : offerResend ? '/verify-email' : '/sign-in')}
              hitSlop={{ top: 14, bottom: 14, left: 12, right: 12 }}
            >
              <Text style={[styles.link, { color: colors.mutedHi }]}>
                {offerResend || wasReset ? <Text style={{ color: colors.em }}>{wasReset ? 'Send a new reset link' : 'Send a new link'}</Text> : <>Back to <Text style={{ color: colors.em }}>Sign in</Text></>}
              </Text>
            </Pressable>
          </>
        ) : showConfirmed ? (
          <>
            <Text style={[styles.title, { color: colors.white }]}>You&apos;re confirmed</Text>
            <Text style={[styles.sub, { color: colors.mutedHi }]}>
              Backing up your logs now.
            </Text>
          </>
        ) : (
          <Text style={[styles.sub, { color: colors.mutedHi }]}>Signing you in…</Text>
        )}
      </View>
    </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: SPACE.xl },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACE.md },
  title: { fontSize: SIZE.xl, letterSpacing: -0.6, fontFamily: fonts.extrabold },
  sub: { fontSize: SIZE.md, textAlign: 'center', maxWidth: 320, fontFamily: fonts.regular },
  link: { fontSize: SIZE.sm, textAlign: 'center', marginTop: SPACE.sm, fontFamily: fonts.semibold },
});
