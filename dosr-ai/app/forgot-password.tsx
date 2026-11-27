import React, { useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '../lib/ThemeContext';
import { haptic } from '../lib/haptics';
import { supabase } from '../lib/supabase';
import { authMessage } from '../lib/authErrors';
import { getAuthRedirectUri } from '../lib/authDeepLink';
import { useLastAuthLink } from '../lib/pendingEmail';
import { DosrLogo } from '../components/Brand';
import { PrimaryButton, TextField } from '../components/ui';
import { fonts, SIZE, SPACE } from '../lib/theme';
import { Backdrop } from '../components/Backdrop';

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
      setError(authMessage(authError));
      return;
    }
    setLastLink('recovery'); // an expired reset link then offers a new RESET link, not a sign-up resend
    haptic('success');
    setSent(true);
  };

  const canSubmit = !loading && /\S+@\S+\.\S+/.test(email.trim());

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the Obsidian backdrop sits over it, outside the ScrollView.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={styles.root}>
      {/* The keyboard never covers the button (C4 #4): the same wrapper as sign-in. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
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

            <View style={{ gap: SPACE.md }}>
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
                returnKeyType="go"
                onSubmitEditing={() => canSubmit && void submit()}
              />
              {!!error && (
                <Text style={[styles.errorText, { color: colors.red }]}>{error}</Text>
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
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: SPACE.xl },
  body: { flex: 1, justifyContent: 'center', gap: SPACE.xl },
  head: { alignItems: 'center', gap: SPACE.sm },
  title: { fontSize: SIZE.xl, letterSpacing: -0.6, fontFamily: fonts.extrabold },
  sub: { fontSize: SIZE.md, textAlign: 'center', fontFamily: fonts.regular },
  errorText: {
    fontSize: SIZE.sm,
    textAlign: 'center',
    lineHeight: 17,
    fontFamily: fonts.semibold,
  },
  link: { fontSize: SIZE.sm, textAlign: 'center', fontFamily: fonts.semibold },
});
