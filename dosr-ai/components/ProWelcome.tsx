// ProWelcome — what happens after the purchase. Three screens behind the
// shutter unlock (ProUnlock), ported from the Pro Lab (docs/labs/pro-lab,
// phone B):
//   1. You're Pro — PRO, a welcome by name, Entry #1 as a logbook line, the
//      plan and trial end, and what just opened with where it lives.
//   2. Choose your accent — the six accents with the app previewed in each,
//      and the Look (Dark / Midnight / Light). Applied on "Use".
//   3. You're set — the Lifts card (Pro tracks more than doses), tomorrow's
//      Entry #2 with the next site in rotation, the Coach offering to plan
//      the rotation, and Share Entry #1 (components/ShareCard.tsx).
//   4. Your rotation — six sites of the entry's route in turn on the body
//      map, the next six entries dated. Save makes it the rotation Log Dose
//      suggests from (lib/siteRotation.ts).
// Every line comes from what the app already knows: the name, the entry,
// the reminder time, the site rotation, the unit system, the plan.
//
// Shown once per purchase: RootPaywall (app/_layout.tsx) presents it when
// the entitlement flips to Pro while a paywall is open.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MOTION } from '../lib/motion';
import { Modal, Platform, ScrollView, Text, View, useWindowDimensions, type LayoutChangeEvent, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  SlideInLeft,
  SlideInRight,
  SlideOutLeft,
  SlideOutRight,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Line, Rect } from 'react-native-svg';
import { Pressable } from './Pressable';
import { Bounce } from './Bounce';
import { Icon, type IconName } from './Icon';
import { Mascot } from './Mascot';
import { BodyMap, useSitePositions } from './BodyMap';
import { LogoMark, ProUnlock } from './ProUnlock';
import ShareCard from './ShareCard';
import { SyringeStrip, useLastDraw } from './SyringeBody';
import { AccentDot, accentRows } from './AccentDot';
import { useTheme } from '../lib/ThemeContext';
import { useHoldsTour } from '../lib/tourFlags';
import { inkOn, useOnAccent } from './nutrition/kit';
import { useOpenMount } from '../lib/useOpenMount';
import { CARD_DEPTH, heroGlow } from '../lib/depth';
import { ACCENTS, PICKABLE_ACCENTS, PICKABLE_THEMES, SIZE, THEMES, fonts, type AccentKey, SPACE, TEXT_SCALE_CAP } from '../lib/theme';
import { Backdrop } from './Backdrop';
import { haptic } from '../lib/haptics';
import { useAppData, useDoses, usePrefs, useFoodSetup, useStack, useLiftSessions, useFoodLogs, useGymSetup } from '../lib/AppDataContext';
import { isUntouched } from '../lib/gymPlan';
import { useProfile } from '../lib/profile';
import { useRevenueCat } from '../lib/RevenueCatContext';
import { DEFAULT_REST, INJECTION_SITES, SITE_STATE_COLOR, allSiteStatuses, nextSite } from '../lib/sites';
import { defaultRotation, rotationNext, rotationPlan, rotationSites, useSiteRotation } from '../lib/siteRotation';
import { PLATES, plateUnit, type PlateUnit } from '../lib/plates';
import { useReminderSetting } from '../lib/reminderSettings';
import { useLocalUserId } from '../lib/localUserId';

type Colors = ReturnType<typeof useTheme>['colors'];
type Screen = 'pro' | 'accent' | 'done' | 'rotation';

const ENTITLEMENT_ID = 'Dosr.ai Pro';
const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// The lab drew these screens in a 340 × 737 frame; the phones they ship to
// are wider and taller (393 × 852, 430 × 932). The lab's point sizes on
// those phones filled three quarters of the screen, which is the blank space
// Fernando saw at the bottom and sides (10-13). `k` scales the whole layout
// with the screen so it fills it the way the lab frame did, capped so a
// tablet doesn't balloon. Every size below is the lab's number × k.
// Own geometry (A3 sweep): the whole layout scales together, so sizes stay the lab's numbers × k
// instead of snapping to ladder B; the ones already on the ladder are written as SIZE.* × k.
const LAB = { w: 340, h: 737 };
function useLabScale() {
  const { width, height } = useWindowDimensions();
  return Math.min(1.3, Math.max(1, Math.min(width / LAB.w, height / LAB.h)));
}

// What just opened, with where it lives. Every line is a shipped gate.
const UNLOCKED: [string, string, IconName][] = [
  // Pro's real cap: 100 a day (coach-reply PRO_COACH_DAILY_LIMIT, the paywall's own line) (C4 #19).
  ['Kuma · 100 a day', 'ASK KUMA · UP FROM 3 A DAY', 'comment'],
  // History is free (D20); Progress is what Pro opens (E27). Places named as they are in 1.1 (E14).
  ['Progress · all four areas', 'PROGRESS TAB · ALL FOUR CARDS', 'trend'],
  ['Stacks & bloodwork · unlimited', 'STACKS · LIBRARY · LABS', 'flask'],
  ['Export', 'SETTINGS › ACCOUNT › EXPORT', 'upload'],
];

// The lift example on the done screen: a bar and a 45 (or 20) each side.
const LIFT: Record<PlateUnit, { bar: number; plates: number[]; top: string; e1rm: string }> = {
  lb: { bar: 45, plates: [45, 45], top: '225 × 5', e1rm: 'EST. 1RM 262 LB' },
  kg: { bar: 20, plates: [20, 20], top: '100 × 5', e1rm: 'EST. 1RM 117 KG' },
};

const dateLabel = (d: Date) => `${MONTHS[d.getMonth()]} ${d.getDate()}`;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function time12(hhmm: string | undefined): string {
  const m = hhmm?.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return '';
  const h = +m[1];
  return `${((h + 11) % 12) + 1}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`;
}
const stripRoute = (name: string) => name.replace(/\s*\(.*\)$/, '');

