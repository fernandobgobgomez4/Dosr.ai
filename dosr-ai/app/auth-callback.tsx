// Landing route for the `dosrai://auth-callback` deep link used by both
// password recovery and signup email verification. SessionContext's
// Linking.useURL() handler is what actually processes the URL and calls
// setSession / setRecoveryPending — this screen just waits for that to
// finish and forwards accordingly. StartupGate is opted out of routing
// while we sit on /auth-callback so it doesn't bounce us to /sign-in
// before the session lands.
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '../lib/ThemeContext';
import { useSession } from '../lib/SessionContext';
import { DosrLogo } from '../components/Brand';

// Give createSessionFromUrl plenty of room to finish. If nothing arrives
// by then the link is almost certainly expired/invalid.
const TIMEOUT_MS = 8000;

// After a session appears, wait a beat before forwarding to '/'. That way
// if `recoveryPending` is arriving on the same URL (setSession fires
// onAuthStateChange slightly before the .then() sets recoveryPending) we
// route to /reset-password instead of flashing the tabs.
const RECOVERY_GRACE_MS = 250;

export default function AuthCallback() {
  const { colors } = useTheme();
  const router = useRouter();
  const { session, recoveryPending } = useSession();
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (recoveryPending) {
      router.replace('/reset-password');
      return;
    }
    if (session) {
      const t = setTimeout(() => router.replace('/'), RECOVERY_GRACE_MS);
      return () => clearTimeout(t);
    }
  }, [session, recoveryPending, router]);

  useEffect(() => {
    const t = setTimeout(() => setTimedOut(true), TIMEOUT_MS);
    return () => clearTimeout(t);
  }, []);

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]}>
      <View style={styles.center}>
        <DosrLogo size={56} accent={colors.em} />
        {timedOut ? (
          <>
            <Text style={[styles.title, { color: colors.white }]}>Link expired</Text>
            <Text style={[styles.sub, { color: colors.mutedHi }]}>
              This link may have expired or already been used. Request a new one from sign in.
            </Text>
            <Pressable
              onPress={() => router.replace('/sign-in')}
              hitSlop={{ top: 14, bottom: 14, left: 12, right: 12 }}
            >
              <Text style={[styles.link, { color: colors.mutedHi }]}>
                Back to <Text style={{ color: colors.em }}>Sign in</Text>
              </Text>
            </Pressable>
          </>
        ) : (
          <Text style={[styles.sub, { color: colors.mutedHi }]}>Signing you in…</Text>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: 24 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  title: { fontSize: 22, fontWeight: '800', letterSpacing: -0.6 },
  sub: { fontSize: 14, textAlign: 'center', maxWidth: 320 },
  link: { fontSize: 13, textAlign: 'center', fontWeight: '600', marginTop: 8 },
});
