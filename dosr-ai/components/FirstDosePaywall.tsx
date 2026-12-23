// FirstDosePaywall — the Pro sheet a user sees once, right after their first
// logged dose (lib/useFirstDosePaywall.ts). Designed in docs/labs/pro-lab
// (phone A, "Personal"). Since 10-28 it is the one sheet every lock opens; it uses the
// shared purchase logic (lib/usePaywallPurchase.ts) and components/Paywall.tsx's plan cards
// and legal links, so the 3.1.2
// surface — subscription titles, billing period, price per period, Terms and
// Privacy pinned on screen — is the same on both.
//
// What is different is the top half. It is about THEIR log, not a feature
// list: a bloodwork draw as the hero (the Labs marker row, same math and
// status colours as app/more/labs.tsx), a rail from Entry #1 through every
// entry after it (history is free for everyone since D20; the rail says so),
// and what Pro opens as six small drawings of the app's own objects, grey for
// the free cap and accent for Pro. Every number is a shipped gate:
//   Coach 3/day (assistant.tsx) · Photo logs 1 → 10 a day (nutrition-ai) · Stacks 2 ·
//   Bloodwork (labs.tsx) · accent picker (settings.tsx) · CSV + JSON.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MOTION } from '../lib/motion';
import { Image, Linking, Modal, ScrollView, Text, useWindowDimensions, View, type TextStyle } from 'react-native';
import { ShutterLoader } from './ShutterLoader';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Pressable } from './Pressable';
import { Bounce } from './Bounce';
import { Icon, type IconName } from './Icon';
import { PlanOption, PlanSkeleton, PRIVACY_URL, TERMS_URL } from './Paywall';
import { useTheme } from '../lib/ThemeContext';
import { useOnAccent } from './nutrition/kit';
import { CreatorCodeField } from './onboarding/CreatorCodeField';
import { useOpenMount } from '../lib/useOpenMount';
import { getOpenPaywall, setOpenPaywallStep, track } from '../lib/analytics';
import { CARD_DEPTH } from '../lib/depth';
import { ACCENTS, PICKABLE_ACCENTS, fonts, MACRO, mixColor, OUTFIT_COLOR, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../lib/theme';
import { outfitArt } from '../lib/kumaArt';
import { PRO_FITS } from '../lib/kuma';
import { Pip, TodayHand, handColors, type HandKey, type HandPart } from './home/TodayHand';
import { getScheduledOn } from '../lib/streak';
import { sameCompound } from '../lib/vials';
import { freqLabel } from '../lib/stackStats';
import { useWater } from '../lib/water';
import { Backdrop } from './Backdrop';
import { haptic } from '../lib/haptics';
import { hasNotificationPermission, notePaywallGrant, requestNotificationPermission } from '../lib/notifications';
import { useAppData, useDoses, useGymSetup, usePrefs, useStack } from '../lib/AppDataContext';
import { trialPlansLine, useFreeTrial, usePaywallPurchase } from '../lib/usePaywallPurchase';
import { ALL_MARKERS, markerStatus, statusColor, statusLabel } from '../lib/bloodworkPanels';
import { INJECTION_SITES } from '../lib/sites';
import { useRevenueCat } from '../lib/RevenueCatContext';
import { useProfile, type GoalDirection, type Pillar } from '../lib/profile';
import { goalWeightOf, isFarPlanDate, planDateLabel, useNutrition, type Phase } from '../lib/nutritionPlan';
import { useNutritionOnboarded } from './nutrition/onboarding/state';
import { DosrLogo } from './Brand';

type Colors = ReturnType<typeof useTheme>['colors'];


// The hero draw: three real priority markers from lib/bloodworkPanels.ts, by
// id, with illustrative values — one of them borderline, so the card shows
// what Labs actually does (flagging, not interpreting). Not a user's data.
const HERO: [string, number][] = [
  ['tt', 612],
  ['e2', 34],
  ['hct', 45.1],
];

type TileKey = 'coach' | 'photo' | 'stacks' | 'labs' | 'accent' | 'export';
// The six tiles: [key, title, free cap, Pro].
const TILES: [TileKey, string, string, string][] = [
  ['coach', 'Kuma', '3 A DAY', '100 A DAY'],
  ['photo', 'Photo log', '1 A DAY', '10 A DAY'],
  ['stacks', 'Stacks', '2 STACKS', 'UNLIMITED'],
  ['labs', 'Bloodwork', '—', 'LOG + SCAN'],
  ['accent', 'Accent', 'PETROL', '6 COLORS'],
  ['export', 'Export', '—', 'CSV · JSON'],
];

const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// 'YYYY-MM-DD' (the Dose date) + n days → "Nov 11".
function plusDaysLabel(ymd: string | undefined, days: number): string {
  const now = new Date();
  let d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const m = ymd?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) d = new Date(+m[1], +m[2] - 1, +m[3]);
  d.setDate(d.getDate() + days);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

// 'HH:MM' (the Dose time) → "7:42 PM".
function time12(hhmm: string | undefined): string {
  const m = hhmm?.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return '';
  const h = +m[1];
  return `${((h + 11) % 12) + 1}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`;
}

// "Left Thigh (SubQ)" → "LEFT THIGH", the way Log Dose shows it.
const siteLabel = (siteId: string | undefined) => {
  const s = siteId ? INJECTION_SITES.find((x) => x.id === siteId) : null;
  return s ? s.name.replace(/\s*\(.*\)$/, '').toUpperCase() : '';
};

// Mounted only while open (lib/useOpenMount, C4 #24): closed, none of the sheet's data work runs.
export default function FirstDosePaywall(props: { visible: boolean; onClose: () => void }) {
  return useOpenMount(props.visible) ? <FirstDosePaywallSheet {...props} /> : null;
}

function FirstDosePaywallSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { colors, accentKey, themeKey } = useTheme();
  const onAccent = useOnAccent(); // ink on an accent fill: white on Crimson (C4 #21)
  const light = themeKey === 'light';
  const tone = useTone(colors, light);
  const { doses } = useDoses();
  const insets = useSafeAreaInsets();
  // 'onboarding': step 1 is their plan, not the generic safety screen (lib/useOnboardingPaywall.ts).
  const { paywallVariant } = useRevenueCat();
  const onboarding = paywallVariant === 'onboarding';
  // E3 (C133): the onboarding sheet that opens right after the first log made on Your plan reads
  // "Keep all of it" (their first log is in), not "Now run it with Pro".
  const afterLog = onboarding && getOpenPaywall().placement === 'after_first_log';
  // E6 (C96): the creator code lives on the onboarding sheet; a live one can carry a Play offer (Android).
  const [creatorCode, setCreatorCode] = useState<string | null>(null);
  const pw = usePaywallPurchase({ visible, onClose, creatorCode: onboarding ? creatorCode : null });
  const creator = onboarding ? <CreatorCodeField onCode={setCreatorCode} /> : null;
  const reduced = useReducedMotion();

  // Entry #1 — their first dose ever: the one just saved when this opens
  // after it, the oldest one when it opens from an Upgrade button (10-28: this
  // is now the only paywall).
  const entry = useMemo(
    () => (doses.length ? doses.reduce((a, b) => (((b.date || '').localeCompare(a.date || '') || b.id - a.id) < 0 ? b : a)) : null),
    [doses],
  );
  const doseLine = entry ? `${entry.amount ?? ''} ${entry.unit ?? ''}`.trim() : '';
  const entryMeta = entry
    ? [siteLabel(entry.site), entry.site ? '' : (entry.route ?? '').toUpperCase()]
        .filter(Boolean)
        .join(' · ')
    : '';

  // One light tick as the sheet lands, like the lab.
  useEffect(() => {
    if (visible) haptic('tick');
  }, [visible]);

  const openLegal = (url: string) => {
    haptic('light');
    Linking.openURL(url).catch(() => {});
  };

  const enter = (ms: number) =>
    reduced ? undefined : FadeInDown.delay(ms).duration(MOTION.duration.base).easing(EASE_OUT);

  const kicker = {
    fontSize: SIZE.xs,
    fontFamily: fonts.mono,
    fontWeight: '500' as const,
    letterSpacing: 1.1,
    color: colors.mutedHi,
  };

  // The 3-step trial flow (Fernando 11-05, lab PpjAEE4XheXqfnzyAYpkoA): safety
  // ("no payment due now"), the reminder promise, then this sheet. Only for an
  // account that can still get the free trial; everyone else lands on step 3.
  const hasTrial = pw.trialLikely;
  // Mounted per open (C4 #24), so it starts where the effect below would settle: no first-frame flash.
  const [step, setStep] = useState(hasTrial ? 0 : 2);
  const [stepped, setStepped] = useState(hasTrial);
  const moved = useRef(false);
  useEffect(() => {
    if (!visible) {
      moved.current = false;
      return;
    }
    // The store said they've used their trial: straight to the plain sheet,
    // wherever they are. Otherwise settle on open, but never yank someone who
    // has already started tapping through.
    if (!hasTrial) {
      setStepped(false);
      setStep(2);
      return;
    }
    if (moved.current) return;
    setStepped(true);
    setStep(0);
  }, [visible, hasTrial]);
  // The step on screen, so paywall_closed can say where they left (lib/analytics.ts).
  // paywall_view (D20): every screen that comes on, forward, back or straight to the plans, so the
  // funnel shows each step's views next to paywall_closed's step (where they left).
  useEffect(() => {
    if (!visible) return;
    setOpenPaywallStep(step);
    // Sent once the step settles: on open the sheet renders its last step before it resets.
    const t = setTimeout(() => {
      const { variant, placement } = getOpenPaywall();
      track('paywall_view', { variant, placement, step, stepped });
    }, 400);
    return () => clearTimeout(t);
  }, [visible, step, stepped]);
  // null = not asked yet in this sheet; false = they said no (step 3 says so).
  const [notifOk, setNotifOk] = useState<boolean | null>(null);
  const next = () => {
    haptic('light');
    moved.current = true;
    // Leaving step 2 is where we promised a reminder: ask for notifications
    // here, in context, instead of popping the system prompt later out of nowhere.
    if (step === 1) {
      void (async () => {
        const had = await hasNotificationPermission();
        const ok = had || (await requestNotificationPermission());
        // A fresh yes here also turns on the daily reminder (ReminderAsk, once this sheet closes).
        if (ok && !had) notePaywallGrant();
        setNotifOk(ok);
      })();
    }
    track('paywall_step', { step: Math.min(2, step + 1) });
    setStep((n) => Math.min(2, n + 1));
  };
  const days = pw.introDays ?? pw.offerDays ?? 7;
  const chargeDay = plusDaysLabel(undefined, days);
  // "$0.00" in their own currency.
  const zero = useMemo(() => {
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency: pw.currencyCode || 'USD' }).format(0);
    } catch {
      return '$0.00';
    }
  }, [pw.currencyCode]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={() => (stepped && step > 0 ? setStep((n) => n - 1) : onClose())}>
      {/* colors.bg paints Midnight / Light (Backdrop draws nothing there). On Dark Premium this is
          one of the big moments, so it gets Iris, the full DOSR-AI mark as dark glass. Low: the
          onboarding hero card carries the shutter mark and the reminder step shows the app icon in
          the upper half, so the big mark sits behind the lower half instead of stacking off-register.
          One Backdrop for every step (it never jumps between them), outside every ScrollView. */}
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: Math.max(insets.top, 20) + 6, paddingBottom: insets.bottom }}>
        <Backdrop kind="iris" low />
        {stepped ? (
          <TrialHeader
            colors={colors}
            tone={tone}
            step={step}
            onBack={() => {
              haptic('light');
              setStep((n) => Math.max(0, n - 1));
            }}
            onClose={onClose}
          />
        ) : (
          <>
        {/* Header — eyebrow + close */}
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingLeft: SPACE.xl,
            paddingRight: SPACE.lg,
            paddingTop: SPACE.sm,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
            {stepped && step > 0 && (
              <Pressable
                onPress={() => {
                  haptic('light');
                  setStep((n) => Math.max(0, n - 1));
                }}
                hitSlop={16}
                accessibilityLabel="Back"
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: RADIUS.pill,
                  backgroundColor: colors.card,
                  ...CARD_DEPTH,
                  borderWidth: 1,
                  borderColor: colors.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="chevL" size={15} color={colors.mutedHi} strokeWidth={2.2} />
              </Pressable>
            )}
            <Dash text="DOSR-AI Pro" colors={colors} />
          </View>
          <Pressable
            onPress={onClose}
            hitSlop={16}
            accessibilityLabel="Close"
            style={{
              width: 40,
              height: 40,
              borderRadius: RADIUS.pill,
              backgroundColor: colors.card,
              ...CARD_DEPTH,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="x" size={15} color={colors.mutedHi} strokeWidth={2.2} />
          </Pressable>
        </View>


          </>
        )}

        {stepped && step === 0 && !onboarding && (
          <PitchStep key="s0" colors={colors} tone={tone} enter={enter} days={days} onNext={next} />
        )}
        {stepped && step === 0 && onboarding && (
          <PitchStep key="o0" colors={colors} tone={tone} enter={enter} days={days} onNext={next} onFree={onClose} />
        )}
        {stepped && step === 1 && (
          <TrialReminderStep key="s1" colors={colors} tone={tone} enter={enter} days={days} onNext={next} />
        )}
        {stepped && step === 2 && (
          <TrialPlansStep key="s2" colors={colors} tone={tone} enter={enter} pw={pw} days={days} zero={zero} notifOk={notifOk} onLegal={openLegal} creator={creator} />
        )}

        {step === 2 && !stepped && (
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: SPACE.xl, paddingTop: SPACE.sm, paddingBottom: SPACE.xl, gap: SPACE.lg }}
          showsVerticalScrollIndicator={false}
        >
          {/* Headline */}
          <View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{
                fontSize: SIZE.xxl,
                fontFamily: fonts.extrabold,
                color: colors.white,
                letterSpacing: -0.7,
              }}
            >
              {stepped ? 'Pick your plan.' : onboarding && !afterLog ? 'Now run it with Pro.' : 'Keep all of it.'}
            </Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{
                fontSize: SIZE.sm,
                fontFamily: fonts.regular,
                color: colors.mutedHi,
                lineHeight: 20,
                marginTop: SPACE.sm,
              }}
            >
              {stepped
                ? (trialPlansLine(pw.trialOn, days, chargeDay)?.lead ?? 'Cancel anytime in your store settings.')
                : afterLog
                  ? 'Your first log is in. Pro runs the rest of your plan.'
                  : onboarding
                  ? 'Everything below works on your plan from today.'
                  : 'Free keeps every entry. Pro adds Progress, bloodwork, more Kuma messages and more photo logs.'}
            </Text>
          </View>

          {!stepped && onboarding && <OnboardingTop colors={colors} tone={tone} />}

          {/* Hero — one bloodwork draw, drawn the way Labs draws a marker row */}
          {!stepped && !onboarding && (
          <View
            style={{
              backgroundColor: colors.card,
              ...CARD_DEPTH,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: RADIUS.lg,
              paddingHorizontal: SPACE.md,
              paddingTop: SPACE.md,
              paddingBottom: SPACE.xs,
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingBottom: SPACE.sm,
                borderBottomWidth: 1,
                borderBottomColor: colors.sub,
              }}
            >
              <Dash text="Bloodwork · example" colors={colors} small />
              <View
                style={{
                  backgroundColor: colors.emDim,
                  borderWidth: 1,
                  borderColor: colors.emLine,
                  borderRadius: 5, // own geometry: the PRO pill keeps its size
                  paddingVertical: 2,
                  paddingHorizontal: SPACE.sm,
                }}
              >
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  style={{
                    fontSize: 8.5, // own geometry: pill label
                    fontFamily: fonts.extrabold,
                    letterSpacing: 0.7,
                    color: colors.em,
                  }}
                >
                  PRO
                </Text>
              </View>
            </View>
            {HERO.map(([id, value], i) => {
              const marker = ALL_MARKERS.find((m) => m.id === id);
              if (!marker) return null;
              return (
                <MarkerRow
                  key={id}
                  index={i}
                  name={marker.name}
                  unit={marker.unit}
                  range={marker.range}
                  value={value}
                  last={i === HERO.length - 1}
                  colors={colors}
                  reduced={reduced}
                />
              );
            })}
          </View>
          )}

          {/* The rail — Entry #1, the pencilled month, the day-30 lock */}
          {!stepped && !onboarding && (
          <View style={{ paddingLeft: 4 }}>
            <Stop
              node="dot"
              lineFrom={16}
              delay={440}
              enter={enter}
              colors={colors}
              kicker={
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[kicker, { color: colors.em }]}>
                  ENTRY #1{entry?.time ? ` · ${time12(entry.time)}` : ''}
                </Text>
              }
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: SIZE.md,
                  fontFamily: fonts.extrabold,
                  letterSpacing: -0.3,
                  color: colors.white,
                  lineHeight: 18,
                }}
                numberOfLines={1}
              >
                {entry?.peptide ?? 'Your first log'}
                {doseLine ? (
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{ fontSize: SIZE.sm, fontFamily: fonts.mono, fontWeight: '700', color: colors.em }}
                  >
                    {'  '}
                    {doseLine}
                  </Text>
                ) : null}
              </Text>
              {!!entryMeta && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[kicker, { letterSpacing: 0.6 }]}>{entryMeta}</Text>}
            </Stop>
            <Stop node="tick" dashed delay={525} enter={enter} colors={colors} kicker={null}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[kicker, { color: colors.muted, letterSpacing: 0.6 }]}>EVERY ENTRY AFTER IT</Text>
            </Stop>
            <Stop
              node="gate"
              lineTo={50}
              delay={610}
              enter={enter}
              colors={colors}
              kicker={<Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={kicker}>YOUR LOG</Text>}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: SIZE.sm,
                  fontFamily: fonts.extrabold,
                  letterSpacing: -0.2,
                  color: colors.text,
                  lineHeight: 17,
                }}
              >
                Free keeps all of it.
              </Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[kicker, { color: colors.em, fontWeight: '700', letterSpacing: 0.6, fontFamily: fonts.bold }]}>
                PRO ADDS PROGRESS, BLOODWORK AND MORE KUMA
              </Text>
            </Stop>
          </View>
          )}

          {!stepped && !onboarding && <ProTiles colors={colors} accentKey={accentKey} enter={enter} kicker={kicker} />}

          {/* Plans — the shipped cards, the shipped three states */}
          <View style={{ gap: SPACE.sm, marginTop: 2 }}>
            {pw.showLoading && (
              <>
                <PlanSkeleton colors={colors} />
                <PlanSkeleton colors={colors} />
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: SPACE.sm,
                    paddingTop: SPACE.sm,
                  }}
                >
                  <ShutterLoader size={16} />
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.regular, color: colors.mutedHi }}>
                    Loading plans…
                  </Text>
                </View>
              </>
            )}
            {pw.showError && (
              <View
                style={{
                  backgroundColor: colors.card,
                  ...CARD_DEPTH,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: RADIUS.lg,
                  paddingVertical: SPACE.lg,
                  paddingHorizontal: SPACE.lg,
                  alignItems: 'center',
                  gap: SPACE.md,
                }}
              >
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  style={{
                    fontSize: SIZE.sm,
                    fontFamily: fonts.bold,
                    color: colors.white,
                    textAlign: 'center',
                  }}
                >
                  Plans couldn’t be loaded
                </Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  style={{
                    fontSize: SIZE.sm,
                    fontFamily: fonts.regular,
                    color: colors.mutedHi,
                    textAlign: 'center',
                    lineHeight: 18,
                  }}
                >
                  {pw.offeringsError
                    ? 'We couldn’t reach the App Store to get current pricing. Check your connection and try again.'
                    : 'No subscription is available for your store region right now. Please try again later.'}
                </Text>
                <Pressable
                  onPress={() => {
                    haptic('light');
                    pw.retryOfferings();
                  }}
                  disabled={pw.retrying}
                  hitSlop={8}
                  style={{
                    marginTop: 2,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: SPACE.sm,
                    borderWidth: 1.5,
                    borderColor: colors.em,
                    borderRadius: RADIUS.md,
                    paddingVertical: SPACE.md,
                    paddingHorizontal: SPACE.xl,
                    minHeight: 44,
                    opacity: pw.retrying ? 0.6 : 1,
                  }}
                >
                  {pw.retrying && <ShutterLoader size={16} />}
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{ fontSize: SIZE.sm, fontFamily: fonts.extrabold, color: colors.em }}
                  >
                    {pw.retrying ? 'Retrying…' : 'Retry'}
                  </Text>
                </Pressable>
              </View>
            )}
            {pw.priceReady && (
              <>
                {pw.hasAnnual && (
                  <PlanOption
                    label="DOSR-AI Pro Annual"
                    badge={pw.savePct >= 10 ? `SAVE ${pw.savePct}%` : 'BEST VALUE'}
                    price={pw.annualPerMonth ? `${pw.annualPriceStr} / year · ${pw.annualPerMonth}/mo` : `${pw.annualPriceStr} / year`}
                    selected={pw.plan === 'annual'}
                    onPress={() => {
                      haptic('light');
                      pw.selectPlan('annual');
                    }}
                    colors={colors}
                  />
                )}
                {pw.hasMonthly && (
                  <PlanOption
                    label="DOSR-AI Pro Monthly"
                    price={`${pw.monthlyPriceStr} / month`}
                    selected={pw.plan === 'monthly'}
                    onPress={() => {
                      haptic('light');
                      pw.selectPlan('monthly');
                    }}
                    colors={colors}
                  />
                )}
              </>
            )}
          </View>

          {creator}

          {!!pw.error && (
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{
                fontSize: SIZE.sm,
                fontFamily: fonts.semibold,
                color: colors.red,
                textAlign: 'center',
                lineHeight: 17,
              }}
            >
              {pw.error}
            </Text>
          )}



          <Pressable
            onPress={() => {
              haptic('light');
              pw.restore();
            }}
            disabled={pw.disabled}
            hitSlop={6}
            style={{ paddingVertical: SPACE.md, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{ fontSize: SIZE.md, fontFamily: fonts.bold, color: colors.mutedHi }}
            >
              {pw.restoring ? 'Restoring…' : 'Restore Purchases'}
            </Text>
          </Pressable>
        </ScrollView>
        )}

        {step === 2 && !stepped && (
          <View style={{ paddingHorizontal: SPACE.xl, paddingTop: SPACE.md, paddingBottom: SPACE.sm, gap: SPACE.sm }}>
            {!pw.showError && (
              <Bounce
                onPress={() => {
                  haptic('medium');
                  pw.purchase();
                }}
                disabled={pw.purchaseDisabled}
                haptic={null}
                style={{
                  width: '100%',
                  backgroundColor: pw.purchaseDisabled ? colors.sub : colors.em,
                  paddingVertical: SPACE.lg,
                  minHeight: 52,
                  borderRadius: RADIUS.md,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: SPACE.sm,
                }}
              >
                {(pw.busy || pw.showLoading) && <ShutterLoader size={16} />}
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  style={{
                    fontSize: SIZE.md,
                    fontFamily: fonts.extrabold,
                    letterSpacing: -0.2,
                    color: pw.purchaseDisabled ? colors.muted : onAccent,
                    textAlign: 'center',
                  }}
                >
                  {pw.ctaLabel}
                </Text>
              </Bounce>
            )}
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.regular, color: colors.muted, textAlign: 'center', lineHeight: 15.5 }}>
              {pw.trialDays && pw.selectedPriceStr
                ? `You'll be charged ${pw.selectedPriceStr} on ${chargeDay} unless you cancel before. Cancel anytime in Settings. Auto-renews until canceled.`
                : 'Cancel anytime in Settings. Auto-renews until canceled.'}
            </Text>
            {onboarding && <StartOnFree tone={tone} onPress={onClose} />}
          </View>
        )}

        {/* Legal — pinned below the scroll, on screen on every device (3.1.2); the trial flow has its own on step 3 */}
        {!stepped && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: SPACE.sm,
            paddingHorizontal: SPACE.xl,
            paddingTop: SPACE.sm,
            paddingBottom: SPACE.xs,
            borderTopWidth: 1,
            borderTopColor: colors.border,
          }}
        >
          <Pressable onPress={() => openLegal(TERMS_URL)} hitSlop={10} style={{ paddingVertical: SPACE.sm }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{
                fontSize: SIZE.xs,
                fontFamily: fonts.bold,
                color: colors.em,
                textDecorationLine: 'underline',
              }}
            >
              Terms of Use
            </Text>
          </Pressable>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.regular, color: colors.muted }}>·</Text>
          <Pressable onPress={() => openLegal(PRIVACY_URL)} hitSlop={10} style={{ paddingVertical: SPACE.sm }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{
                fontSize: SIZE.xs,
                fontFamily: fonts.bold,
                color: colors.em,
                textDecorationLine: 'underline',
              }}
            >
              Privacy Policy
            </Text>
          </Pressable>
        </View>
        )}
      </View>
    </Modal>
  );
}

