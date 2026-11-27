// Paywall — full-screen modal for DOSR Pro. Controlled by the parent via
// `visible` / `onClose`. Consumes useRevenueCat() only (NO direct
// react-native-purchases import) so it compiles + runs in Expo Go.
//
// Mounted once app-wide in app/_layout.tsx; any screen opens it by calling
// presentPaywall() from useRevenueCat().
//
// The hook's purchasePackage/restorePurchases return a PurchaseResult, so this
// surfaces real failure messages inline. User cancellation (reason 'cancelled')
// is a silent no-op. A successful purchase closes the modal; the parent reacts
// via the hook's isPaid.
import React, { useEffect, useRef, useState } from 'react';
import {
  Linking,
  Modal,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { ShutterLoader } from './ShutterLoader';
import { Pressable } from './Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { useTheme } from '../lib/ThemeContext';
import { CARD_DEPTH } from '../lib/depth';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../lib/theme';
import { Backdrop } from './Backdrop';
import { haptic } from '../lib/haptics';
import { Icon } from './Icon';
import { Bounce } from './Bounce';
import { useSelectPop } from './SelectPop';
import { useRevenueCat } from '../lib/RevenueCatContext';

type Plan = 'annual' | 'monthly';

// Keep this as concrete as the FEATURES list below — no "insights"/"smarter"
// claims that no shipped gate backs up.
const SUBHEADLINE =
  'Unlock the full toolkit — unlimited coaching, your complete history, and your data wherever you go.';

// Every bullet here must map to a gate that actually ships. Do not add a line
// for a feature that is unbuilt or ungated — see the Pro gate call sites:
//   AI Coach ....... app/more/assistant.tsx (FREE_DAILY_LIMIT)
//   Bloodwork ...... app/more/labs.tsx (FREE_DRAW_LIMIT)
//   Stacks ......... app/more/stacks.tsx (FREE_STACK_LIMIT)
//   Compounds ...... app/(tabs)/library.tsx (FREE_CUSTOM_COMPOUND_LIMIT)
//   History ........ app/more/history.tsx (FREE_HISTORY_DAYS)
//   Accent colors .. app/more/settings.tsx (accent picker)
//   Export ......... app/more/profile.tsx (CSV + JSON)
const FEATURES = [
  'Unlimited AI Coach',
  'Unlimited bloodwork records',
  'Unlimited stacks, compounds & history',
  'Custom accent colors',
  'Export your data (CSV & JSON)',
];

// Maps RevenueCat introPrice.periodUnit (DAY/WEEK/MONTH/YEAR) to a display word.
const UNIT_WORD: Record<string, string> = { DAY: 'day', WEEK: 'week', MONTH: 'month', YEAR: 'year' };

// App Store Review Guideline 3.1.2 requires an auto-renewable subscription
// screen to carry functional links to the Terms of Use (EULA) and the Privacy
// Policy, alongside the title, billing period, and price per period.
export const TERMS_URL = 'https://fernandobgobgomez4.github.io/Dosr-ai-legal/terms-of-service';
export const PRIVACY_URL = 'https://fernandobgobgomez4.github.io/Dosr-ai-legal/privacy-policy';

type PaywallProps = {
  visible: boolean;
  onClose: () => void;
};

export default function Paywall({ visible, onClose }: PaywallProps) {
  const { colors } = useTheme();
  const {
    offerings,
    loading,
    offeringsError,
    refreshOfferings,
    purchasePackage,
    restorePurchases,
    isPaid,
  } = useRevenueCat();

  const [plan, setPlan] = useState<Plan>('annual');
  const [busy, setBusy] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Packages come from the current offering (null in Expo Go / before load).
  const offering = offerings?.current ?? null;
  const annualPkg = offering?.annual ?? null;
  const monthlyPkg = offering?.monthly ?? null;
  const selectedPkg = plan === 'annual' ? annualPkg : monthlyPkg;

  // Live, store-localized, currency-correct price strings from RevenueCat.
  // Null while the offering is still loading (or in Expo Go) — guard on display.
  const annualPriceStr = annualPkg?.product.priceString ?? null;
  const monthlyPriceStr = monthlyPkg?.product.priceString ?? null;
  const selectedPriceStr = plan === 'annual' ? annualPriceStr : monthlyPriceStr;

  // ── Three render states (Guideline 3.1.2) ─────────────────────────────────
  // A plan is only offerable once it has a REAL localized price string; a
  // package with no price is treated as absent. `priceReady` therefore gates
  // everything that looks purchasable.
  const hasAnnual = !!annualPkg && !!annualPriceStr;
  const hasMonthly = !!monthlyPkg && !!monthlyPriceStr;
  const priceReady = hasAnnual || hasMonthly;
  //   LOADING — still fetching, nothing priced yet.
  const showLoading = !priceReady && (loading || retrying);
  //   ERROR   — fetch settled (or failed) and this storefront has no priced plan.
  const showError = !priceReady && !showLoading;
  //   LOADED  — priceReady === true; plans render with prices.

  // The selected plan must be one that actually has a price, or the CTA would
  // sit disabled forever when only one plan is configured for this storefront.
  useEffect(() => {
    if (plan === 'annual' && !hasAnnual && hasMonthly) setPlan('monthly');
    else if (plan === 'monthly' && !hasMonthly && hasAnnual) setPlan('annual');
  }, [plan, hasAnnual, hasMonthly]);

  // Free-trial length derived from the live intro offer. `price === 0` confirms a
  // FREE trial (a paid intro discount is not a trial). null when there's no free
  // intro — loading, no trial, or an Android trial surfaced via subscriptionOptions
  // rather than introPrice — in which case we omit the trial text rather than guess.
  const intro = selectedPkg?.product.introPrice ?? null;
  const trialPhrase =
    intro && intro.price === 0 && intro.periodNumberOfUnits && UNIT_WORD[intro.periodUnit]
      ? `${intro.periodNumberOfUnits}-${UNIT_WORD[intro.periodUnit]} free trial`
      : null;

  // Success is signalled by the entitlement going active — close and let the
  // parent react to isPaid. (Also no-ops the paywall for an already-Pro user.)
  useEffect(() => {
    if (visible && isPaid) onClose();
  }, [visible, isPaid, onClose]);

  // Reset transient UI each time the sheet opens.
  useEffect(() => {
    if (visible) {
      setError(null);
      setBusy(false);
      setRestoring(false);
    }
  }, [visible]);

  // Latest isPaid + a mounted flag for the post-restore "no purchase" check
  // (restore resolves before isPaid propagates, so we read it via a ref).
  const isPaidRef = useRef(isPaid);
  useEffect(() => {
    isPaidRef.current = isPaid;
  }, [isPaid]);
  const mountedRef = useRef(true);
  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    [],
  );

  const onSelect = (p: Plan) => {
    haptic('light');
    setError(null);
    setPlan(p);
  };

  const onPurchase = async () => {
    setError(null);
    if (!selectedPkg) {
      setError('Subscription options are still loading. Please try again in a moment.');
      return;
    }
    haptic('medium');
    setBusy(true);
    const res = await purchasePackage(selectedPkg);
    if (mountedRef.current) setBusy(false);
    if (res.ok) {
      onClose();
      return;
    }
    if (res.reason === 'cancelled') return; // user backed out — stay silent
    if (mountedRef.current) setError(res.message);
  };

  const onRestore = async () => {
    setError(null);
    haptic('light');
    setRestoring(true);
    const res = await restorePurchases();
    if (mountedRef.current) setRestoring(false);
    if (!res.ok) {
      if (res.reason !== 'cancelled' && mountedRef.current) setError(res.message);
      return;
    }
    // ok:true — if it restored an active sub, isPaid flips and the success
    // effect closes us. Otherwise, once state settles, report none was found.
    setTimeout(() => {
      if (!mountedRef.current || isPaidRef.current) return;
      setError('No previous purchase found.');
    }, 300);
  };

  const onRetryOfferings = async () => {
    haptic('light');
    setError(null);
    setRetrying(true);
    try {
      await refreshOfferings();
    } finally {
      if (mountedRef.current) setRetrying(false);
    }
  };

  // Restore stays available in every state — someone with an existing
  // subscription must be able to restore even when offerings won't load.
  const disabled = busy || restoring;
  // Purchase additionally requires a package with a real localized price, so
  // the Subscribe button can never be active without a price on screen.
  const canPurchase = !!selectedPkg && !!selectedPriceStr;
  const purchaseDisabled = disabled || !canPurchase;

  const openLegal = (url: string) => {
    haptic('light');
    Linking.openURL(url).catch(() => {});
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      {/* colors.bg paints Midnight / Light (Backdrop draws nothing there). On Dark Premium the
          paywall is one of the big moments, so it gets Iris, the full DOSR-AI mark as dark glass,
          centred high: there is no logo up top for it to clash with. Outside the ScrollView. */}
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop kind="iris" />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        {/* Header — close button */}
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'flex-end',
            paddingHorizontal: SPACE.lg,
            paddingTop: SPACE.sm,
          }}
        >
          <Pressable
            onPress={onClose}
            hitSlop={10}
            style={{
              width: 36,
              height: 36,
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

        <ScrollView
          contentContainerStyle={{ paddingHorizontal: SPACE.xl, paddingTop: SPACE.sm, paddingBottom: 28 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Headline */}
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
            style={{
              fontSize: SIZE.xxl,
              fontFamily: fonts.extrabold,
              color: colors.white,
              letterSpacing: -0.7,
            }}
          >
            Track smarter with Pro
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
            {SUBHEADLINE}
          </Text>

          {/* Feature list */}
          <View style={{ marginTop: SPACE.xl, gap: SPACE.md }}>
            {FEATURES.map((f) => (
              <View key={f} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: RADIUS.pill,
                    backgroundColor: colors.emDim,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="check" size={13} color={colors.em} strokeWidth={2.6} />
                </View>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  style={{
                    flex: 1,
                    fontSize: SIZE.md,
                    fontFamily: fonts.medium,
                    color: colors.text,
                    letterSpacing: -0.15,
                  }}
                >
                  {f}
                </Text>
              </View>
            ))}
          </View>

          {/* Plan toggle — one of three states. A price is NEVER rendered as a
              placeholder next to a live Subscribe button (Guideline 3.1.2). */}
          <View style={{ marginTop: SPACE.xl, gap: SPACE.sm }}>
            {showLoading && (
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

            {showError && (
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
                  {offeringsError
                    ? 'We couldn’t reach the App Store to get current pricing. Check your connection and try again.'
                    : 'No subscription is available for your store region right now. Please try again later.'}
                </Text>
                <Pressable
                  onPress={onRetryOfferings}
                  disabled={retrying}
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
                    opacity: retrying ? 0.6 : 1,
                  }}
                >
                  {retrying && <ShutterLoader size={16} />}
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.sm,
                      fontFamily: fonts.extrabold,
                      color: colors.em,
                    }}
                  >
                    {retrying ? 'Retrying…' : 'Retry'}
                  </Text>
                </Pressable>
              </View>
            )}

            {priceReady && (
              <>
                {hasAnnual && (
                  <PlanOption
                    // Must match the App Store Connect subscription display name
                    // exactly — Guideline 3.1.2 requires the subscription's real
                    // title on the purchase screen, not just marketing copy.
                    label="DOSR-AI Pro Annual"
                    price={`${annualPriceStr} / year`}
                    selected={plan === 'annual'}
                    onPress={() => onSelect('annual')}
                    colors={colors}
                  />
                )}
                {hasMonthly && (
                  <PlanOption
                    // Matches the App Store Connect display name (see above).
                    label="DOSR-AI Pro Monthly"
                    price={`${monthlyPriceStr} / month`}
                    selected={plan === 'monthly'}
                    onPress={() => onSelect('monthly')}
                    colors={colors}
                  />
                )}
              </>
            )}
          </View>

          {/* Inline error */}
          {!!error && (
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{
                marginTop: SPACE.lg,
                fontSize: SIZE.sm,
                fontFamily: fonts.semibold,
                color: colors.red,
                textAlign: 'center',
                lineHeight: 17,
              }}
            >
              {error}
            </Text>
          )}

          {/* Primary CTA — Bounce press feedback like every other primary
              action (onPurchase fires its own medium haptic).
              Rendered ONLY when there is a price to show next to it: omitted
              entirely in the error state (the Retry above is the only action),
              and disabled + labelled "Loading plans…" while fetching. Its label
              always carries the price, so an enabled Subscribe button without a
              visible price is unreachable. */}
          {!showError && (
            <Bounce
              onPress={onPurchase}
              disabled={purchaseDisabled}
              haptic={null}
              style={{
                marginTop: error ? SPACE.md : SPACE.xl,
                width: '100%',
                backgroundColor: purchaseDisabled ? colors.sub : colors.em,
                paddingVertical: SPACE.lg,
                minHeight: 52,
                borderRadius: RADIUS.md,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: SPACE.sm,
              }}
            >
              {(busy || showLoading) && <ShutterLoader size={16} />}
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: SIZE.md,
                  fontFamily: fonts.extrabold,
                  letterSpacing: -0.2,
                  color: purchaseDisabled ? colors.muted : '#04110b',
                }}
              >
                {busy
                  ? 'Processing…'
                  : !canPurchase
                    ? 'Loading plans…'
                    : trialPhrase
                      ? `Start ${trialPhrase} — then ${selectedPriceStr}${plan === 'annual' ? '/year' : '/mo'}`
                      : `Subscribe — ${selectedPriceStr}${plan === 'annual' ? '/year' : '/mo'}`}
              </Text>
            </Bounce>
          )}

          {/* Small print */}
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
            style={{
              marginTop: SPACE.md,
              fontSize: SIZE.xs,
              fontFamily: fonts.regular,
              color: colors.muted,
              textAlign: 'center',
              lineHeight: 15.5,
            }}
          >
            Cancel anytime in Settings. Auto-renews until canceled.
          </Text>

          {/* Restore */}
          <Pressable
            onPress={onRestore}
            disabled={disabled}
            hitSlop={6}
            style={{
              marginTop: SPACE.lg,
              paddingVertical: SPACE.md,
              minHeight: 44,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{
                fontSize: SIZE.md,
                fontFamily: fonts.bold,
                color: colors.mutedHi,
              }}
            >
              {restoring ? 'Restoring…' : 'Restore Purchases'}
            </Text>
          </Pressable>
        </ScrollView>

        {/* Legal — pinned BELOW the ScrollView, not inside it, so Terms of Use
            and Privacy Policy are on screen without scrolling on every device
            size (Guideline 3.1.2). */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: SPACE.sm,
            paddingHorizontal: SPACE.xl,
            paddingTop: SPACE.sm,
            paddingBottom: SPACE.xs,
          }}
        >
          <Pressable onPress={() => openLegal(TERMS_URL)} hitSlop={10} style={{ paddingVertical: 6 }}>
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
          <Pressable onPress={() => openLegal(PRIVACY_URL)} hitSlop={10} style={{ paddingVertical: 6 }}>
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
      </SafeAreaView>
      </View>
    </Modal>
  );
}