// Mounted only while open (lib/useOpenMount, C4 #24): closed, none of the welcome's data work runs.
export default function ProWelcome(props: { visible: boolean; onClose: () => void }) {
  return useOpenMount(props.visible) ? <ProWelcomeScreens {...props} /> : null;
}

function ProWelcomeScreens({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  useHoldsTour(visible);
  const insets = useSafeAreaInsets();
  const { colors, accentKey, setAccentKey, themeKey, setThemeKey } = useTheme();
  const onAccent = useOnAccent(); // ink on an accent fill: white on Crimson (C4 #21)
  const { nickname } = useAppData();
  const { doses, siteLogs, restPeriods } = useDoses();
  // What this person tracks (C49): the done screen shows only their parts. A lifter or food-only
  // user never sees injection sites or a rotation.
  const { protocols } = useStack();
  const { liftSessions } = useLiftSessions();
  const { nutritionLogs } = useFoodLogs();
  const { gymPlan } = useGymSetup();
  // Onboarding picks count as much as logs: someone who buys on day one has no logs yet.
  const [profile] = useProfile();
  const focus = profile.focus ?? [];
  const tracksDoses = focus.includes('cmpd') || doses.length > 0 || protocols.some((p) => (p.items || []).length > 0);
  const tracksLifts = focus.includes('lift') || liftSessions.length > 0 || !isUntouched(gymPlan);
  const tracksFood = focus.includes('food') || nutritionLogs.length > 0;
  // The lift card is the hero for doses and lift users (as before); a food-only user gets the food one.
  const foodHero = tracksFood && !tracksLifts && !tracksDoses;
  const { unitSystem } = usePrefs();
  const { demographics } = useFoodSetup();
  const { customerInfo, offerings } = useRevenueCat();
  const reduced = useReducedMotion();
  const k = useLabScale();
  const { userId: rid } = useLocalUserId();
  const [reminderTime] = useReminderSetting('reminderTime', rid);
  // Their syringe, drawn to their last calculated draw (the calculator's memory).
  // Held stable so the preview (memoised) doesn't redraw its SVG on every pick.
  const lastDraw = useLastDraw();
  const draw = useMemo(() => lastDraw, [lastDraw.spec.id, lastDraw.frac, lastDraw.known]); // eslint-disable-line react-hooks/exhaustive-deps

  const [unlocking, setUnlocking] = useState(true);
  const [revealed, setRevealed] = useState(false);
  const [screen, setScreen] = useState<Screen>('pro');
  const [dir, setDir] = useState<1 | -1>(1);
  // The accent being tried on screen 2; applied on "Use".
  const [tryKey, setTryKey] = useState<AccentKey>(accentKey);
  const [shareOpen, setShareOpen] = useState(false);
  const { rotation, save: saveRotation } = useSiteRotation();

  useEffect(() => {
    if (visible) {
      setUnlocking(true);
      setRevealed(false);
      setScreen('pro');
      setDir(1);
      setTryKey(accentKey);
      setShareOpen(false);
    }
    // Reset on open only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Entry #1: their first dose ever, the oldest (the same reducer as FirstDosePaywall), so
  // someone who upgrades months in never sees their latest dose called #1 (C4 #20).
  const entry = useMemo(
    () => (doses.length ? doses.reduce((a, b) => (((b.date || '').localeCompare(a.date || '') || b.id - a.id) < 0 ? b : a)) : null),
    [doses],
  );
  // Tomorrow and the rotation follow what they dose NOW: the newest entry (unchanged).
  const latest = useMemo(
    () => (doses.length ? doses.reduce((a, b) => (b.id > a.id ? b : a)) : null),
    [doses],
  );
  const latestSite = latest?.site ? INJECTION_SITES.find((s) => s.id === latest.site) : null;
  const latestLine = latest ? `${latest.amount ?? ''} ${latest.unit ?? ''}`.trim() : '';
  const doseLine = entry ? `${entry.amount ?? ''} ${entry.unit ?? ''}`.trim() : '';
  const previewEntry = useMemo(() => (entry ? { peptide: entry.peptide, dose: doseLine } : null), [entry, doseLine]);
  const pick = useCallback((key: AccentKey) => {
    haptic('tick');
    setTryKey(key);
  }, []);
  const entrySite = entry?.site ? INJECTION_SITES.find((s) => s.id === entry.site) : null;
  const entryHow = [entrySite ? stripRoute(entrySite.name) : '', entry?.route ?? ''].filter(Boolean).join(' · ').toUpperCase();
  const entryWhen = entry ? `${dateLabel(entry.date ? new Date(entry.date + 'T12:00:00') : new Date())} · ${time12(entry.time)}`.replace(/ · $/, '') : '';

  // The plan line, from the live entitlement: "DOSR Pro Annual · trial ends
  // Oct 19 · then $79.99/yr". Falls back to just the plan when a piece is unknown.
  const subline = useMemo(() => {
    const ent = customerInfo?.entitlements.active[ENTITLEMENT_ID];
    const current = offerings?.current;
    const annual = current?.annual?.product;
    const monthly = current?.monthly?.product;
    const isAnnual = !!ent && !!annual && ent.productIdentifier === annual.identifier;
    const isMonthly = !!ent && !!monthly && ent.productIdentifier === monthly.identifier;
    const plan = isMonthly ? 'DOSR-AI Pro Monthly' : 'DOSR-AI Pro Annual';
    const price = isMonthly ? monthly?.priceString : isAnnual ? annual?.priceString : null;
    const per = isMonthly ? '/mo' : '/yr';
    const end = ent?.expirationDate ? dateLabel(new Date(ent.expirationDate)) : null;
    if (ent?.periodType === 'TRIAL' && end && price) return `${plan} · trial ends ${end} · then ${price}${per}`;
    if (end) return `${plan} · renews ${end}`;
    return plan;
  }, [customerInfo, offerings]);

  // Tomorrow's entry: the reminder time and the next site in rotation.
  const gender: 'male' | 'female' = demographics?.gender === 'female' ? 'female' : 'male';
  const { sites: positionedSites } = useSitePositions(gender);
  const statuses = useMemo(() => allSiteStatuses(siteLogs, restPeriods), [siteLogs, restPeriods]);
  // The rotation on offer: the entry's route, six sites in turn. Once saved,
  // Log Dose suggests from it and "next" below follows it.
  const proposed = useMemo(() => defaultRotation(latest?.route ?? latestSite?.route), [latest?.route, latestSite?.route]);
  const rotationList = useMemo(() => (rotation ? rotationSites(rotation) : null), [rotation]);
  const next = useMemo(
    () => (rotationList ? rotationNext(rotationList, siteLogs) : nextSite(INJECTION_SITES, statuses, latest?.peptide)),
    [rotationList, siteLogs, statuses, latest?.peptide],
  );
  const plan = useMemo(() => rotationPlan(proposed, siteLogs, 6), [proposed, siteLogs]);
  const restDays = (() => {
    const route = proposed[0]?.route ?? 'SubQ';
    const own = proposed.map((s) => restPeriods[s.id]).find((d) => typeof d === 'number');
    return own ?? DEFAULT_REST[route] ?? 3;
  })();
  const unit = plateUnit(unitSystem);

  const name = nickname.trim();
  const go = (to: Screen, d: 1 | -1 = 1) => {
    haptic('light');
    setDir(d);
    setScreen(to);
  };
  const close = () => {
    haptic('light');
    onClose();
  };

  const enter = (ms: number) => (reduced ? undefined : FadeInDown.delay(ms).duration(MOTION.duration.base).easing(EASE_OUT));
  const slideIn = screen === 'pro' ? undefined : reduced ? FadeIn.duration(MOTION.duration.fast) : (dir === 1 ? SlideInRight : SlideInLeft).duration(MOTION.duration.page).easing(EASE_OUT);
  // No exit slide on web: reanimated's web layout animations throw when the
  // leaving screen's node is gone before the animation cleans up (dev check).
  const slideOut = reduced || Platform.OS === 'web' ? undefined : (dir === 1 ? SlideOutLeft : SlideOutRight).duration(MOTION.duration.page).easing(EASE_OUT);

  const kicker = { fontSize: 9.5 * k, fontFamily: fonts.mono, fontWeight: '500' as const, letterSpacing: 1.1 * k, color: colors.mutedHi };
  const h2 = { fontSize: 26 * k, fontWeight: '800' as const, fontFamily: fonts.extrabold, letterSpacing: -0.9 * k, lineHeight: 29 * k, color: colors.ink };
  const lede = { fontSize: 12.5 * k, lineHeight: 18 * k, fontFamily: fonts.regular, color: colors.mutedHi };
  const card = { backgroundColor: colors.card, ...CARD_DEPTH, borderWidth: 1, borderColor: colors.border, borderRadius: 14 * k };
  const chip = { backgroundColor: colors.emDim, borderWidth: 1, borderColor: colors.emLine, borderRadius: 7 * k, paddingVertical: 4 * k, paddingHorizontal: 8 * k };
  const chipText = { fontSize: 10 * k, fontWeight: '700' as const, fontFamily: fonts.mono, letterSpacing: 1.4 * k, color: colors.em };
  const rowText = { fontSize: 12.5 * k, fontWeight: '700' as const, fontFamily: fonts.bold, color: colors.ink };

  return (
    <Modal visible={visible} animationType="none" onRequestClose={close}>
      {/* colors.bg paints Light (Backdrop draws nothing there); on Dark Premium the
          Obsidian backdrop sits over it, outside the ScrollView. ProUnlock's shade still covers
          everything until its iris opens onto this. */}
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: Math.max(insets.top, 20) + 6, paddingBottom: insets.bottom }}>
        <Backdrop />
        {/* The screen underneath mounts as the iris starts to open */}
        {(revealed || !unlocking) && (
          <Animated.View key={screen} entering={slideIn} exiting={slideOut} style={{ flex: 1 }}>
            <ScrollView
              contentContainerStyle={{ paddingHorizontal: 16 * k, paddingTop: SPACE.md * k, paddingBottom: SPACE.xl * k, gap: 12 * k, flexGrow: 1 }}
              showsVerticalScrollIndicator={false}
            >
              {screen === 'pro' && (
                <>
                  <Animated.View entering={enter(80)}>
                    <Brand colors={colors} k={k} />
                  </Animated.View>
                  <View style={{ alignItems: 'center', gap: SPACE.sm * k, paddingTop: SPACE.sm * k }}>
                    <Animated.View entering={enter(135)}>
                      <Dash text={`Unlocked · ${dateLabel(new Date())}`} colors={colors} k={k} />
                    </Animated.View>
                    <ProWord color={colors.em} glow={colors.emGlow} reduced={reduced} k={k} />
                    <Animated.Text maxFontSizeMultiplier={TEXT_SCALE_CAP} entering={enter(190)} style={{ fontSize: SIZE.xl * k, fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: -0.7 * k, color: colors.ink }}>
                      {name ? `Welcome in, ${name}.` : 'Welcome in.'}
                    </Animated.Text>
                    <Animated.Text maxFontSizeMultiplier={TEXT_SCALE_CAP} entering={enter(245)} style={lede}>
                      Everything’s open. Here’s what changed.
                    </Animated.Text>
                  </View>

                  {/* Entry #1 — the first line of their log, lit in the accent like the lab's */}
                  {entry && (
                    <Animated.View
                      entering={enter(300)}
                      style={[card, heroGlow(colors.em), { borderColor: colors.emLine, paddingHorizontal: SPACE.md * k, paddingTop: SPACE.md * k, paddingBottom: SPACE.md * k, gap: SPACE.xs * k }]}
                    >
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Dash text="Entry #1" colors={colors} k={k} />
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 * k }}>
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[kicker, { fontSize: 10 * k, letterSpacing: 0.6 * k, fontFamily: fonts.regular }]}>{entryWhen.toUpperCase()}</Text>
                          <Pressable
                            onPress={() => {
                              haptic('light');
                              setShareOpen(true);
                            }}
                            hitSlop={8}
                            accessibilityLabel="Share Entry #1"
                            style={{ width: 28 * k, height: 28 * k, borderRadius: 8 * k, backgroundColor: colors.emDim, borderWidth: 1, borderColor: colors.emLine, alignItems: 'center', justifyContent: 'center' }}
                          >
                            <Icon name="share" size={13 * k} color={colors.em} strokeWidth={2.2} />
                          </Pressable>
                        </View>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 * k }}>
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 17 * k, fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: -0.3 * k, color: colors.ink, flexShrink: 1 }} numberOfLines={1}>
                          {entry.peptide}
                        </Text>
                        {!!doseLine && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm * k, fontWeight: '700', fontFamily: fonts.mono, color: colors.em }}>{doseLine}</Text>}
                      </View>
                      {!!entryHow && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[kicker, { fontSize: 10.5 * k, letterSpacing: 0.4 * k, fontFamily: fonts.regular }]}>{entryHow}</Text>}
                      <View style={{ marginTop: 4 * k }}>
                        <SyringeStrip spec={draw.spec} frac={draw.frac} fill={colors.em} />
                      </View>
                    </Animated.View>
                  )}

                  <Animated.Text maxFontSizeMultiplier={TEXT_SCALE_CAP} entering={enter(355)} style={[kicker, { fontSize: 10 * k, letterSpacing: 0.4 * k, color: colors.muted, textAlign: 'center', marginTop: -4 * k, fontFamily: fonts.regular }]}>
                    {subline}
                  </Animated.Text>

                  {/* What opened, and where it lives */}
                  <Animated.View entering={enter(410)} style={card}>
                    {UNLOCKED.map(([t, s, icon], i) => (
                      <View
                        key={t}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: SPACE.md * k,
                          paddingVertical: SPACE.sm * k,
                          paddingHorizontal: 12 * k,
                          borderTopWidth: i ? 1 : 0,
                          borderTopColor: colors.sub,
                        }}
                      >
                        <View style={{ width: 28 * k, height: 28 * k, borderRadius: 8 * k, backgroundColor: colors.emDim, alignItems: 'center', justifyContent: 'center' }}>
                          <Icon name={icon} size={14 * k} color={colors.em} strokeWidth={2} />
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={rowText}>{t}</Text>
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[kicker, { letterSpacing: 0.6 * k, marginTop: 1 }]} numberOfLines={1}>
                            {s}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </Animated.View>

                  <View style={{ flex: 1 }} />
                  <Animated.View entering={enter(465)} style={{ gap: 4 * k }}>
                    <Cta label="Choose your accent" colors={colors} k={k} onPress={() => go('accent')} />
                    <Quiet label="Not now" colors={colors} k={k} onPress={() => go('done')} />
                  </Animated.View>
                </>
              )}

              {screen === 'accent' && (
                <>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md * k }}>
                    <Back colors={colors} k={k} onPress={() => go('pro', -1)} />
                    <Dash text="Pro · make it yours" colors={colors} k={k} />
                  </View>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={h2}>Choose your accent.</Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[lede, { marginTop: -4 * k }]}>Every button, switch and glow follows it. Your doses, lifts, food and water keep their own colours.</Text>

                  <Preview
                    accentKey={tryKey}
                    colors={colors}
                    k={k}
                    entry={previewEntry}
                    nextSite={next ? stripRoute(next.name) : null}
                    draw={draw}
                    reduced={reduced}
                  />

                  {/* Four, then three, like Settings */}
                  <View style={{ gap: SPACE.sm * k }}>
                    {accentRows(PICKABLE_ACCENTS as readonly AccentKey[]).map((row, r) => (
                      <View key={r} style={{ flexDirection: 'row', gap: SPACE.sm * k }}>
                        {row.map((key) => (
                          <AccentDot key={key} accentKey={key} sel={key === tryKey} k={k} onPick={pick} />
                        ))}
                      </View>
                    ))}
                  </View>

                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.md * k }}>
                    <Dash text="Look" colors={colors} k={k} />
                    <View style={{ flexDirection: 'row', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.borderHi, borderRadius: 9 * k, padding: 2 * k }}>
                      {PICKABLE_THEMES.map((key) => {
                        const on = key === themeKey;
                        return (
                          <Pressable
                            key={key}
                            onPress={() => {
                              haptic('tick');
                              setThemeKey(key);
                            }}
                            style={{ paddingVertical: SPACE.sm * k, paddingHorizontal: SPACE.md * k, borderRadius: 7 * k, backgroundColor: on ? colors.em : 'transparent' }}
                          >
                            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 11.5 * k, fontWeight: '700', fontFamily: fonts.bold, color: on ? onAccent : colors.mutedHi }}>
                              {key === 'dark' ? 'Dark' : THEMES[key].name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <View style={{ flex: 1 }} />
                  <View style={{ gap: 4 * k }}>
                    <Cta
                      label={`Use ${ACCENTS[tryKey].name}`}
                      colors={colors}
                      k={k}
                      onPress={() => {
                        setAccentKey(tryKey, true);
                        go('done');
                      }}
                    />
                    <Quiet label="Keep the default" colors={colors} k={k} onPress={() => go('done')} />
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[kicker, { fontSize: 10 * k, letterSpacing: 0.2 * k, color: colors.muted, textAlign: 'center', fontFamily: fonts.regular }]}>Change either any time in Settings.</Text>
                  </View>
                </>
              )}

              {screen === 'done' && (
                <>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Brand colors={colors} k={k} />
                    <View style={chip}>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={chipText}>PRO</Text>
                    </View>
                  </View>
                  <Animated.Text maxFontSizeMultiplier={TEXT_SCALE_CAP} entering={enter(140)} style={h2}>
                    {name ? `You’re set, ${name}.` : 'You’re set.'}
                  </Animated.Text>
                  <Animated.Text maxFontSizeMultiplier={TEXT_SCALE_CAP} entering={enter(185)} style={[lede, { marginTop: -6 * k }]}>
                    {entry ? 'Entry #1 is in. DOSR-AI tracks more than doses.' : 'Everything you track is open now.'}
                  </Animated.Text>

                  {/* Food — the hero for someone who only logs food (C49) */}
                  {foodHero ? (
                    <Animated.View
                      entering={enter(230)}
                      style={[card, heroGlow(colors.em), { borderColor: colors.emLine, backgroundColor: colors.cardHi, paddingHorizontal: SPACE.lg * k, paddingTop: SPACE.md * k, paddingBottom: 12 * k, gap: SPACE.sm * k }]}
                    >
                      <Dash text="Food" colors={colors} k={k} />
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xl * k, fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: -0.7 * k, lineHeight: 25 * k, color: colors.ink, marginTop: 4 * k }}>Your plate, read for you.</Text>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 11.5 * k, lineHeight: 16 * k, fontFamily: fonts.regular, color: colors.mutedHi }}>Snap a meal and the macros come back. Pro reads up to 10 photos a day.</Text>
                    </Animated.View>
                  ) : (
                  <>
                  {/* Lifts — the one hero (free for everyone) */}
                  <Animated.View
                    entering={enter(230)}
                    style={[card, heroGlow(colors.em), { borderColor: colors.emLine, backgroundColor: colors.cardHi, paddingHorizontal: SPACE.lg * k, paddingTop: SPACE.md * k, paddingBottom: 12 * k, gap: SPACE.sm * k }]}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      {/* Lifting is free (no Pro gate), so the card never says Pro (C4 #5). */}
                      <Dash text="Lifts" colors={colors} k={k} />
                    </View>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xl * k, fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: -0.7 * k, lineHeight: 25 * k, color: colors.ink, marginTop: 4 * k }}>Track your lift day.</Text>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 11.5 * k, lineHeight: 16 * k, fontFamily: fonts.regular, color: colors.mutedHi }}>Top set, est. 1RM and the plates to load, every session.</Text>
                    <Barbell unit={unit} bar={LIFT[unit].bar} plates={LIFT[unit].plates} colors={colors} reduced={reduced} />
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 * k, marginTop: 2 * k }}>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 14.5 * k, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.ink }}>Bench press</Text>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm * k, fontWeight: '700', fontFamily: fonts.mono, color: colors.em }}>{LIFT[unit].top}</Text>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[kicker, { marginLeft: 'auto', letterSpacing: 0.8 * k }]}>{LIFT[unit].e1rm}</Text>
                    </View>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[kicker, { color: colors.muted, letterSpacing: 0.8 * k }]}>
                      {`BAR ${LIFT[unit].bar} · ${LIFT[unit].plates.join(' · ')} EACH SIDE`}
                    </Text>
                  </Animated.View>

                  </>
                  )}

                  {/* Tomorrow's entry and the rotation: dose users only (C49) */}
                  {tracksDoses && (
                  <>
                  {/* Tomorrow's entry, on the map */}
                  <Animated.View entering={enter(275)} style={[card, { flexDirection: 'row', alignItems: 'center', gap: 12 * k, paddingVertical: SPACE.md * k, paddingHorizontal: 12 * k }]}>
                    <View style={{ width: 30 * k, height: 60 * k }} pointerEvents="none">
                      {next && (
                        <BodyMap view={next.view} gender={gender} sites={positionedSites} statuses={statuses} selectedId={next.id} height={60 * k} />
                      )}
                    </View>
                    <View style={{ flex: 1, minWidth: 0, gap: SPACE.xs * k }}>
                      <Dash text="Entry #2 · tomorrow" colors={colors} k={k} />
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm * k, fontFamily: fonts.regular, color: colors.mutedHi }} numberOfLines={1}>
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontWeight: '800', fontFamily: fonts.extrabold, color: colors.ink }}>{time12(reminderTime)}</Text>
                        {next ? ' · ' : ''}
                        {next && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontWeight: '800', fontFamily: fonts.extrabold, color: colors.ink }}>{stripRoute(next.name)}</Text>}
                      </Text>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[kicker, { color: colors.em, letterSpacing: 0.8 * k }]} numberOfLines={1}>
                        {[latest?.peptide, latestLine].filter(Boolean).join(' · ').toUpperCase() || 'NEXT IN ROTATION'}
                      </Text>
                    </View>
                    <Pressable onPress={() => go('rotation')} hitSlop={8} style={{ alignItems: 'center', gap: 4 * k }}>
                      <Icon name="rotate" size={13 * k} color={colors.em} strokeWidth={2.2} />
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs * k, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>Change</Text>
                    </Pressable>
                  </Animated.View>

                  {/* Kuma's one line */}
                  <Animated.View entering={enter(320)} style={[card, { flexDirection: 'row', alignItems: 'center', gap: SPACE.md * k, paddingVertical: SPACE.md * k, paddingHorizontal: 12 * k }]}>
                    <Mascot pose="happy" size={34 * k} />
                    <View style={{ flex: 1, minWidth: 0, gap: 2 * k }}>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[kicker, { fontSize: 9 * k, letterSpacing: 1.4 * k, color: colors.muted, fontFamily: fonts.regular }]}>KUMA</Text>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 12 * k, lineHeight: 16 * k, fontFamily: fonts.regular, color: colors.text }}>
                        {rotation ? 'Rotation set. I’ll say where each one goes.' : 'Want me to plan the whole rotation?'}
                      </Text>
                    </View>
                    {rotation ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs * k }}>
                        <Icon name="check" size={12 * k} color={colors.em} strokeWidth={2.6} />
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 10 * k, fontWeight: '700', fontFamily: fonts.mono, letterSpacing: 1 * k, color: colors.em }}>GOT IT</Text>
                      </View>
                    ) : (
                      <Bounce onPress={() => go('rotation')} style={{ backgroundColor: colors.em, borderRadius: 9 * k, paddingVertical: 8 * k, paddingHorizontal: SPACE.md * k }}>
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 11.5 * k, fontWeight: '700', fontFamily: fonts.bold, color: onAccent }}>Set it up</Text>
                      </Bounce>
                    )}
                  </Animated.View>

                  </>
                  )}

                  <View style={{ flex: 1 }} />
                  <Animated.View entering={enter(365)} style={{ gap: 4 * k }}>
                    <Cta label="Back to today" colors={colors} k={k} onPress={close} />
                    {entry && <Quiet label="Share Entry #1" colors={colors} k={k} onPress={() => setShareOpen(true)} />}
                  </Animated.View>
                </>
              )}
              {screen === 'rotation' && (
                <>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md * k }}>
                    <Back colors={colors} k={k} onPress={() => go('done', -1)} />
                    <Dash text="Kuma · site rotation" colors={colors} k={k} />
                  </View>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={h2}>Your rotation.</Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[lede, { marginTop: -4 * k }]}>
                    {`Six sites, in turn. Each one rests ${restDays} day${restDays === 1 ? '' : 's'} before it’s used again.`}
                  </Text>

                  {/* The map: today's site red, the next one selected */}
                  <View style={[card, { flexDirection: 'row', alignItems: 'center', gap: SPACE.md * k, paddingVertical: SPACE.md * k, paddingHorizontal: 12 * k }]}>
                    <View style={{ width: 112 * k, height: 224 * k }} pointerEvents="none">
                      <BodyMap view="front" gender={gender} sites={positionedSites.filter((s) => proposed.some((p) => p.id === s.id))} statuses={statuses} selectedId={plan[0]?.id ?? null} height={224 * k} />
                    </View>
                    <View style={{ flex: 1, gap: SPACE.sm * k }}>
                      {[
                        ['USED TODAY', SITE_STATE_COLOR.today],
                        ['NEXT', colors.em],
                        ['FRESH', SITE_STATE_COLOR.fresh],
                        ['RESTING', SITE_STATE_COLOR.resting],
                      ].map(([label, c]) => (
                        <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm * k }}>
                          <View style={{ width: 9 * k, height: 9 * k, borderRadius: 4.5 * k, backgroundColor: c }} />
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[kicker, { letterSpacing: 0.8 * k, color: colors.mutedHi }]}>{label}</Text>
                        </View>
                      ))}
                    </View>
                  </View>

                  {/* The next six entries, dated */}
                  <View style={card}>
                    {plan.map((site, n) => {
                      const when = new Date();
                      when.setDate(when.getDate() + 1 + n);
                      const day = n === 0 ? 'TOMORROW' : `${DAYS[when.getDay()]} ${when.getDate()}`.toUpperCase();
                      return (
                        <View key={`${site.id}-${n}`} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md * k, paddingVertical: 8 * k, paddingHorizontal: 12 * k, borderTopWidth: n ? 1 : 0, borderTopColor: colors.sub }}>
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ width: 34 * k, fontSize: SIZE.xs * k, fontWeight: '700', fontFamily: fonts.mono, color: n === 0 ? colors.em : colors.muted }}>{`#${n + 2}`}</Text>
                          <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm * k }}>
                            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={rowText} numberOfLines={1}>{stripRoute(site.name)}</Text>
                            {n === 0 && (
                              <View style={[chip, { borderRadius: 5 * k, paddingVertical: 2 * k, paddingHorizontal: SPACE.xs * k }]}>
                                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[chipText, { fontSize: 8.5 * k, letterSpacing: 1 * k, fontFamily: fonts.regular }]}>NEXT</Text>
                              </View>
                            )}
                          </View>
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[kicker, { fontSize: 10 * k, letterSpacing: 0.6 * k, textAlign: 'right', fontFamily: fonts.regular }]}>{`${day} · ${time12(reminderTime).toUpperCase()}`}</Text>
                        </View>
                      );
                    })}
                  </View>

                  <View style={{ flex: 1 }} />
                  <View style={{ gap: 4 * k }}>
                    <Cta
                      label="Save rotation"
                      colors={colors}
                      k={k}
                      onPress={() => {
                        saveRotation(proposed);
                        haptic('success');
                        go('done', -1);
                      }}
                    />
                    <Quiet label="I’ll pick each time" colors={colors} k={k} onPress={() => go('done', -1)} />
                  </View>
                </>
              )}
            </ScrollView>
          </Animated.View>
        )}

        <ShareCard visible={shareOpen} entry={entry} onClose={() => setShareOpen(false)} />

        {unlocking && (
          <ProUnlock onReveal={() => setRevealed(true)} onDone={() => setUnlocking(false)} />
        )}
      </View>
    </Modal>
  );
}

