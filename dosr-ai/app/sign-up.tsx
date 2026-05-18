// Sign Up — account creation. Auth backend is not wired (project rule: no
// Supabase/backend yet). TODO: call Supabase auth.signUp here.
import React, { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '../lib/ThemeContext';
import { useAppData } from '../lib/AppDataContext';
import { usePersistentState } from '../lib/storage';
import { haptic } from '../lib/haptics';
import { DosrLogo } from '../components/Brand';
import { PrimaryButton, TextField } from '../components/ui';

export default function SignUp() {
  const { colors } = useTheme();
  const router = useRouter();
  const { setUserName } = useAppData();
  const [, setOnboarded] = usePersistentState<boolean>('onboarded', false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const submit = () => {
    haptic('success');
    // TODO: const { error } = await supabase.auth.signUp({ email, password })
    if (name.trim()) setUserName(name.trim());
    setOnboarded(true);
    router.replace('/');
  };

  const canSubmit = name.trim().length > 0 && email.trim().length > 3 && password.length >= 6;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]}>
      <Pressable style={styles.body} onPress={() => Keyboard.dismiss()}>
        <View style={styles.head}>
          <DosrLogo size={56} accent={colors.em} />
          <Text style={[styles.title, { color: colors.white }]}>Create your account</Text>
          <Text style={[styles.sub, { color: colors.mutedHi }]}>
            Start tracking your protocol with DOSR.AI.
          </Text>
        </View>

        <View style={{ gap: 12 }}>
          <TextField label="NAME" value={name} onChangeText={setName} placeholder="Fernando" />
          <TextField
            label="EMAIL"
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <TextField
            label="PASSWORD"
            value={password}
            onChangeText={setPassword}
            placeholder="At least 6 characters"
            secureTextEntry
          />
          <PrimaryButton label="Create account" icon="check" onPress={submit} disabled={!canSubmit} />
        </View>

        <Pressable onPress={() => router.replace('/sign-in')}>
          <Text style={[styles.link, { color: colors.mutedHi }]}>
            Already have an account? <Text style={{ color: colors.em }}>Sign in</Text>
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
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.6 },
  sub: { fontSize: 14, textAlign: 'center' },
  link: { fontSize: 13, textAlign: 'center', fontWeight: '600' },
});
