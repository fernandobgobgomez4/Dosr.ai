// Sign In — account login backed by Supabase auth.
// signInWithPassword authenticates; on success the persisted session lets the
// startup gate route the user into the app. The four-tab + onboarding flow
// downstream still keys off the locally-stored username (set during sign-up).
// Apple / Google sit above the email form (components/SocialSignIn.tsx, 11-10).
import React, { useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { enterApp } from '../lib/navigation';
import { useTheme } from '../lib/ThemeContext';
import { track } from '../lib/analytics';
import { authMessage } from '../lib/authErrors';
import { haptic } from '../lib/haptics';
import { supabase } from '../lib/supabase';
import { DosrLogo } from '../components/Brand';
import { PrimaryButton, TextField } from '../components/ui';
import { SocialSignIn } from '../components/SocialSignIn';
import { fonts, SIZE, SPACE, TEXT_SCALE_CAP } from '../lib/theme';
import { Backdrop } from '../components/Backdrop';
import { usePersistentState } from '../lib/storage';
import { usePendingEmail } from '../lib/pendingEmail';

export default function SignIn() {
  const { colors } = useTheme();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [, setDisclaimerAccepted] = usePersistentState<boolean>('disclaimerAccepted', false);
  const [error, setError] = useState('');
  // Signed up by email but never confirmed: the error offers the screen that resends the link.
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [, setPendingEmail] = usePendingEmail();

  const submit = async () => {
    if (loading) return;
    setError('');
    setUnconfirmed(false);
    setLoading(true);
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setLoading(false);
    if (authError) {
      haptic('error');
      track('auth', { screen: 'sign_in', method: 'email', result: 'failed' });
      if (/not confirmed/i.test(authError.message)) {
        setUnconfirmed(true);
        setPendingEmail(email.trim());
        setError('Confirm your email first: tap the link we sent you.');
      } else {
        setError(authMessage(authError));
      }
      return;
    }
    // Signing in under the agree line below is the disclaimer acceptance.
    setDisclaimerAccepted(true);
    track('auth', { screen: 'sign_in', method: 'email', result: 'ok' });
    haptic('success');
    enterApp();
  };

  const canSubmit = !loading && email.trim().length > 3 && password.length >= 6;

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the Obsidian backdrop sits over it, outside the ScrollView.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={styles.root}>
      {/* The keyboard never covers Sign in (audit 11-18 #6): same wrapper as sign-up. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <Pressable style={styles.body} onPress={() => Keyboard.dismiss()}>
        <View style={styles.head}>
          <DosrLogo size={56} accent={colors.em} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.title, { color: colors.white }]}>Welcome back</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.sub, { color: colors.mutedHi }]}>Sign in to your DOSR-AI account.</Text>
        </View>

        <View style={{ gap: SPACE.md }}>
          <SocialSignIn mode="sign-in" />
          <TextField
            label="EMAIL"
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            textContentType="username"
            autoComplete="email"
            autoCorrect={false}
          />
          <TextField
            label="PASSWORD"
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            secureTextEntry
            textContentType="password"
            autoComplete="password"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="go"
            onSubmitEditing={() => canSubmit && void submit()}
          />
          {!!error && (
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{
                color: colors.red,
                fontSize: SIZE.sm,
                textAlign: 'center',
                lineHeight: 17,
                fontFamily: fonts.semibold,
              }}
            >
              {error}
            </Text>
          )}
          {unconfirmed && (
            <Pressable onPress={() => router.push('/verify-email')} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} style={{ alignSelf: 'center', minHeight: 36, justifyContent: 'center' }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.link, { color: colors.em }]}>Send a new link</Text>
            </Pressable>
          )}
          <PrimaryButton
            label={loading ? 'Signing in…' : 'Sign in'}
            icon="arrowR"
            onPress={submit}
            disabled={!canSubmit}
          />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 17, color: colors.mutedHi, fontFamily: fonts.regular, textAlign: 'center' }}>
            By signing in you agree to the{' '}
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              onPress={() => router.push('/disclaimer?view=1' as never)}
              style={{ color: colors.em, fontFamily: fonts.semibold }}
            >
              disclaimer
            </Text>
            : a tracking and education tool, not medical advice.
          </Text>
        </View>

        <Pressable onPress={() => router.push('/forgot-password')} hitSlop={{ top: 14, bottom: 14, left: 12, right: 12 }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.link, { color: colors.em }]}>Forgot password?</Text>
        </Pressable>

        {/* No account: onboarding first, the account is made on its last screen (12-06). Back to
            the Welcome they came from, or a fresh onboarding when sign-in is the first screen. */}
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/onboarding'))} hitSlop={{ top: 14, bottom: 14, left: 12, right: 12 }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.link, { color: colors.mutedHi }]}>
            No account? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.em }}>Create one</Text>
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
  link: { fontSize: SIZE.sm, textAlign: 'center', fontFamily: fonts.semibold },
});