// ── Pieces ──────────────────────────────────────────────────────────────────

type StepKit = {
  colors: Colors;
  accentKey: string;
  enter: (ms: number) => ReturnType<typeof FadeInDown.delay> | undefined;
  kicker: TextStyle;
};

// ── The trial flow, v3 (Fernando 11-05: "classy and professional"; lab
// PpjAEE4XheXqfnzyAYpkoA). Restraint: hairlines instead of boxes, one surface,
// the accent only on the progress, the button and one highlight per screen.

type Tone = { title: string; body: string; quiet: string; surface: string; hair: string; chip: string };
function useTone(colors: Colors, light: boolean): Tone {
  return {
    title: light ? colors.white : '#fafafa',
    body: light ? colors.mutedHi : '#8e8e98',
    quiet: light ? colors.muted : colors.mutedHi,
    surface: light ? colors.card : '#101014',
    hair: colors.sub,
    chip: light ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.06)',
  };
}

// Header for the trial flow: back (steps 2-3), "DOSR-AI Pro", close; thin progress.
function TrialHeader({ colors, tone, step, onBack, onClose }: { colors: Colors; tone: Tone; step: number; onBack: () => void; onClose: () => void }) {
  const circle = { width: 34, height: 34, borderRadius: RADIUS.pill, backgroundColor: tone.chip, alignItems: 'center' as const, justifyContent: 'center' as const };
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: SPACE.xl, paddingRight: SPACE.lg, paddingTop: SPACE.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
          {step > 0 && (
            <Pressable onPress={onBack} hitSlop={16} accessibilityLabel="Back" style={circle}>
              <Icon name="chevL" size={14} color={tone.body} strokeWidth={2.4} />
            </Pressable>
          )}
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: tone.title, letterSpacing: -0.1 }}>
            DOSR-AI <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.em }}>Pro</Text>
          </Text>
        </View>
        <Pressable onPress={onClose} hitSlop={16} accessibilityLabel="Close" style={circle}>
          <Icon name="x" size={14} color={tone.body} strokeWidth={2.4} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: SPACE.xs, paddingHorizontal: SPACE.xl, paddingTop: SPACE.md }}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ flex: 1, height: 2, borderRadius: 1, backgroundColor: i <= step ? colors.em : tone.chip }} />
        ))}
      </View>
    </View>
  );
}


