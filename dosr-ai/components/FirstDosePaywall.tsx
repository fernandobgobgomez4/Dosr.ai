// FirstDosePaywall — the Pro sheet a user sees once, right after their first
// logged dose (lib/useFirstDosePaywall.ts). Designed in docs/labs/pro-lab
// (phone A, "Personal"); the shipped components/Paywall.tsx stays the sheet
// every lock opens, and this one shares its purchase logic
// (lib/usePaywallPurchase.ts), plan cards and legal links, so the 3.1.2
// surface — subscription titles, billing period, price per period, Terms and
// Privacy pinned on screen — is the same on both.
//
// What is different is the top half. It is about THEIR log, not a feature
// list: a bloodwork draw as the hero (the Labs marker row, same math and
// status colours as app/more/labs.tsx), a rail from Entry #1 to the day-30
// history lock (the one real deadline the free tier has), and what Pro opens
// as six small drawings of the app's own objects, grey for the free cap and
// accent for Pro. Every number is a shipped gate:
//   Coach 2/day (assistant.tsx) · History 30 days (history.tsx) · Stacks 2 ·
//   Bloodwork draws 3 (labs.tsx) · accent picker (settings.tsx) · CSV + JSON.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Modal, ScrollView, Text, View, type TextStyle } from 'react-native';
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
import { Icon } from './Icon';
import { PlanOption, PlanSkeleton, PRIVACY_URL, TERMS_URL } from './Paywall';
import { useTheme } from '../lib/ThemeContext';
import { CARD_DEPTH } from '../lib/depth';
import { ACCENTS, fonts } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { TRIAL_REMINDER_TITLE, trialReminderBody } from '../lib/trialReminder';
import { hasNotificationPermission, requestNotificationPermission } from '../lib/notifications';
import { useAppData } from '../lib/AppDataContext';
import { usePaywallPurchase } from '../lib/usePaywallPurchase';
import { ALL_MARKERS, markerStatus, statusColor, statusLabel } from '../lib/bloodworkPanels';
import { INJECTION_SITES } from '../lib/sites';

type Colors = ReturnType<typeof useTheme>['colors'];

// The free history window, as gated in app/more/history.tsx (FREE_HISTORY_DAYS).
const FREE_HISTORY_DAYS = 30;

// The hero draw: three real priority markers from lib/bloodworkPanels.ts, by
// id, with illustrative values — one of them borderline, so the card shows
// what Labs actually does (flagging, not interpreting). Not a user's data.
const HERO: [string, number][] = [
  ['tt', 612],
  ['e2', 34],
  ['hct', 45.1],
];