// PRO settles from large as the iris opens. A shared value rather than a
// layout animation, in a fixed box, so the lines under it never move.
function ProWord({ color, glow, reduced, k }: { color: string; glow: string; reduced: boolean; k: number }) {
  const p = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (!reduced) p.value = withDelay(120, withTiming(1, { duration: 640, easing: EASE_OUT }));
  }, [p, reduced]);
  const style = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ scale: 1.35 - 0.35 * p.value }] }));
  return (
    <View style={{ height: 70 * k, justifyContent: 'center', alignItems: 'center', marginTop: 2 * k }}>
      <Animated.Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
        style={[
          {
            fontSize: 64 * k,
            fontWeight: '900',
            fontFamily: fonts.black,
            letterSpacing: 7.7 * k,
            lineHeight: 68 * k,
            color,
            paddingLeft: SPACE.sm * k,
            textAlign: 'center',
            textShadowColor: glow,
            textShadowRadius: 36 * k,
            textShadowOffset: { width: 0, height: 0 },
          },
          style,
        ]}
      >
        PRO
      </Animated.Text>
    </View>
  );
}

// ── Pieces ──────────────────────────────────────────────────────────────────

function Dash({ text, colors, k = 1 }: { text: string; colors: Colors; k?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm * k, flexShrink: 1 }}>
      <View style={{ width: 14 * k, height: 2 * k, borderRadius: 1 * k, backgroundColor: colors.em }} />
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: 10.5 * k, fontFamily: fonts.mono, fontWeight: '500', letterSpacing: 1.4 * k, textTransform: 'uppercase', color: colors.mutedHi }}>
        {text}
      </Text>
    </View>
  );
}

