// FirstDosePaywall — the one Pro sheet: every lock, the onboarding offer and the first-log offer open it.
// It uses the shared purchase logic (lib/usePaywallPurchase.ts). The 3.1.2 surface (plan titles, period,
// price per period, renewal, Restore, Terms and Privacy) is on the plans step.
//
// Every account gets the same new screens (12-26): the pitch, the reminder (only while the free trial is
// still theirs) and the plans. The old single page (bloodwork hero, rail, six tiles) is gone.
import React, { useEffect, useMemo, useState } from 'react';
import { MOTION } from '../lib/motion';
import { Image, Linking, Modal, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { ShutterLoader } from './ShutterLoader';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  FadeInDown,
  useReducedMotion,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { Pressable } from './Pressable';
import { Bounce } from './Bounce';
import { Icon, type IconName } from './Icon';
import { PlanSkeleton, PRIVACY_URL, TERMS_URL } from './Paywall';
import { useTheme } from '../lib/ThemeContext';
import { useOnAccent } from './nutrition/kit';
import { CreatorCodeField } from './onboarding/CreatorCodeField';
import { useOpenMount } from '../lib/useOpenMount';
import { getOpenPaywall, setOpenPaywallStep, track } from '../lib/analytics';
import { fonts, mixColor, OUTFIT_COLOR, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../lib/theme';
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
import { useDoses, useGymSetup, usePrefs, useStack } from '../lib/AppDataContext';
import { useFreeTrial, usePaywallPurchase } from '../lib/usePaywallPurchase';
import { useRevenueCat } from '../lib/RevenueCatContext';
import { type Pillar } from '../lib/profile';
import { useNutrition } from '../lib/nutritionPlan';
import { useNutritionOnboarded } from './nutrition/onboarding/state';

type Colors = ReturnType<typeof useTheme>['colors'];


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
  const { colors, themeKey } = useTheme();
  const light = themeKey === 'light';
  const tone = useTone(colors, light);
  const insets = useSafeAreaInsets();
  const { paywallVariant } = useRevenueCat();
  const onboarding = paywallVariant === 'onboarding';
  // E6 (C96): the creator code lives on the onboarding sheet; a live one can carry a Play offer (Android).
  const [creatorCode, setCreatorCode] = useState<string | null>(null);
  const pw = usePaywallPurchase({ visible, onClose, creatorCode: onboarding ? creatorCode : null });
  const creator = onboarding ? <CreatorCodeField onCode={setCreatorCode} /> : null;
  const reduced = useReducedMotion();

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

  // E3 (C133): right after the first log made on Your plan, with no trial left, it reads "Keep all of it".
  const [afterLog] = useState(() => onboarding && getOpenPaywall().placement === 'after_first_log');
  // The pitch, the reminder promise, the plans. The reminder is only for an account that can still get the
  // free trial; for everyone else (and until the store answers) it goes from the pitch to the plans.
  const hasTrial = pw.trialLikely;
  const [step, setStep] = useState(0);
  // The store said no while they were on the reminder: there is nothing to remind them of.
  const at = step === 1 && !hasTrial ? 2 : step;
  const back = () => setStep(at === 2 && !hasTrial ? 0 : Math.max(0, at - 1));
  // The step on screen, so paywall_closed can say where they left (lib/analytics.ts).
  // paywall_view (D20): every screen that comes on, forward, back or straight to the plans, so the
  // funnel shows each step's views next to paywall_closed's step (where they left).
  useEffect(() => {
    if (!visible) return;
    setOpenPaywallStep(at);
    // Sent once the step settles.
    const t = setTimeout(() => {
      const { variant, placement } = getOpenPaywall();
      track('paywall_view', { variant, placement, step: at, stepped: hasTrial });
    }, 400);
    return () => clearTimeout(t);
  }, [visible, at, hasTrial]);
  // null = not asked yet in this sheet; false = they said no (step 3 says so).
  const [notifOk, setNotifOk] = useState<boolean | null>(null);
  const next = () => {
    haptic('light');
    // Leaving step 2 is where we promised a reminder: ask for notifications
    // here, in context, instead of popping the system prompt later out of nowhere.
    if (at === 1) {
      void (async () => {
        const had = await hasNotificationPermission();
        const ok = had || (await requestNotificationPermission());
        // A fresh yes here also turns on the daily reminder (ReminderAsk, once this sheet closes).
        if (ok && !had) notePaywallGrant();
        setNotifOk(ok);
      })();
    }
    const to = at === 0 && hasTrial ? 1 : 2;
    track('paywall_step', { step: to });
    setStep(to);
  };
  const days = pw.introDays ?? pw.offerDays ?? 7;
  // "$0.00" in their own currency.
  const zero = useMemo(() => {
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency: pw.currencyCode || 'USD' }).format(0);
    } catch {
      return '$0.00';
    }
  }, [pw.currencyCode]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={() => (at > 0 ? back() : onClose())}>
      {/* colors.bg paints Midnight / Light (Backdrop draws nothing there). On Dark Premium this is
          one of the big moments, so it gets Iris, the full DOSR-AI mark as dark glass. Low: the
          onboarding hero card carries the shutter mark and the reminder step shows the app icon in
          the upper half, so the big mark sits behind the lower half instead of stacking off-register.
          One Backdrop for every step (it never jumps between them), outside every ScrollView. */}
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: Math.max(insets.top, 20) + 6, paddingBottom: insets.bottom }}>
        <Backdrop kind="iris" low />
        <TrialHeader
          colors={colors}
          tone={tone}
          step={at}
          steps={hasTrial ? [0, 1, 2] : [0, 2]}
          onBack={() => {
            haptic('light');
            back();
          }}
          onClose={onClose}
        />

        {at === 0 && (
          <PitchStep key={onboarding ? 'o0' : 's0'} colors={colors} tone={tone} enter={enter} days={hasTrial ? days : 0} title={afterLog ? 'Keep all of it.' : 'Now run it with Pro.'} onNext={next} onFree={onboarding ? onClose : undefined} />
        )}
        {at === 1 && (
          <TrialReminderStep key="s1" colors={colors} tone={tone} enter={enter} days={days} onNext={next} />
        )}
        {at === 2 && (
          <TrialPlansStep key="s2" colors={colors} tone={tone} enter={enter} pw={pw} days={days} zero={zero} notifOk={notifOk} onLegal={openLegal} creator={creator} />
        )}

      </View>
    </Modal>
  );
}