function CtaFoot({ colors, tone, label, note, onPress, disabled, busy, children }: { colors: Colors; tone: Tone; label: string; note?: string; onPress: () => void; disabled?: boolean; busy?: boolean; children?: React.ReactNode }) {
  const onAccent = useOnAccent(); // ink on an accent fill: white on Crimson (C4 #21)
  return (
    <View style={{ paddingHorizontal: SPACE.xl, paddingTop: SPACE.md, paddingBottom: SPACE.sm, gap: SPACE.md }}>
      <Bounce
        onPress={onPress}
        disabled={disabled}
        haptic={null}
        scaleTo={0.98}
        style={{
          width: '100%',
          height: 56,
          borderRadius: RADIUS.lg,
          backgroundColor: disabled ? tone.chip : colors.em,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: SPACE.sm,
        }}
      >
        {busy && <ShutterLoader size={16} />}
        {/* own geometry: one line in a fixed 56pt button, and the label can carry the price, so it never shrinks */}
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 16, fontFamily: fonts.bold, letterSpacing: -0.2, color: disabled ? tone.quiet : onAccent }}>{label}</Text>
      </Bounce>
      {!!note && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 18, fontFamily: fonts.regular, color: tone.quiet, textAlign: 'center' }}>{note}</Text>}
      {children}
    </View>
  );
}

// ── The onboarding variant (Fernando 11-18, lab MpyvJWsaJoL6eQsUyrgNC2) ──────
// Step 1 is THEIR plan: the file they just watched get stamped (or the food plan
// they just built), then three things Pro adds to it. Every row is a shipped gate:
//   Coach 3 → 100 a day (assistant.tsx) · Fill my day, Plan the week (fill.tsx,
//   plan-week.tsx, Pro only) · Stacks 2 / custom compounds 5 (stacks.tsx,
//   library.tsx) · Bloodwork (labs.tsx, Pro only) · Photo logs 1 → 10 a day (nutrition-ai).
// History is free for everyone (D20), so no row sells it.
// Lifting has no Pro gate (Gym Mode is free), so a lifter's rows never claim one.

// `suit` (E18): the Hand card the row serves; Your plan's Pro block draws its icon in that suit's colour.
type ProRow = { icon: IconName; title: string; line: string; lit?: boolean; suit?: HandKey };

const PILLAR_LABEL: Record<Pillar, string> = { lift: 'Lifting', food: 'Nutrition', cmpd: 'Compounds' };
const DIRECTION_LABEL: Record<GoalDirection, string> = { fat: 'Lose fat', muscle: 'Build muscle', both: 'Both', maintain: 'Maintain' };
const PHASE_LABEL: Record<Phase, string> = { cut: 'Cut', maintain: 'Maintain', leanbulk: 'Lean bulk', bulk: 'Bulk', recomp: 'Recomp' };
const KG_TO_LB = 2.20462;

