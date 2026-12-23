// The reverse trial's one notice (D20, his C3): near the end of the free Pro week (day 6 or 7), once
// per account. D12 (1.1.2): Kuma says it himself, in what he's wearing, in one line (the 100 vs 3 gap is
// the point), then the price and two choices. The 8-row loss list is gone (too much to read). No
// countdown, nothing renews: there is no payment behind this trial. "Keep Pro" opens the normal plans;
// "Stay on free" just closes. Mounted once at the root (app/_layout.tsx).
// The numbers are a shipped gate: coach 3/day, Pro 100 (assistant.tsx). Keep them in step if it moves.
import React, { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';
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
import { outfitArt } from '../lib/kumaArt';
import { useKumaWearing } from './KumaCloset';

const AFTER_OPEN_MS = 2500;
export function TrialNotice() {
  const { colors } = useTheme();
  const { isPaid, trial, entitlementsKnown, paywallVisible, welcomeVisible, presentPaywall, offerings } = useRevenueCat();
  const wearing = useKumaWearing();
  const year = offerings?.current?.annual?.product.priceString;
  const month = offerings?.current?.monthly?.product.priceString;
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
      title={`Pro ends ${trialEndDay(trial)}`}
      sub="Nothing charges."
      onClose={close}
      footer={
        <>
          <Btn kind="primary" size="xl" label="Keep Pro" style={{ height: 56 }} onPress={keep} />
          <Btn label="Stay on free" size="md" onPress={close} />
        </>
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: SPACE.md }}>
        <Image source={outfitArt(wearing, 'proud') ?? require('../assets/mascot/proud.png')} resizeMode="contain" accessibilityIgnoresInvertColors style={{ width: 130, height: 138 }} />
        <View style={{ flex: 1, marginBottom: SPACE.xl, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, borderBottomLeftRadius: SPACE.xs, padding: SPACE.md }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, lineHeight: 24, fontFamily: fonts.semibold, color: colors.text }}>Want to keep me at 100 a day? Free gets 3.</Text>
        </View>
      </View>
      {!!(year || month) && (
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.semibold, color: colors.text, textAlign: 'center', fontVariant: ['tabular-nums'] }}>
          {[year && `${year}/yr`, month && `${month}/mo`].filter(Boolean).join(' or ')}
        </Text>
      )}
      <View />
    </LiteSheet>
  );
}
