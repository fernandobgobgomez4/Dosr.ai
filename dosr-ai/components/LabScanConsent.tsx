// What a lab photo scan sends and to whom, asked before the first photo leaves the phone. Inside the upload
// sheet (its header is the title, and agreeing goes on to the photo) or under the switch in Settings.
import React from 'react';
import { AiConsent } from './AiConsent';

export function LabScanConsent({ inSheet, ...p }: { inSheet?: boolean; onAgree: () => void; onDismiss: () => void }) {
  return (
    <AiConsent
      {...p}
      title={inSheet ? undefined : 'AI Bloodwork Analysis'}
      agree={inSheet ? 'I Agree — Analyze Photo' : undefined}
      body={[
        'To read your marker values, the lab photo you choose is sent to Anthropic — a third-party AI provider — through our secure server.',
        'Only the photo is sent — nothing else about you, such as your name, demographics, or health history.',
      ]}
      fine="Prefer not to? You can enter your results by hand instead."
    />
  );
}