/** The rows for what they signed up for. `food` = they just built a food plan. */
function onboardingRows(focus: Pillar[], food: boolean, cal: number): { rows: ProRow[]; also: string } {
  const hasFood = food || focus.includes('food');
  const hasCmpd = focus.includes('cmpd');
  const about = hasCmpd ? 'your stack, meals and training' : focus.includes('lift') ? 'your split, meals and recovery' : 'your plan';
  const coach: ProRow = { icon: 'msg', title: 'Kuma, 100 a day', line: `Ask about ${about} any time. Free has 3 a day.`, lit: true };
  const fill: ProRow = {
    icon: 'spark',
    suit: 'food',
    title: 'Fill my day',
    line: cal > 0 ? `Builds the rest of today's meals to hit your ${cal.toLocaleString()} cal.` : "Builds the rest of today's meals to hit your targets.",
  };
  const week: ProRow = { icon: 'cal', suit: 'food', title: 'Plan the week', line: 'Seven days of meals to your macros, in one tap.' };
  const stacks: ProRow = { icon: 'vial', suit: 'dose', title: 'Stacks without a cap', line: 'Free holds 2 stacks and 5 custom compounds.' };
  const labs: ProRow = { icon: 'droplet', suit: 'dose', title: 'Bloodwork', line: 'Log your draws and scan lab sheets in seconds.' };
  const photo: ProRow = { icon: 'spark', suit: 'food', title: 'Photo logs, 10 a day', line: 'Snap a meal, get the foods. Free has 1 a day.' };
  if (hasFood && hasCmpd) return { rows: [coach, fill, labs], also: 'Also included: Progress, photo logs, unlimited stacks, week plans, accent colors and CSV export.' };
  if (hasFood) return { rows: [coach, fill, week], also: 'Also included: Progress, 10 photo logs and 10 recipe drop-ins a day, accent colors and CSV export.' };
  if (hasCmpd) return { rows: [coach, stacks, labs], also: 'Also included: Progress, AI meal plans, photo logs, accent colors and CSV export.' };
  return { rows: [coach, photo, labs], also: 'Also included: Progress, AI meal plans, unlimited stacks, accent colors and CSV export.' };
}

/** Everything the onboarding sheet shows about them, read from what the app already saved. */
function useOnboardingPlan() {
  const { userName, nickname } = useAppData();
  const { unitSystem } = usePrefs();
  const [profile] = useProfile();
  const { plan, targets } = useNutrition();
  const [foodDone] = useNutritionOnboarded();
  const metric = unitSystem === 'metric';
  const unit = metric ? 'kg' : 'lb';
  const weight = (kg: number) => Math.round(metric ? kg : kg * KG_TO_LB);
  const opened = profile.openedAt ? new Date(profile.openedAt) : new Date();
  const date = `${String(opened.getMonth() + 1).padStart(2, '0')}.${String(opened.getDate()).padStart(2, '0')}.${opened.getFullYear()}`;
  const goalKg = goalWeightOf(plan, profile.goalWeightKg); // E23: one goal weight
  const here = profile.focus.map((f) => PILLAR_LABEL[f]).join(' · ');
  const goal = profile.direction
    ? `${DIRECTION_LABEL[profile.direction]}${goalKg ? ` → ${weight(goalKg)} ${unit}` : ''}`
    : '';
  // The food plan's end date: the one they set, or where this pace lands.
  // E21: a floored plan can't reach their date; show the date the safe pace lands on.
  const end = targets.floored ? targets.projected : plan.targetDate ?? targets.projected;
  const endMs = end ? new Date(`${end}T12:00:00`).getTime() : NaN;
  const weeks = Number.isFinite(endMs) ? Math.max(1, Math.round((endMs - Date.now()) / (7 * 86_400_000))) : null;
  const moving = plan.phase !== 'maintain';
  // E21: the same date wording as the floor line (a year when it's far out); no chip past 2 years.
  const endLabel = end && Number.isFinite(endMs) && !isFarPlanDate(end) ? planDateLabel(end) : '';
  const chip =
    moving && plan.goalWeightKg && endLabel
      ? `${weight(plan.goalWeightKg)} ${unit} by ${endLabel}`
      : '';
  const { rows, also } = onboardingRows(profile.focus, foodDone, foodDone ? targets.cal : 0);
  return {
    food: foodDone,
    name: (nickname || userName || '').trim() || 'You',
    date,
    here,
    goal,
    phase: `${PHASE_LABEL[plan.phase]}${moving && weeks ? ` · ${weeks} weeks` : ''}`,
    chip,
    targets,
    rows,
    also,
  };
}

function OnboardingHero({ colors, p }: { colors: Colors; p: ReturnType<typeof useOnboardingPlan> }) {
  // Onboarding v2 (E6, his 12-17 call): regular Geist, sentence case, no small mono labels on this sheet.
  const kick = { fontSize: SIZE.sm, fontFamily: fonts.semibold, color: colors.mutedHi };
  // own geometry: the key column is a fixed 72pt cell so the values line up
  const key = { width: 72, fontSize: SIZE.sm, lineHeight: 18, fontFamily: fonts.semibold, color: colors.mutedHi };
  const val = { flex: 1, fontSize: SIZE.sm, lineHeight: 18, fontFamily: fonts.regular, color: colors.text };
  // card + text are the tokens the theme swaps, so this reads in Light as well as Dark.
  const ink = colors.text;
  const t = p.targets;
  const kcal = [t.p * 4, t.c * 4, t.f * 9];
  return (
    <View style={{ backgroundColor: colors.card, ...CARD_DEPTH, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={kick} numberOfLines={1}>
          {p.food ? 'Your food plan, saved' : `Your plan · ${p.date}`}
        </Text>
        <DosrLogo size={18} accent={colors.em} />
      </View>
      {p.food ? (
        <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: SPACE.sm, marginTop: SPACE.sm }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.lg, fontFamily: fonts.bold, letterSpacing: -0.3, color: ink }} numberOfLines={1}>
              {p.phase}
            </Text>
            {!!p.chip && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.medium, color: colors.text }}>{p.chip}</Text>}
          </View>
          <View style={{ flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', gap: 2, marginTop: SPACE.md }}>
            {/* index key: static list (three macros) */ kcal.map((k, i) => (k > 0 ? <View key={i} style={{ flex: k, backgroundColor: [MACRO.p, MACRO.c, MACRO.f][i] }} /> : null))}
          </View>
          <View style={{ flexDirection: 'row', gap: SPACE.md, marginTop: SPACE.sm }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.medium, color: ink }}>{Math.round(t.cal).toLocaleString()} cal</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.medium, color: MACRO.p }}>P {Math.round(t.p)}</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.medium, color: MACRO.c }}>C {Math.round(t.c)}</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.medium, color: MACRO.f }}>F {Math.round(t.f)}</Text>
          </View>
        </>
      ) : (
        <>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontFamily: fonts.bold, letterSpacing: -0.3, color: ink, marginTop: SPACE.sm, marginBottom: SPACE.xs, paddingRight: 70 /* own geometry: above the scale */ }} numberOfLines={1}>
            {p.name}
          </Text>
          {!!p.here && (
            <View style={{ flexDirection: 'row', gap: SPACE.md, paddingVertical: 1, paddingRight: 64 /* own geometry: above the scale */ }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={key}>Here for</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={val}>{p.here}</Text>
            </View>
          )}
          {!!p.goal && (
            <View style={{ flexDirection: 'row', gap: SPACE.md, paddingVertical: 1, paddingRight: 64 /* own geometry: above the scale */ }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={key}>Goal</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={val}>{p.goal}</Text>
            </View>
          )}
          {/* The DAY 1 stamp from the file screen, at rest. Own geometry: the stamp keeps its size. */}
          <View style={{ position: 'absolute', right: 12, bottom: 12, borderWidth: 1.5, borderColor: colors.em, borderRadius: RADIUS.sm, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm, transform: [{ rotate: '-8deg' }] }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.bold, color: colors.em }}>Day 1</Text>
          </View>
        </>
      )}
    </View>
  );
}

// The grouped list the trial flow uses: one surface, hairlines, the coach the only lit icon.
function ProRows({ colors, tone, heading, rows, also, foot, tint }: { colors: Colors; tone: Tone; heading: string; rows: ProRow[]; also?: string; foot?: React.ReactNode; tint?: (r: ProRow) => string | undefined }) {
  return (
    <>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.medium, color: tone.quiet, marginBottom: SPACE.md }}>{heading}</Text>
      <View style={{ backgroundColor: tone.surface, borderWidth: 1, borderColor: tone.hair, borderRadius: RADIUS.lg, overflow: 'hidden' }}>
        {rows.map((r, i) => {
          const t = tint?.(r);
          return (
          <View key={r.title} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, borderTopWidth: i ? 1 : 0, borderTopColor: tone.hair }}>
            <View style={{ width: 36, height: 36, borderRadius: RADIUS.md, backgroundColor: t ? tone.chip : r.lit ? colors.emDim : tone.chip, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={r.icon} size={18} color={t ?? (r.lit ? colors.em : tone.body)} strokeWidth={2} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.semibold, color: tone.title, letterSpacing: -0.2 }}>{r.title}</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 18, fontFamily: fonts.regular, color: tone.body, marginTop: 2 }}>{r.line}</Text>
            </View>
          </View>
          );
        })}
        {foot}
      </View>
      {!!also && (
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 18, fontFamily: fonts.regular, color: tone.quiet, marginTop: SPACE.md, marginHorizontal: 2 }}>
          {also}
        </Text>
      )}
    </>
  );
}

/**
 * Your plan's quiet Pro block (Fernando 12-06, paywall-after-plan lab, option B): the onboarding
 * sheet's own three rows for what they signed up for, then "Try it free". One tap target, no
 * locks (the lab's recommended call): nothing opens unless they tap it. The trial line shows only
 * when RevenueCat has a free intro they can still get; prices stay on the sheet.
 */
