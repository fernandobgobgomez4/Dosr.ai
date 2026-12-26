// What Kuma sends and to whom, asked before the first message leaves the phone (lib/useKumaChat.ts consentNeeded).
// It sits in the chat page's sheet or inside Home's Kuma card.
import React from 'react';
import { Text, View } from 'react-native';
import { fonts, SIZE, SPACE, TEXT_SCALE_CAP } from '../lib/theme';
import { useTheme } from '../lib/ThemeContext';
import { AiConsent } from './AiConsent';
import { Btn } from './nutrition/kit';

export function KumaConsent(p: { onAgree: () => void; onDismiss: () => void }) {
  return (
    <AiConsent
      {...p}
      title="Kuma uses cloud AI"
      body="To answer your questions, Kuma (the AI coach) sends your message and your relevant tracked data — including your protocols, dose logs, body weight, training and nutrition logs, streak, and basic profile details (age/sex/weight) — to Anthropic, a third-party AI provider, through our secure server. Your conversation history is included so Kuma has context."
      fine="Your data is sent only to generate Kuma's replies. You can keep using the rest of the app without this."
    />
  );
}

/** His chat turned off in Settings (useKumaChat().off): one line and the way back, where the text box was. */
export function KumaChatOff({ onTurnOn }: { onTurnOn: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 52 }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.md, fontFamily: fonts.medium, color: colors.text }}>Kuma chat is off.</Text>
      <Btn label="Turn on" kind="primary" size="lg" onPress={onTurnOn} />
    </View>
  );
}
