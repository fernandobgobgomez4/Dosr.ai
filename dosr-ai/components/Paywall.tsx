// The paywall's shared pieces (C4 #34): the legal links and the plan skeleton,
// used by components/FirstDosePaywall.tsx (the one paywall since 10-28) and Profile. The old
// full-screen sheet that lived here was never rendered and is gone.
import React from 'react';
import { View } from 'react-native';
import { useTheme } from '../lib/ThemeContext';
import { CARD_DEPTH } from '../lib/depth';
import { RADIUS, SPACE } from '../lib/theme';

// App Store Review Guideline 3.1.2 requires an auto-renewable subscription
// screen to carry functional links to the Terms of Use (EULA) and the Privacy
// Policy, alongside the title, billing period, and price per period.
export const TERMS_URL = 'https://fernandobgobgomez4.github.io/Dosr-ai-legal/terms-of-service';
export const PRIVACY_URL = 'https://fernandobgobgomez4.github.io/Dosr-ai-legal/privacy-policy';

// ── Plan skeleton ────────────────────────────────────────────────────────────
// Placeholder row shown while offerings load. Deliberately carries NO price
// text — an em-dash next to a live buy button is the 3.1.2 failure we're
// avoiding — just the neutral shape of a plan card.
export function PlanSkeleton({ colors }: { colors: ReturnType<typeof useTheme>['colors'] }) {
  return (
    <View
      style={{
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1.5,
        borderColor: colors.border,
        borderRadius: RADIUS.lg,
        paddingVertical: SPACE.lg,
        paddingHorizontal: SPACE.lg,
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.md,
        opacity: 0.55,
      }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: RADIUS.pill,
          borderWidth: 2,
          borderColor: colors.muted,
        }}
      />
      <View style={{ flex: 1, gap: SPACE.sm }}>
        <View style={{ height: 12, width: '38%', borderRadius: RADIUS.sm, backgroundColor: colors.sub }} />
        <View style={{ height: 10, width: '58%', borderRadius: 5, backgroundColor: colors.sub }} />
      </View>
    </View>
  );
}
