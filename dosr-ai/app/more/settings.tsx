// Settings ("Personalize") — rebuilt 1:1 from the web original CustomizeScreen
// (App.jsx:16357). Sections, in order: Units, Accent Color, Mascot.
//
// Faithful-conversion notes (approved substitutions for web CSS that has no
// 1:1 React Native equivalent):
//   - Gradients (selected unit button, accent swatches, "on" toggle track)
//     -> solid accent color.
//   - Glow (box-shadow on selected items) -> dropped; selection shown by the
//     white ring + scale on swatches, and by the filled track on toggles.
//   - The 38x22 sliding-pill toggle is rebuilt by hand (not a native Switch);
//     the knob slide is animated with Reanimated (spring).
//   - Back button uses the app's own back-button pattern from CompoundDetailView
//     (App.jsx:13093) — the web Settings screen had none (it was tab-routed).
//   - Fonts: Geist (regular/bold) for all text, Geist Mono for the unit
//     sublabels. Only Regular + Bold Geist files are bundled, so the web's
//     600/700/800 weights all use Geist-Bold.
import { trackHabit } from '../../lib/habitEvents';
import { track } from '../../lib/analytics';
import { isUntouched } from '../../lib/gymPlan';
import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Platform, ScrollView, Text, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { AccentDot, accentRows } from '../../components/AccentDot';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';
import { CARD_DEPTH } from '../../lib/depth';
import { PICKABLE_ACCENTS, PICKABLE_THEMES, THEMES, fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, TYPE, type AccentKey, type Palette, type ThemeKey } from '../../lib/theme';
import { useOnAccent } from '../../components/nutrition/kit';
import { Backdrop } from '../../components/Backdrop';
import { useAppData, useGymSetup, usePrefs } from '../../lib/AppDataContext';
import { haptic, setHapticsEnabled, useHapticsEnabled } from '../../lib/haptics';
import { notice } from '../../lib/dialogs';
import { HEALTH_NAME, connectHealth, disconnectHealth, healthAvailable, useHealth } from '../../lib/health';
import { Icon } from '../../components/Icon';
import { ENTITLEMENT_ID, useRevenueCat } from '../../lib/RevenueCatContext';
import { trialEndDay } from '../../lib/proTrial';
import { usePanda } from '../../components/Panda';
import { Toggle } from '../../components/Toggle';
import { TimePickerField } from '../../components/TimePickerField';
import { AnchorChips } from '../../components/AnchorChips';
import { useWater } from '../../lib/water';
import {
  requestNotificationPermission,
  hasNotificationPermission,
  cancelDailyReminder,
  scheduleBpReminder,
  cancelBpReminder,
} from '../../lib/notifications';
import { NOTIFICATIONS_OFF, useReminderSetting } from '../../lib/reminderSettings';
import { useLocalUserId } from '../../lib/localUserId';

// The accent options are the app icon in each accent: components/AccentDot.tsx.

// Small uppercase section title with the short accent rule to its left.
function SectionTitle({ text, colors }: { text: string; colors: Palette }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginTop: SPACE.sm, marginBottom: SPACE.md }}>
      <View style={{ width: 14, height: 1, backgroundColor: colors.em }} />
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.mutedHi }}>{text}</Text>
    </View>
  );
}

const UNITS = [
  { id: 'imperial', l: 'Pounds', sub: 'lb · in · °F' },
  { id: 'metric', l: 'Kilograms', sub: 'kg · cm · °C' },
];

// Lifting level (E22): the same three answers onboarding asks. Sets where NEW lifts start and which
// template lifts an unedited day serves (lib/startLoad.ts, gymPlan.templateFor). Logged sets, history
// weights and any day they edited are never touched.
const LEVELS: { id: 0 | 1 | 2; l: string }[] = [
  { id: 0, l: 'New' },
  { id: 1, l: 'Some' },
  { id: 2, l: 'Experienced' },
];

