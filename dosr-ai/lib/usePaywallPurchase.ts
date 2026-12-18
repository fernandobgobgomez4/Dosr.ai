// The purchase side of a paywall, lifted from the old components/Paywall.tsx sheet (deleted
// 11-26, C4 #34: never rendered since 10-28) so components/FirstDosePaywall.tsx buys, restores
// and reports errors exactly the way the Apple-reviewed sheet did.
//
// Three render states (Guideline 3.1.2): a plan is offerable only once it has
// a REAL localized price string, so `showLoading` / `showError` / `priceReady`
// gate everything that looks purchasable. The CTA label always carries the
// price, so an enabled buy button without a visible price is unreachable.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import Purchases from 'react-native-purchases';
import { useRevenueCat } from './RevenueCatContext';
import { track } from './analytics';

export type Plan = 'annual' | 'monthly';

// Maps RevenueCat introPrice.periodUnit (DAY/WEEK/MONTH/YEAR) to a display word.
const UNIT_WORD: Record<string, string> = { DAY: 'day', WEEK: 'week', MONTH: 'month', YEAR: 'year' };
const UNIT_DAYS: Record<string, number> = { DAY: 1, WEEK: 7, MONTH: 30, YEAR: 365 };
type Intro = { price: number; periodUnit: string; periodNumberOfUnits: number } | null | undefined;
/** A package's free intro offer in days; 0 = none (a paid intro is not a free trial). */
const freeIntroDays = (i: Intro) => (i && i.price === 0 && i.periodNumberOfUnits && UNIT_DAYS[i.periodUnit] ? i.periodNumberOfUnits * UNIT_DAYS[i.periodUnit] : 0);

/**
 * Which plans the store gives a free trial (D7, C117: 7 days on the yearly plan only). The trial copy
 * names only those plans, so "both start free" never shows when only one does. Read from the store's
 * products, so a trial added to or taken off a plan in App Store Connect / Play flows through.
 */
export function trialPlansLine(on: { annual: boolean; monthly: boolean }, days: number, chargeDay: string): { eyebrow: string; lead: string } | null {
  const end = `Cancel before ${chargeDay} and you pay nothing.`;
  if (on.annual && on.monthly) return { eyebrow: `${days} days free on either plan`, lead: `Both start with ${days} days free. ${end}` };
  if (on.annual) return { eyebrow: `${days} days free with Annual`, lead: `Annual starts with ${days} days free. ${end}` };
  if (on.monthly) return { eyebrow: `${days} days free with Monthly`, lead: `Monthly starts with ${days} days free. ${end}` };
  return null;
}

