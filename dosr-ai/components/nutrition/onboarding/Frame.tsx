// The onboarding page frame (canvas Ob1–Ob8): back button, the eight progress
// bars and "n/8", the 28 px title and its line, the page, and the big button.
import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { A, BOLD, Btn, IconBtn, StepBars, useKit } from '../kit';
import type { Answers } from './state';

export type StepProps = {
  a: Answers;
  set: (fn: (a: Answers) => Answers) => void;
  next: () => void;
  back: () => void;
};

export const TOTAL = 8;

export function Frame({
  step,
  title,
  sub,
  onBack,
  cta = 'Continue',
  onNext,
  ctaDisabled,
  below,
  children,
}: {
  step: number;
  title: string;
  sub: string;
  onBack: () => void;
  cta?: string;
  onNext: () => void;
  ctaDisabled?: boolean;
  /** A line under the button (Voice's "Goes through the same screens…"). */
  below?: string;
  children: React.ReactNode;
}) {
  const k = useKit();
  // Leaving drops the unsaved answers, the same as Back from the first step.
  const router = useRouter();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: k.bg }} edges={['top']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 24, gap: 18 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconBtn name="chevL" label="Back" onPress={onBack} iconSize={16} />
            <StepBars step={step} total={TOTAL} />
            <Text style={{ width: 34, textAlign: 'right', fontSize: 12, ...BOLD, color: A.muted }}>
              {step}/{TOTAL}
            </Text>
            <IconBtn name="x" label="Leave setup" onPress={() => router.back()} iconSize={14} />
          </View>
          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 28, ...BOLD, color: k.white, letterSpacing: -1, lineHeight: 32 }}>{title}</Text>
            <Text style={{ fontSize: 14, ...BOLD, color: A.muted, lineHeight: 20 }}>{sub}</Text>
          </View>
          {children}
        </ScrollView>
        <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 30, gap: 8, backgroundColor: k.bg }}>
          <Btn label={cta} onPress={onNext} kind="primary" size="xl" disabled={ctaDisabled} style={{ height: 52 }} />
          {below ? <Text style={{ fontSize: 12, ...BOLD, color: A.muted, textAlign: 'center' }}>{below}</Text> : null}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** The 12 px grey section label the onboarding uses ("By when?", "Steps, roughly"). */
export function Q({ text }: { text: string }) {
  return <Text style={{ fontSize: 12, ...BOLD, color: A.muted }}>{text}</Text>;
}