// ── Pieces ──────────────────────────────────────────────────────────────────

type StepKit = {
  colors: Colors;
  enter: (ms: number) => ReturnType<typeof FadeInDown.delay> | undefined;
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
function TrialHeader({ colors, tone, step, steps, onBack, onClose }: { colors: Colors; tone: Tone; step: number; steps: number[]; onBack: () => void; onClose: () => void }) {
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
        {steps.map((i) => (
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
  if (hasFood && hasCmpd) return { rows: [coach, fill, labs], also: 'Also included: Progress, photo logs, unlimited stacks, week plans, accent colors and data export.' };
  if (hasFood) return { rows: [coach, fill, week], also: 'Also included: Progress, 10 photo logs and 10 recipe drop-ins a day, accent colors and data export.' };
  if (hasCmpd) return { rows: [coach, stacks, labs], also: 'Also included: Progress, AI meal plans, photo logs, accent colors and data export.' };
  return { rows: [coach, photo, labs], also: 'Also included: Progress, AI meal plans, unlimited stacks, accent colors and data export.' };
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
// (his real art), two chips, then their own compound tying the day together (threads). No price
// here: it first appears on step 3. No dose amounts, ever: only the compound's name and rhythm.
// Every number is a shipped gate or their own plan: Kuma 3 → 100 a day (assistant.tsx); 6 Pro outfits.
function PitchStep({ colors, tone, enter, days, title, onNext, onFree }: { colors: Colors; tone: Tone; enter: StepKit['enter']; /** The free trial's length, 0 without one. */ days: number; /** The headline without a trial. */ title: string; onNext: () => void; onFree?: () => void }) {
  const pitch = usePitch();
  const { height } = useWindowDimensions();
  const small = height < 760;
  return (
    <>
      <ScrollView contentContainerStyle={{ paddingHorizontal: SPACE.xl, paddingTop: SPACE.lg, paddingBottom: SPACE.md, gap: small ? SPACE.lg : SPACE.xl }} showsVerticalScrollIndicator={false}>
        <Animated.View entering={enter(0)}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} accessibilityRole="header" style={{ fontSize: SIZE.xxl, lineHeight: 32, fontFamily: fonts.bold, letterSpacing: -1, color: tone.title }}>{days > 0 ? `${days} days of Pro, free.` : title}</Text>
        </Animated.View>
        <Animated.View entering={enter(90)} style={{ gap: SPACE.lg }}>
          <OutfitFan colors={colors} size={small ? 80 : 140} />
          <ProChips colors={colors} items={['100 chats/day', '6 outfits']} />
        </Animated.View>
        <Animated.View entering={enter(180)}>
          {!pitch.compound ? <HandPitch pitch={pitch} /> : <CompoundThreads colors={colors} pitch={pitch} height={small ? 176 : 196} />}
        </Animated.View>
      </ScrollView>
      <CtaFoot colors={colors} tone={tone} label={days > 0 ? 'Try it free' : 'See plans'} note={days > 0 ? 'No payment due now.' : undefined} onPress={onNext}>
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
      freq: first && first.freq !== '' ? freqLabel(first.freq) : '', // an unfinished row has no schedule to show; objects and null go through freqLabel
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
      accessible
      accessibilityLabel={`${[pitch.compound, pitch.freq].filter(Boolean).join(', ')}, ties into your plan: ${links.map((l) => `${l.big} ${l.small}`).join(', ')}`}
    >
      {/* His guard (D12): the numbers are the user's own plan, never set by the compound; say so. Above the
          row, so the chips keep the slots the threads end in. */}
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ marginLeft: 146 + 36 /* own geometry: the chips column (Ace + threads) */, marginBottom: SPACE.xs, fontSize: SIZE.xs, fontFamily: fonts.semibold, letterSpacing: 1, color: colors.mutedHi }}>YOUR PLAN</Text>
      <View style={{ flexDirection: 'row', height: H }}>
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
        {pw.showLoading && (
          <View style={{ gap: SPACE.sm }} accessible accessibilityLabel="Loading plans">
            <PlanSkeleton colors={colors} />
            <PlanSkeleton colors={colors} />
          </View>
        )}
        {pw.showError && (
          <View style={{ alignItems: 'center', gap: SPACE.sm, paddingVertical: SPACE.lg }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.bold, color: tone.title, textAlign: 'center' }}>Plans couldn’t be loaded</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 19, fontFamily: fonts.regular, color: tone.body, textAlign: 'center' }}>
              {pw.offeringsError ? 'Check your connection and try again.' : 'No subscription is available for your store region right now.'}
            </Text>
          </View>
        )}
        {pw.priceReady && <Animated.View entering={enter(120)} style={{ gap: SPACE.sm }}>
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
        </Animated.View>}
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
        label={pw.showError ? (pw.retrying ? 'Retrying…' : 'Try again') : pw.busy ? 'Processing…' : trial && !pw.creatorOffer ? 'Start free trial' : pw.ctaLabel}
        busy={pw.busy || pw.showLoading || (pw.showError && pw.retrying)}
        disabled={pw.showError ? pw.retrying : pw.purchaseDisabled}
        note={
          trial && pw.selectedPriceStr
            ? `${days} days free, then ${pw.selectedPriceStr} ${per}. Auto-renews. Cancel anytime in Settings.`
            : 'Cancel anytime in Settings. Auto-renews until canceled.'
        }
        onPress={() => {
          haptic('medium');
          if (pw.showError) pw.retryOfferings();
          else pw.purchase();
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
