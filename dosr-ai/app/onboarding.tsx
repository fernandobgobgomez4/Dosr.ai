// Onboarding — first-run welcome flow with age verification. Ported from the
// web build's OnboardingFlow (App.jsx.txt:15856), shown after the disclaimer.
import React, { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '../lib/ThemeContext';
import { useAppData } from '../lib/AppDataContext';
import { usePersistentState } from '../lib/storage';
import { haptic } from '../lib/haptics';
import { Mascot } from '../components/Mascot';
import { DosrLogo } from '../components/Brand';
import { Icon } from '../components/Icon';
import { PrimaryButton, TextField } from '../components/ui';

const GOALS = [
  { id: 'recovery', label: 'Recovery' },
  { id: 'healing', label: 'Healing' },
  { id: 'gh', label: 'GH Optimization' },
  { id: 'cognition', label: 'Cognition' },
  { id: 'sleep', label: 'Sleep' },
  { id: 'longevity', label: 'Anti-aging' },
  { id: 'composition', label: 'Body Comp' },
  { id: 'immune', label: 'Immune' },
];

const STEPS = 4;

export default function Onboarding() {
  const { colors } = useTheme();
  const router = useRouter();
  const { setUserName } = useAppData();
  const [, setOnboarded] = usePersistentState<boolean>('onboarded', false);
  const [, setAgeVerified] = usePersistentState<boolean>('ageVerified', false);
  const [, setGoals] = usePersistentState<string[]>('userGoals', []);

  const [step, setStep] = useState(0);
  const [ageOk, setAgeOk] = useState(false);
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string[]>([]);

  const next = () => {
    haptic('light');
    setStep((s) => s + 1);
  };

  const finish = () => {
    haptic('success');
    if (name.trim()) setUserName(name.trim());
    setGoals(picked);
    setAgeVerified(true);
    setOnboarded(true);
    router.replace('/');
  };

  const toggleGoal = (id: string) => {
    haptic('light');
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  // Continue is disabled on the age step until the user confirms.
  const canContinue = step !== 1 || ageOk;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]}>
      <View style={styles.progress}>
        {Array.from({ length: STEPS }).map((_, i) => (
          <View
            key={i}
            style={[styles.dot, { backgroundColor: i <= step ? colors.em : colors.border }]}
          />
        ))}
      </View>

      <Pressable style={styles.body} onPress={() => Keyboard.dismiss()}>
        {step === 0 && (
          <View style={styles.center}>
            <DosrLogo size={72} accent={colors.em} />
            <Text style={[styles.title, { color: colors.white }]}>Welcome to DOSR.AI</Text>
            <Text style={[styles.sub, { color: colors.mutedHi }]}>
              Track every dose, build smart stacks, and stay consistent. Let&apos;s get you set up.
            </Text>
          </View>
        )}

        {step === 1 && (
          <View style={styles.center}>
            <Mascot pose="thinking" size={92} />
            <Text style={[styles.title, { color: colors.white }]}>Quick age check</Text>
            <Text style={[styles.sub, { color: colors.mutedHi }]}>
              DOSR.AI covers compounds intended for adults. You must be 17 or older to continue.
            </Text>
            <Pressable
              onPress={() => {
                haptic('light');
                setAgeOk((v) => !v);
              }}
              style={[
                styles.ageRow,
                {
                  backgroundColor: ageOk ? colors.emDim : colors.card,
                  borderColor: ageOk ? colors.emLine : colors.border,
                },
              ]}
            >
              <View
                style={[
                  styles.checkbox,
                  {
                    backgroundColor: ageOk ? colors.em : 'transparent',
                    borderColor: ageOk ? colors.em : colors.border,
                  },
                ]}
              >
                {ageOk && <Icon name="check" size={13} color="#000" strokeWidth={3} />}
              </View>
              <Text style={[styles.ageText, { color: colors.text }]}>
                I confirm I am 17 years of age or older.
              </Text>
            </Pressable>
          </View>
        )}

        {step === 2 && (
          <View style={styles.center}>
            <Mascot pose="happy" size={92} />
            <Text style={[styles.title, { color: colors.white }]}>What should I call you?</Text>
            <View style={{ width: '100%', marginTop: 8 }}>
              <TextField label="YOUR NAME" value={name} onChangeText={setName} placeholder="Fernando" />
            </View>
          </View>
        )}

        {step === 3 && (
          <View style={styles.center}>
            <Text style={[styles.title, { color: colors.white }]}>What are your goals?</Text>
            <Text style={[styles.sub, { color: colors.mutedHi }]}>Pick any that apply.</Text>
            <View style={styles.goalGrid}>
              {GOALS.map((g) => {
                const on = picked.includes(g.id);
                return (
                  <Pressable
                    key={g.id}
                    onPress={() => toggleGoal(g.id)}
                    style={[
                      styles.goalChip,
                      {
                        backgroundColor: on ? colors.emDim : colors.card,
                        borderColor: on ? colors.emLine : colors.border,
                      },
                    ]}
                  >
                    <Text style={[styles.goalText, { color: on ? colors.em : colors.text }]}>
                      {g.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </Pressable>

      <View style={styles.footer}>
        {step < STEPS - 1 ? (
          <PrimaryButton label="Continue" icon="arrowR" onPress={next} disabled={!canContinue} />
        ) : (
          <PrimaryButton label="Start tracking" icon="check" onPress={finish} />
        )}
        {step === 0 && (
          <Pressable onPress={() => router.replace('/sign-in')}>
            <Text style={[styles.signinLink, { color: colors.mutedHi }]}>
              Already have an account? Sign in
            </Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: 24 },
  progress: { flexDirection: 'row', gap: 6, justifyContent: 'center', paddingVertical: 12 },
  dot: { width: 22, height: 4, borderRadius: 2 },
  body: { flex: 1, justifyContent: 'center' },
  center: { alignItems: 'center', gap: 12 },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.6, textAlign: 'center' },
  sub: { fontSize: 14, lineHeight: 20, textAlign: 'center', maxWidth: 300 },
  ageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginTop: 6,
  },
  checkbox: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  ageText: { flex: 1, fontSize: 13.5, fontWeight: '600' },
  goalGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 8 },
  goalChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10 },
  goalText: { fontSize: 13, fontWeight: '700' },
  footer: { gap: 14, paddingBottom: 8 },
  signinLink: { fontSize: 13, textAlign: 'center', fontWeight: '600' },
});
