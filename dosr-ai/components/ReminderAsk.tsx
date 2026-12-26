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
import { useSheetComing } from '../lib/sheetComing';
import { trackHabit } from '../lib/habitEvents';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Modal, Text, View } from 'react-native';
import { usePathname } from 'expo-router';
import { useKumaWearing } from './KumaCloset';
import { outfitArt } from '../lib/kumaArt';
import { Pressable } from './Pressable';
import { Bounce } from './Bounce';
import { useTheme } from '../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { useLiftSessions, useFoodLogs, useDoses, useStack, useGymSetup, usePrefs } from '../lib/AppDataContext';
import { useRevenueCat } from '../lib/RevenueCatContext';
import { usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { isTourEventsActive } from '../lib/tourEvents';
import { useTourFlags } from '../lib/tourFlags';
import { requestNotificationPermission, takePaywallGrant } from '../lib/notifications';
import { useCelebrate } from './Celebration';
import { AnchorChips } from './AnchorChips';
import { anchorLead, type AnchorKey } from '../lib/habit';
import { useReminderSetting } from '../lib/reminderSettings';
import { useGymBusy } from '../lib/gymSession';
import { useLiteSheetOpen } from '../lib/liteSheetOpen';
import { useWater } from '../lib/water';
import { useProfile } from '../lib/profile';
import { loggedKindAfter, weekDay, type StepKey } from '../lib/firstWeek';
import { cardOrder, hasDosePlan, type CardKey } from '../lib/reminderPlan';
import { daysToNextLift, isRestDay, type GymPlan } from '../lib/gymPlan';
import { getScheduledOn, type Dose } from '../lib/streak';
import type { Protocol } from '../lib/AppDataContext';
import { useOnAccent } from './nutrition/kit';

// 'plate' = food and water together (water rides with food): the Queen, then the Jack once she's in.
type AskKind = StepKey | 'plate' | 'multi' | 'checkin';

const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
// "Mon, Wed, Fri": the plan's weekdays when it has rest days (the same rule as the K card); null = every day.
const liftDays = (plan: GymPlan) => {
  if (daysToNextLift(plan) == null) return null;
  return plan.days.map((d, i) => (d ? WEEKDAY_SHORT[i] : null)).filter(Boolean).join(', ');
};

// The words must promise what the plan sends, so they come from the plan's own inputs: the cards
// cardOrder names, plus doses when the stack has a schedule. Nothing to name (no card, no scheduled
// dose): the planner sends only the one daily check-in, so the sheet offers exactly that.
type PlanKind = 'dose' | CardKey;
const askKindFor = (kinds: PlanKind[]): AskKind => {
  if (!kinds.length) return 'checkin';
  if (kinds.length === 1) return kinds[0];
  if (kinds.length === 2 && kinds[0] === 'food' && kinds[1] === 'water') return 'plate';
  return 'multi';
};
// Week 1 sends a one-minute lesson on a day with nothing due (days 2-6). Promise it only when one of
// the days left has nothing due, by the planner's own rules: no daily card, no dose scheduled, and a
// rest day for a lifter. An empty plan gets the daily check-in, never lessons.
const lessonDays = (kinds: PlanKind[], openedAt: string | null, protocols: Protocol[], doses: Dose[], plan: GymPlan, now = new Date()) => {
  const wk = weekDay(openedAt);
  if (!kinds.length || wk == null || wk > 5 || kinds.includes('food') || kinds.includes('water')) return false;
  for (let n = Math.max(1, 2 - wk); wk + n <= 6; n++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
    if (getScheduledOn(protocols, d, doses).length) continue;
    if (kinds.includes('lift') && !isRestDay(plan, d)) continue;
    return true;
  }
  return false;
};
const LESSONS_NOTE = ', plus a one-minute lesson on off days this week';

// The sheet's words per pillar (proposal table, queue #61). Buttons stay "Turn on reminders" / "Not now".
const ASK: Record<AskKind, { title: string; after: (days: string | null, lessons: boolean) => string; toast: string }> = {
  dose: { title: 'Want a nudge when your next dose is due?', after: (_, l) => `, only on days you have a dose${l ? LESSONS_NOTE : ''}. Change it anytime in Settings.`, toast: 'on days you have a dose' },
  lift: { title: 'Want a nudge on training days?', after: (days, l) => ` on ${days ?? 'training days'}${l ? LESSONS_NOTE : ''}. Change it anytime in Settings.`, toast: 'on training days' },
  food: { title: "Want a nudge if your Queen's still open?", after: () => ", only if nothing's logged by then.", toast: "if your Queen's still open" },
  water: { title: "Want a nudge if your Jack's still empty?", after: () => ", only if you haven't had any by then.", toast: "if your Jack's still empty" },
  plate: { title: "Want a nudge if your Queen's still open?", after: () => ', naming your Queen, or your Jack once the Queen is in. Never more than one.', toast: 'naming your Queen or your Jack' },
  checkin: { title: 'Want a daily check-in?', after: () => ', every day. Change it anytime in Settings.', toast: 'a daily check-in' },
  multi: { title: "Want a nudge for what's still open?", after: (_, l) => `, naming whatever's still open${l ? LESSONS_NOTE : ''}. Never more than one.`, toast: "naming what's still open" },
};

// Long enough for the log toast and a first-dose paywall to have started.
const AFTER_LOG_MS = 4200;

const BEFORE_APP = ['/onboarding', '/disclaimer', '/sign-in', '/sign-up', '/verify-email', '/auth-callback', '/forgot-password', '/reset-password'];

const hhmm = (d: Date) => {
  const m = Math.round((d.getHours() * 60 + d.getMinutes()) / 30) * 30;
  const h = Math.floor(m / 60) % 24;
  return `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
/** The time the ask offers: when they logged, or 9:00 AM for a late-night or early log (9 PM to 7 AM, E2). */
const suggested = (d: Date) => (d.getHours() >= 21 || d.getHours() < 7 ? '09:00' : hhmm(d));
const label12 = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

export function ReminderAsk() {
  const { colors, themeKey } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills, by contrast (E14)
  const wearing = useKumaWearing();
  const light = themeKey === 'light';
  const { doses } = useDoses();
  const { protocols } = useStack();
  const { gymPlan } = useGymSetup();
  const { hydrated } = usePrefs();
  const { nutritionLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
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
  const [withLessons, setWithLessons] = useState(false);
  const pending = useRef<StepKey | null>(null);
  // A Home lite sheet still open (the water sheet stays up until Done): wait, the ask stays pending.
  const liteOpen = useLiteSheetOpen();
  // A Pro sheet on its way (held first-dose / onboarding offer) wins too: iOS won't stack a second Modal.
  const sheetComing = useSheetComing();
  // Before the app itself (a first log on Your plan, then Keep your plan, also a Modal) and during the
  // tour it waits too, and asks a few seconds after they're through (E1).
  const beforeApp = BEFORE_APP.includes(usePathname());
  const { active: touring } = useTourFlags();
  const covered = paywallVisible || welcomeVisible || gymBusy || liteOpen || sheetComing || beforeApp || touring;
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
    // The log was undone (D3, Home's one-tap Undo): nothing to ask about any more.
    if (!justLogged) pending.current = null;
  }, [justLogged, asked, enabled]);
  // What the plan will name, from the same inputs ReminderRearm plans from (read when the sheet opens).
  const planKinds = useMemo((): PlanKind[] => {
    const has = {
      lift: liftSessions.length > 0,
      food: (nutritionLogs?.length ?? 0) > 0,
      water: water.entries.length > 0 || Object.values(water.history).some((oz) => oz > 0),
    };
    return [...(hasDosePlan(protocols, doses) ? (['dose'] as const) : []), ...cardOrder(profile.focus, has)];
  }, [protocols, doses, liftSessions, nutritionLogs, water.entries, water.history, profile.focus]);
  const planKindsRef = useRef(planKinds);
  planKindsRef.current = planKinds;

  // A yes to notifications on the Pro sheet (where it promises the trial reminder) turns the one
  // reminder on too, at the time they were here, once the sheet closes (queue #61 bug: the yes
  // used to leave it off, so nothing came back on day 2). Someone who already answered keeps it.
  useEffect(() => {
    if (!ready || covered) return;
    const at = takePaywallGrant();
    if (at == null || asked || enabled) return;
    pending.current = null;
    const t = suggested(new Date(at));
    setTime(t);
    setAsked(true);
    setEnabled(true);
    const said = askKindFor(planKindsRef.current);
    celebrate({ level: 'toast', title: 'Reminders on', body: `${label12(t)}, ${ASK[said].toast}. Change it in Settings.`, icon: 'bell' });
  }, [ready, covered, asked, enabled, setTime, setAsked, setEnabled, celebrate]);

  // Show it once the moment is clear: after the log toast, and after any paywall or workout closes.
  useEffect(() => {
    if (!pending.current || covered || open) return;
    const t = setTimeout(() => {
      if (!pending.current || coveredRef.current || isTourEventsActive()) return;
      pending.current = null;
      setKind(askKindFor(planKindsRef.current));
      setWithLessons(lessonDays(planKindsRef.current, profile.openedAt, protocols, doses, gymPlan));
      setPicked(suggested(new Date()));
      setOpen(true);
    }, AFTER_LOG_MS);
    return () => clearTimeout(t);
  }, [justLogged, covered, open, profile.openedAt, protocols, doses, gymPlan]);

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

  const title = light ? colors.ink : '#fafafa';
  const body = light ? colors.mutedHi : '#8e8e98';
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={() => close('no')}>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }} onPress={() => close('no')} feel="none">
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
            paddingTop: SPACE.md,
            paddingBottom: 34, // own geometry: scroll-end clearance
            alignItems: 'center',
          }}
        >
          <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: colors.sub, marginBottom: SPACE.md }} />
          {/* He stands there in the outfit he wears (E10). */}
          <Image source={outfitArt(wearing, 'proud') ?? require('../assets/mascot/proud.png')} style={{ width: 96, height: 96 }} resizeMode="contain" />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xl, lineHeight: 27, fontFamily: fonts.bold, fontWeight: '700', letterSpacing: -0.6, color: title, textAlign: 'center', marginTop: SPACE.xs }}>
            {ASK[kind].title}
          </Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, lineHeight: 21, fontFamily: fonts.regular, color: body, textAlign: 'center', marginTop: SPACE.sm, maxWidth: 320 }}>
            One reminder at <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.em, fontFamily: fonts.semibold, fontWeight: '600' }}>{label12(time)}</Text>{ASK[kind].after(kind === 'lift' ? liftDays(gymPlan) : null, withLessons)}
          </Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: body, marginTop: SPACE.lg, marginBottom: SPACE.sm }}>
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
            style={{ alignSelf: 'stretch', height: 56, borderRadius: RADIUS.lg, backgroundColor: colors.em, alignItems: 'center', justifyContent: 'center', marginTop: SPACE.xl }}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 16 /* own geometry: matches FirstDosePaywall CTA */, fontFamily: fonts.bold, fontWeight: '700', color: onAccent, letterSpacing: -0.2 }}>Turn on reminders</Text>
          </Bounce>
          <Pressable onPress={() => close('no')} hitSlop={10} style={{ paddingVertical: SPACE.lg }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.medium, fontWeight: '500', color: body }}>Not now</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