export default function SettingsScreen() {
  const panda = usePanda();
  const router = useRouter();
  const hapticsOn = useHapticsEnabled();
  const { colors, accentKey, setAccentKey, themeKey, setThemeKey } = useTheme();
  const health = useHealth();
  const [healthOk, setHealthOk] = useState(false);
  useEffect(() => {
    let live = true;
    void healthAvailable().then((ok) => live && setHealthOk(ok));
    return () => {
      live = false;
    };
  }, []);
  const onAccent = useOnAccent();
  const { mascotChatter, setMascotChatter } = useAppData();
  const { gymPlan, setGymPlan } = useGymSetup();
  const { unitSystem, setUnitSystem } = usePrefs();
  // Paywall access. `presentPaywall` opens the single app-wide <Paywall>
  // rendered at the root; it drives both the production Upgrade row below
  // (shown only to non-Pro users) and the __DEV__ QA preview row.
  const { isPaid, isPro, trial, entitlementsKnown, customerInfo, presentPaywall, presentWelcome } = useRevenueCat();
  // Pro feature: accent colors. Free users get the upsell instead of the
  // swap (the palette itself stays on their current accent).
  const pickAccent = useCallback(
    (k: AccentKey) => {
      haptic('light');
      if (!isPro) {
        presentPaywall();
        return;
      }
      setAccentKey(k, true);
    },
    [isPro, presentPaywall, setAccentKey],
  );
  // Pro feature, like the accent: the look (Dark Premium / Midnight). The Pro welcome promised
  // "change either any time in Settings" (C9 #2). Light is held back (PICKABLE_THEMES).
  const pickTheme = useCallback(
    (k: ThemeKey) => {
      haptic('tick');
      if (!isPro) {
        presentPaywall();
        return;
      }
      setThemeKey(k);
    },
    [isPro, presentPaywall, setThemeKey],
  );

  // Daily reminder (local notification). Persisted under dosr_; the keys are
  // auto-cleaned on account deletion via the dosr_ filter, so no extra cleanup.
  const { userId: rid, hydrated: ridReady } = useLocalUserId();
  const [reminderEnabled, setReminderEnabled] = useReminderSetting('reminderEnabled', rid, ridReady);
  const [reminderTime, setReminderTime] = useReminderSetting('reminderTime', rid, ridReady);
  // Habit layer: what the reminder is tied to ("after breakfast"); ReminderRearm re-plans on change.
  const [reminderAnchor, setReminderAnchor] = useReminderSetting('reminderAnchor', rid, ridReady);
  const { setPlan: setWaterPlan } = useWater();
  // Weekly blood-pressure reminder: anyone can turn it on (his call 11-03); Sundays 9:00.
  const [bpReminder, setBpReminder] = useReminderSetting('bpReminder', rid, ridReady);
  // No lying toggle (C9 #38): notifications turned off in the phone's Settings flip this off on
  // the way back in, the way the daily reminder already does (ReminderRearm).
  useFocusEffect(
    useCallback(() => {
      if (!bpReminder) return;
      let live = true;
      void hasNotificationPermission().then((ok) => {
        if (live && !ok) {
          setBpReminder(false);
          void cancelBpReminder();
        }
      });
      return () => {
        live = false;
      };
    }, [bpReminder, setBpReminder]),
  );
  const toggleBpReminder = async () => {
    if (bpReminder) {
      setBpReminder(false);
      await cancelBpReminder();
      return;
    }
    if (!(await requestNotificationPermission())) {
      notice({ title: NOTIFICATIONS_OFF.title, body: NOTIFICATIONS_OFF.body, icon: 'bell', action: { label: NOTIFICATIONS_OFF.button, onPress: () => void Linking.openSettings() } });
      return;
    }
    // ON only once it's really scheduled (S3): no lying toggle.
    if (!(await scheduleBpReminder(9, 0))) {
      notice({ title: "Couldn't set the reminder", body: 'Something went wrong. Please try again.', icon: 'bell', warn: true });
      return;
    }
    setBpReminder(true);
  };
  const [reminderDiscreet, setReminderDiscreet] = useReminderSetting('reminderDiscreet', rid, ridReady);

  // Turning ON asks for permission FIRST and only enables if granted — the
  // toggle never claims a reminder is on when it can't actually fire. Turning
  // OFF cancels the scheduled reminders. Scheduling itself lives in
  // ReminderRearm (app/_layout.tsx), which re-plans whenever these keys change.
  const handleToggleReminder = async () => {
    if (!reminderEnabled) {
      const granted = await requestNotificationPermission();
      if (!granted) {
        notice({ title: NOTIFICATIONS_OFF.title, body: NOTIFICATIONS_OFF.body, icon: 'bell', action: { label: NOTIFICATIONS_OFF.button, onPress: () => void Linking.openSettings() } });
        return; // keep the toggle OFF — no lying toggle
      }
      setReminderEnabled(true);
    } else {
      setReminderEnabled(false);
      await cancelDailyReminder(true);
    }
  };

  const handleTimeChange = (newTime: string) => setReminderTime(newTime);

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the Obsidian backdrop sits over it, outside the ScrollView.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <View style={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.md, paddingBottom: SPACE.xs }}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={{
            width: 36,
            height: 36,
            borderRadius: RADIUS.md,
            backgroundColor: colors.sub,
            borderWidth: 1,
            borderColor: colors.border,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="chevL" size={16} color={colors.muted} strokeWidth={2} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.md, paddingBottom: 138 /* own geometry: scroll-end clearance */, gap: SPACE.md }}>
        {/* Header — centered per request (the web original is left-aligned) */}
        <View style={{ marginBottom: 2, alignItems: 'center' }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
            style={{
              fontSize: SIZE.xs,
              fontFamily: fonts.semibold,
              color: colors.mutedHi,
              fontWeight: '600',
              letterSpacing: 1.1,
              textTransform: 'uppercase',
            }}
          >
            Personalize
          </Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
            style={{
              fontSize: SIZE.xxl,
              fontFamily: fonts.extrabold,
              fontWeight: '800',
              color: colors.white,
              lineHeight: 31,
              marginTop: SPACE.xs,
              letterSpacing: -0.8,
            }}
          >
            Settings
          </Text>
        </View>

        {/* Upgrade — the always-available path to the paywall. Every other
            trigger in the app is a usage gate (coach cap, AI reads,
            custom-compound cap, locked draws), so without this row a free user
            who never hits a cap has no way to reach the purchase screen.
            Hidden once the entitlement is active — never upsell an existing
            Pro subscriber. Also withheld until entitlementsKnown, or that
            promise breaks on cold start: isPaid is false while the entitlement
            is still resolving, which flashed this upsell at paying users. */}
        {/* The reverse trial (D20): the one quiet place it shows. Nothing to cancel, so no Manage;
            a tap opens the plans for anyone who wants to keep Pro after it ends. */}
        {entitlementsKnown && trial && !isPaid && (
          <View>
            <SectionTitle text="Subscription" colors={colors} />
            <Pressable
              onPress={() => {
                haptic('light');
                presentPaywall('default', { placement: 'trial_row' });
              }}
              accessibilityRole="button"
              accessibilityLabel={`Pro free, ${trial.daysLeft} ${trial.daysLeft === 1 ? 'day' : 'days'} left. See plans`}
              style={{
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: RADIUS.lg,
                paddingVertical: SPACE.lg,
                paddingHorizontal: SPACE.lg,
                minHeight: 44,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, flex: 1 }}>
                <Icon name="spark" size={15} color={colors.em} strokeWidth={2} />
                <View style={{ flex: 1 }}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>
                    Pro free · {trial.daysLeft} {trial.daysLeft === 1 ? 'day' : 'days'} left
                  </Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.regular, color: colors.mutedHi, marginTop: 2, lineHeight: 15 }}>
                    Ends {trialEndDay(trial)}. No payment set up. After that you’re on free, and everything you logged stays.
                  </Text>
                </View>
              </View>
              <Icon name="chevR" size={15} color={colors.mutedHi} strokeWidth={2.2} />
            </Pressable>
          </View>
        )}

        {entitlementsKnown && !isPro && (
          <View>
            <SectionTitle text="Subscription" colors={colors} />
            <Pressable
              onPress={() => {
                haptic('light');
                presentPaywall();
              }}
              accessibilityRole="button"
              accessibilityLabel="Upgrade to DOSR-AI Pro"
              style={{
                backgroundColor: colors.emDim,
                borderWidth: 1,
                borderColor: colors.emLine,
                borderRadius: RADIUS.lg,
                paddingVertical: SPACE.lg,
                paddingHorizontal: SPACE.lg,
                minHeight: 44,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, flex: 1 }}>
                <Icon name="spark" size={15} color={colors.em} strokeWidth={2} />
                <View style={{ flex: 1 }}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{ fontSize: SIZE.md, fontFamily: fonts.bold, fontWeight: '700', color: colors.em }}
                  >
                    Upgrade to Pro
                  </Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.xs,
                      fontFamily: fonts.regular,
                      color: colors.mutedHi,
                      marginTop: 2,
                      lineHeight: 15,
                    }}
                  >
                    Progress, more Kuma messages, bloodwork, photo logs and data export.
                  </Text>
                </View>
              </View>
              <Icon name="chevR" size={15} color={colors.em} strokeWidth={2.2} />
            </Pressable>
          </View>
        )}

        {/* Manage — Pro and trial users had no way to see or cancel their plan
            (bug bash 12-05 S12). Same row as Upgrade, in the same slot. Opens
            RevenueCat's managementURL (the store that sold it), else this
            platform's store subscriptions page. */}
        {entitlementsKnown && isPaid && (
          <View>
            <SectionTitle text="Subscription" colors={colors} />
            <Pressable
              onPress={() => {
                haptic('light');
                const fallback = Platform.OS === 'ios'
                  ? 'https://apps.apple.com/account/subscriptions'
                  : 'https://play.google.com/store/account/subscriptions?package=com.dosrai.app';
                const url = customerInfo?.managementURL || fallback;
                Linking.openURL(url).catch(() => {
                  if (url !== fallback) Linking.openURL(fallback).catch(() => {});
                });
              }}
              accessibilityRole="button"
              accessibilityLabel="Manage subscription"
              style={{
                backgroundColor: colors.emDim,
                borderWidth: 1,
                borderColor: colors.emLine,
                borderRadius: RADIUS.lg,
                paddingVertical: SPACE.lg,
                paddingHorizontal: SPACE.lg,
                minHeight: 44,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, flex: 1 }}>
                <Icon name="spark" size={15} color={colors.em} strokeWidth={2} />
                <View style={{ flex: 1 }}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{ fontSize: SIZE.md, fontFamily: fonts.bold, fontWeight: '700', color: colors.em }}
                  >
                    Manage subscription
                  </Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.xs,
                      fontFamily: fonts.regular,
                      color: colors.mutedHi,
                      marginTop: 2,
                      lineHeight: 15,
                    }}
                  >
                    {customerInfo?.entitlements.active[ENTITLEMENT_ID]?.periodType === 'TRIAL'
                      ? 'DOSR-AI Pro · Free trial'
                      : 'DOSR-AI Pro'}
                  </Text>
                </View>
              </View>
              <Icon name="chevR" size={15} color={colors.em} strokeWidth={2.2} />
            </Pressable>
          </View>
        )}

        {/* Developer — QA entry points, dev builds only (the 10-12 TestFlight
            review switch is gone: no user sees these). */}
        {__DEV__ && (
          <View style={{ gap: SPACE.sm }}>
            <SectionTitle text="Developer" colors={colors} />
            {([
              ['Preview Paywall (shipped)', () => presentPaywall('default', { preview: true })],
              ['Preview first-dose paywall', () => presentPaywall('first-dose', { preview: true })],
              ['Preview Pro welcome', () => presentWelcome()],
            ] as [string, () => void][]).map(([label, open]) => (
            <Pressable
              key={label}
              onPress={() => {
                haptic('light');
                open();
              }}
              style={{
                backgroundColor: colors.card,
                ...CARD_DEPTH,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: RADIUS.lg,
                paddingVertical: SPACE.lg,
                paddingHorizontal: SPACE.lg,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                <Icon name="flask" size={15} color={colors.em} strokeWidth={2} />
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  style={{ fontSize: SIZE.md, fontFamily: fonts.bold, fontWeight: '700', color: colors.text }}
                >
                  {label}
                </Text>
              </View>
              <Icon name="chevR" size={15} color={colors.muted} strokeWidth={2.2} />
            </Pressable>
            ))}
          </View>
        )}

        {/* Units */}
        <View>
          <SectionTitle text="Units" colors={colors} />
          <View
            style={{
              backgroundColor: colors.card,
              ...CARD_DEPTH,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: RADIUS.lg,
              padding: SPACE.xs,
              flexDirection: 'row',
              gap: SPACE.xs,
            }}
          >
            {UNITS.map((u) => {
              const sel = unitSystem === u.id;
              return (
                <Pressable
                  key={u.id}
                  onPress={() => {
                    haptic('light');
                    setUnitSystem(u.id);
                    // Water keeps its own unit; the app-wide switch carries it along (queue #11).
                    // Water is stored in oz either way, so only the display unit changes.
                    setWaterPlan((p) => ({ ...p, units: u.id === 'metric' ? 'ml' : 'oz' }));
                  }}
                  style={{
                    flex: 1,
                    backgroundColor: sel ? colors.em : 'transparent',
                    borderRadius: RADIUS.md,
                    paddingVertical: SPACE.md,
                    paddingHorizontal: SPACE.sm,
                    minHeight: 44,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.sm,
                      fontFamily: fonts.extrabold,
                      fontWeight: '800',
                      letterSpacing: -0.2,
                      color: sel ? onAccent : colors.mutedHi,
                    }}
                  >
                    {u.l}
                  </Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.xs,
                      fontFamily: fonts.mono,
                      fontWeight: '600',
                      marginTop: 2,
                      opacity: 0.85,
                      letterSpacing: 0.2,
                      color: sel ? onAccent : colors.mutedHi,
                    }}
                  >
                    {u.sub}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
            style={{
              fontSize: SIZE.xs,
              fontFamily: fonts.regular,
              color: colors.mutedHi,
              marginTop: SPACE.sm,
              lineHeight: 16,
            }}
          >
            Affects weight tracking and body composition displays. Compound dosing (mg, mcg, IU) is
            unaffected.
          </Text>
        </View>

        {/* Lifting level (E22): the Look row's segmented control, in its own card. */}
        <View>
          <SectionTitle text="Lifting" colors={colors} />
          <View style={{ backgroundColor: colors.card, ...CARD_DEPTH, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, padding: SPACE.lg }}>
            <View style={{ gap: SPACE.md }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, fontWeight: '600', color: colors.text }}>Lifting level</Text>
              <View accessibilityRole="radiogroup" accessibilityLabel="Lifting level" style={{ flexDirection: 'row', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.borderHi, borderRadius: RADIUS.md, padding: SPACE.xs }}>
                {LEVELS.map((lv) => {
                  const on = gymPlan.level === lv.id;
                  return (
                    <Pressable
                      key={lv.id}
                      onPress={() => {
                        if (on) return;
                        haptic('light');
                        // An untouched (default or onboarding-seeded) plan keeps its stamp: a fresh one would beat the
                        // cloud copy and drop old plans' rest days (gymPlan isUntouched / hasRestDays). The push is
                        // content-based, so the level still syncs.
                        setGymPlan((p) => ({ ...p, level: lv.id, updatedAt: isUntouched(p) ? p.updatedAt : new Date().toISOString() }));
                        track('gym_mode', { action: 'level_set', level: lv.id });
                      }}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={lv.l}
                      style={{ flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: SPACE.sm, borderRadius: RADIUS.sm, backgroundColor: on ? colors.em : 'transparent' }}
                    >
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.bold, color: on ? onAccent : colors.mutedHi }}>{lv.l}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.regular, color: colors.mutedHi, marginTop: SPACE.sm, lineHeight: 16 }}>
            {gymPlan.level == null ? 'Not set yet. ' : ''}Sets where new lifts start. Your logs and edited days stay as they are.
          </Text>
        </View>

        {/* Apple Health / Health Connect (E24): one row, only on a phone that has it. */}
        {healthOk && (
          <View>
            <SectionTitle text="Health" colors={colors} />
            <View style={{ backgroundColor: colors.card, ...CARD_DEPTH, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md, flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
              <View style={{ flex: 1 }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: colors.white, letterSpacing: -0.1 }}>{HEALTH_NAME}</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.regular, color: colors.mutedHi, marginTop: 2, lineHeight: 16 }}>
                  Sends your workouts and water. Brings in your weigh-ins and steps.
                </Text>
              </View>
              <Toggle
                on={health.connected}
                label={HEALTH_NAME}
                onToggle={() => {
                  haptic('light');
                  if (health.connected) {
                    void disconnectHealth();
                    return;
                  }
                  void connectHealth().then((ok) => {
                    if (!ok)
                      notice({
                        title: `${HEALTH_NAME} isn't connected`,
                        body: Platform.OS === 'android' ? 'Allow at least one item in Health Connect, then try again. If it asks, update Health Connect first.' : 'Try again, and allow the items you want in the sheet.',
                      });
                  });
                }}
              />
            </View>
            {health.connected && Platform.OS === 'ios' && (
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.regular, color: colors.mutedHi, marginTop: SPACE.sm, lineHeight: 16 }}>
                Off stops DOSR-AI reading and writing. To change what it can see, open the Health app, then Sharing, then Apps.
              </Text>
            )}
          </View>
        )}

        {/* Accent Color */}
        <View>
          <SectionTitle text="Accent and look" colors={colors} />
          <View
            style={{
              backgroundColor: colors.card,
              ...CARD_DEPTH,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: RADIUS.lg,
              padding: SPACE.lg,
            }}
          >
            {/* Two rows of three, so every name fits on one line (E24) */}
            <View style={{ gap: SPACE.sm }}>
              {accentRows(PICKABLE_ACCENTS as readonly AccentKey[]).map((row, r) => (
                <View key={r} style={{ flexDirection: 'row', gap: SPACE.sm }}>
                  {row.map((k) => (
                    <AccentDot key={k} accentKey={k} sel={accentKey === k} onPick={pickAccent} />
                  ))}
                </View>
              ))}
            </View>
            {/* Look: the same segmented control as the Pro welcome's. */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.md, marginTop: SPACE.md, paddingTop: SPACE.md, borderTopWidth: 1, borderTopColor: colors.sub }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, fontWeight: '600', color: colors.text }}>Look</Text>
              <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.borderHi, borderRadius: RADIUS.md, padding: SPACE.xs }}>
                {PICKABLE_THEMES.map((key) => {
                  const on = key === themeKey;
                  return (
                    <Pressable
                      key={key}
                      onPress={() => pickTheme(key)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={THEMES[key].name}
                      // 44 pt target (C9 verifier)
                      style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: SPACE.md, borderRadius: RADIUS.sm, backgroundColor: on ? colors.em : 'transparent' }}
                    >
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.bold, color: on ? onAccent : colors.mutedHi }}>
                        {key === 'dark' ? 'Dark' : THEMES[key].name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
        </View>

        {/* Reminders */}
        <View>
          <SectionTitle text="Reminders" colors={colors} />
          <View
            style={{
              backgroundColor: colors.card,
              ...CARD_DEPTH,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: RADIUS.lg,
              paddingVertical: SPACE.md,
              paddingHorizontal: SPACE.md,
              flexDirection: 'row',
              alignItems: 'center',
              gap: SPACE.md,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: SIZE.sm,
                  fontFamily: fonts.bold,
                  fontWeight: '700',
                  color: colors.white,
                  letterSpacing: -0.1,
                }}
              >
                Daily reminder
              </Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: SIZE.xs,
                  fontFamily: fonts.regular,
                  color: colors.mutedHi,
                  marginTop: 2,
                  lineHeight: 16,
                }}
              >
                {"Names what's due, at the time you pick"}
              </Text>
            </View>
            <Toggle on={reminderEnabled} onToggle={handleToggleReminder} label="Daily reminder" />
          </View>

          {reminderEnabled && (
            <View
              style={{
                backgroundColor: colors.card,
                ...CARD_DEPTH,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: RADIUS.lg,
                paddingVertical: SPACE.md,
                paddingHorizontal: SPACE.md,
                marginTop: SPACE.sm,
                flexDirection: 'row',
                alignItems: 'center',
                gap: SPACE.md,
              }}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: SIZE.sm,
                  fontFamily: fonts.bold,
                  fontWeight: '700',
                  color: colors.white,
                  letterSpacing: -0.1,
                }}
              >
                Reminder time
              </Text>
              <View style={{ flex: 1 }}>
                <TimePickerField value={reminderTime} onChange={handleTimeChange} />
              </View>
            </View>
          )}

          {reminderEnabled && (
            <View
              style={{
                backgroundColor: colors.card,
                ...CARD_DEPTH,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: RADIUS.lg,
                paddingVertical: SPACE.md,
                paddingHorizontal: SPACE.md,
                marginTop: SPACE.sm,
                gap: SPACE.sm,
              }}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: colors.white, letterSpacing: -0.1 }}>
                Tie it to
              </Text>
              <AnchorChips
                value={reminderAnchor}
                onChange={(v) => {
                  setReminderAnchor(v);
                  if (v) trackHabit('anchor_set', { anchor: v });
                }}
              />
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.caption, color: colors.mutedHi }}>
                The reminder says it back to you, like &quot;After breakfast: your dose.&quot; Optional.
              </Text>
            </View>
          )}

          {reminderEnabled && (
            <View
              style={{
                backgroundColor: colors.card,
                ...CARD_DEPTH,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: RADIUS.lg,
                paddingVertical: SPACE.md,
                paddingHorizontal: SPACE.md,
                marginTop: SPACE.sm,
                flexDirection: 'row',
                alignItems: 'center',
                gap: SPACE.md,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: colors.white, letterSpacing: -0.1 }}>
                  Discreet
                </Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.regular, color: colors.mutedHi, marginTop: 2, lineHeight: 16 }}>
                  Keeps compound names off your lock screen
                </Text>
              </View>
              <Toggle on={reminderDiscreet} onToggle={() => setReminderDiscreet(!reminderDiscreet)} label="Discreet" />
            </View>
          )}

          <View
            style={{
              backgroundColor: colors.card,
              ...CARD_DEPTH,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: RADIUS.lg,
              paddingVertical: SPACE.md,
              paddingHorizontal: SPACE.md,
              marginTop: SPACE.sm,
              flexDirection: 'row',
              alignItems: 'center',
              gap: SPACE.md,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: colors.white, letterSpacing: -0.1 }}>Blood pressure check</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.regular, color: colors.mutedHi, marginTop: 2, lineHeight: 16 }}>
                A weekly nudge on Sundays. Tap it to log a reading.
              </Text>
            </View>
            <Toggle on={bpReminder} onToggle={toggleBpReminder} label="Blood pressure check" />
          </View>
        </View>

        {/* Mascot */}
        <View>
          <SectionTitle text="Kuma" colors={colors} />
          <View
            style={{
              backgroundColor: colors.card,
              ...CARD_DEPTH,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: RADIUS.lg,
              paddingVertical: SPACE.md,
              paddingHorizontal: SPACE.md,
              flexDirection: 'row',
              alignItems: 'center',
              gap: SPACE.md,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: SIZE.sm,
                  fontFamily: fonts.bold,
                  fontWeight: '700',
                  color: colors.white,
                  letterSpacing: -0.1,
                }}
              >
                Tips & remarks
              </Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: SIZE.xs,
                  fontFamily: fonts.regular,
                  color: colors.mutedHi,
                  marginTop: 2,
                  lineHeight: 16,
                }}
              >
                When on, Kuma shows occasional tips (max one every 2 minutes). Milestone
                callouts always show.
              </Text>
            </View>
            <Toggle on={mascotChatter} onToggle={() => setMascotChatter(!mascotChatter)} label="Tips and remarks" />
          </View>
          <View
            style={{
              backgroundColor: colors.card,
              ...CARD_DEPTH,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: RADIUS.lg,
              paddingVertical: SPACE.md,
              paddingHorizontal: SPACE.md,
              flexDirection: 'row',
              alignItems: 'center',
              gap: SPACE.md,
              marginTop: SPACE.sm,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: colors.white, letterSpacing: -0.1 }}>
                Calm Kuma
              </Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.regular, color: colors.mutedHi, marginTop: 2, lineHeight: 16 }}>
                He stays in his corner, but stops reacting and moving around.
              </Text>
            </View>
            <Toggle on={!!panda?.calm} onToggle={() => panda?.setCalm(!panda.calm)} label="Calm Kuma" />
          </View>
          <View
            style={{
              backgroundColor: colors.card,
              ...CARD_DEPTH,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: RADIUS.lg,
              paddingVertical: SPACE.md,
              paddingHorizontal: SPACE.md,
              flexDirection: 'row',
              alignItems: 'center',
              gap: SPACE.md,
              marginTop: SPACE.sm,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: colors.white, letterSpacing: -0.1 }}>
                Sounds
              </Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.regular, color: colors.mutedHi, marginTop: 2, lineHeight: 16 }}>
                Soft sounds when you log something and when Kuma reacts. Follows your silent switch.
              </Text>
            </View>
            <Toggle on={panda?.sounds ?? true} onToggle={() => panda?.setSounds(!panda.sounds)} label="Sounds" />
          </View>
          <View
            style={{
              backgroundColor: colors.card,
              ...CARD_DEPTH,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: RADIUS.lg,
              paddingVertical: SPACE.md,
              paddingHorizontal: SPACE.md,
              flexDirection: 'row',
              alignItems: 'center',
              gap: SPACE.md,
              marginTop: SPACE.sm,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: colors.white, letterSpacing: -0.1 }}>
                Vibration
              </Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.regular, color: colors.mutedHi, marginTop: 2, lineHeight: 16 }}>
                A light tap in your hand when you press buttons, log something or hit a PR.
              </Text>
            </View>
            <Toggle
              label="Vibration"
              on={hapticsOn}
              onToggle={() => {
                const next = !hapticsOn;
                setHapticsEnabled(next);
                if (next) haptic('success');
              }}
            />
          </View>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
            style={{
              fontSize: SIZE.xs,
              fontFamily: fonts.regular,
              color: colors.mutedHi,
              marginTop: SPACE.sm,
              lineHeight: 16,
            }}
          >
            Tap Kuma any time to ask him anything or change his outfit.
          </Text>
        </View>

      </ScrollView>
    </SafeAreaView>
    </View>
  );
}