function Brand({ colors, k = 1 }: { colors: Colors; k?: number }) {
  const { themeKey } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 * k }}>
      <LogoMark px={Math.round(26 * k)} accent={colors.em} blade={themeKey === 'light' ? '#cfd8d2' : '#e6efe8'} disc="#0c0f0c" dot={colors.emHi} />
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 14 * k, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.5 * k, color: colors.ink }}>
        DOSR<Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.em }}>-AI</Text>
      </Text>
    </View>
  );
}

// The lab's CTA carries the accent's glow under it.
function Cta({ label, colors, k = 1, onPress }: { label: string; colors: Colors; k?: number; onPress: () => void }) {
  const onAccent = useOnAccent(); // ink on an accent fill: white on Crimson (C4 #21)
  return (
    <Bounce
      onPress={onPress}
      haptic="medium"
      style={{ width: '100%', backgroundColor: colors.em, minHeight: 50 * k, borderRadius: 13 * k, alignItems: 'center', justifyContent: 'center', boxShadow: `0px 0px ${24 * k}px ${colors.emGlow}` }}
    >
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md * k, fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: -0.2 * k, color: onAccent }}>{label}</Text>
    </Bounce>
  );
}

function Quiet({ label, colors, k = 1, onPress }: { label: string; colors: Colors; k?: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} style={{ height: 40 * k, alignItems: 'center', justifyContent: 'center' }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 14 * k, fontWeight: '600', fontFamily: fonts.semibold, color: colors.text }}>{label}</Text>
    </Pressable>
  );
}

