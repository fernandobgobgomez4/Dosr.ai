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
import { haptic } from '../lib/haptics';
import { DosrLogo } from '../components/Brand';
import { PrimaryButton } from '../components/ui';
import { Icon } from '../components/Icon';
import { fonts } from '../lib/theme';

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

  const agree = () => {
    haptic('success');
    setAccepted(true);
    router.replace('/onboarding');
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]}>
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
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 24 },
  head: { alignItems: 'center', gap: 6, paddingTop: 12, paddingBottom: 14 },
  title: { fontSize: 23, fontWeight: '800', letterSpacing: -0.5, marginTop: 6, fontFamily: fonts.extrabold },
  subtitle: { fontSize: 13, textAlign: 'center', fontFamily: fonts.regular },
  scroll: { gap: 10, paddingBottom: 16 },
  point: { flexDirection: 'row', gap: 10, borderWidth: 1, borderRadius: 12, padding: 13, alignItems: 'flex-start' },
  pointText: { flex: 1, fontSize: 12.5, lineHeight: 19, fontFamily: fonts.regular },
  fine: { fontSize: 11.5, lineHeight: 17, marginTop: 6, fontFamily: fonts.regular },
  footer: { paddingVertical: 14 },
});
