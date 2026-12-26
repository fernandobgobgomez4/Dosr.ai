// What Kuma sends and to whom, asked before the first message leaves the phone (lib/useKumaChat.ts consentNeeded).
// It sits in the chat page's sheet or inside Home's Kuma card.
import React from 'react';
import { AiConsent } from './AiConsent';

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