export function PlanProRows({ focus, tints, lead, onPress }: {
  focus: Pillar[];
  /** E18 (his words: "make the assets next to them the same colour as the colour above"): the Hand's
   *  suit colours. Each row's icon wears its suit's; a row for the whole plan (the coach) wears the
   *  lead card's (`lead`, Your plan's START HERE card). */
  tints?: Record<HandKey, string>;
  lead?: HandKey;
  onPress: () => void;
}) {
  const { colors, themeKey } = useTheme();
  const tone = useTone(colors, themeKey === 'light');
  const trial = useFreeTrial();
  const { rows } = onboardingRows(focus, false, 0);
  const label = trial ? 'Try it free' : 'See Pro';
  return (
    <Pressable
      feel="dim"
      onPress={() => {
        haptic('light');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`Pro adds to this plan: ${rows.map((r) => r.title).join(', ')}. ${label}`}
    >
      <ProRows
        colors={colors}
        tone={tone}
        heading="Pro adds to this plan"
        tint={tints ? (r) => tints[r.suit ?? lead ?? 'lift'] : undefined}
        rows={rows}
        foot={
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, paddingHorizontal: SPACE.lg, borderTopWidth: 1, borderTopColor: tone.hair }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.semibold, color: colors.em }}>{label}</Text>
            <Icon name="chevR" size={16} color={colors.em} strokeWidth={2.4} />
          </View>
        }
      />
      {trial && (
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 18, fontFamily: fonts.regular, color: tone.quiet, marginTop: SPACE.md, marginHorizontal: 2 }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.semibold, color: colors.em }}>{trial.zero} today.</Text>
          {` ${trial.days} days free, and we remind you before it ends.`}
        </Text>
      )}
    </Pressable>
  );
}

// "Start on free": closing is safe and says so (his call 11-18). Same as ✕.
function StartOnFree({ tone, onPress }: { tone: Tone; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        haptic('light');
        onPress();
      }}
      hitSlop={8}
      accessibilityRole="button"
      style={{ alignSelf: 'center', minHeight: 44, paddingHorizontal: SPACE.lg, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.medium, color: tone.body }}>Start on free</Text>
    </Pressable>
  );
}

// Step 1 (D12, round 5 of the 1.1.2 paywall labs; C40: onboarding AND a lock tap both open here).
// Pictures carry it, words only label: the free week in the headline, three of Kuma's Pro outfits
// (his real art), two chips, then their own compound tying the day together (S1_MIDDLE). No price
// here: it first appears on step 3. No dose amounts, ever: only the compound's name and rhythm.
// Every number is a shipped gate or their own plan: Kuma 3 → 100 a day (assistant.tsx); 6 Pro outfits.
const S1_MIDDLE: 'threads' | 'week' = 'threads';
function PitchStep({ colors, tone, enter, days, onNext, onFree }: { colors: Colors; tone: Tone; enter: StepKit['enter']; days: number; onNext: () => void; onFree?: () => void }) {
  const pitch = usePitch();
  const { height } = useWindowDimensions();
  const small = height < 760;
  return (
    <>
      <ScrollView contentContainerStyle={{ paddingHorizontal: SPACE.xl, paddingTop: SPACE.lg, paddingBottom: SPACE.md, gap: small ? SPACE.lg : SPACE.xl }} showsVerticalScrollIndicator={false}>
        <Animated.View entering={enter(0)}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} accessibilityRole="header" style={{ fontSize: SIZE.xxl, lineHeight: 32, fontFamily: fonts.bold, letterSpacing: -1, color: tone.title }}>{`${days} days of Pro, free.`}</Text>
        </Animated.View>
        <Animated.View entering={enter(90)} style={{ gap: SPACE.lg }}>
          <OutfitFan colors={colors} size={small ? 80 : 140} />
          <ProChips colors={colors} items={['100 chats/day', '6 outfits']} />
        </Animated.View>
        <Animated.View entering={enter(180)}>
          {!pitch.compound ? <HandPitch pitch={pitch} /> : S1_MIDDLE === 'week' ? <CompoundWeek colors={colors} pitch={pitch} /> : <CompoundThreads colors={colors} pitch={pitch} height={small ? 176 : 196} />}
        </Animated.View>
      </ScrollView>
      <CtaFoot colors={colors} tone={tone} label="Try it free" note="No payment due now." onPress={onNext}>
        {onFree && <StartOnFree tone={tone} onPress={onFree} />}
      </CtaFoot>
    </>
  );
}

// Three of the six Pro outfits, his real art, fanned on a dark oval (the caped suit's navy).
function OutfitFan({ colors, size }: { colors: Colors; size: number }) {
  const fits = [['lab', -14, 0.82], ['caped', 0, 1], ['dojo', 14, 0.82]] as const;
  return (
    <View style={{ height: size * 1.05, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end' }} accessible accessibilityLabel="Kuma in three Pro outfits: Lab Coat, Caped Kuma and Dojo">
      <View style={{ position: 'absolute', bottom: 0, width: size * 2.1, height: size * 0.9, borderRadius: size, backgroundColor: mixColor(colors.bg, OUTFIT_COLOR.caped, 0.22) }} />
      {fits.map(([id, rot, k], i) => (
        <Image key={id} source={outfitArt(id, 'proud')!} resizeMode="contain" style={{ width: size * k, height: size * k * 1.05, marginHorizontal: -size * 0.16, zIndex: i === 1 ? 2 : 1, transform: [{ rotate: `${rot}deg` }] }} />
      ))}
    </View>
  );
}

function ProChips({ colors, items }: { colors: Colors; items: string[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm, justifyContent: 'center' }}>
      {items.map((x) => (
        <View key={x} style={{ borderRadius: RADIUS.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: colors.text }}>{x}</Text>
        </View>
      ))}
    </View>
  );
}

// Their compound and the day around it, from what onboarding saved (Stack 1, the food plan, the
// gym days, the water goal). Read-only. The week starts today.
const DAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
type PitchDay = { letter: string; dose: boolean; lift: boolean; today: boolean };
type Pitch = { compound: string | null; more: number; freq: string; week: PitchDay[]; protein: number | null; cal: number | null; water: string; liftDays: number };
function usePitch(): Pitch {
  const { protocols } = useStack();
  const { doses } = useDoses();
  const { gymPlan } = useGymSetup();
  const { goalOz } = useWater();
  const { unitSystem } = usePrefs();
  const { targets } = useNutrition();
  const [foodDone] = useNutritionOnboarded();
  return useMemo(() => {
    const items = (protocols ?? []).flatMap((st) => (st.items ?? []).filter((it) => it.compound?.trim()));
    const chosen = !!gymPlan?.daysChosen;
    const now = new Date();
    const dates = Array.from({ length: 7 }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i));
    const due = dates.map((d) => getScheduledOn(protocols ?? [], d, doses ?? []));
    // Prefer a compound that is due this week (an ended stack would draw 7 empty days), else the first named one.
    const first = items.find((it) => due.some((day) => day.some((x) => sameCompound(x.compound, it.compound)))) ?? items[0] ?? null;
    const week = dates.map((d, i) => {
      const dose = !!first && due[i].some((x) => sameCompound(x.compound, first.compound));
      return { letter: DAY_LETTER[d.getDay()], dose, lift: chosen && !!gymPlan?.days[(d.getDay() + 6) % 7], today: i === 0 };
    });
    const water = unitSystem === 'metric' ? `${((goalOz * 29.5735) / 1000).toFixed(1)} L` : `${Math.round(goalOz)} oz`;
    return {
      compound: first ? first.compound.trim() : null,
      more: Math.max(0, items.length - 1),
      freq: first?.freq?.trim() ? freqLabel(first.freq) : '', // an unfinished row has no schedule to show
      week,
      protein: foodDone ? Math.round(targets.p) : null,
      cal: foodDone ? Math.round(targets.cal) : null,
      water,
      liftDays: chosen ? gymPlan!.days.filter(Boolean).length : 0,
    };
  }, [protocols, doses, gymPlan, goalOz, unitSystem, targets.p, targets.cal, foodDone]);
}

/** The day's other parts, each in its own colour (the domain owns its colour, 12-15). */
function pitchLinks(pitch: Pitch, hand: Record<HandKey, string>): { k: HandKey; big: string; small: string; color: string }[] {
  return [
    pitch.protein != null && { k: 'food' as const, big: `${pitch.protein} g`, small: 'protein', color: hand.food },
    { k: 'water' as const, big: pitch.water, small: 'water', color: hand.water },
    pitch.liftDays > 0 && { k: 'lift' as const, big: `${pitch.liftDays} days`, small: 'lifting', color: hand.lift },
  ].filter(Boolean) as { k: HandKey; big: string; small: string; color: string }[];
}

