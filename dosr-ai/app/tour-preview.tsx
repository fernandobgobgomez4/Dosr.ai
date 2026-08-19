// app/tour-preview.tsx — DEV-ONLY visual harness for TourCard fine-tuning.
//
// Renders the real TourCard (real fonts, real Mascot, real tokens) in the
// picked "Option B" look across its states. Not part of the tour build
// proper: DELETE THIS FILE once fine-tuning ends (tracked in stage 3).
//
// Production safety: guarded to __DEV__ — release builds redirect home.

import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import TourCard from '../components/TourCard';
import { TYPE, fonts } from '../lib/theme';
import { useTheme } from '../lib/ThemeContext';
import type { MascotPose } from '../components/Mascot';

const FRAME_HEIGHT = 340;

function Frame({
  label,
  dock = 'bottom',
  stepIndex,
  body,
  pose,
  gated = false,
  hint = null,
  stamp = null,
}: {
  label: string;
  dock?: 'top' | 'bottom';
  stepIndex: number;
  body: string;
  pose: MascotPose;
  gated?: boolean;
  hint?: string | null;
  stamp?: string | null;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ ...TYPE.kicker, color: colors.mutedHi }}>{label}</Text>
      <View
        style={{
          height: FRAME_HEIGHT,
          borderRadius: 20,
          borderWidth: 1,
          borderColor: colors.borderHi,
          backgroundColor: '#070709',
          overflow: 'hidden',
        }}
      >
        <TourCard
          dock={dock}
          stepIndex={stepIndex}
          stepCount={16}
          body={body}
          pose={pose}
          gated={gated}
          hint={hint}
          stamp={stamp}
          onNext={() => {}}
          onSkipStep={() => {}}
          onSkipTour={() => {}}
        />
      </View>
    </View>
  );
}

export default function TourPreview() {
  const { colors } = useTheme();
  if (!__DEV__) return <Redirect href="/" />;
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: 16, paddingTop: 24, gap: 16, paddingBottom: 48 }}
    >
      <Text style={{ ...TYPE.sheetTitle, color: colors.white }}>Tour card — Option B</Text>
      <Text style={{ fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 19.5, color: colors.mutedHi }}>
        The jar speaks each step in the app’s own bubble style; key words are bolded.
      </Text>
      <Frame
        label="Normal step"
        stepIndex={7}
        body="The big **Log Dose** button is the fastest path in — two taps records today’s dose."
        pose="explaining"
      />
      <Frame
        label="Gated step — hint chip"
        stepIndex={8}
        body="**Stacks** bundle your compounds into one protocol. That link opens yours."
        pose="encouraging"
        gated
        hint="Tap STACKS to open yours"
      />
      <Frame
        label="Gate completed — stamp + Next"
        stepIndex={8}
        body="**Stacks** bundle your compounds into one protocol. That link opens yours."
        pose="impressed"
        gated
        hint="Tap STACKS to open yours"
        stamp="Gate 3 of 5 · done"
      />
      <Frame
        label="Docked top (targets low on screen)"
        dock="top"
        stepIndex={13}
        body="**Add to Stack** drops this compound into any protocol you’re running."
        pose="explaining"
      />
    </ScrollView>
  );
}
