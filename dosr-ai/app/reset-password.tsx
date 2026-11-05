import React, { useState } from 'react';
import { Keyboard, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '../lib/ThemeContext';
import { haptic } from '../lib/haptics';
import { supabase } from '../lib/supabase';
import { useSession } from '../lib/SessionContext';
import { DosrLogo } from '../components/Brand';
import { PrimaryButton, TextField } from '../components/ui';
import { fonts } from '../lib/theme';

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
      setError(authError.message);
      return;
    }
    haptic('success');
    clearRecoveryPending();
    router.replace('/');
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]}>
      <Pressable style={styles.body} onPress={() => Keyboard.dismiss()}>
        <View style={styles.head}>
          <DosrLogo size={56} accent={colors.em} />
          <Text style={[styles.title, { color: colors.white }]}>Set new password</Text>
          <Text style={[styles.sub, { color: colors.mutedHi }]}>
            Choose a new password for your DOSR-AI account.
          </Text>
        </View>

        <View style={{ gap: 12 }}>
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
          />
          {confirm.length > 0 && !confirmOk && (
            <Text style={styles.warnText}>Passwords don't match.</Text>
          )}
          {!!error && (
            <Text style={styles.errorText}>{error}</Text>
          )}
          <PrimaryButton
            label={loading ? 'Saving…' : 'Set password'}
            icon="arrowR"
            onPress={submit}
            disabled={!canSubmit}
          />
        </View>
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
  warnText: {
    color: '#fbbf24',
    fontSize: 12.5,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 17,
    fontFamily: fonts.semibold,
  },
  errorText: {
    color: '#fb7185',
    fontSize: 12.5,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 17,
    fontFamily: fonts.semibold,
  },
  link: { fontSize: 13, textAlign: 'center', fontWeight: '600', fontFamily: fonts.semibold },
});
