// The onboarding page frame (canvas Ob1–Ob8): back button, the eight progress
// bars and "n/8", the 28 px title and its line, the page, and the big button.
import React, { createContext, useContext } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { A, BOLD, Btn, IconBtn, StepBars, useKit } from '../kit';
import { SIZE, SPACE } from '../../../lib/theme';
import type { Answers } from './state';

export type StepProps = {
  a: Answers;
  set: (fn: (a: Answers) => Answers) => void;
  next: () => void;
  back: () => void;
};

export const TOTAL = 8;

/** The screen's X handler (app/more/nutrition-onboarding.tsx): confirms past step 2 and drops
 *  the saved draft (C4 #17). Without a provider, X just goes back. */
export const LeaveSetup = createContext<((step: number) => void) | null>(null);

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
  const leave = useContext(LeaveSetup);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: k.bg }} edges={['top']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20 /* own geometry: screen gutter 20 */, paddingTop: SPACE.md, paddingBottom: SPACE.xl, gap: SPACE.lg }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
            <IconBtn name="chevL" label="Back" onPress={onBack} iconSize={16} />
            <StepBars step={step} total={TOTAL} />
            {/* own geometry: the fixed 34 px step count */}
            <Text style={{ width: 34, textAlign: 'right', fontSize: 12, ...BOLD, color: A.muted }}>
              {step}/{TOTAL}
            </Text>
            <IconBtn name="x" label="Leave setup" onPress={() => (leave ? leave(step) : router.back())} iconSize={14} />
          </View>
          <View style={{ gap: SPACE.sm }}>
            <Text style={{ fontSize: SIZE.xxl, ...BOLD, color: k.white, letterSpacing: -1, lineHeight: 32 }}>{title}</Text>
            <Text style={{ fontSize: SIZE.md, ...BOLD, color: A.muted, lineHeight: 20 }}>{sub}</Text>
          </View>
          {children}
        </ScrollView>
        <View style={{ paddingHorizontal: 20 /* own geometry: screen gutter */, paddingTop: SPACE.md, paddingBottom: 30 /* own geometry: scroll-end clearance */, gap: SPACE.sm, backgroundColor: k.bg }}>
          <Btn label={cta} onPress={onNext} kind="primary" size="xl" disabled={ctaDisabled} style={{ height: 52 }} />
          {below ? <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, textAlign: 'center' }}>{below}</Text> : null}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** The 12 px grey section label the onboarding uses ("By when?", "Steps, roughly"). */
export function Q({ text }: { text: string }) {
  return <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{text}</Text>;
}
