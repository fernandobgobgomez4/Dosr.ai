import React, { useState } from 'react';
import { Keyboard, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '../lib/ThemeContext';
import { haptic } from '../lib/haptics';
import { supabase } from '../lib/supabase';
import { getAuthRedirectUri } from '../lib/authDeepLink';
import { useLastAuthLink } from '../lib/pendingEmail';
import { DosrLogo } from '../components/Brand';
import { PrimaryButton, TextField } from '../components/ui';
import { fonts } from '../lib/theme';

export default function ForgotPassword() {
  const { colors } = useTheme();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [, setLastLink] = useLastAuthLink();

  const submit = async () => {
    if (loading) return;
    setError('');
    setLoading(true);
    const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: getAuthRedirectUri(),
    });
    setLoading(false);
    if (authError) {
      haptic('error');
      setError(authError.message);
      return;
    }
    setLastLink('recovery'); // an expired reset link then offers a new RESET link, not a sign-up resend
    haptic('success');
    setSent(true);
  };

  const canSubmit = !loading && /\S+@\S+\.\S+/.test(email.trim());

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]}>
      <Pressable style={styles.body} onPress={() => Keyboard.dismiss()}>
        {!sent ? (
          <>
            <View style={styles.head}>
              <DosrLogo size={56} accent={colors.em} />
              <Text style={[styles.title, { color: colors.white }]}>Reset password</Text>
              <Text style={[styles.sub, { color: colors.mutedHi }]}>
                Enter your email and we&apos;ll send a reset link.
              </Text>
            </View>

            <View style={{ gap: 12 }}>
              <TextField
                label="EMAIL"
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                textContentType="username"
                autoComplete="username"
                autoCorrect={false}
                autoFocus
              />
              {!!error && (
                <Text style={styles.errorText}>{error}</Text>
              )}
              <PrimaryButton
                label={loading ? 'Sending…' : 'Send reset link'}
                icon="arrowR"
                onPress={submit}
                disabled={!canSubmit}
              />
            </View>
          </>
        ) : (
          <View style={styles.head}>
            <DosrLogo size={56} accent={colors.em} />
            <Text style={[styles.title, { color: colors.white }]}>Check your inbox</Text>
            <Text style={[styles.sub, { color: colors.mutedHi }]}>
              If an account exists for that email, we&apos;ve sent a reset link.
            </Text>
          </View>
        )}

        <Pressable
          onPress={() => router.replace('/sign-in')}
          hitSlop={{ top: 14, bottom: 14, left: 12, right: 12 }}
        >
          <Text style={[styles.link, { color: colors.mutedHi }]}>
            Back to <Text style={{ color: colors.em }}>Sign in</Text>
          </Text>
        </Pressable>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: 24 },
  body: { flex: 1, justifyContent: 'center', gap: 24 },
  head: { alignItems: 'center', gap: 8 },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.6, fontFamily: fonts.extrabold },
  sub: { fontSize: 14, textAlign: 'center', fontFamily: fonts.regular },
  errorText: {
    color: '#ef4444',
    fontSize: 12.5,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 17,
    fontFamily: fonts.semibold,
  },
  link: { fontSize: 13, textAlign: 'center', fontWeight: '600', fontFamily: fonts.semibold },
});