function Back({ colors, k = 1, onPress }: { colors: Colors; k?: number; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityLabel="Back"
      style={{ width: 32 * k, height: 32 * k, borderRadius: 10 * k, backgroundColor: colors.sub, borderWidth: 1, borderColor: colors.borderHi, alignItems: 'center', justifyContent: 'center' }}
    >
      <Icon name="chevL" size={14 * k} color={colors.mutedHi} strokeWidth={2.2} />
    </Pressable>
  );
}

// The app, previewed in a candidate accent: brand row and streak, Entry #1
// with the next site, the Log dose button, the tab bar. It washes in place
// when the accent changes. Memoised: a pick re-renders it once, for the
// colour, and nothing else on the screen.
const Preview = React.memo(function Preview({
  accentKey,
  colors,
  k,
  entry,
  nextSite: nextName,
  draw,
  reduced,
}: {
  accentKey: AccentKey;
  colors: Colors;
  k: number;
  entry: { peptide: string; dose: string } | null;
  nextSite: string | null;
  draw: ReturnType<typeof useLastDraw>;
  reduced: boolean;
}) {
  const a = ACCENTS[accentKey];
  const { themeKey } = useTheme();
  // The accent being tried, not the applied one: the kit's contrast rule on it (C4 #21, E14).
  const onA = inkOn(a.base);
  // No dip on a pick (Fernando 10-13): the card just takes the new colours.
  return (
    <Animated.View
      style={{ backgroundColor: colors.card, ...CARD_DEPTH, borderWidth: 1, borderColor: colors.border, borderRadius: 14 * k, padding: 12 * k, gap: SPACE.md * k }}
      accessibilityLabel={`Preview in ${a.name}`}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm * k }}>
          <LogoMark px={Math.round(18 * k)} accent={a.base} blade={themeKey === 'light' ? '#cfd8d2' : '#e6efe8'} disc="#0c0f0c" dot={a.hi} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 12 * k, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.4 * k, color: colors.ink }}>
            DOSR<Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: a.base }}>-AI</Text>
          </Text>
        </View>
        <View style={{ width: 24 * k, height: 24 * k, borderRadius: 12 * k, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.amberDim, borderWidth: 1, borderColor: 'rgba(245,158,11,.4)' }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 10 * k, fontWeight: '700', fontFamily: fonts.mono, color: '#fbbf24' }}>1</Text>
        </View>
      </View>
      <View style={{ gap: 4 * k }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm * k }}>
            <View style={{ width: 14 * k, height: 2 * k, borderRadius: 1 * k, backgroundColor: a.base }} />
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 10.5 * k, fontFamily: fonts.mono, fontWeight: '500', letterSpacing: 1.4 * k, color: colors.mutedHi }}>ENTRY #1</Text>
          </View>
          {!!nextName && (
            <View style={{ backgroundColor: a.dim, borderWidth: 1, borderColor: a.line, borderRadius: 6 * k, paddingVertical: SPACE.xs * k, paddingHorizontal: 8 * k }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 9.5 * k, fontWeight: '700', fontFamily: fonts.mono, color: a.base }}>{`NEXT · ${nextName.toUpperCase()}`}</Text>
            </View>
          )}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 * k }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 14 * k, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.ink, flexShrink: 1 }} numberOfLines={1}>
            {entry?.peptide ?? 'Your compound'}
          </Text>
          {!!entry?.dose && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 12 * k, fontWeight: '700', fontFamily: fonts.mono, color: a.base }}>{entry.dose}</Text>}
        </View>
        <SyringeStrip spec={draw.spec} frac={draw.frac} fill={a.base} />
      </View>
      <View style={{ height: 40 * k, borderRadius: 12 * k, backgroundColor: a.base, alignItems: 'center', justifyContent: 'center', boxShadow: `0px ${10 * k}px ${24 * k}px ${a.glow}` }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm * k, fontWeight: '800', fontFamily: fonts.extrabold, color: onA }}>+ Log dose</Text>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', paddingTop: 8 * k, borderTopWidth: 1, borderTopColor: colors.sub }}>
        {[0, 1, 2, 3, 4].map((i) =>
          i === 2 ? (
            <View key={i} style={{ width: 22 * k, height: 22 * k, borderRadius: 11 * k, backgroundColor: colors.card, borderWidth: 1, borderColor: a.base }} />
          ) : (
            <View key={i} style={{ width: 14 * k, height: 14 * k, borderRadius: 4 * k, backgroundColor: i === 0 ? a.base : colors.borderHi }} />
          ),
        )}
      </View>
    </Animated.View>
  );
});