// ── Plan skeleton ────────────────────────────────────────────────────────────
// Placeholder row shown while offerings load. Deliberately carries NO price
// text — an em-dash next to a live buy button is the 3.1.2 failure we're
// avoiding — just the neutral shape of a plan card.
export function PlanSkeleton({ colors }: { colors: ReturnType<typeof useTheme>['colors'] }) {
  return (
    <View
      style={{
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1.5,
        borderColor: colors.border,
        borderRadius: RADIUS.lg,
        paddingVertical: SPACE.lg,
        paddingHorizontal: SPACE.lg,
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.md,
        opacity: 0.55,
      }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: RADIUS.pill,
          borderWidth: 2,
          borderColor: colors.muted,
        }}
      />
      <View style={{ flex: 1, gap: SPACE.sm }}>
        <View style={{ height: 12, width: '38%', borderRadius: RADIUS.sm, backgroundColor: colors.sub }} />
        <View style={{ height: 10, width: '58%', borderRadius: 5, backgroundColor: colors.sub }} />
      </View>
    </View>
  );
}

// ── Plan option card ─────────────────────────────────────────────────────────
// Bounce press dip on the card + a scale-pop on the radio when it becomes the
// selected plan — same micro-interaction language as chips everywhere else.
export function PlanOption({
  label,
  price,
  badge,
  selected,
  onPress,
  colors,
}: {
  label: string;
  price: string;
  badge?: string;
  selected: boolean;
  onPress: () => void;
  colors: ReturnType<typeof useTheme>['colors'];
}) {
  const pop = useSelectPop(selected);
  return (
    <Bounce
      onPress={onPress}
      haptic={null}
      scaleTo={0.97}
      style={{
        backgroundColor: selected ? colors.cardHi : colors.card,
        borderWidth: 1.5,
        borderColor: selected ? colors.em : colors.border,
        borderRadius: RADIUS.lg,
        paddingVertical: SPACE.lg,
        paddingHorizontal: SPACE.lg,
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.md,
      }}
    >
      {/* Radio */}
      <Animated.View
        style={[
          {
            width: 22,
            height: 22,
            borderRadius: RADIUS.pill,
            borderWidth: 2,
            borderColor: selected ? colors.em : colors.muted,
            backgroundColor: selected ? colors.em : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          },
          pop,
        ]}
      >
        {selected && <Icon name="check" size={12} color="#04110b" strokeWidth={3} />}
      </Animated.View>

      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
            style={{
              fontSize: SIZE.md,
              fontFamily: fonts.extrabold,
              color: colors.white,
              letterSpacing: -0.2,
            }}
          >
            {label}
          </Text>
          {!!badge && (
            <View
              style={{
                backgroundColor: colors.emDim,
                borderWidth: 1,
                borderColor: colors.emLine,
                borderRadius: RADIUS.sm,
                // own geometry: the BEST VALUE / SAVE x% pill keeps its size
                paddingVertical: 2,
                paddingHorizontal: 7,
              }}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: 9.5, // own geometry: pill label
                  fontFamily: fonts.extrabold,
                  color: colors.em,
                  letterSpacing: 0.1,
                }}
              >
                {badge}
              </Text>
            </View>
          )}
        </View>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
          style={{
            // The price line: up the ladder (12 to 13), never down.
            fontSize: SIZE.sm,
            fontFamily: fonts.mono,
            color: colors.mutedHi,
            marginTop: SPACE.xs,
          }}
        >
          {price}
        </Text>
      </View>
    </Bounce>
  );
}
