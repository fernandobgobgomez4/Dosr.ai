// "Welcome back." — the habit layer's fresh start (lib/habit.ts, lab
// Hg8VFaSe64f14qiWiPhtkQ). When someone opens the app after 4+ days with no log,
// one sheet frames today as a clean start instead of a broken streak (people
// restart more after a "new start" moment: Dai et al. 2014). No guilt copy.
//
// Shown once per return (keyed to their last log date), only past the first
// week, never while a paywall, the Pro welcome or the tour is up, and never on
// a day an automatic paywall already showed. It also keeps the rating prompt
// quiet for the rest of the session. A gap the streak freezes covered never
// gets here: a live streak means they never really left.
// Same sheet as ReminderAsk, so it looks like the app. The middle is a
// scoreboard (lab v3): this run against your best, each with the streak
// flame, so a break reads as something to catch, not something lost.
import React, { useEffect, useMemo, useState } from 'react';
import { Image, Modal, StyleSheet, Text, View } from 'react-native';
import { useKumaWearing } from './KumaCloset';
import { outfitArt } from '../lib/kumaArt';
import { goTab } from '../lib/navigation';
import { Pressable } from './Pressable';
import { Bounce } from './Bounce';
import { useTheme } from '../lib/ThemeContext';
import { useOnAccent } from './nutrition/kit';
import { RADIUS, SIZE, SPACE, fonts, TEXT_SCALE_CAP } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { useLiftSessions, useFoodLogs, useDoses, usePrefs } from '../lib/AppDataContext';
import { useRevenueCat } from '../lib/RevenueCatContext';
import { usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { isTouring, useHoldsTour } from '../lib/tourFlags';
import { useAutoPaywallBudget } from '../lib/autoPaywall';
import { useProfile } from '../lib/profile';
import { useStreak } from '../lib/useStreak';
import { localDateStr, parseLocalDate } from '../lib/dates';
import { quietReviewThisSession } from '../lib/reviewPrompt';
import { trackHabit } from '../lib/habitEvents';
import { WELCOME_BACK_DAYS, bestRun, daysBetween, guideDay } from '../lib/habit';
import { streakTier } from '../lib/streak';
import { INKS, SIG } from './StreakFlame';
import Svg, { Circle, Path } from 'react-native-svg';
import { useUpdateCardUp } from './UpdateNudge';
import { useGymBusy } from '../lib/gymSession';
import { setSheetComing } from '../lib/sheetComing';
import { useLiteSheetOpen } from '../lib/liteSheetOpen';

// Let the app settle (splash, update nudge) before anything slides up.
const AFTER_OPEN_MS = 1500;

export function WelcomeBack() {
  const { colors, themeKey } = useTheme();
  const wearing = useKumaWearing();
  const onAccent = useOnAccent(); // ink on the accent button: white on Crimson (C9 #20)
  const light = themeKey === 'light';
  const { doses } = useDoses();
  const { hydrated } = usePrefs();
  const { nutritionLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
  const { paywallVisible, welcomeVisible } = useRevenueCat();
  const paywall = useAutoPaywallBudget();
  const [profile] = useProfile();
  const { streak } = useStreak();
  const { userId, hydrated: userHydrated } = useLocalUserId();
  const [seenFor, setSeenFor, seenHydrated] = usePersistentState<string | null>(scopedKey('welcomeBackFor', userId), null);
  const [open, setOpen] = useState(false);
  useHoldsTour(open);

  const info = useMemo(() => {
    const dates = [
      ...(doses || []).map((d) => d.date),
      ...(nutritionLogs || []).map((l) => l.date),
      ...(liftSessions || []).map((l) => l.date.slice(0, 10)),
    ].filter(Boolean);
    if (!dates.length) return null;
    const last = dates.reduce((a, b) => (b > a ? b : a));
    const first = dates.reduce((a, b) => (b < a ? b : a));
    return { last, first, away: daysBetween(last, localDateStr()), best: bestRun(dates), days: new Set(dates).size };
  }, [doses, nutritionLogs, liftSessions]);

  const updateUp = useUpdateCardUp();
  // Rule 12: never over a live Gym workout (C9 #29).
  const gymBusy = useGymBusy();
  // liteOpen / sheetComing (E7): this is its own Modal, and iOS shows one at a time, so it waits for a
  // LiteSheet notice (the Progress grace note) and, while open, holds the others back the same way.
  const liteOpen = useLiteSheetOpen();
  const covered = paywallVisible || welcomeVisible || updateUp || gymBusy || liteOpen;
  useEffect(() => {
    setSheetComing('welcomeBack', open);
    return () => setSheetComing('welcomeBack', false);
  }, [open]);
  const ready = hydrated && userHydrated && seenHydrated && paywall.ready;
  // Past the first week: by onboarding date, or by their first log for older accounts.
  const accountDay = guideDay(profile.openedAt?.slice(0, 10) ?? info?.first ?? null) ?? 0;
  const due =
    ready &&
    !!info &&
    info.away >= WELCOME_BACK_DAYS &&
    accountDay > 7 &&
    streak === 0 &&
    seenFor !== info.last &&
    paywall.available;

  useEffect(() => {
    if (!due || covered || open) return;
    const t = setTimeout(() => {
      if (isTouring()) return;
      setSeenFor(info!.last);
      quietReviewThisSession();
      trackHabit('welcome_back', { away: info!.away, best: info!.best.len });
      setOpen(true);
    }, AFTER_OPEN_MS);
    return () => clearTimeout(t);
  }, [due, covered, open, info, setSeenFor]);

  if (!info) return null;
  const monday = new Date().getDay() === 1;
  const hasDoses = (doses || []).length > 0;
  const close = () => setOpen(false);
  const logToday = () => {
    haptic('medium');
    setOpen(false);
    // Back to the tabs already mounted, never a second copy (sweep #3).
    if (hasDoses) goTab('/', { openLog: '1' });
    else goTab('/');
  };

  const title = light ? colors.ink : '#fafafa';
  const body = light ? colors.mutedHi : '#8e8e98';
  const best = info.best;
  const tier = streakTier(best.len);
  const ink = INKS[tier.min]?.[light ? 'light' : 'dark'];
  const fmt = (d: string, withMonth: boolean) =>
    parseLocalDate(d).toLocaleDateString(undefined, withMonth ? { month: 'short', day: 'numeric' } : { day: 'numeric' });
  const sameMonth = !!best.start && !!best.end && best.start.slice(0, 7) === best.end.slice(0, 7);
  const span = best.start && best.end ? (best.start === best.end ? fmt(best.start, true) : `${fmt(best.start, true)} – ${fmt(best.end, !sameMonth)}`) : '';
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }} onPress={close} feel="none">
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
            paddingTop: SPACE.sm,
            paddingBottom: 34, // own geometry: scroll-end clearance
            alignItems: 'center',
          }}
        >
          <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: colors.sub, marginBottom: SPACE.md }} />
          {/* The look pose, dressed in his outfit's peek crop when he wears one (E10, the peek's rule). */}
          <Image source={outfitArt(wearing, 'peek') ?? require('../assets/mascot/peek-look.png')} style={{ width: 96, height: 96 }} resizeMode="contain" />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xl, lineHeight: 27, fontFamily: fonts.bold, fontWeight: '700', letterSpacing: -0.6, color: title, textAlign: 'center', marginTop: SPACE.xs }}>
            Welcome back.
          </Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, lineHeight: 21, fontFamily: fonts.regular, color: body, textAlign: 'center', marginTop: SPACE.sm, maxWidth: 320 }}>
            {monday ? 'New week, clean start.' : 'Today is a clean start.'} Your best run and your habit days are all still here.
          </Text>
          <View style={{ flexDirection: 'row', alignSelf: 'stretch', marginTop: SPACE.lg, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, backgroundColor: colors.surface, overflow: 'hidden' }}>
            <View style={{ flex: 1, paddingHorizontal: SPACE.md, paddingVertical: SPACE.md }}>
              <FlameMark />
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[sb.lab, { color: colors.mutedHi }]}>THIS RUN</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[sb.big, { color: title }]}>{streak}</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[sb.tier, { color: colors.muted }]}>Starts with one log</Text>
            </View>
            <View style={{ flex: 1, paddingHorizontal: SPACE.md, paddingVertical: SPACE.md, borderLeftWidth: 1, borderLeftColor: colors.border }}>
              <FlameMark ink={ink?.line} heart={ink?.heart} />
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[sb.lab, { color: colors.mutedHi }]}>BEST</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[sb.big, { color: title }]}>{best.len}</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[sb.tier, { color: ink?.line ?? colors.mutedHi }]}>{tier.label}</Text>
              {!!span && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[sb.when, { color: colors.muted }]}>{span}</Text>}
            </View>
          </View>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.regular, color: body, textAlign: 'center', marginTop: SPACE.md }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, color: title }}>{Math.max(0, best.len - streak)}</Text> days to catch it ·{' '}
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, color: title }}>{info.days}</Text> habit days kept
          </Text>
          {hasDoses && (
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 18, fontFamily: fonts.regular, color: body, textAlign: 'center', marginTop: SPACE.md }}>
              Took doses while away? Log them with their real day (Log Dose → When).
            </Text>
          )}
          <Bounce
            onPress={logToday}
            haptic={null}
            scaleTo={0.98}
            style={{ alignSelf: 'stretch', height: 56, borderRadius: RADIUS.lg, backgroundColor: colors.em, alignItems: 'center', justifyContent: 'center', marginTop: SPACE.lg }}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.bold, fontWeight: '700', color: onAccent, letterSpacing: -0.2 }}>Log today</Text>
          </Bounce>
          <Pressable onPress={close} hitSlop={10} style={{ paddingVertical: SPACE.lg }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.medium, fontWeight: '500', color: body }}>Just looking</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** The streak flame's signature stroke, lit in a tier's ink or as a pencil line with the ember dot. */
function FlameMark({ ink, heart }: { ink?: string; heart?: string }) {
  const { colors } = useTheme();
  return (
    <Svg width={34} height={34} viewBox="0 0 100 100">
      <Path d={SIG} fill="none" stroke={ink ?? colors.borderHi} strokeWidth={4.4} strokeLinecap="round" strokeLinejoin="round" />
      {ink && <Circle cx={51.2} cy={82.2} r={2.6} fill={heart ?? ink} />}
      <Circle cx={50} cy={86} r={4.6} fill={ink ? (heart ?? ink) : '#c2410c'} />
    </Svg>
  );
}

const sb = StyleSheet.create({
  // own geometry: the two-up scoreboard tiles keep their label and number sizes.
  lab: { fontSize: 10, fontFamily: fonts.bold, fontWeight: '700', letterSpacing: 1.3, marginTop: SPACE.sm },
  big: { fontSize: 38, lineHeight: 42, fontFamily: fonts.mono, letterSpacing: -2 },
  tier: { fontSize: 11.5, fontFamily: fonts.semibold, fontWeight: '600', marginTop: 1 },
  when: { fontSize: 10, fontFamily: fonts.mono, marginTop: 1 },
});