export function usePaywallPurchase({ visible, onClose, creatorCode }: { visible: boolean; onClose: () => void; creatorCode?: string | null }) {
  const {
    offerings,
    loading,
    offeringsError,
    refreshOfferings,
    purchasePackage,
    restorePurchases,
    isPaid,
    armWelcome,
  } = useRevenueCat();

  const [plan, setPlan] = useState<Plan>('annual');
  const [busy, setBusy] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const offering = offerings?.current ?? null;
  const annualPkg = offering?.annual ?? null;
  const monthlyPkg = offering?.monthly ?? null;
  const selectedPkg = plan === 'annual' ? annualPkg : monthlyPkg;

  // A creator code on Android (E6, C96): the creator's own Play offer, when the plan's base plan has one
  // tagged with the code (his Play Console step). Bought in place of the base plan; Play shows its terms.
  // None found = the code is only recorded, the price is the usual one. iOS uses Apple's code sheet instead.
  const creatorOption =
    Platform.OS === 'android' && creatorCode
      ? selectedPkg?.product.subscriptionOptions?.find((o) => !o.isBasePlan && o.tags.some((g) => g.toLowerCase() === creatorCode.toLowerCase())) ?? null
      : null;
  // Its paid intro price (a free phase is the trial, said as one), with how long it lasts.
  // By position and value, never identity (the bridge hands back copies): the last phase is the full price,
  // and an intro phase has a fixed number of cycles. None = free-trial-only or plain: the usual label.
  const creatorPhase =
    creatorOption?.pricingPhases.slice(0, -1).find((ph) => ph.price.amountMicros > 0 && ph.billingCycleCount != null) ?? null;
  const creatorSpan = creatorPhase
    ? (() => {
        const n = creatorPhase.billingPeriod.value * (creatorPhase.billingCycleCount ?? 1);
        const u = ({ DAY: 'day', WEEK: 'week', MONTH: 'month', YEAR: 'year' } as Record<string, string>)[creatorPhase.billingPeriod.unit] ?? 'period';
        return `${n} ${u}${n === 1 ? '' : 's'}`;
      })()
    : '';

  const annualPriceStr = annualPkg?.product.priceString ?? null;
  const monthlyPriceStr = monthlyPkg?.product.priceString ?? null;
  const selectedPriceStr = plan === 'annual' ? annualPriceStr : monthlyPriceStr;

  const hasAnnual = !!annualPkg && !!annualPriceStr;
  const hasMonthly = !!monthlyPkg && !!monthlyPriceStr;
  const priceReady = hasAnnual || hasMonthly;
  const showLoading = !priceReady && (loading || retrying);
  const showError = !priceReady && !showLoading;

  // The selected plan must be one that actually has a price.
  useEffect(() => {
    if (plan === 'annual' && !hasAnnual && hasMonthly) setPlan('monthly');
    else if (plan === 'monthly' && !hasMonthly && hasAnnual) setPlan('annual');
  }, [plan, hasAnnual, hasMonthly]);

  // Can this account still get the free trial? On iOS the intro offer is listed
  // whether or not they already used it, so ask the store; on Android the
  // default offer already accounts for it (the SDK returns UNKNOWN there).
  // Unknown on iOS = no trial wording: never promise a trial they won't get.
  const [iosEligible, setIosEligible] = useState<Record<string, boolean>>({});
  const annualId = annualPkg?.product.identifier;
  const monthlyId = monthlyPkg?.product.identifier;
  useEffect(() => {
    if (Platform.OS !== 'ios' || !visible) return;
    const ids = [annualId, monthlyId].filter(Boolean) as string[];
    if (!ids.length) return;
    let live = true;
    Purchases.checkTrialOrIntroductoryPriceEligibility(ids)
      .then((r) => {
        if (!live) return;
        const out: Record<string, boolean> = {};
        ids.forEach((id) => (out[id] = r[id]?.status === Purchases.INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_ELIGIBLE));
        setIosEligible(out);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [visible, annualId, monthlyId]);
  const eligible = (id?: string) => !!id && (Platform.OS !== 'ios' || !!iosEligible[id]);

  // Free-trial length from the live intro offer; null when there is none (or they've used it).
  const intro = selectedPkg?.product.introPrice ?? null;
  const freeIntro = !!intro && intro.price === 0 && !!intro.periodNumberOfUnits && !!UNIT_WORD[intro.periodUnit];
  const trialPhrase =
    freeIntro && eligible(selectedPkg?.product.identifier)
      ? `${intro!.periodNumberOfUnits}-${UNIT_WORD[intro!.periodUnit]} free trial`
      : null;
  // Trial length in days (charge date, receipt); null unless they're confirmed eligible.
  const introDays = freeIntro
    ? intro!.periodNumberOfUnits * ({ DAY: 1, WEEK: 7, MONTH: 30, YEAR: 365 } as Record<string, number>)[intro!.periodUnit]
    : null;
  const trialDays = trialPhrase ? introDays : null;
  // Per plan (D7): which plans carry a free trial, and its length (the annual one first).
  const trialOn = { annual: hasAnnual && freeIntroDays(annualPkg?.product.introPrice) > 0, monthly: hasMonthly && freeIntroDays(monthlyPkg?.product.introPrice) > 0 };
  const offerDays = freeIntroDays(annualPkg?.product.introPrice) || freeIntroDays(monthlyPkg?.product.introPrice) || null;
  // For opening on the trial steps without a flash: a free intro exists and the
  // store hasn't said no (yet). Anything that charges or promises uses trialDays.
  const sid = selectedPkg?.product.identifier;
  const trialLikely = !!introDays && (Platform.OS !== 'ios' || !sid || iosEligible[sid] !== false);

  // Success is the entitlement going active — close and let the app react. Going active while
  // the sheet is up (a restore, or the store's listener beating purchase()) arms the Pro
  // welcome; already Pro when it opened (a Settings preview) just closes (C4 #22).
  const paidBefore = useRef(isPaid);
  // Set when this sheet has already armed the welcome for the purchase in flight (the store's
  // listener landed first), so purchase()'s own res.ok doesn't arm a second one.
  const welcomedRef = useRef(false);
  useEffect(() => {
    const became = isPaid && !paidBefore.current;
    paidBefore.current = isPaid;
    if (!visible || !isPaid) return;
    if (became) {
      welcomedRef.current = true;
      armWelcome();
    }
    onClose();
  }, [visible, isPaid, onClose, armWelcome]);

  useEffect(() => {
    if (visible) {
      setError(null);
      setBusy(false);
      setRestoring(false);
    }
  }, [visible]);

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

  const selectPlan = useCallback((p: Plan) => {
    setError(null);
    setPlan(p);
  }, []);

  const purchase = useCallback(async () => {
    setError(null);
    if (!selectedPkg) {
      setError('Subscription options are still loading. Please try again in a moment.');
      return;
    }
    setBusy(true);
    welcomedRef.current = false;
    const wasPaid = isPaidRef.current;
    const res = await purchasePackage(selectedPkg, creatorOption);
    if (mountedRef.current) setBusy(false);
    if (res.ok) {
      // The welcome opens once the entitlement is active, in whatever order that lands (C4 #22):
      // once per purchase, and never for an account that was already Pro.
      // Already welcomed = the listener's path also closed the sheet; a second close would log
      // a stray paywall_closed.
      if (welcomedRef.current) return;
      welcomedRef.current = true;
      if (!wasPaid) armWelcome();
      onClose();
      return;
    }
    if (res.reason === 'cancelled') return;
    if (mountedRef.current) setError(res.message);
  }, [selectedPkg, creatorOption, purchasePackage, onClose, armWelcome]);

  const restore = useCallback(async () => {
    setError(null);
    setRestoring(true);
    const res = await restorePurchases();
    if (mountedRef.current) setRestoring(false);
    if (!res.ok) {
      track('restore', { result: res.reason === 'cancelled' ? 'cancelled' : 'failed' });
      if (res.reason !== 'cancelled' && mountedRef.current) setError(res.message);
      return;
    }
    setTimeout(() => {
      track('restore', { result: isPaidRef.current ? 'ok' : 'none' });
      if (!mountedRef.current || isPaidRef.current) return;
      setError('No previous purchase found.');
    }, 300);
  }, [restorePurchases]);

  const retryOfferings = useCallback(async () => {
    setError(null);
    setRetrying(true);
    try {
      await refreshOfferings();
    } finally {
      if (mountedRef.current) setRetrying(false);
    }
  }, [refreshOfferings]);

  const disabled = busy || restoring;
  const canPurchase = !!selectedPkg && !!selectedPriceStr;
  const purchaseDisabled = disabled || !canPurchase;

  const ctaLabel = busy
    ? 'Processing…'
    : !canPurchase
      ? 'Loading plans…'
      : creatorPhase
        ? `Subscribe — ${creatorPhase.price.formatted} for the first ${creatorSpan}, then ${selectedPriceStr}${plan === 'annual' ? '/year' : '/mo'}`
      : trialPhrase
        ? `Start ${trialPhrase} — then ${selectedPriceStr}${plan === 'annual' ? '/year' : '/mo'}`
        : `Subscribe — ${selectedPriceStr}${plan === 'annual' ? '/year' : '/mo'}`;

  // Annual vs twelve months of monthly, for the plan card ("SAVE 33%", "$6.66/mo").
  const annualNum = annualPkg?.product.price ?? 0;
  const monthlyNum = monthlyPkg?.product.price ?? 0;
  const savePct = annualNum > 0 && monthlyNum > 0 ? Math.round((1 - annualNum / (monthlyNum * 12)) * 100) : 0;
  let annualPerMonth: string | null = null;
  try {
    if (annualNum > 0 && annualPkg?.product.currencyCode)
      annualPerMonth = new Intl.NumberFormat(undefined, { style: 'currency', currency: annualPkg.product.currencyCode }).format(Math.floor((annualNum / 12) * 100) / 100);
  } catch {
    annualPerMonth = null;
  }

  return {
    creatorOffer: !!creatorOption,
    trialDays,
    introDays,
    trialOn,
    offerDays,
    trialLikely,
    savePct,
    annualPerMonth,
    currencyCode: selectedPkg?.product.currencyCode ?? null,
    selectedPriceStr,
    plan,
    selectPlan,
    hasAnnual,
    hasMonthly,
    annualPriceStr,
    monthlyPriceStr,
    priceReady,
    showLoading,
    showError,
    offeringsError,
    error,
    busy,
    restoring,
    retrying,
    disabled,
    purchaseDisabled,
    ctaLabel,
    purchase,
    restore,
    retryOfferings,
  };
}

/**
 * The free trial the sheet would open on, for a line outside the sheet (Your plan's "Pro adds to
 * this plan", 12-06): the annual plan's live intro offer from RevenueCat. Null unless it is free
 * AND (on iOS) the store confirms they can still get it: the line is a promise, so unknown = no line.
 */
export function useFreeTrial(): { days: number; zero: string } | null {
  const { offerings } = useRevenueCat();
  const pkg = offerings?.current?.annual ?? offerings?.current?.monthly ?? null;
  const id = pkg?.product.identifier;
  const intro = pkg?.product.introPrice ?? null;
  const unitDays = intro ? ({ DAY: 1, WEEK: 7, MONTH: 30, YEAR: 365 } as Record<string, number>)[intro.periodUnit] : undefined;
  const days = intro && intro.price === 0 && intro.periodNumberOfUnits && unitDays ? intro.periodNumberOfUnits * unitDays : 0;
  const currency = pkg?.product.currencyCode || 'USD';
  const [eligible, setEligible] = useState<boolean>(Platform.OS !== 'ios');
  useEffect(() => {
    if (Platform.OS !== 'ios' || !id || !days) return;
    let live = true;
    Purchases.checkTrialOrIntroductoryPriceEligibility([id])
      .then((r) => {
        if (live) setEligible(r[id]?.status === Purchases.INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_ELIGIBLE);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [id, days]);
  const zero = useMemo(() => {
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(0);
    } catch {
      return '$0.00';
    }
  }, [currency]);
  return days > 0 && eligible ? { days, zero } : null;
}