// Version "threads": the compound as the Hand's Ace (rank, suit pip, its week rhythm), with thin
// threads out to the day's other parts, each in its own colour: "your compound runs your day".
function CompoundThreads({ colors, pitch, height }: { colors: Colors; pitch: Pitch; height: number }) {
  const { accentKey } = useTheme();
  const hand = handColors(accentKey);
  const dose = hand.dose;
  const links = pitchLinks(pitch, hand);
  const H = height;
  const ys = links.map((_, i) => (H * (2 * i + 1)) / (2 * links.length));
  return (
    <View
      style={{ flexDirection: 'row', height: H }}
      accessible
      accessibilityLabel={`${[pitch.compound, pitch.freq].filter(Boolean).join(', ')}, ties into ${links.map((l) => `${l.big} ${l.small}`).join(', ')}`}
    >
      <View style={{ width: 146, borderRadius: RADIUS.lg, borderWidth: 1.5, borderColor: dose, backgroundColor: mixColor(colors.card, dose, 0.08), padding: SPACE.md, justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontFamily: fonts.bold, color: dose }}>A</Text>
          <Pip k="dose" size={14} filled color={dose} />
        </View>
        <View>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={2} style={{ fontSize: SIZE.xl, lineHeight: 26, fontFamily: fonts.bold, letterSpacing: -0.5, color: colors.text }}>{pitch.compound}</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.sm, fontFamily: fonts.medium, color: colors.mutedHi, marginTop: 2 }}>{[pitch.freq, pitch.more ? `+${pitch.more}` : ''].filter(Boolean).join(' · ')}</Text>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {pitch.week.map((d, i) => (
            <View key={i} style={{ alignItems: 'center', gap: SPACE.xs }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: d.today ? fonts.bold : fonts.medium, color: d.today ? colors.text : colors.mutedHi }}>{d.letter}</Text>
              <View style={{ width: 8, height: 8, borderRadius: RADIUS.pill, backgroundColor: d.dose ? dose : 'transparent', borderWidth: d.dose ? 0 : 1, borderColor: colors.border }} />
            </View>
          ))}
        </View>
      </View>
      <Svg width={36} height={H}>
        {ys.map((y, i) => (
          <Path key={links[i].k} d={`M0 ${H / 2} C18 ${H / 2} 18 ${y} 36 ${y}`} stroke={links[i].color} strokeWidth={1.5} strokeOpacity={0.85} fill="none" />
        ))}
        <Circle cx={2} cy={H / 2} r={3} fill={dose} />
      </Svg>
      <View style={{ flex: 1, justifyContent: 'space-around' }}>
        {links.map((l) => (
          <View key={l.k} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, borderRadius: RADIUS.md, borderWidth: 1, borderColor: mixColor(colors.border, l.color, 0.5), backgroundColor: mixColor(colors.card, l.color, 0.08), paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md }}>
            <Pip k={l.k} size={16} filled color={l.color} />
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ flex: 1, fontSize: SIZE.md, fontFamily: fonts.bold, color: colors.text, fontVariant: ['tabular-nums'] }}>
              {l.big} <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.medium, color: colors.mutedHi }}>{l.small}</Text>
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// Version "week": their next seven days as one strip. Each part keeps its row and colour; on every
// day the compound is due, a thin thread in its colour drops through the whole day, knotting each
// part it meets. Familiar (a week), with the twist that the compound ties the columns together.
function CompoundWeek({ colors, pitch }: { colors: Colors; pitch: Pitch }) {
  const { accentKey } = useTheme();
  const hand = handColors(accentKey);
  const rows: { k: HandKey; on: (d: PitchDay) => boolean }[] = [
    { k: 'dose', on: (d) => d.dose },
    ...(pitch.liftDays > 0 ? [{ k: 'lift' as const, on: (d: PitchDay) => d.lift }] : []),
    ...(pitch.protein != null ? [{ k: 'food' as const, on: () => true }] : []),
    { k: 'water', on: () => true },
  ];
  const ROW = 28;
  return (
    <View style={{ gap: SPACE.md }} accessible accessibilityLabel={`${[pitch.compound, pitch.freq].filter(Boolean).join(', ')}, across your week with your lifting, food and water`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
        <Pip k="dose" size={16} filled color={hand.dose} />
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ flexShrink: 1, fontSize: SIZE.lg, fontFamily: fonts.bold, color: colors.text }}>{pitch.compound}</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.sm, fontFamily: fonts.medium, color: colors.mutedHi }}>{[pitch.freq, pitch.more ? `+${pitch.more}` : ''].filter(Boolean).join(' · ')}</Text>
      </View>
      <View style={{ flexDirection: 'row', borderRadius: RADIUS.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, paddingVertical: SPACE.md, paddingHorizontal: SPACE.sm }}>
        <View style={{ width: 24, paddingTop: 18 /* own geometry: the day-letter row's height, so icons line up with their rows */ }}>
          {rows.map((r) => (
            <View key={r.k} style={{ height: ROW, justifyContent: 'center' }}><Pip k={r.k} size={14} filled color={hand[r.k]} /></View>
          ))}
        </View>
        {pitch.week.map((d, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center', borderRadius: RADIUS.sm, backgroundColor: d.today ? mixColor(colors.card, hand.dose, 0.1) : 'transparent' }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ height: 18, fontSize: SIZE.xs, fontFamily: d.today ? fonts.bold : fonts.medium, color: d.today ? colors.text : colors.mutedHi }}>{d.letter}</Text>
            {d.dose && <View style={{ position: 'absolute', top: 18 + ROW / 2, height: ROW * (rows.length - 1), width: 1.5, backgroundColor: hand.dose, opacity: 0.7 }} />}
            {rows.map((r) => {
              const on = r.on(d);
              const knot = d.dose && (r.k === 'food' || r.k === 'water'); // the lift bar already sits on the thread
              return (
                <View key={r.k} style={{ height: ROW, width: '100%', alignItems: 'center', justifyContent: 'center' }}>
                  {(r.k === 'food' || r.k === 'water') && <View style={{ position: 'absolute', left: 0, right: 0, height: 2, backgroundColor: hand[r.k], opacity: 0.55 }} />}
                  {r.k === 'dose' && on && <View style={{ width: 12, height: 12, borderRadius: RADIUS.pill, backgroundColor: hand.dose }} />}
                  {r.k === 'lift' && on && <View style={{ width: 16, height: 8, borderRadius: RADIUS.pill, backgroundColor: hand.lift }} />}
                  {knot && on && <View style={{ position: 'absolute', width: 8, height: 8, borderRadius: RADIUS.pill, backgroundColor: hand[r.k], borderWidth: 1.5, borderColor: hand.dose }} />}
                </View>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

// No compound (they said no to dosing): the same idea on the Hand itself, Home's own cards with
// their answers on them (as onboarding's "Your plan" shows), the Ace face down.
function HandPitch({ pitch }: { pitch: Pitch }) {
  const card = (key: HandKey, label: string, face: string | null, off = false): HandPart => ({
    key, label, n: face ? 1 : 0, goal: off ? 0 : 1, done: !!face, pips: 1, filled: face ? 1 : 0, onTap: noopPitch, onHold: noopPitch, ...(face ? { face } : {}),
  });
  const parts: HandPart[] = [
    card('dose', 'Dose', null, true),
    card('lift', 'Lift', pitch.liftDays ? `${pitch.liftDays} days` : null),
    card('food', 'Food', pitch.cal != null ? `${pitch.cal.toLocaleString()} kcal` : null),
    card('water', 'Water', pitch.water),
  ];
  return (
    <View accessible accessibilityLabel={`Your plan: ${parts.filter((x) => x.face).map((x) => `${x.label} ${x.face}`).join(', ')}`}>
      <TodayHand parts={parts} day={0} intro still />
    </View>
  );
}
const noopPitch = () => {};

// The sheet for someone whose trial is used up: same plan + rows, no trial words.
function OnboardingTop({ colors, tone }: { colors: Colors; tone: Tone }) {
  const p = useOnboardingPlan();
  return (
    <>
      <OnboardingHero colors={colors} p={p} />
      <View>
        <ProRows colors={colors} tone={tone} heading="What Pro adds to your plan" rows={p.rows} also={p.also} />
      </View>
    </>
  );
}

// Step 2, the reminder (D12): the reminder date is the picture, huge, beside Kuma in his Head Coach
// kit; one line; then the three dates on a thin line. Sells nothing. (The drawn notification is gone:
// it took longer than a second to read.)
function TrialReminderStep({ colors, tone, enter, days, onNext }: { colors: Colors; tone: Tone; enter: StepKit['enter']; days: number; onNext: () => void }) {
  const remindDay = plusDaysLabel(undefined, Math.max(1, days - 2));
  const chargeDay = plusDaysLabel(undefined, days);
  const [month, day] = remindDay.split(' ');
  const dates: { when: string; what: string; done: boolean }[] = [
    { when: 'Today', what: 'Free', done: true },
    { when: remindDay, what: 'Reminder', done: true },
    { when: chargeDay, what: 'First charge', done: false },
  ];
  return (
    <>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: SPACE.xl, paddingVertical: SPACE.lg, gap: SPACE.xl }} showsVerticalScrollIndicator={false}>
        <Animated.View entering={enter(0)} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: SPACE.sm }} accessible accessibilityLabel={`Reminder on ${remindDay}`}>
          <View style={{ flex: 1 }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.semibold, color: colors.em }}>Reminder</Text>
            {/* own geometry: the date is the screen's picture; month over a huge day so it never truncates */}
            <Text maxFontSizeMultiplier={1} style={{ fontSize: SIZE.display, lineHeight: 44, fontFamily: fonts.bold, letterSpacing: -1.5, color: tone.title, marginTop: SPACE.xs }}>{month}</Text>
            <Text maxFontSizeMultiplier={1} style={{ fontSize: 112 /* own geometry: the huge day is the screen's picture */, lineHeight: 112, fontFamily: fonts.bold, letterSpacing: -6, color: tone.title, fontVariant: ['tabular-nums'] }}>{day}</Text>
          </View>
          <Image source={outfitArt('coach', 'proud')!} resizeMode="contain" style={{ width: 150, height: 160 }} />
        </Animated.View>
        <Animated.View entering={enter(120)}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xl, lineHeight: 28, fontFamily: fonts.semibold, letterSpacing: -0.4, color: tone.title }}>We&apos;ll remind you before you pay.</Text>
        </Animated.View>
        <Animated.View entering={enter(220)} style={{ flexDirection: 'row' }}>
          {dates.map((r, i) => (
            <View key={r.what} style={{ flex: 1, gap: SPACE.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: r.done ? colors.em : colors.bg, borderWidth: r.done ? 0 : 1.5, borderColor: tone.quiet }} />
                {i < dates.length - 1 && <View style={{ flex: 1, height: 1.5, backgroundColor: r.done ? colors.em : tone.hair, marginHorizontal: SPACE.xs }} />}
              </View>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.semibold, color: tone.title, fontVariant: ['tabular-nums'] }}>{r.when}</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.regular, color: tone.body, marginTop: -SPACE.xs }}>{r.what}</Text>
            </View>
          ))}
        </Animated.View>
      </ScrollView>
      <CtaFoot colors={colors} tone={tone} label="Sounds good" onPress={onNext} />
    </>
  );
}

// Step 3's picture (D12): the six Pro outfits as round faces on their own bright colour, and one line.
// The free trial borrows them (C33, lib/kuma.ts closetNow), so "yours today" is true from the first tap.
// A light tint of each outfit's own colour behind his art, so the faces read on any background.
const faceFill = (id: (typeof PRO_FITS)[number]) => mixColor('#ffffff', OUTFIT_COLOR[id], 0.72); // on-fill
function ProFaces({ colors }: { colors: Colors }) {
  return (
    <View style={{ gap: SPACE.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }} accessible accessibilityLabel="Kuma's six Pro outfits">
        {PRO_FITS.map((id) => (
          <View key={id} style={{ width: 52, height: 52, borderRadius: RADIUS.pill, padding: 2, backgroundColor: OUTFIT_COLOR[id] }}>
            <View style={{ flex: 1, borderRadius: RADIUS.pill, overflow: 'hidden', backgroundColor: faceFill(id) }}>
              <Image source={outfitArt(id, 'peek')!} resizeMode="cover" style={{ position: 'absolute', width: 60, height: 46, left: -6, bottom: 0 }} />
            </View>
          </View>
        ))}
      </View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.semibold, color: colors.text, textAlign: 'center' }}>All 6 outfits, yours today.</Text>
    </View>
  );
}