// A loaded bar, drawn the way components/lifts/BarbellLoader.tsx draws it
// (same design box, collars, plate sizes from lib/plates.ts), without the
// controls. The plates slide on from the sleeve ends as the card lands.
const BOX_W = 358;
const BOX_H = 150;
const CY = 68;
const LEFT_COLLAR = 101;
const RIGHT_COLLAR = 257;
// The pair slides on from the end of each sleeve with a little overshoot
// (BarbellLoader's slide, as a shared value so it runs the same on web).
function Plate({ dx, delay, reduced, style, children }: { dx: number; delay: number; reduced: boolean; style: ViewStyle; children: React.ReactNode }) {
  const p = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (!reduced) p.value = withDelay(delay, withTiming(1, { duration: 440, easing: Easing.out(Easing.cubic) }));
  }, [p, delay, reduced]);
  const anim = useAnimatedStyle(() => {
    const t = p.value;
    // 0 → 0.6: in from dx to a 6% overshoot; 0.6 → 1: settle to 0
    const x = t < 0.6 ? dx * (1 - t / 0.6) + -dx * 0.06 * (t / 0.6) : -dx * 0.06 * (1 - (t - 0.6) / 0.4);
    return { opacity: Math.min(1, t / 0.6), transform: [{ translateX: x }] };
  });
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

