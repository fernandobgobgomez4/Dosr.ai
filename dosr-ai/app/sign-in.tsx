// Sign In — account login backed by Supabase auth.
// signInWithPassword authenticates; on success the persisted session lets the
// startup gate route the user into the app. The four-tab + onboarding flow
// downstream still keys off the locally-stored username (set during sign-up).
// Apple / Google sit above the email form (components/SocialSignIn.tsx, 11-10).
import React, { useState } from 'react';
import { Keyboard, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '../lib/ThemeContext';
import { haptic } from '../lib/haptics';
import { supabase } from '../lib/supabase';
import { DosrLogo } from '../components/Brand';
import { PrimaryButton, TextField } from '../components/ui';
import { SocialSignIn } from '../components/SocialSignIn';
import { fonts } from '../lib/theme';
import { usePersistentState } from '../lib/storage';

export default function SignIn() {
  const { colors } = useTheme();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [, setDisclaimerAccepted] = usePersistentState<boolean>('disclaimerAccepted', false);
  const [error, setError] = useState('');

  const submit = async () => {
    if (loading) return;
    setError('');
    setLoading(true);
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setLoading(false);
    if (authError) {
      haptic('error');
      setError(authError.message);
      return;
    }
    // Signing in under the agree line below is the disclaimer acceptance.
    setDisclaimerAccepted(true);
    haptic('success');
    router.replace('/');
  };

  const canSubmit = !loading && email.trim().length > 3 && password.length >= 6;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]}>
      <Pressable style={styles.body} onPress={() => Keyboard.dismiss()}>
        <View style={styles.head}>
          <DosrLogo size={56} accent={colors.em} />
          <Text style={[styles.title, { color: colors.white }]}>Welcome back</Text>
          <Text style={[styles.sub, { color: colors.mutedHi }]}>Sign in to your DOSR-AI account.</Text>
        </View>

        <View style={{ gap: 12 }}>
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
          />
          {!!error && (
            <Text
              style={{
                color: '#ef4444',
                fontSize: 12.5,
                fontWeight: '600',
                textAlign: 'center',
                lineHeight: 17,
                fontFamily: fonts.semibold,
              }}
            >
              {error}
            </Text>
          )}
          <PrimaryButton
            label={loading ? 'Signing in…' : 'Sign in'}
            icon="arrowR"
            onPress={submit}
            disabled={!canSubmit}
          />
          <Text style={{ fontSize: 12, lineHeight: 17, color: colors.mutedHi, fontFamily: fonts.regular, textAlign: 'center' }}>
            By signing in you agree to the{' '}
            <Text
              onPress={() => router.push('/disclaimer?view=1' as never)}
              style={{ color: colors.em, fontFamily: fonts.semibold, fontWeight: '600' }}
            >
              disclaimer
            </Text>
            : a tracking and education tool, not medical advice.
          </Text>
        </View>

        <Pressable onPress={() => router.push('/forgot-password')} hitSlop={{ top: 14, bottom: 14, left: 12, right: 12 }}>
          <Text style={[styles.link, { color: colors.em }]}>Forgot password?</Text>
        </Pressable>

        <Pressable onPress={() => router.replace('/sign-up')} hitSlop={{ top: 14, bottom: 14, left: 12, right: 12 }}>
          <Text style={[styles.link, { color: colors.mutedHi }]}>
            No account? <Text style={{ color: colors.em }}>Create one</Text>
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
  link: { fontSize: 13, textAlign: 'center', fontWeight: '600', fontFamily: fonts.semibold },
});
