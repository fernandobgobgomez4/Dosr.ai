// "Want a nudge when your next dose is due?" (walkthrough #01, 11-05).
// Since queue #61 (day-2 return, option A) it asks after the first log of ANY kind in the session
// (dose, meal, lift, water), in that pillar's words, and the one reminder names whichever card is
// still open (lib/reminderPlan.ts). It also waits out a live Gym workout and its done screen.
// Dose reminders were off by default and lived only in Settings, so nothing
// ever brought a new user back. This asks once per account, in context: a few
// seconds after a dose is logged (the moment they care most), never over a
// paywall, the Pro welcome or the tour. The time is preset to when they just
// logged, rounded to the half hour. Yes asks the OS, then turns the reminder on
// (ReminderRearm in app/_layout.tsx schedules it from the stack); "Not now" is
// remembered and the toggle stays in Settings.
import { trackHabit } from '../lib/habitEvents';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Modal, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { Bounce } from './Bounce';
import { useTheme } from '../lib/ThemeContext';
import { fonts, RADIUS, SCRIM, SIZE, SPACE, TYPE } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { useAppData } from '../lib/AppDataContext';
import { useRevenueCat } from '../lib/RevenueCatContext';
import { usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { isTourEventsActive } from '../lib/tourEvents';
import { requestNotificationPermission, takePaywallGrant } from '../lib/notifications';
import { useCelebrate } from './Celebration';
import { AnchorChips } from './AnchorChips';
import { anchorLead, type AnchorKey } from '../lib/habit';
import { useReminderSetting } from '../lib/reminderSettings';
import { useGymBusy } from '../lib/gymSession';
import { useLiteSheetOpen } from '../lib/liteSheetOpen';
import { useWater } from '../lib/water';
import { useProfile, type Pillar } from '../lib/profile';
import { loggedKindAfter, type StepKey } from '../lib/firstWeek';
import { daysToNextLift, type GymPlan } from '../lib/gymPlan';

type AskKind = StepKey | 'multi';

const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
// "Mon, Wed, Fri": the plan's weekdays when it has rest days (the same rule as the K card); null = every day.
const liftDays = (plan: GymPlan) => {
  if (daysToNextLift(plan) == null) return null;
  return plan.days.map((d, i) => (d ? WEEKDAY_SHORT[i] : null)).filter(Boolean).join(', ');
};

// The words must promise what the plan sends: the plan names the cards they came for, so the sheet
// speaks for those. Only an account with no picks (its plan follows what it logs) uses the log's words.
const askKindFor = (focus: Pillar[], logged: StepKey): AskKind =>
  focus.length >= 2 ? 'multi' : focus.length === 1 ? (focus[0] === 'cmpd' ? 'dose' : focus[0]) : logged;

// The sheet's words per pillar (proposal table, queue #61). Buttons stay "Turn on reminders" / "Not now".
const ASK: Record<AskKind, { title: string; after: (days: string | null) => string; toast: string }> = {
  dose: { title: 'Want a nudge when your next dose is due?', after: () => ', only on days you have a dose. Change it anytime in Settings.', toast: 'on days you have a dose' },
  lift: { title: 'Want a nudge on training days?', after: (days) => ` on ${days ?? 'training days'}. Change it anytime in Settings.`, toast: 'on training days' },
  food: { title: "Want a nudge if your Queen's still open?", after: () => ", only if nothing's logged by then.", toast: "if your Queen's still open" },
  water: { title: "Want a nudge if your Jack's still empty?", after: () => ", only if you haven't had any by then.", toast: "if your Jack's still empty" },
  multi: { title: "Want a nudge for what's still open?", after: () => ", naming whatever's still open. Never more than one.", toast: "naming what's still open" },
};

// Long enough for the log toast and a first-dose paywall to have started.
const AFTER_LOG_MS = 4200;

const hhmm = (d: Date) => {
  const m = Math.round((d.getHours() * 60 + d.getMinutes()) / 30) * 30;
  const h = Math.floor(m / 60) % 24;
  return `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
const label12 = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

export function ReminderAsk() {
  const { colors, themeKey } = useTheme();
  const light = themeKey === 'light';
  const { doses, nutritionLogs, liftSessions, gymPlan, hydrated } = useAppData();
  const water = useWater();
  const [profile] = useProfile();
  // Rule 12: nothing pops up over a live workout or its done screen.
  const gymBusy = useGymBusy();
  const { paywallVisible, welcomeVisible } = useRevenueCat();
  const celebrate = useCelebrate();
  const { userId, hydrated: userHydrated } = useLocalUserId();
  const [asked, setAsked, askedHydrated] = usePersistentState<boolean>(scopedKey('reminderAsked', userId), false);
  const [enabled, setEnabled, enabledHydrated] = useReminderSetting('reminderEnabled', userId, userHydrated);
  const [, setTime] = useReminderSetting('reminderTime', userId, userHydrated);
  // "Tie it to…" (habit layer): optional; the reminder then says their own plan back.
  const [, setAnchorSaved] = useReminderSetting('reminderAnchor', userId, userHydrated);
  const [anchor, setAnchor] = useState<AnchorKey | null>(null);
  const ready = hydrated && userHydrated && askedHydrated && enabledHydrated;

  const [open, setOpen] = useState(false);
  const [time, setPicked] = useState('09:00');
  const [kind, setKind] = useState<AskKind>('dose');
  const pending = useRef<StepKey | null>(null);
  // A Home lite sheet still open (the water sheet stays up until Done): wait, the ask stays pending.
  const liteOpen = useLiteSheetOpen();
  const covered = paywallVisible || welcomeVisible || gymBusy || liteOpen;
  const coveredRef = useRef(covered);
  coveredRef.current = covered;

  // A log made in this session (not the ones already there at launch). Every log carries the
  // moment it was made (a dose's id, a meal's and a lift's ids, a drink's time), so logs pulled
  // down from the account at sign-in don't count: before 11-09 a count jumping on sync opened
  // this sheet for returning users who hadn't logged anything.
  const [readyAt, setReadyAt] = useState(0);
  useEffect(() => {
    if (ready && !readyAt) setReadyAt(Date.now());
  }, [ready, readyAt]);
  const justLogged = useMemo(
    () => (readyAt ? loggedKindAfter(readyAt, { doses, foods: nutritionLogs, lifts: liftSessions, water: water.entries }) : null),
    [readyAt, doses, nutritionLogs, liftSessions, water.entries],
  );
  useEffect(() => {
    if (justLogged && !asked && !enabled && !pending.current) pending.current = justLogged;
  }, [justLogged, asked, enabled]);

  // A yes to notifications on the Pro sheet (where it promises the trial reminder) turns the one
  // reminder on too, at the time they were here, once the sheet closes (queue #61 bug: the yes
  // used to leave it off, so nothing came back on day 2). Someone who already answered keeps it.
  useEffect(() => {
    if (!ready || covered) return;
    const at = takePaywallGrant();
    if (at == null || asked || enabled) return;
    pending.current = null;
    const t = hhmm(new Date(at));
    setTime(t);
    setAsked(true);
    setEnabled(true);
    const said: AskKind = profile.focus.length ? askKindFor(profile.focus, 'dose') : 'multi';
    celebrate({ level: 'toast', title: 'Reminders on', body: `${label12(t)}, ${ASK[said].toast}. Change it in Settings.`, icon: 'bell' });
  }, [ready, covered, asked, enabled, setTime, setAsked, setEnabled, celebrate, profile.focus]);

  // Show it once the moment is clear: after the log toast, and after any paywall or workout closes.
  useEffect(() => {
    if (!pending.current || covered || open) return;
    const t = setTimeout(() => {
      if (!pending.current || coveredRef.current || isTourEventsActive()) return;
      const logged = pending.current;
      pending.current = null;
      setKind(askKindFor(profile.focus, logged));
      setPicked(hhmm(new Date()));
      setOpen(true);
    }, AFTER_LOG_MS);
    return () => clearTimeout(t);
  }, [justLogged, covered, open, profile.focus]);

  const close = (said: 'yes' | 'no') => {
    setOpen(false);
    setAsked(true);
    if (said === 'no') return;
    void (async () => {
      if (await requestNotificationPermission()) {
        setTime(time);
        setAnchorSaved(anchor);
        if (anchor) trackHabit('anchor_set', { anchor });
        setEnabled(true);
        const lead = anchorLead(anchor);
        celebrate({ level: 'toast', title: 'Reminders on', body: `${label12(time)}${lead ? `, ${lead}` : ''}, ${ASK[kind].toast}. Change it in Settings.`, icon: 'bell' });
      } else {
        celebrate({ level: 'toast', title: 'Notifications are off', body: 'Turn them on in your phone Settings any time.', icon: 'bell' });
      }
    })();
  };

  const title = light ? colors.white : '#fafafa';
  const body = light ? colors.mutedHi : '#8e8e98';
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={() => close('no')}>
      <Pressable style={{ flex: 1, backgroundColor: SCRIM, justifyContent: 'flex-end' }} onPress={() => close('no')} feel="none">
        <Pressable
          onPress={(e) => e.stopPropagation()}
          feel="none"
          style={{
            backgroundColor: light ? colors.surface : '#101014',
            borderTopLeftRadius: RADIUS.sheet,
            borderTopRightRadius: RADIUS.sheet,
            borderWidth: 1,
            borderColor: colors.sub,
            paddingHorizontal: SPACE.xl,
            paddingTop: 10,
            paddingBottom: 34,
            alignItems: 'center',
          }}
        >
          <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: colors.sub, marginBottom: 10 }} />
          <Image source={require('../assets/mascot/proud.png')} style={{ width: 96, height: 96 }} resizeMode="contain" />
          <Text style={{ fontSize: SIZE.xl, lineHeight: 27, fontFamily: fonts.bold, fontWeight: '700', letterSpacing: -0.6, color: title, textAlign: 'center', marginTop: SPACE.xs }}>
            {ASK[kind].title}
          </Text>
          <Text style={{ fontSize: SIZE.md, lineHeight: 21, fontFamily: fonts.regular, color: body, textAlign: 'center', marginTop: SPACE.sm, maxWidth: 320 }}>
            One reminder at <Text style={{ color: colors.em, fontFamily: fonts.semibold, fontWeight: '600' }}>{label12(time)}</Text>{ASK[kind].after(kind === 'lift' ? liftDays(gymPlan) : null)}
          </Text>
          <Text style={{ ...TYPE.kicker, color: body, marginTop: SPACE.lg, marginBottom: SPACE.sm }}>
            Tie it to
          </Text>
          <AnchorChips value={anchor} onChange={setAnchor} center />
          <Bounce
            onPress={() => {
              haptic('medium');
              close('yes');
            }}
            haptic={null}
            scaleTo={0.98}
            style={{ alignSelf: 'stretch', height: 56, borderRadius: RADIUS.lg, backgroundColor: colors.em, alignItems: 'center', justifyContent: 'center', marginTop: 22 }}
          >
            <Text style={{ fontSize: 16 /* own geometry: matches FirstDosePaywall CTA */, fontFamily: fonts.bold, fontWeight: '700', color: '#04110b', letterSpacing: -0.2 }}>Turn on reminders</Text>
          </Bounce>
          <Pressable onPress={() => close('no')} hitSlop={10} style={{ paddingVertical: 14 }}>
            <Text style={{ fontSize: SIZE.md, fontFamily: fonts.medium, fontWeight: '500', color: body }}>Not now</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