function Barbell({ unit, bar, plates, colors, reduced }: { unit: PlateUnit; bar: number; plates: number[]; colors: Colors; reduced: boolean }) {
  const { width: screenW } = useWindowDimensions();
  const [boxW, setBoxW] = useState(Math.min(screenW - 68, BOX_W));
  const k = boxW / BOX_W;
  let cum = 0;
  const laid = [...plates]
    .sort((a, b) => b - a)
    .map((w, i) => {
      const spec = PLATES[unit].find((p) => p.weight === w);
      const t = spec?.thickness ?? 6;
      const R = spec?.halfHeight ?? 20;
      const at = cum;
      cum += t + 1;
      return { w, t, R, at, i };
    });
  const tallest = laid.length ? laid[0].R : 13;
  const knurl = [[124, 162], [196, 234], [172, 186]].flatMap(([a, b]) => {
    const xs: number[] = [];
    for (let x = a; x <= b; x += 4) xs.push(x);
    return xs;
  });
  const plate = (p: (typeof laid)[number], side: 'L' | 'R') => {
    const x = side === 'L' ? LEFT_COLLAR - p.at - p.t : RIGHT_COLLAR + p.at;
    const fs = p.t >= 13 ? 10 : p.t >= 10 ? 8.5 : p.t >= 7.5 ? 7 : 0;
    const label = fs ? String(p.w) : '';
    const gap = fs ? (label.length * fs * 0.62) / 2 + 4 : 0;
    const half = p.R - 6 - gap;
    return (
      <Plate
        key={`${side}${p.i}`}
        dx={side === 'L' ? -34 : 34}
        delay={420 + p.i * 110}
        reduced={reduced}
        style={{
          position: 'absolute',
          left: x * k,
          top: (CY - p.R) * k,
          width: p.t * k,
          height: p.R * 2 * k,
          borderRadius: 3 * k,
          backgroundColor: '#26262d',
          borderWidth: 1,
          borderColor: '#44444f',
          alignItems: 'center',
          overflow: 'hidden',
        }}
      >
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3 * k, backgroundColor: 'rgba(255,255,255,0.06)' }} />
        {half > 0 && (
          <>
            <View style={{ position: 'absolute', top: 6 * k, width: 2.5 * k, height: half * k, borderRadius: 1.25 * k, backgroundColor: colors.em }} />
            <View style={{ position: 'absolute', bottom: 6 * k, width: 2.5 * k, height: half * k, borderRadius: 1.25 * k, backgroundColor: colors.em }} />
          </>
        )}
        {label ? (
          <View style={{ position: 'absolute', top: 0, bottom: 0, justifyContent: 'center' }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ width: 40 * k, textAlign: 'center', fontSize: fs * k, fontFamily: fonts.mono, fontWeight: '800', color: '#e4e4e7', transform: [{ rotate: side === 'L' ? '-90deg' : '90deg' }] }}>
              {label}
            </Text>
          </View>
        ) : null}
      </Plate>
    );
  };
  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setBoxW(e.nativeEvent.layout.width)}
      accessible
      accessibilityLabel={`Barbell: ${plates.join(', ')} ${unit} each side on a ${bar} ${unit} bar`}
      style={{ width: '100%', aspectRatio: BOX_W / (BOX_H * 0.78), marginTop: 2 }}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${BOX_W} ${BOX_H * 0.78}`} style={{ position: 'absolute' }}>
        <Rect x={179 - (110 + (tallest / 57) * 50)} y={CY + 50} width={(110 + (tallest / 57) * 50) * 2} height={8} rx={4} fill="#000" opacity={0.35} />
        <Rect x={4} y={CY - 6} width={100} height={12} rx={3} fill="#7a7a84" />
        <Rect x={254} y={CY - 6} width={100} height={12} rx={3} fill="#7a7a84" />
        <Rect x={110} y={CY - 4} width={138} height={8} rx={3} fill="#8a8a94" />
        {knurl.map((x) => (
          <Line key={x} x1={x} y1={CY - 4} x2={x} y2={CY + 4} stroke="#6b6b75" strokeWidth={1.2} />
        ))}
        <Rect x={102} y={CY - 13} width={9} height={26} rx={2} fill="#a1a1aa" />
        <Rect x={247} y={CY - 13} width={9} height={26} rx={2} fill="#a1a1aa" />
      </Svg>
      {laid.map((p) => plate(p, 'L'))}
      {laid.map((p) => plate(p, 'R'))}
    </View>
  );
}