// One plan: radio, name, price line, and annual's savings as its only accent.
function PlanCard({ colors, tone, title, line, save, tag, selected, onPress }: { colors: Colors; tone: Tone; title: string; line: string; save?: string; tag?: string; selected: boolean; onPress: () => void }) {
  const onAccent = useOnAccent(); // ink on an accent fill: white on Crimson (C4 #21)
  return (
    <Bounce
      onPress={onPress}
      haptic={null}
      scaleTo={0.985}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.md,
        backgroundColor: selected ? colors.emDim : tone.surface,
        borderWidth: selected ? 1.5 : 1,
        borderColor: selected ? colors.em : tone.hair,
        borderRadius: RADIUS.lg,
        // The thicker selected border eats half a point, so the content never shifts.
        padding: selected ? SPACE.lg - 0.5 : SPACE.lg,
      }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: RADIUS.pill,
          borderWidth: 1.5,
          borderColor: selected ? colors.em : tone.quiet,
          backgroundColor: selected ? colors.em : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {selected && <Icon name="check" size={12} color={onAccent} strokeWidth={3} />}
      </View>
      <View style={{ flex: 1 }}>
        {/* Plan name: up the ladder (16 to 18), never down. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, flexWrap: 'wrap' }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontFamily: fonts.semibold, color: tone.title, letterSpacing: -0.2 }}>{title}</Text>
          {/* D12 (his yes): which plan carries the free days, said on the plan itself */}
          {!!tag && (
            <View style={{ borderRadius: RADIUS.pill, borderWidth: 1, borderColor: colors.em, paddingVertical: 2, paddingHorizontal: SPACE.sm }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.semibold, color: colors.em }}>{tag}</Text>
            </View>
          )}
        </View>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.regular, color: tone.body, marginTop: SPACE.xs, fontVariant: ['tabular-nums'] }}>{line}</Text>
      </View>
      {!!save && (
        <View style={{ backgroundColor: colors.emDim, borderRadius: RADIUS.pill, paddingVertical: 4, paddingHorizontal: 9 /* own geometry: the SAVE x% pill */ }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 11.5, fontFamily: fonts.semibold, color: colors.em }}>{save}</Text>
        </View>
      )}
    </Bounce>
  );
}

// Step 3, the offer: two calm plan cards, a three-line summary, the button,
// the terms and the links (Restore, Terms, Privacy: 3.1.2 on the buying screen).
function TrialPlansStep({
  colors,
  tone,
  enter,
  pw,
  days,
  zero,
  notifOk,
  onLegal,
  creator,
}: {
  colors: Colors;
  tone: Tone;
  enter: StepKit['enter'];
  pw: ReturnType<typeof usePaywallPurchase>;
  days: number;
  zero: string;
  notifOk: boolean | null;
  onLegal: (url: string) => void;
  /** The onboarding sheet's "Have a creator code?" (E6, C96). */
  creator?: React.ReactNode;
}) {
  const chargeDay = plusDaysLabel(undefined, days);
  const trial = !!pw.trialDays;
  const per = pw.plan === 'annual' ? 'a year' : 'a month';
  const sumRow = (label: string, value: string, hi?: boolean, first?: boolean) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: SPACE.md, paddingHorizontal: 2, borderTopWidth: first ? 0 : 1, borderTopColor: tone.hair }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.regular, color: tone.body, flexShrink: 1 }}>{label}</Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.semibold, color: hi ? colors.em : tone.title, fontVariant: ['tabular-nums'], flexShrink: 1, textAlign: 'right' }}>{value}</Text>
    </View>
  );
  const link = (label: string, onPress: () => void) => (
    <Pressable onPress={onPress} hitSlop={10} style={{ paddingVertical: SPACE.xs }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.medium, color: tone.body }}>{label}</Text>
    </Pressable>
  );
  return (
    <>
      <ScrollView contentContainerStyle={{ paddingHorizontal: SPACE.xl, paddingTop: SPACE.xl, paddingBottom: SPACE.md, gap: SPACE.lg }} showsVerticalScrollIndicator={false}>
        <Animated.View entering={enter(0)}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} accessibilityRole="header" style={{ fontSize: SIZE.xxl, lineHeight: 32, fontFamily: fonts.bold, letterSpacing: -1, color: tone.title }}>Pick your plan.</Text>
        </Animated.View>
        <Animated.View entering={enter(60)}>
          <ProFaces colors={colors} />
        </Animated.View>
        <Animated.View entering={enter(120)} style={{ gap: SPACE.sm }}>
          {pw.hasAnnual && (
            <PlanCard
              colors={colors}
              tone={tone}
              title="Annual"
              line={pw.annualPerMonth ? `${pw.annualPriceStr} a year · ${pw.annualPerMonth} a month` : `${pw.annualPriceStr} a year`}
              save={pw.savePct >= 10 ? `Save ${pw.savePct}%` : undefined}
              tag={pw.trialOn.annual && days > 0 ? `${days} days free` : undefined}
              selected={pw.plan === 'annual'}
              onPress={() => {
                haptic('light');
                pw.selectPlan('annual');
              }}
            />
          )}
          {pw.hasMonthly && (
            <PlanCard
              colors={colors}
              tone={tone}
              title="Monthly"
              line={`${pw.monthlyPriceStr} a month`}
              tag={pw.trialOn.monthly && days > 0 ? `${days} days free` : undefined}
              selected={pw.plan === 'monthly'}
              onPress={() => {
                haptic('light');
                pw.selectPlan('monthly');
              }}
            />
          )}
        </Animated.View>
        {trial && (
          <Animated.View entering={enter(220)}>
            {sumRow('Due today', zero, true, true)}
            {sumRow(`On ${chargeDay}`, pw.selectedPriceStr ?? '')}
            {/* Step 2 already shows the reminder date; only a warning stays here. */}
            {notifOk === false && sumRow('Reminder', 'Notifications are off')}
          </Animated.View>
        )}
        {creator}
        {!!pw.error && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.regular, color: colors.red, textAlign: 'center' }}>{pw.error}</Text>}
      </ScrollView>
      <CtaFoot
        colors={colors}
        tone={tone}
        label={pw.busy ? 'Processing…' : trial && !pw.creatorOffer ? 'Start free trial' : pw.ctaLabel}
        busy={pw.busy}
        disabled={pw.purchaseDisabled}
        note={
          trial && pw.selectedPriceStr
            ? `${days} days free, then ${pw.selectedPriceStr} ${per}. Auto-renews. Cancel anytime in Settings.`
            : 'Cancel anytime in Settings. Auto-renews until canceled.'
        }
        onPress={() => {
          haptic('medium');
          pw.purchase();
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: SPACE.lg }}>
          {link(pw.restoring ? 'Restoring…' : 'Restore', () => {
            haptic('light');
            pw.restore();
          })}
          {link('Terms', () => onLegal(TERMS_URL))}
          {link('Privacy', () => onLegal(PRIVACY_URL))}
        </View>
      </CtaFoot>
    </>
  );
}

// "What Pro opens", drawn, not listed: the six tiles on the paywall itself
// (the trial steps use FeaturedPro instead).
function ProTiles({ colors, accentKey, enter, kicker }: StepKit) {
  return (
    <View style={{ gap: 8 }}>
      <View
        style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
      >
        <Dash text="What Pro opens" colors={colors} accent />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.borderHi }} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[kicker, { color: colors.muted, fontFamily: fonts.regular }]}>FREE</Text>
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: colors.em,
              marginLeft: SPACE.sm,
            }}
          />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[kicker, { color: colors.muted, fontFamily: fonts.regular }]}>PRO</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs }}>
        {TILES.map(([key, title, free, pro], i) => (
          <Animated.View
            key={key}
            entering={enter(800 + i * 70)}
            style={{
              flexBasis: '31%',
              flexGrow: 1,
              backgroundColor: colors.card,
              ...CARD_DEPTH,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: RADIUS.md,
              paddingHorizontal: SPACE.sm,
              paddingTop: SPACE.sm,
              paddingBottom: SPACE.sm,
              gap: SPACE.sm,
            }}
          >
            <View style={{ height: 40, justifyContent: 'center' }}>
              <TileArt tile={key} colors={colors} accentKey={accentKey} />
            </View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{
                fontSize: 11.5, // own geometry: a three-up tile at 31% width
                fontFamily: fonts.bold,
                letterSpacing: -0.1,
                color: colors.white,
                marginTop: 1,
              }}
            >
              {title}
            </Text>
            <View>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[kicker, { fontSize: 8.5 /* own geometry: tile caps */, letterSpacing: 0.4, color: colors.muted, fontFamily: fonts.regular }]}>
                {free}
              </Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={[
                  kicker,
                  { fontSize: 8.5 /* own geometry: tile caps */, letterSpacing: 0.4, color: colors.em, fontWeight: '700', fontFamily: fonts.bold },
                ]}
              >
                {pro}
              </Text>
            </View>
          </Animated.View>
        ))}
      </View>
    </View>
  );
}


// Small uppercase label with the short accent rule to its left.
function Dash({
  text,
  colors,
  accent,
  small,
}: {
  text: string;
  colors: Colors;
  accent?: boolean;
  small?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, flexShrink: 1 }}>
      <View style={{ width: 14, height: 2, borderRadius: 1, backgroundColor: colors.em }} />
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
        numberOfLines={1}
        style={{
          fontSize: SIZE.xs,
          fontFamily: fonts.mono,
          fontWeight: '500',
          letterSpacing: small ? 1.1 : 1.4,
          textTransform: 'uppercase',
          color: accent ? colors.em : colors.mutedHi,
        }}
      >
        {text}
      </Text>
    </View>
  );
}