type TileKey = 'coach' | 'history' | 'stacks' | 'labs' | 'accent' | 'export';
// The six tiles: [key, title, free cap, Pro].
const TILES: [TileKey, string, string, string][] = [
  ['coach', 'Coach', '2 A DAY', '100 A DAY'],
  ['history', 'History', '30 DAYS', 'ALL OF IT'],
  ['stacks', 'Stacks', '2 STACKS', 'UNLIMITED'],
  ['labs', 'Bloodwork', '—', 'LOG + SCAN'],
  ['accent', 'Accent', 'EMERALD', '5 COLORS'],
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

function todayLabel(): string {
  const d = new Date();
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

export default function FirstDosePaywall({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { colors, accentKey } = useTheme();
  const { doses } = useAppData();
  const insets = useSafeAreaInsets();
  const pw = usePaywallPurchase({ visible, onClose });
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
  const cutoff = plusDaysLabel(entry?.date, FREE_HISTORY_DAYS);

  // One light tick as the sheet lands, like the lab.
  useEffect(() => {
    if (visible) haptic('tick');
  }, [visible]);

  const openLegal = (url: string) => {
    haptic('light');
    Linking.openURL(url).catch(() => {});
  };

  const enter = (ms: number) =>
    reduced ? undefined : FadeInDown.delay(ms).duration(320).easing(EASE_OUT);

  const kicker = {
    fontSize: 9.5,
    fontFamily: fonts.mono,
    fontWeight: '500' as const,
    letterSpacing: 1.1,
    color: colors.mutedHi,
  };

  // The 3-step trial flow (Fernando 11-05, lab PpjAEE4XheXqfnzyAYpkoA): safety
  // ("no payment due now"), the reminder promise, then this sheet. Only for an
  // account that can still get the free trial; everyone else lands on step 3.
  const hasTrial = pw.trialLikely;
  const [step, setStep] = useState(2);
  const [stepped, setStepped] = useState(false);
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
  // null = not asked yet in this sheet; false = they said no (step 3 says so).
  const [notifOk, setNotifOk] = useState<boolean | null>(null);
  const next = () => {
    haptic('light');
    moved.current = true;
    // Leaving step 2 is where we promised a reminder: ask for notifications
    // here, in context, instead of popping the system prompt later out of nowhere.
    if (step === 1) {
      void (async () => {
        const ok = (await hasNotificationPermission()) || (await requestNotificationPermission());
        setNotifOk(ok);
      })();
    }
    setStep((n) => Math.min(2, n + 1));
  };
  const days = pw.introDays ?? 7;
  const chargeDay = plusDaysLabel(undefined, days);
  const remindDay = plusDaysLabel(undefined, Math.max(1, days - 2));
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
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: Math.max(insets.top, 20) + 6, paddingBottom: insets.bottom }}>
        {/* Header — eyebrow + close */}
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingLeft: 22,
            paddingRight: 16,
            paddingTop: 8,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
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
                  borderRadius: 20,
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
            <Dash text="DOSR Pro" colors={colors} />
          </View>
          <Pressable
            onPress={onClose}
            hitSlop={16}
            accessibilityLabel="Close"
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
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

        {stepped && (
          <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: 22, paddingTop: 12 }}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i <= step ? colors.em : colors.sub }} />
            ))}
          </View>
        )}

        {stepped && step === 0 && (
          <TrialSafetyStep key="s0" colors={colors} accentKey={accentKey} enter={enter} kicker={kicker} days={days} zero={zero} onNext={next} />
        )}
        {stepped && step === 1 && (
          <TrialReminderStep key="s1" colors={colors} accentKey={accentKey} enter={enter} kicker={kicker} days={days} onNext={next} />
        )}

        {step === 2 && (
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 8, paddingBottom: 24, gap: 14 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Headline */}
          <View>
            <Text
              style={{
                fontSize: 27,
                fontWeight: '800',
                fontFamily: fonts.extrabold,
                color: colors.white,
                letterSpacing: -0.7,
              }}
            >
              {stepped ? 'Pick your plan.' : 'Keep all of it.'}
            </Text>
            <Text
              style={{
                fontSize: 13.5,
                fontFamily: fonts.regular,
                color: colors.mutedHi,
                lineHeight: 20,
                marginTop: 6,
              }}
            >
              {stepped
                ? `Both start with ${days} days free. Cancel before ${chargeDay} and you pay nothing.`
                : 'Free keeps 30 days. Pro keeps everything, plus bloodwork.'}
            </Text>
          </View>

          {/* Hero — one bloodwork draw, drawn the way Labs draws a marker row */}
          {!stepped && (
          <View
            style={{
              backgroundColor: colors.card,
              ...CARD_DEPTH,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 14,
              paddingHorizontal: 13,
              paddingTop: 10,
              paddingBottom: 3,
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingBottom: 8,
                borderBottomWidth: 1,
                borderBottomColor: colors.sub,
              }}
            >
              <Dash text={`Bloodwork · Draw #4 · ${todayLabel()}`} colors={colors} small />
              <View
                style={{
                  backgroundColor: colors.emDim,
                  borderWidth: 1,
                  borderColor: colors.emLine,
                  borderRadius: 5,
                  paddingVertical: 2,
                  paddingHorizontal: 6,
                }}
              >
                <Text
                  style={{
                    fontSize: 8.5,
                    fontWeight: '800',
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
          {!stepped && (
          <View style={{ paddingLeft: 4 }}>
            <Stop
              node="dot"
              lineFrom={16}
              delay={440}
              enter={enter}
              colors={colors}
              kicker={
                <Text style={[kicker, { color: colors.em }]}>
                  ENTRY #1{entry?.time ? ` · ${time12(entry.time)}` : ''}
                </Text>
              }
            >
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: '800',
                  fontFamily: fonts.extrabold,
                  letterSpacing: -0.3,
                  color: colors.white,
                  lineHeight: 18,
                }}
                numberOfLines={1}
              >
                {entry?.peptide ?? 'Your first log'}
                {doseLine ? (
                  <Text
                    style={{ fontSize: 12, fontFamily: fonts.mono, fontWeight: '700', color: colors.em }}
                  >
                    {'  '}
                    {doseLine}
                  </Text>
                ) : null}
              </Text>
              {!!entryMeta && <Text style={[kicker, { letterSpacing: 0.6 }]}>{entryMeta}</Text>}
            </Stop>
            <Stop node="tick" dashed delay={525} enter={enter} colors={colors} kicker={null}>
              <Text style={[kicker, { color: colors.muted, letterSpacing: 0.6 }]}>ENTRIES #2 → #30</Text>
            </Stop>
            <Stop
              node="gate"
              lineTo={50}
              delay={610}
              enter={enter}
              colors={colors}
              kicker={<Text style={kicker}>DAY 30 · {cutoff.toUpperCase()}</Text>}
            >
              <Text
                style={{
                  fontSize: 13.5,
                  fontWeight: '800',
                  fontFamily: fonts.extrabold,
                  letterSpacing: -0.2,
                  color: colors.text,
                  lineHeight: 17,
                }}
              >
                Free stops here.
              </Text>
              <Text style={[kicker, { color: colors.em, fontWeight: '700', letterSpacing: 0.6, fontFamily: fonts.bold }]}>
                PRO KEEPS GOING
              </Text>
            </Stop>
          </View>
          )}

          {!stepped && <ProTiles colors={colors} accentKey={accentKey} enter={enter} kicker={kicker} />}

          {/* Plans — the shipped cards, the shipped three states */}
          <View style={{ gap: 10, marginTop: 2 }}>
            {pw.showLoading && (
              <>
                <PlanSkeleton colors={colors} />
                <PlanSkeleton colors={colors} />
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    paddingTop: 6,
                  }}
                >
                  <ActivityIndicator size="small" color={colors.muted} />
                  <Text style={{ fontSize: 12.5, fontFamily: fonts.regular, color: colors.mutedHi }}>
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
                  borderRadius: 14,
                  paddingVertical: 18,
                  paddingHorizontal: 16,
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <Text
                  style={{
                    fontSize: 13.5,
                    fontWeight: '700',
                    fontFamily: fonts.bold,
                    color: colors.white,
                    textAlign: 'center',
                  }}
                >
                  Plans couldn’t be loaded
                </Text>
                <Text
                  style={{
                    fontSize: 12.5,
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
                    gap: 8,
                    borderWidth: 1.5,
                    borderColor: colors.em,
                    borderRadius: 11,
                    paddingVertical: 11,
                    paddingHorizontal: 22,
                    minHeight: 44,
                    opacity: pw.retrying ? 0.6 : 1,
                  }}
                >
                  {pw.retrying && <ActivityIndicator size="small" color={colors.em} />}
                  <Text
                    style={{ fontSize: 13, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.em }}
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
                    label="DOSR Pro Annual"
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
                    label="DOSR Pro Monthly"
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

          {!!pw.error && (
            <Text
              style={{
                fontSize: 12.5,
                fontWeight: '600',
                fontFamily: fonts.semibold,
                color: '#ef4444',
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
            style={{ paddingVertical: 10, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text
              style={{ fontSize: 14, fontWeight: '700', fontFamily: fonts.bold, color: colors.mutedHi }}
            >
              {pw.restoring ? 'Restoring…' : 'Restore Purchases'}
            </Text>
          </Pressable>
        </ScrollView>
        )}

        {step === 2 && (
          <View style={{ paddingHorizontal: 22, paddingTop: 10, paddingBottom: 6, gap: 8 }}>
            {!!pw.trialDays && pw.priceReady && (
              <Animated.View
                entering={enter(200)}
                style={{
                  backgroundColor: colors.card,
                  ...CARD_DEPTH,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 14,
                  paddingHorizontal: 13,
                }}
              >
                <ReceiptRow label="Due today" value={zero} accent colors={colors} />
                <ReceiptRow label={`First charge · ${chargeDay}`} value={pw.selectedPriceStr ?? ''} colors={colors} />
                <ReceiptRow label="Reminder" value={notifOk === false ? 'Notifications are off' : remindDay} colors={colors} last />
              </Animated.View>
            )}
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
                  paddingVertical: 16,
                  minHeight: 52,
                  borderRadius: 13,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 9,
                }}
              >
                {(pw.busy || pw.showLoading) && <ActivityIndicator size="small" color={colors.muted} />}
                <Text
                  style={{
                    fontSize: 15,
                    fontWeight: '800',
                    fontFamily: fonts.extrabold,
                    letterSpacing: -0.2,
                    color: pw.purchaseDisabled ? colors.muted : '#04110b',
                    textAlign: 'center',
                  }}
                >
                  {pw.ctaLabel}
                </Text>
              </Bounce>
            )}
            <Text style={{ fontSize: 11, fontFamily: fonts.regular, color: colors.muted, textAlign: 'center', lineHeight: 15.5 }}>
              {pw.trialDays && pw.selectedPriceStr
                ? `You'll be charged ${pw.selectedPriceStr} on ${chargeDay} unless you cancel before. Cancel anytime in Settings. Auto-renews until canceled.`
                : 'Cancel anytime in Settings. Auto-renews until canceled.'}
            </Text>
          </View>
        )}

        {/* Legal — pinned below the scroll, on screen on every device (3.1.2) */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            paddingHorizontal: 22,
            paddingTop: 8,
            paddingBottom: 4,
            borderTopWidth: 1,
            borderTopColor: colors.border,
          }}
        >
          <Pressable onPress={() => openLegal(TERMS_URL)} hitSlop={10} style={{ paddingVertical: 6 }}>
            <Text
              style={{
                fontSize: 11.5,
                fontWeight: '700',
                fontFamily: fonts.bold,
                color: colors.em,
                textDecorationLine: 'underline',
              }}
            >
              Terms of Use
            </Text>
          </Pressable>
          <Text style={{ fontSize: 11.5, fontFamily: fonts.regular, color: colors.muted }}>·</Text>
          <Pressable onPress={() => openLegal(PRIVACY_URL)} hitSlop={10} style={{ paddingVertical: 6 }}>
            <Text
              style={{
                fontSize: 11.5,
                fontWeight: '700',
                fontFamily: fonts.bold,
                color: colors.em,
                textDecorationLine: 'underline',
              }}
            >
              Privacy Policy
            </Text>
          </Pressable>
        </View>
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

// One line of the receipt: label left, mono value right.
function ReceiptRow({ label, value, accent, last, colors }: { label: string; value: string; accent?: boolean; last?: boolean; colors: Colors }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        paddingTop: 9,
        paddingBottom: 8,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.sub,
      }}
    >
      <Text style={{ fontSize: 12.5, fontFamily: fonts.regular, color: colors.mutedHi }}>{label}</Text>
      <Text style={{ fontSize: 12.5, fontFamily: fonts.mono, fontWeight: '700', color: accent ? colors.em : colors.white }}>{value}</Text>
    </View>
  );
}

