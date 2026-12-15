// The reverse trial's one notice (D20, his C3): near the end of the free Pro week (day 6 or 7),
// once per account, say plainly what goes back to free and that nothing they logged goes anywhere.
// No countdown, no urgency, nothing renews: there is no payment behind the trial at all. "Keep Pro"
// opens the normal plans; "Got it" just closes. Mounted once at the root (app/_layout.tsx).
// Every line below is a shipped gate: coach 3/day (assistant.tsx), photo + recipe 1/day
// (nutrition-ai LIMITS), Fill my day / Plan the week / bloodwork Pro only, stacks 2 (stacks.tsx),
// export (profile.tsx). Keep them in step if a gate moves.
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { LiteSheet } from './home/LiteSheet';
import { Btn } from './nutrition/kit';
import { useTheme } from '../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../lib/theme';
import { useRevenueCat } from '../lib/RevenueCatContext';
import { usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { useAutoPaywallBudget } from '../lib/autoPaywall';
import { useGymBusy } from '../lib/gymSession';
import { isTourEventsActive } from '../lib/tourEvents';
import { trialEndDay } from '../lib/proTrial';
import { track } from '../lib/analytics';
import { useUpdateCardUp } from './UpdateNudge';
import { useLiteSheetOpen } from '../lib/liteSheetOpen';
import { useSheetComing } from '../lib/sheetComing';

const AFTER_OPEN_MS = 2500;
const ROWS: [string, string][] = [
  // Progress is Pro from 1.1 (E27); the trial is when a new account first has it, so it's named here first (E14).
  ['Progress', 'Pro only (your logs and History stay free)'],
  ['Coach', '3 messages a day (Pro: up to 100)'],
  ['Photo logs and recipe drop-ins', '1 a day each (Pro: 10)'],
  ['Fill my day, Plan the week', 'Pro only'],
  ['Bloodwork', 'Pro only (draws you logged stay saved)'],
  ['Stacks and custom compounds', '2 and 5 (Pro: no cap)'],
  ['Export', 'Pro only'],
  ['Accent colors and looks', 'Pro (the one you picked stays)'],
];

export function TrialNotice() {
  const { colors } = useTheme();
  const { isPaid, trial, entitlementsKnown, paywallVisible, welcomeVisible, presentPaywall } = useRevenueCat();
  const { userId, hydrated: userHydrated } = useLocalUserId();
  const [seen, setSeen, seenHydrated] = usePersistentState<boolean>(scopedKey('trialNoticeSeen', userId), false);
  const { available: budgetOk, spend } = useAutoPaywallBudget();
  const gymBusy = useGymBusy();
  const [open, setOpen] = useState(false);

  // entitlementsKnown: a subscriber whose purchase hasn't loaded yet must never read "no payment".
  const due = !!trial && entitlementsKnown && !isPaid && trial.daysLeft <= 2 && userHydrated && seenHydrated && !seen && budgetOk;
  // Same cover as WelcomeBack / ReminderAsk: never over a log in progress or the update card.
  const updateUp = useUpdateCardUp();
  const liteOpen = useLiteSheetOpen();
  const sheetComing = useSheetComing();
  const covered = paywallVisible || welcomeVisible || gymBusy || updateUp || liteOpen || sheetComing;
  useEffect(() => {
    if (!due || covered || open) return;
    const t = setTimeout(() => {
      if (isTourEventsActive()) return;
      setSeen(true);
      spend();
      track('trial_notice', { action: 'shown' });
      setOpen(true);
    }, AFTER_OPEN_MS);
    return () => clearTimeout(t);
  }, [due, covered, open, setSeen, spend]);

  if (!open || !trial) return null;
  const close = () => {
    track('trial_notice', { action: 'dismiss' });
    setOpen(false);
  };
  const keep = () => {
    track('trial_notice', { action: 'keep_pro' });
    setOpen(false);
    presentPaywall('default', { placement: 'trial_notice' });
  };
  return (
    <LiteSheet
      title={`Your free Pro week ends ${trialEndDay(trial)}`}
      sub="No payment is set up, so nothing renews or charges."
      onClose={close}
      footer={
        <>
          <Btn kind="primary" size="xl" label="Keep Pro" style={{ height: 56 }} onPress={keep} />
          <Btn label="Got it" size="md" onPress={close} />
        </>
      }
    >
      <View style={{ borderRadius: RADIUS.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, overflow: 'hidden' }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.bold, color: colors.mutedHi, paddingHorizontal: SPACE.lg, paddingTop: SPACE.md }}>
          After that, on free
        </Text>
        {ROWS.map(([what, cap], i) => (
          <View key={what} style={{ flexDirection: 'row', gap: SPACE.md, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.white }}>{what}</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.sm, fontFamily: fonts.mono, color: colors.mutedHi, textAlign: 'right' }}>{cap}</Text>
          </View>
        ))}
      </View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.regular, color: colors.text, textAlign: 'center', lineHeight: 20 }}>
        Everything you logged stays, all of your history included.
      </Text>
      <View />
    </LiteSheet>
  );
}