// One marker row, the Labs screen's: name, range bar with the reference band,
// the status tick (slides to its value as the sheet lands), min and max, the
// value in its status colour. ±15% of the range is visible, as in labs.tsx.
function MarkerRow({
  index,
  name,
  unit,
  range,
  value,
  last,
  colors,
  reduced,
}: {
  index: number;
  name: string;
  unit: string;
  range: [number, number];
  value: number;
  last: boolean;
  colors: Colors;
  reduced: boolean;
}) {
  const status = markerStatus(value, range);
  const color = statusColor(status);
  const [min, max] = range;
  const span = max - min;
  const visMin = min - span * 0.15;
  const visSpan = span * 1.3;
  const fill = Math.max(0, Math.min(1, (value - visMin) / visSpan));
  const minPct = ((min - visMin) / visSpan) * 100;
  const maxPct = ((max - visMin) / visSpan) * 100;

  const [barW, setBarW] = useState(0);
  const p = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) {
      p.value = 1;
      return;
    }
    p.value = withDelay(260 + index * 80, withTiming(1, { duration: 700, easing: EASE_OUT }));
  }, [p, index, reduced]);
  const tickStyle = useAnimatedStyle(() => ({ transform: [{ translateX: p.value * fill * barW }] }));

  return (
    <Animated.View
      entering={reduced ? undefined : FadeInDown.delay(140 + index * 80).duration(MOTION.duration.base).easing(EASE_OUT)}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.md,
        paddingTop: SPACE.sm,
        paddingBottom: SPACE.sm,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.sub,
      }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
          style={{
            fontSize: SIZE.sm,
            fontFamily: fonts.bold,
            color: colors.white,
            letterSpacing: -0.125,
          }}
        >
          {name}
        </Text>
        <View
          onLayout={(e) => setBarW(e.nativeEvent.layout.width)}
          style={{
            position: 'relative',
            height: 6,
            backgroundColor: colors.bg,
            borderRadius: 3,
            marginTop: SPACE.sm,
          }}
        >
          <View
            style={{
              position: 'absolute',
              left: `${minPct}%`,
              width: `${maxPct - minPct}%`,
              top: 0,
              bottom: 0,
              backgroundColor: 'rgba(16,185,129,0.18)',
              borderRadius: 3,
            }}
          />
          <Animated.View
            style={[
              {
                position: 'absolute',
                left: -1.5,
                top: -2,
                bottom: -2,
                width: 3,
                backgroundColor: color,
                borderRadius: 2,
              },
              tickStyle,
            ]}
          />
        </View>
        {/* own geometry: chart labels under the range bar */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: SPACE.xs }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 9, color: colors.muted, fontFamily: fonts.mono, fontWeight: '600' }}>
            {min}
          </Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 9, color: colors.muted, fontFamily: fonts.mono, fontWeight: '600' }}>
            {max} {unit}
          </Text>
        </View>
      </View>
      <View style={{ alignItems: 'flex-end', flexShrink: 0, minWidth: 56 }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
          style={{ fontSize: SIZE.md, fontWeight: '800', color, fontFamily: fonts.mono, letterSpacing: -0.28 }}
        >
          {value}
        </Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
          style={{
            fontSize: 8, // own geometry: status label in the 56pt value column
            color: colors.mutedHi,
            fontWeight: '700',
            letterSpacing: 0.45,
            textTransform: 'uppercase',
            marginTop: 2,
            fontFamily: fonts.bold,
          }}
        >
          {statusLabel(status)}
        </Text>
      </View>
    </Animated.View>
  );
}

// One stop on the rail: a node on the line, a kicker and its body.
function Stop({
  node,
  dashed,
  lineFrom = 0,
  lineTo,
  delay,
  enter,
  colors,
  kicker,
  children,
}: {
  node: 'dot' | 'tick' | 'gate';
  dashed?: boolean;
  lineFrom?: number;
  lineTo?: number; // percent of the stop's height the line runs to (the last stop)
  delay: number;
  enter: (ms: number) => ReturnType<typeof FadeInDown.delay> | undefined;
  colors: Colors;
  kicker: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <View
      // own geometry: the rail's rhythm (node offsets and line ends are measured against these)
      style={{ flexDirection: 'row', gap: SPACE.md, paddingTop: SPACE.xs, paddingBottom: node === 'tick' ? 10 : 7 }}
    >
      <View style={{ width: 18, alignSelf: 'stretch' }}>
        <View
          style={{
            position: 'absolute',
            left: 8,
            top: lineFrom,
            bottom: lineTo === undefined ? 0 : undefined,
            height: lineTo === undefined ? undefined : `${lineTo}%`,
            width: 0,
            borderLeftWidth: 2,
            borderColor: colors.borderHi,
            borderStyle: dashed ? 'dashed' : 'solid',
          }}
        />
        {node === 'dot' && (
          <View
            style={{
              position: 'absolute',
              left: 0,
              top: 3,
              width: 18,
              height: 18,
              borderRadius: RADIUS.pill,
              backgroundColor: colors.em,
              borderWidth: 3,
              borderColor: colors.bg,
            }}
          />
        )}
        {node === 'tick' && (
          <View
            style={{
              position: 'absolute',
              left: 6,
              top: 9,
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: colors.borderHi,
            }}
          />
        )}
        {node === 'gate' && (
          <View
            style={{
              position: 'absolute',
              left: 4,
              top: 8,
              width: 10,
              height: 10,
              borderWidth: 2,
              borderColor: colors.mutedHi,
              backgroundColor: colors.bg,
              transform: [{ rotate: '45deg' }],
            }}
          />
        )}
      </View>
      <Animated.View entering={enter(delay)} style={{ flex: 1, minWidth: 0, gap: 2 }}>
        {kicker}
        {children}
      </Animated.View>
    </View>
  );
}

// The six "What Pro opens" drawings. One viewBox (96×44), one stroke weight,
// no text: grey is the free cap, accent is Pro. Ported from the lab's ART.
function TileArt({ tile, colors, accentKey }: { tile: TileKey; colors: Colors; accentKey: string }) {
  const free = colors.borderHi;
  const ink = colors.muted;
  const pro = colors.em;
  const stroke = {
    fill: 'none',
    stroke: pro,
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  let body: React.ReactNode = null;
  switch (tile) {
    case 'coach':
      body = (
        <>
          <Path d="M0 9.5A6.5 6.5 0 0 1 6.5 3H31a6.5 6.5 0 0 1 0 13H6l-6 5z" fill={free} />
          <Rect x={8} y={22} width={28} height={13} rx={6.5} fill={free} />
          <Path d="M52 23a10 10 0 0 1 10-10h24a10 10 0 0 1 0 20H60l-8 6z" {...stroke} />
          <Circle cx={66} cy={23} r={2.1} fill={pro} />
          <Circle cx={74} cy={23} r={2.1} fill={pro} />
          <Circle cx={82} cy={23} r={2.1} fill={pro} />
        </>
      );
      break;
    case 'photo':
      // One photo log a day free, ten with Pro: ten frames, the first grey.
      body = (
        <>
          {Array.from({ length: 10 }, (_, i) => ( // index key: static list (preview tiles)
            <Rect
              key={i}
              x={(i % 5) * 19.2}
              y={2 + Math.floor(i / 5) * 19.2}
              width={16}
              height={16}
              rx={3.5}
              fill={i < 1 ? free : pro}
            />
          ))}
        </>
      );
      break;
    case 'stacks':
      body = (
        <>
          <Rect x={0} y={13} width={28} height={18} rx={9} fill={free} />
          <Circle cx={10} cy={22} r={2.4} fill={ink} />
          <Circle cx={18} cy={22} r={2.4} fill={ink} />
          <Rect x={33} y={13} width={28} height={18} rx={9} fill={free} />
          <Circle cx={43} cy={22} r={2.4} fill={ink} />
          <Circle cx={51} cy={22} r={2.4} fill={ink} />
          <Rect x={66.5} y={13.5} width={28} height={17} rx={8.5} {...stroke} />
          <Path d="M80.5 17.5v9M76 22h9" {...stroke} />
        </>
      );
      break;
    case 'labs': {
      const tube = (x: number, lvl: number, isPro: boolean) =>
        isPro ? (
          <React.Fragment key={x}>
            <Path d={`M${x} 6v27a6 6 0 0 0 12 0V6`} {...stroke} />
            <Path d={`M${x - 2} 6h16`} {...stroke} />
            <Path d={`M${x + 2.5} ${lvl}h7v${30.5 - lvl}a3.5 3.5 0 0 1-7 0z`} fill={pro} />
          </React.Fragment>
        ) : (
          <React.Fragment key={x}>
            <Path d={`M${x - 1} 5h14v28a7 7 0 0 1-14 0z`} fill={free} />
            <Path d={`M${x + 2.5} ${lvl}h7v${30.5 - lvl}a3.5 3.5 0 0 1-7 0z`} fill={ink} />
          </React.Fragment>
        );
      body = (
        <>
          {tube(6, 20, false)}
          {tube(28, 16, false)}
          {tube(50, 23, false)}
          {tube(72, 14, true)}
        </>
      );
      break;
    }
    case 'accent':
      body = (
        <>
          {PICKABLE_ACCENTS.map((k) => [k, ACCENTS[k]] as const).map(([k, a], i) => (
            <React.Fragment key={k}>
              {/* Centred on the count, so six fit the 96-wide tile with room for the ring (E24) */}
              <Circle cx={48 + (i - (PICKABLE_ACCENTS.length - 1) / 2) * 15} cy={22} r={5} fill={a.base} />
              {k === accentKey && (
                <Circle cx={48 + (i - (PICKABLE_ACCENTS.length - 1) / 2) * 15} cy={22} r={7.5} fill="none" stroke={a.base} strokeWidth={1.5} />
              )}
            </React.Fragment>
          ))}
        </>
      );
      break;
    case 'export':
      body = (
        <>
          <Path d="M8 4h22l10 10v26H8z" {...stroke} />
          <Path d="M30 4v10h10" {...stroke} />
          <Path
            d="M15 23h15M15 29h11M15 35h7"
            fill="none"
            stroke={ink}
            strokeWidth={1.75}
            strokeLinecap="round"
          />
          <Path d="M74 8v18M66 18l8 8 8-8M62 38h24" {...stroke} />
        </>
      );
      break;
  }
  return (
    <Svg width="100%" height={40} viewBox="0 0 96 44" preserveAspectRatio="xMidYMid meet">
      {body}
    </Svg>
  );
}