// A step's pinned button + the line under it.
function StepFoot({ label, note, onPress, colors }: { label: string; note: string; onPress: () => void; colors: Colors }) {
  return (
    <View style={{ paddingHorizontal: 22, paddingTop: 6, paddingBottom: 6, gap: 8 }}>
      <Bounce
        onPress={onPress}
        haptic={null}
        style={{ width: '100%', backgroundColor: colors.em, paddingVertical: 16, minHeight: 52, borderRadius: 13, alignItems: 'center', justifyContent: 'center' }}
      >
        <Text style={{ fontSize: 15, fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: -0.2, color: '#04110b' }}>{label}</Text>
      </Bounce>
      <Text style={{ fontSize: 11, fontFamily: fonts.regular, color: colors.muted, textAlign: 'center', lineHeight: 15.5 }}>{note}</Text>
    </View>
  );
}

const h1 = (colors: Colors): TextStyle => ({ fontSize: 27, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.white, letterSpacing: -0.7, marginTop: 10 });
const lead = (colors: Colors): TextStyle => ({ fontSize: 13.5, fontFamily: fonts.regular, color: colors.mutedHi, lineHeight: 20, marginTop: 6 });

// Step 1, safety: the fear of being charged, answered in the biggest type on
// the screen, then what the trial opens.
function TrialSafetyStep({ colors, accentKey, enter, kicker, days, zero, onNext }: StepKit & { days: number; zero: string; onNext: () => void }) {
  const cut = zero.lastIndexOf('.');
  const whole = cut > 0 ? zero.slice(0, cut) : zero;
  const cents = cut > 0 ? zero.slice(cut) : '';
  return (
    <>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 14, paddingBottom: 14, gap: 12 }} showsVerticalScrollIndicator={false}>
        <Animated.View entering={enter(0)}>
          <Dash text={`${days}-day free trial`} colors={colors} accent />
          <Text style={h1(colors)}>Try all of it, free.</Text>
          <Text style={lead(colors)}>{days === 7 ? 'Seven' : days} days of everything Pro opens. Keep it only if it earns its place.</Text>
        </Animated.View>
        <Animated.View
          entering={enter(120)}
          style={{ backgroundColor: colors.card, ...CARD_DEPTH, borderWidth: 1, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 13, paddingTop: 10 }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: colors.sub }}>
            <Dash text={`Today · ${todayLabel()}`} colors={colors} small />
            <View style={{ backgroundColor: colors.emDim, borderWidth: 1, borderColor: colors.emLine, borderRadius: 5, paddingVertical: 2, paddingHorizontal: 6 }}>
              <Text style={{ fontSize: 8.5, fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: 0.7, color: colors.em }}>TRIAL</Text>
            </View>
          </View>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              paddingTop: 10,
              paddingBottom: 10,
              borderBottomWidth: 1,
              borderBottomColor: colors.sub,
            }}
          >
            <Text style={{ fontFamily: fonts.mono, fontWeight: '800', fontSize: 46, letterSpacing: -2, color: colors.white, lineHeight: 50 }}>
              {whole}
              <Text style={{ fontSize: 22, letterSpacing: -1, color: colors.mutedHi }}>{cents}</Text>
            </Text>
            <View style={{ alignItems: 'flex-end', paddingBottom: 6 }}>
              <Text style={{ fontSize: 13, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.em, letterSpacing: 0.3 }}>NO PAYMENT</Text>
              <Text style={kicker}>DUE NOW</Text>
            </View>
          </View>
          <ReceiptRow label="Trial" value={`${days} days · all of Pro`} colors={colors} />
          <ReceiptRow label="Before it ends" value="We remind you" colors={colors} last />
        </Animated.View>
        <FeaturedPro colors={colors} accentKey={accentKey} enter={enter} kicker={kicker} />
      </ScrollView>
      <StepFoot label={`Try it free for ${days} days`} note="No payment due now. Cancel anytime." onPress={onNext} colors={colors} />
    </>
  );
}

