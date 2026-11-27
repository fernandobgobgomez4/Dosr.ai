// Medical disclaimer. Since 11-05 (walkthrough #02) it's accepted on the sign-up
// and sign-in screens ("Agree and create account") and opened from there as a
// read-only page (?view=1). The startup gate still sends here, with "I Agree",
// anyone signed in who somehow hasn't accepted it.
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '../lib/ThemeContext';
import { usePersistentState } from '../lib/storage';
import { useOnboarded } from '../lib/onboardingFlag';
import { haptic } from '../lib/haptics';
import { DosrLogo } from '../components/Brand';
import { PrimaryButton } from '../components/ui';
import { Icon } from '../components/Icon';
import { fonts, RADIUS, SIZE, SPACE } from '../lib/theme';
import { Backdrop } from '../components/Backdrop';

const POINTS = [
  'DOSR-AI is an informational and tracking tool only. It does not provide medical advice, diagnosis, or treatment.',
  'Compound information — including dosing, benefits, side effects and studies — is observational and educational. It is not a prescription or a recommendation.',
  'Always consult a qualified, licensed healthcare professional before starting, stopping, or changing any compound, protocol, or medication.',
  'Many compounds in this app are research chemicals, not approved for human use, or carry serious health risks. You are solely responsible for your decisions.',
  'Do not rely on this app in a medical emergency. Contact emergency services or a doctor.',
];

export default function DisclaimerScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [, setAccepted] = usePersistentState<boolean>('disclaimerAccepted', false);
  const viewOnly = useLocalSearchParams<{ view?: string }>().view === '1';
  const { onboarded, hydrated: onboardedHydrated } = useOnboarded();

  // Route by the account's real state (C4 #12): an account that already finished onboarding (an
  // email link on a new phone) goes to the app. Unknown yet: '/' lets StartupGate decide.
  const agree = () => {
    haptic('success');
    setAccepted(true);
    router.replace(onboardedHydrated && !onboarded ? '/onboarding' : '/');
  };

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the Obsidian backdrop sits over it, outside the ScrollView.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={styles.root}>
      <View style={styles.head}>
        <DosrLogo size={52} accent={colors.em} />
        <Text style={[styles.title, { color: colors.white }]}>Before you start</Text>
        <Text style={[styles.subtitle, { color: colors.mutedHi }]}>
          Please read and accept the following.
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} style={{ flex: 1 }}>
        {POINTS.map((p, i) => ( // index key: static list
          <View key={i} style={[styles.point, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Icon name="warn" size={15} color={colors.amber} strokeWidth={2} />
            <Text style={[styles.pointText, { color: colors.text }]}>{p}</Text>
          </View>
        ))}
        <Text style={[styles.fine, { color: colors.muted }]}>
          By agreeing you confirm you have read and understood this disclaimer and accept full
          responsibility for how you use DOSR-AI.
        </Text>
      </ScrollView>

      <View style={styles.footer}>
        {viewOnly ? (
          <PrimaryButton label="Done" icon="check" onPress={() => router.back()} />
        ) : (
          <PrimaryButton label="I Agree — Continue" icon="check" onPress={agree} />
        )}
      </View>
    </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: SPACE.xl },
  head: { alignItems: 'center', gap: SPACE.sm, paddingTop: SPACE.md, paddingBottom: SPACE.md },
  title: { fontSize: SIZE.xl, letterSpacing: -0.5, marginTop: SPACE.sm, fontFamily: fonts.extrabold },
  subtitle: { fontSize: SIZE.sm, textAlign: 'center', fontFamily: fonts.regular },
  scroll: { gap: SPACE.md, paddingBottom: SPACE.lg },
  point: { flexDirection: 'row', gap: SPACE.md, borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.md, alignItems: 'flex-start' },
  pointText: { flex: 1, fontSize: SIZE.sm, lineHeight: 19, fontFamily: fonts.regular },
  fine: { fontSize: SIZE.xs, lineHeight: 17, marginTop: SPACE.sm, fontFamily: fonts.regular },
  footer: { paddingVertical: SPACE.md },
});
