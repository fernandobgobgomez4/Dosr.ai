// Settings: the one page for you and the app (build 55, Fernando 12-26: You + Settings in one, far less
// text). Who you are, Pro, then short rows in four groups. A row says its name and carries its control;
// nothing explains itself in a paragraph. The account half lives in components/settings/Account.tsx.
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
import { ACCENTS, PICKABLE_ACCENTS, PICKABLE_THEMES, THEMES, fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, type AccentKey, type ThemeKey } from '../../lib/theme';
import { AccountGroup, ProfileRow } from '../../components/settings/Account';
import { Choice, Group, SettingRow } from '../../components/settings/Rows';
import { InviteCard } from '../../components/InviteCard';
import { SaveProgressSheet, usePendingSaveEmail } from '../../components/SaveProgressSheet';
import { useIsAnonymous } from '../../lib/anonAuth';
import { INVITES_ENABLED } from '../../lib/featureFlags';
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

const UNITS = [
  { id: 'imperial', l: 'lb · in' },
  { id: 'metric', l: 'kg · cm' },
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
  const [accentOpen, setAccentOpen] = useState(false);
  const anon = useIsAnonymous();
  const [saveEmail] = usePendingSaveEmail();
  const [saveOpen, setSaveOpen] = useState(false);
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
      {/* "handled": with the Invite card's code field open, the first tap on Add submits (S8). */}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.lg, paddingBottom: 138 /* own geometry: scroll-end clearance */, gap: SPACE.md }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={{ width: 36, height: 36, borderRadius: RADIUS.md, backgroundColor: colors.sub, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="chevL" size={16} color={colors.muted} strokeWidth={2} />
          </Pressable>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, textAlign: 'center', fontSize: SIZE.xxl, fontFamily: fonts.extrabold, color: colors.ink, lineHeight: 31, letterSpacing: -0.8 }}>Settings</Text>
          <View style={{ width: 36 /* own geometry: balances the back button */ }} />
        </View>

        <ProfileRow />

        {/* E6 / C110: an anonymous account's save, or the password still to set after the email link. */}
        {(anon || !!saveEmail) && (
          <Group>
            <SettingRow strong title={anon ? 'Save your progress' : 'Set a password'} value={anon ? (saveEmail ? 'Link sent' : 'Not saved yet') : undefined} onPress={() => { haptic('light'); setSaveOpen(true); }} />
          </Group>
        )}

        {/* Invite friends (11-08). Hidden for now (C39). */}
        {INVITES_ENABLED && <InviteCard delay={30} />}

        {/* Pro: the always-available way to the plans (and Restore, on the plans step), or to manage one.
            Withheld until entitlementsKnown, so a paying user never sees an upsell flash on a cold start. */}
        {entitlementsKnown && (
          <Group>
            {isPaid ? (
              <SettingRow
                title="Manage subscription"
                value={customerInfo?.entitlements.active[ENTITLEMENT_ID]?.periodType === 'TRIAL' ? 'Free trial' : undefined}
                onPress={() => {
                  haptic('light');
                  // RevenueCat's managementURL (the store that sold it), else this platform's subscriptions page.
                  const fallback = Platform.OS === 'ios'
                    ? 'https://apps.apple.com/account/subscriptions'
                    : 'https://play.google.com/store/account/subscriptions?package=com.dosrai.app';
                  const url = customerInfo?.managementURL || fallback;
                  Linking.openURL(url).catch(() => {
                    if (url !== fallback) Linking.openURL(fallback).catch(() => {});
                  });
                }}
              />
            ) : trial ? (
              // The reverse trial (D20): nothing to cancel, so no Manage; a tap opens the plans.
              <SettingRow
                strong
                title={`Pro free · ${trial.daysLeft} ${trial.daysLeft === 1 ? 'day' : 'days'} left`}
                sub={`Ends ${trialEndDay(trial)}. No payment set up.`}
                onPress={() => {
                  haptic('light');
                  presentPaywall('default', { placement: 'trial_row' });
                }}
              />
            ) : (
              <SettingRow strong title="Upgrade to Pro" onPress={() => { haptic('light'); presentPaywall(); }} />
            )}
          </Group>
        )}

        <Group title="App">
          <SettingRow wrap title="Units">
            <Choice
              label="Units"
              options={UNITS}
              value={unitSystem}
              onChange={(id) => {
                haptic('light');
                setUnitSystem(id);
                // Water keeps its own unit; the app-wide switch carries it along (queue #11).
                // Water is stored in oz either way, so only the display unit changes.
                setWaterPlan((p) => ({ ...p, units: id === 'metric' ? 'ml' : 'oz' }));
              }}
            />
          </SettingRow>
          <SettingRow wrap title="Lifting level">
            <Choice
              label="Lifting level"
              options={LEVELS}
              value={gymPlan.level}
              onChange={(id) => {
                if (gymPlan.level === id) return;
                haptic('light');
                // An untouched (default or onboarding-seeded) plan keeps its stamp: a fresh one would beat the
                // cloud copy and drop old plans' rest days (gymPlan isUntouched / hasRestDays). The push is
                // content-based, so the level still syncs.
                setGymPlan((p) => ({ ...p, level: id, updatedAt: isUntouched(p) ? p.updatedAt : new Date().toISOString() }));
                track('gym_mode', { action: 'level_set', level: id });
              }}
            />
          </SettingRow>
          <SettingRow wrap title="Look">
            <Choice label="Look" options={PICKABLE_THEMES.map((k) => ({ id: k, l: k === 'dark' ? 'Dark' : THEMES[k].name }))} value={themeKey} onChange={pickTheme} />
          </SettingRow>
          <SettingRow title="Accent" value={ACCENTS[accentKey]?.name} open={accentOpen} onPress={() => { haptic('light'); setAccentOpen((o) => !o); }} />
          {accentOpen && (
            // Two rows of three, so every name fits on one line (E24)
            <View style={{ gap: SPACE.sm, padding: SPACE.lg }}>
              {accentRows(PICKABLE_ACCENTS as readonly AccentKey[]).map((row, r) => ( // index key: static rows
                <View key={r} style={{ flexDirection: 'row', gap: SPACE.sm }}>
                  {row.map((k) => (
                    <AccentDot key={k} accentKey={k} sel={accentKey === k} onPick={pickAccent} />
                  ))}
                </View>
              ))}
            </View>
          )}
          {/* Apple Health / Health Connect (E24): only on a phone that has it. */}
          {healthOk && (
            <SettingRow title={HEALTH_NAME} sub={health.connected && Platform.OS === 'ios' ? 'Change access in Health › Sharing › Apps' : 'Sends workouts and water. Reads weight and steps.'}>
              <Toggle
                on={health.connected}
                label={HEALTH_NAME}
                onToggle={() => {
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
            </SettingRow>
          )}
        </Group>

        <Group title="Reminders">
          <SettingRow title="Daily reminder">
            <Toggle on={reminderEnabled} onToggle={handleToggleReminder} label="Daily reminder" />
          </SettingRow>
          {reminderEnabled && (
            <SettingRow wrap title="Time">
              <View style={{ flexGrow: 1 }}>
                <TimePickerField value={reminderTime} onChange={handleTimeChange} />
              </View>
            </SettingRow>
          )}
          {reminderEnabled && (
            <View style={{ paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, gap: SPACE.sm }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: colors.text }}>Tie it to</Text>
              <AnchorChips
                value={reminderAnchor}
                onChange={(v) => {
                  setReminderAnchor(v);
                  if (v) trackHabit('anchor_set', { anchor: v });
                }}
              />
            </View>
          )}
          {reminderEnabled && (
            <SettingRow title="Hide names on lock screen">
              <Toggle on={reminderDiscreet} onToggle={() => setReminderDiscreet(!reminderDiscreet)} label="Hide compound names on the lock screen" />
            </SettingRow>
          )}
          <SettingRow title="Blood pressure, Sundays">
            <Toggle on={bpReminder} onToggle={toggleBpReminder} label="Blood pressure check, Sundays" />
          </SettingRow>
        </Group>

        <Group title="Kuma and sound">
          <SettingRow title="Kuma’s tips">
            <Toggle on={mascotChatter} onToggle={() => setMascotChatter(!mascotChatter)} label="Kuma’s tips" />
          </SettingRow>
          <SettingRow title="Keep Kuma still">
            <Toggle on={!!panda?.calm} onToggle={() => panda?.setCalm(!panda.calm)} label="Keep Kuma still" />
          </SettingRow>
          <SettingRow title="Sounds">
            <Toggle on={panda?.sounds ?? true} onToggle={() => panda?.setSounds(!panda.sounds)} label="Sounds" />
          </SettingRow>
          <SettingRow title="Vibration">
            <Toggle
              label="Vibration"
              on={hapticsOn}
              onToggle={() => {
                const next = !hapticsOn;
                setHapticsEnabled(next);
                if (next) haptic('success');
              }}
            />
          </SettingRow>
        </Group>

        <AccountGroup onSaveFirst={() => setSaveOpen(true)} />

        {/* QA entry points, dev builds only. */}
        {__DEV__ && (
          <Group title="Developer">
            <SettingRow title="Preview paywall (shipped)" onPress={() => presentPaywall('default', { preview: true })} />
            <SettingRow title="Preview first-dose paywall" onPress={() => presentPaywall('first-dose', { preview: true })} />
            <SettingRow title="Preview Pro welcome" onPress={() => presentWelcome()} />
          </Group>
        )}
      </ScrollView>
      {saveOpen && <SaveProgressSheet onClose={() => setSaveOpen(false)} />}
    </SafeAreaView>
    </View>
  );
}
