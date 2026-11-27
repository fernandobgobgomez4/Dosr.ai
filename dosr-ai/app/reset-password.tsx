import React, { useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '../lib/ThemeContext';
import { haptic } from '../lib/haptics';
import { supabase } from '../lib/supabase';
import { authMessage } from '../lib/authErrors';
import { useSession } from '../lib/SessionContext';
import { DosrLogo } from '../components/Brand';
import { PrimaryButton, TextField } from '../components/ui';
import { ACCENTS, fonts, SIZE, SPACE } from '../lib/theme';
import { Backdrop } from '../components/Backdrop';

export default function ResetPassword() {
  const { colors } = useTheme();
  const router = useRouter();
  const { clearRecoveryPending } = useSession();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const passwordOk = password.length >= 6;
  const confirmOk = password === confirm;
  const canSubmit = !loading && passwordOk && confirmOk;

  const submit = async () => {
    if (loading) return;
    setError('');
    setLoading(true);
    const { error: authError } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (authError) {
      haptic('error');
      setError(authMessage(authError, 'reset'));
      return;
    }
    haptic('success');
    clearRecoveryPending();
    router.replace('/');
  };

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the Obsidian backdrop sits over it, outside the ScrollView.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={styles.root}>
      {/* The keyboard never covers the button (C4 #4): the same wrapper as sign-in. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <Pressable style={styles.body} onPress={() => Keyboard.dismiss()}>
        <View style={styles.head}>
          <DosrLogo size={56} accent={colors.em} />
          <Text style={[styles.title, { color: colors.white }]}>Set new password</Text>
          <Text style={[styles.sub, { color: colors.mutedHi }]}>
            Choose a new password for your DOSR-AI account.
          </Text>
        </View>

        <View style={{ gap: SPACE.md }}>
          <TextField
            label="NEW PASSWORD"
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            secureTextEntry
            textContentType="newPassword"
            autoComplete="new-password"
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
          />
          <TextField
            label="CONFIRM PASSWORD"
            value={confirm}
            onChangeText={setConfirm}
            placeholder="••••••••"
            secureTextEntry
            textContentType="newPassword"
            autoComplete="new-password"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="go"
            onSubmitEditing={() => canSubmit && void submit()}
          />
          {confirm.length > 0 && !confirmOk && (
            <Text style={styles.warnText}>Passwords don&apos;t match.</Text>
          )}
          {!!error && (
            <Text style={[styles.errorText, { color: colors.red }]}>{error}</Text>
          )}
          <PrimaryButton
            label={loading ? 'Saving…' : 'Set password'}
            icon="arrowR"
            onPress={submit}
            disabled={!canSubmit}
          />
        </View>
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
  warnText: {
    color: ACCENTS.amber.hi,
    fontSize: SIZE.sm,
    textAlign: 'center',
    lineHeight: 17,
    fontFamily: fonts.semibold,
  },
  errorText: {
    fontSize: SIZE.sm,
    textAlign: 'center',
    lineHeight: 17,
    fontFamily: fonts.semibold,
  },
  link: { fontSize: SIZE.sm, textAlign: 'center', fontFamily: fonts.semibold },
});
