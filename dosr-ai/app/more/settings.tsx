// Settings: the one page for you and the app (build 55, Fernando 12-26: You + Settings in one, as little
// to read as possible). The name card with the Pro button, all six accents, then a tile per setting and
// one Account card (components/settings/). No headings, no paragraphs.
import { track } from '../../lib/analytics';
import { isUntouched } from '../../lib/gymPlan';
import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Platform, ScrollView, Text, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { AccentDot } from '../../components/AccentDot';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';
import { PICKABLE_ACCENTS, PICKABLE_THEMES, THEMES, fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, type AccentKey, type ThemeKey } from '../../lib/theme';
import { AccountGroup, ProfileCard } from '../../components/settings/Account';
import { Choice, Group, SettingRow } from '../../components/settings/Rows';
import { SettingTile, TileRow } from '../../components/settings/Tiles';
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
import { useOnAccent } from '../../components/nutrition/kit';
import { CARD_DEPTH } from '../../lib/depth';
import { Toggle } from '../../components/Toggle';
import { label12 } from '../../components/ReminderAsk';
import { TimePickerField } from '../../components/TimePickerField';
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
  const onAccent = useOnAccent(); // ink on accent fills, by contrast (E14)
  // One tile's panel is open at a time, under its own row.
  const [panel, setPanel] = useState<'level' | 'reminders' | 'health' | null>(null);
  const toggle = (p: 'level' | 'reminders' | 'health') => setPanel((o) => (o === p ? null : p));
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

  const metric = unitSystem === 'metric';
  const sounds = panda?.sounds ?? true;
  // One switch for his two old ones (12-26): no tips, and he stays still. Either old one set shows as
  // quiet; nothing saved changes until they tap, and then both go together.
  const quiet = !mascotChatter || !!panda?.calm;
  const paidTrial = customerInfo?.entitlements.active[ENTITLEMENT_ID]?.periodType === 'TRIAL';
  const planLine = isPaid ? (paidTrial ? 'Pro · free trial' : 'DOSR-AI Pro') : trial ? `Pro free until ${trialEndDay(trial)}` : isPro ? 'DOSR-AI Pro' : 'Free plan';
  const manageSubscription = () => {
    haptic('light');
    // RevenueCat's managementURL (the store that sold it), else this platform's subscriptions page.
    const fallback = Platform.OS === 'ios'
      ? 'https://apps.apple.com/account/subscriptions'
      : 'https://play.google.com/store/account/subscriptions?package=com.dosrai.app';
    const url = customerInfo?.managementURL || fallback;
    Linking.openURL(url).catch(() => {
      if (url !== fallback) Linking.openURL(fallback).catch(() => {});
    });
  };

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

        <ProfileCard plan={planLine}>
          {/* Pro: the always-available way to the plans (and Restore, on the plans step), or to manage one.
              Withheld until entitlementsKnown, so a paying user never sees an upsell flash on a cold start. */}
          {entitlementsKnown && (
            <Pressable
              onPress={isPaid ? manageSubscription : () => {
                haptic('light');
                if (trial) presentPaywall('default', { placement: 'trial_row' });
                else presentPaywall();
              }}
              accessibilityRole="button"
              accessibilityLabel={isPaid ? 'Manage subscription' : trial ? `Keep Pro. Free until ${trialEndDay(trial)}, no payment set up. See plans` : 'Get Pro'}
              style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: SPACE.lg, borderRadius: RADIUS.md, backgroundColor: isPaid ? colors.sub : colors.em }}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.extrabold, color: isPaid ? colors.ink : onAccent }}>{isPaid ? 'Manage' : trial ? 'Keep Pro' : 'Get Pro'}</Text>
            </Pressable>
          )}
        </ProfileCard>

        {/* E6 / C110: an anonymous account's save, or the password still to set after the email link. */}
        {(anon || !!saveEmail) && (
          <Group>
            <SettingRow strong title={anon ? 'Save your progress' : 'Set a password'} value={anon ? (saveEmail ? 'Link sent' : 'Not saved yet') : undefined} onPress={() => { haptic('light'); setSaveOpen(true); }} />
          </Group>
        )}

        {/* Invite friends (11-08). Hidden for now (C39). */}
        {INVITES_ENABLED && <InviteCard delay={30} />}

        {/* Every accent, always in view (Fernando 12-26: "visually see the accents"). */}
        <View accessibilityLabel="Accent colour" style={{ flexDirection: 'row', paddingHorizontal: SPACE.xs, backgroundColor: colors.card, ...CARD_DEPTH, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg }}>
          {(PICKABLE_ACCENTS as readonly AccentKey[]).map((k) => (
            <AccentDot key={k} bare accentKey={k} sel={accentKey === k} onPick={pickAccent} />
          ))}
        </View>

        <View style={{ gap: SPACE.sm }}>
          <TileRow>
            <SettingTile
              icon="ruler"
              label="Units"
              value={metric ? 'kg · cm' : 'lb · in'}
              onPress={() => {
                setUnitSystem(metric ? 'imperial' : 'metric');
                // Water keeps its own unit; the app-wide switch carries it along (queue #11).
                // Water is stored in oz either way, so only the display unit changes.
                setWaterPlan((p) => ({ ...p, units: metric ? 'oz' : 'ml' }));
              }}
            />
            <SettingTile icon="contrast" label="Look" value={themeKey === 'dark' ? 'Dark' : THEMES[themeKey].name} onPress={() => pickTheme(PICKABLE_THEMES[(PICKABLE_THEMES.indexOf(themeKey) + 1) % PICKABLE_THEMES.length])} />
            <SettingTile icon="activity" label="Level" value={LEVELS.find((l) => l.id === gymPlan.level)?.l ?? 'Pick one'} open={panel === 'level'} onPress={() => toggle('level')} />
          </TileRow>
          {panel === 'level' && (
            <Group>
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
            </Group>
          )}

          <TileRow>
            <SettingTile wide icon="bell" label="Reminders" value={reminderEnabled ? label12(reminderTime) : bpReminder ? 'Sundays' : 'Off'} on={reminderEnabled || bpReminder} open={panel === 'reminders'} onPress={() => toggle('reminders')} />
            {/* Apple Health / Health Connect (E24): only on a phone that has it. */}
            {healthOk && <SettingTile icon="heart" label={HEALTH_NAME} value={health.connected ? 'On' : 'Off'} on={health.connected} open={panel === 'health'} onPress={() => toggle('health')} />}
          </TileRow>
          {panel === 'reminders' && (
            <Group>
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
                <SettingRow title="Hide names on lock screen">
                  <Toggle on={reminderDiscreet} onToggle={() => setReminderDiscreet(!reminderDiscreet)} label="Hide compound names on the lock screen" />
                </SettingRow>
              )}
              <SettingRow title="Blood pressure, Sundays">
                <Toggle on={bpReminder} onToggle={toggleBpReminder} label="Blood pressure check, Sundays" />
              </SettingRow>
            </Group>
          )}
          {healthOk && panel === 'health' && (
            <Group>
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
            </Group>
          )}

          <TileRow>
            <SettingTile
              icon="face"
              art={quiet ? require('../../assets/mascot/peek-sleep.png') : require('../../assets/mascot/peek-neutral.png')}
              label="Quiet Kuma"
              value={quiet ? 'On' : 'Off'}
              on={quiet}
              onPress={() => {
                setMascotChatter(quiet);
                panda?.setCalm(!quiet);
              }}
            />
            <SettingTile icon="sound" label="Sounds" value={sounds ? 'On' : 'Off'} on={sounds} onPress={() => panda?.setSounds(!sounds)} />
            <SettingTile
              icon="vibrate"
              label="Vibration"
              value={hapticsOn ? 'On' : 'Off'}
              on={hapticsOn}
              onPress={() => {
                const next = !hapticsOn;
                setHapticsEnabled(next);
                if (next) haptic('success');
              }}
            />
          </TileRow>
        </View>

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
