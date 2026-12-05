// "Want a nudge when your next dose is due?" (walkthrough #01, 11-05).
// Dose reminders were off by default and lived only in Settings, so nothing
// ever brought a new user back. This asks once per account, in context: a few
// seconds after a dose is logged (the moment they care most), never over a
// paywall, the Pro welcome or the tour. The time is preset to when they just
// logged, rounded to the half hour. Yes asks the OS, then turns the reminder on
// (ReminderRearm in app/_layout.tsx schedules it from the stack); "Not now" is
// remembered and the toggle stays in Settings.
import { trackHabit } from '../lib/habitEvents';
import React, { useEffect, useRef, useState } from 'react';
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
import { requestNotificationPermission } from '../lib/notifications';
import { useCelebrate } from './Celebration';
import { AnchorChips } from './AnchorChips';
import { anchorLead, type AnchorKey } from '../lib/habit';
import { useReminderSetting } from '../lib/reminderSettings';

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
  const { doses, hydrated } = useAppData();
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
  const pending = useRef(false);
  const base = useRef<number | null>(null);
  const covered = paywallVisible || welcomeVisible;
  const coveredRef = useRef(covered);
  coveredRef.current = covered;

  // A dose logged in this session (not the ones already there at launch).
  // A dose's id is the moment it was logged (Date.now()), so doses pulled down
  // from the account at sign-in don't count: before 11-09 the count jumping on
  // sync opened this sheet for returning users who hadn't logged anything.
  const readyAt = useRef(0);
  useEffect(() => {
    if (!ready) return;
    if (base.current === null) {
      base.current = doses.length;
      readyAt.current = Date.now();
      return;
    }
    const loggedHere = doses.some((d) => typeof d.id === 'number' && d.id >= readyAt.current);
    if (doses.length > base.current && loggedHere && !asked && !enabled) pending.current = true;
    base.current = doses.length;
  }, [ready, doses, asked, enabled]);

  // Show it once the moment is clear: after the log toast, and after any paywall closes.
  useEffect(() => {
    if (!pending.current || covered || open) return;
    const t = setTimeout(() => {
      if (!pending.current || coveredRef.current || isTourEventsActive()) return;
      pending.current = false;
      setPicked(hhmm(new Date()));
      setOpen(true);
    }, AFTER_LOG_MS);
    return () => clearTimeout(t);
  }, [doses.length, covered, open]);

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
        celebrate({ level: 'toast', title: 'Reminders on', body: `${label12(time)}${lead ? `, ${lead}` : ''}, on days you have a dose. Change it in Settings.`, icon: 'bell' });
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
            paddingTop: SPACE.md,
            paddingBottom: 34, // own geometry: scroll-end clearance
            alignItems: 'center',
          }}
        >
          <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: colors.sub, marginBottom: SPACE.md }} />
          <Image source={require('../assets/mascot/proud.png')} style={{ width: 96, height: 96 }} resizeMode="contain" />
          <Text style={{ fontSize: SIZE.xl, lineHeight: 27, fontFamily: fonts.bold, fontWeight: '700', letterSpacing: -0.6, color: title, textAlign: 'center', marginTop: SPACE.xs }}>
            Want a nudge when your next dose is due?
          </Text>
          <Text style={{ fontSize: SIZE.md, lineHeight: 21, fontFamily: fonts.regular, color: body, textAlign: 'center', marginTop: SPACE.sm, maxWidth: 320 }}>
            One reminder at <Text style={{ color: colors.em, fontFamily: fonts.semibold, fontWeight: '600' }}>{label12(time)}</Text>, only on days you have a dose. Change it anytime in Settings.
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
            style={{ alignSelf: 'stretch', height: 56, borderRadius: RADIUS.lg, backgroundColor: colors.em, alignItems: 'center', justifyContent: 'center', marginTop: SPACE.xl }}
          >
            <Text style={{ fontSize: 16 /* own geometry: matches FirstDosePaywall CTA */, fontFamily: fonts.bold, fontWeight: '700', color: '#04110b', letterSpacing: -0.2 }}>Turn on reminders</Text>
          </Bounce>
          <Pressable onPress={() => close('no')} hitSlop={10} style={{ paddingVertical: SPACE.lg }}>
            <Text style={{ fontSize: SIZE.md, fontFamily: fonts.medium, fontWeight: '500', color: body }}>Not now</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