// The three things Pro is really bought for, big, with the coach leading;
// everything else rides along as small chips (Fernando 11-05: highlight the
// features that matter, don't list six equal tiles).
const FEATURED: { tile: TileKey; title: string; line: string; value: string }[] = [
  { tile: 'coach', title: 'AI coach, all day', line: 'Ask about your stack, meals and training. Up to 100 messages a day.', value: '100 / DAY' },
  { tile: 'history', title: 'Every day of your history', line: 'Free keeps 30 days. Pro keeps all of it.', value: 'ALL OF IT' },
  { tile: 'labs', title: 'Bloodwork', line: 'Log your draws and scan lab sheets in seconds.', value: 'LOG + SCAN' },
];
const ALSO = ['AI meal plans', 'Unlimited stacks', '5 accent colors', 'CSV export'];

function FeaturedPro({ colors, accentKey, enter, kicker }: StepKit) {
  return (
    <View style={{ gap: 8 }}>
      <Animated.View entering={enter(240)}>
        <Dash text="What you get" colors={colors} accent />
      </Animated.View>
      {FEATURED.map((f, i) => {
        const lead = i === 0;
        return (
          <Animated.View
            key={f.tile}
            entering={enter(300 + i * 80)}
            style={{
              backgroundColor: lead ? colors.cardHi : colors.card,
              ...CARD_DEPTH,
              borderWidth: lead ? 1.5 : 1,
              borderColor: lead ? colors.emLine : colors.border,
              borderRadius: 14,
              padding: 11,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <View
              style={{
                width: 64,
                height: 46,
                borderRadius: 10,
                backgroundColor: colors.bg,
                borderWidth: 1,
                borderColor: colors.sub,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 6,
              }}
            >
              <TileArt tile={f.tile} colors={colors} accentKey={accentKey} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={{ fontSize: lead ? 15.5 : 14.5, fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: -0.3, color: colors.white }}>
                {f.title}
              </Text>
              <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.mutedHi, lineHeight: 16 }}>{f.line}</Text>
            </View>
            <Text style={[kicker, { fontSize: 8.5, color: colors.em, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.5 }]}>{f.value}</Text>
          </Animated.View>
        );
      })}
      <Animated.View entering={enter(560)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
        <Text style={[kicker, { alignSelf: 'center', marginRight: 2 }]}>ALSO</Text>
        {ALSO.map((a) => (
          <View key={a} style={{ borderWidth: 1, borderColor: colors.borderHi, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 10 }}>
            <Text style={{ fontSize: 11.5, fontFamily: fonts.semibold, fontWeight: '600', color: colors.text }}>{a}</Text>
          </View>
        ))}
      </Animated.View>
    </View>
  );
}

// Step 2's seven days as one strip: the days you use it, the reminder day, the
// charge day. Reads at a glance; the rail below it would just repeat it.
function TrialStrip({ colors, days, remindAt }: { colors: Colors; days: number; remindAt: number }) {
  const n = Math.min(days, 14);
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {Array.from({ length: n }, (_, i) => {
        const d = i + 1;
        const isRemind = d === remindAt;
        const isCharge = d === n;
        const used = d < remindAt;
        return (
          <View key={d} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
            <View
              style={{
                width: '100%',
                height: 30,
                borderRadius: 8,
                backgroundColor: isRemind ? colors.em : used ? colors.emDim : colors.bg,
                borderWidth: 1,
                borderColor: isRemind ? colors.em : used ? colors.emLine : isCharge ? colors.mutedHi : colors.borderHi,
                borderStyle: isCharge ? 'dashed' : 'solid',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {isRemind ? (
                <Icon name="bell" size={13} color="#04110b" strokeWidth={2.6} />
              ) : isCharge ? (
                <View style={{ width: 8, height: 8, borderWidth: 2, borderColor: colors.mutedHi, transform: [{ rotate: '45deg' }] }} />
              ) : d === 1 ? (
                <Icon name="check" size={13} color={colors.em} strokeWidth={2.8} />
              ) : null}
            </View>
            <Text style={{ fontSize: 9, fontFamily: fonts.mono, color: isRemind ? colors.em : colors.muted }}>{d}</Text>
          </View>
        );
      })}
    </View>
  );
}

// Step 2, the reminder: sells nothing. The hero is the notification itself,
// the one components/TrialReminder.tsx really sends.
function TrialReminderStep({ colors, enter, kicker, days, onNext }: StepKit & { days: number; onNext: () => void }) {
  const remindAt = Math.max(1, days - 2);
  const remindDay = plusDaysLabel(undefined, remindAt);
  const chargeDay = plusDaysLabel(undefined, days);
  const row = (icon: 'check' | 'bell' | 'lock', text: string, sub: string, accent?: boolean) => (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 9, borderTopWidth: 1, borderTopColor: colors.sub }}>
      <View
        style={{
          width: 28,
          height: 28,
          borderRadius: 14,
          backgroundColor: accent ? colors.emDim : colors.bg,
          borderWidth: 1,
          borderColor: accent ? colors.emLine : colors.borderHi,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name={icon} size={13} color={accent ? colors.em : colors.mutedHi} strokeWidth={2.4} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 14, fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: -0.2, color: colors.white }}>{text}</Text>
        <Text style={[kicker, { marginTop: 2 }]}>{sub}</Text>
      </View>
    </View>
  );
  return (
    <>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 14, paddingBottom: 14, gap: 14 }} showsVerticalScrollIndicator={false}>
        <Animated.View entering={enter(0)}>
          <Dash text="How your trial works" colors={colors} accent />
          <Text style={h1(colors)}>We&apos;ll remind you first.</Text>
          <Text style={lead(colors)}>No surprise charges. You&apos;ll hear from us two days before billing starts.</Text>
        </Animated.View>

        {/* The hero: the actual notification, big */}
        <Animated.View entering={enter(120)} style={{ gap: 8 }}>
          <Text style={[kicker, { color: colors.em }]}>DAY {remindAt} · {remindDay.toUpperCase()} · 9:00 AM</Text>
          <View
            style={{
              backgroundColor: colors.cardHi,
              ...CARD_DEPTH,
              borderWidth: 1.5,
              borderColor: colors.emLine,
              borderRadius: 20,
              padding: 14,
              flexDirection: 'row',
              gap: 12,
              alignItems: 'center',
            }}
          >
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: 11,
                backgroundColor: colors.bg,
                borderWidth: 1,
                borderColor: colors.borderHi,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="bell" size={19} color={colors.em} strokeWidth={2.4} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={{ fontSize: 14.5, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.white, letterSpacing: -0.2 }}>
                {TRIAL_REMINDER_TITLE}
              </Text>
              <Text style={{ fontSize: 12.5, fontFamily: fonts.regular, color: colors.text, lineHeight: 17 }}>{trialReminderBody(chargeDay)}</Text>
            </View>
          </View>
        </Animated.View>

        {/* The seven days at a glance */}
        <Animated.View
          entering={enter(240)}
          style={{ backgroundColor: colors.card, ...CARD_DEPTH, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 13, gap: 10 }}
        >
          <Dash text={`Your ${days} days`} colors={colors} small />
          <TrialStrip colors={colors} days={days} remindAt={remindAt} />
          <View>
            {row('check', 'Pro opens today', `TODAY · ${todayLabel().toUpperCase()}`, true)}
            {row('bell', 'We remind you', `DAY ${remindAt} · ${remindDay.toUpperCase()}`, true)}
            {row('lock', 'Billing starts', `DAY ${days} · ${chargeDay.toUpperCase()} · CANCEL BEFORE, PAY NOTHING`)}
          </View>
        </Animated.View>
      </ScrollView>
      <StepFoot label="Sounds good" note="One notification, two days before billing." onPress={onNext} colors={colors} />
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
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.borderHi }} />
          <Text style={[kicker, { fontSize: 9, color: colors.muted, fontFamily: fonts.regular }]}>FREE</Text>
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: colors.em,
              marginLeft: 6,
            }}
          />
          <Text style={[kicker, { fontSize: 9, color: colors.muted, fontFamily: fonts.regular }]}>PRO</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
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
              borderRadius: 12,
              paddingHorizontal: 10,
              paddingTop: 10,
              paddingBottom: 9,
              gap: 6,
            }}
          >
            <View style={{ height: 40, justifyContent: 'center' }}>
              <TileArt tile={key} colors={colors} accentKey={accentKey} />
            </View>
            <Text
              style={{
                fontSize: 11.5,
                fontWeight: '700',
                fontFamily: fonts.bold,
                letterSpacing: -0.1,
                color: colors.white,
                marginTop: 1,
              }}
            >
              {title}
            </Text>
            <View>
              <Text style={[kicker, { fontSize: 8.5, letterSpacing: 0.4, color: colors.muted, fontFamily: fonts.regular }]}>
                {free}
              </Text>
              <Text
                style={[
                  kicker,
                  { fontSize: 8.5, letterSpacing: 0.4, color: colors.em, fontWeight: '700', fontFamily: fonts.bold },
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
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 1 }}>
      <View style={{ width: 14, height: 2, borderRadius: 1, backgroundColor: colors.em }} />
      <Text
        numberOfLines={1}
        style={{
          fontSize: small ? 9.5 : 10.5,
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
      entering={reduced ? undefined : FadeInDown.delay(140 + index * 80).duration(300).easing(EASE_OUT)}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingTop: 9,
        paddingBottom: 8,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.sub,
      }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          style={{
            fontSize: 12.5,
            fontWeight: '700',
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
            marginTop: 7,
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
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
          <Text style={{ fontSize: 9, color: colors.muted, fontFamily: fonts.mono, fontWeight: '600' }}>
            {min}
          </Text>
          <Text style={{ fontSize: 9, color: colors.muted, fontFamily: fonts.mono, fontWeight: '600' }}>
            {max} {unit}
          </Text>
        </View>
      </View>
      <View style={{ alignItems: 'flex-end', flexShrink: 0, minWidth: 56 }}>
        <Text
          style={{ fontSize: 14, fontWeight: '800', color, fontFamily: fonts.mono, letterSpacing: -0.28 }}
        >
          {value}
        </Text>
        <Text
          style={{
            fontSize: 8,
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
      style={{ flexDirection: 'row', gap: 10, paddingTop: 5, paddingBottom: node === 'tick' ? 10 : 7 }}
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
              borderRadius: 9,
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
    case 'history':
      body = (
        <>
          {Array.from({ length: 40 }, (_, i) => (
            <Rect
              key={i}
              x={(i % 10) * 9.6}
              y={2 + Math.floor(i / 10) * 9.6}
              width={8}
              height={8}
              rx={2.2}
              fill={i < 30 ? free : pro}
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
          {Object.entries(ACCENTS).map(([k, a], i) => (
            <React.Fragment key={k}>
              <Circle cx={12 + i * 18} cy={22} r={7} fill={a.base} />
              {k === accentKey && (
                <Circle cx={12 + i * 18} cy={22} r={11} fill="none" stroke={a.base} strokeWidth={1.75} />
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
