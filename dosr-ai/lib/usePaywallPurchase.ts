// The purchase side of a paywall, lifted from components/Paywall.tsx so a
// second sheet (components/FirstDosePaywall.tsx) buys, restores and reports
// errors exactly the way the shipped one does. Paywall.tsx keeps its own
// inline copy of this logic on purpose: it is the Apple-reviewed screen and
// this refactor must not touch it.
//
// Three render states (Guideline 3.1.2): a plan is offerable only once it has
// a REAL localized price string, so `showLoading` / `showError` / `priceReady`
// gate everything that looks purchasable. The CTA label always carries the
// price, so an enabled buy button without a visible price is unreachable.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRevenueCat } from './RevenueCatContext';

export type Plan = 'annual' | 'monthly';

// Maps RevenueCat introPrice.periodUnit (DAY/WEEK/MONTH/YEAR) to a display word.
const UNIT_WORD: Record<string, string> = { DAY: 'day', WEEK: 'week', MONTH: 'month', YEAR: 'year' };

export function usePaywallPurchase({ visible, onClose }: { visible: boolean; onClose: () => void }) {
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

  const offering = offerings?.current ?? null;
  const annualPkg = offering?.annual ?? null;
  const monthlyPkg = offering?.monthly ?? null;
  const selectedPkg = plan === 'annual' ? annualPkg : monthlyPkg;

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

  // Free-trial length from the live intro offer; null when there is none.
  const intro = selectedPkg?.product.introPrice ?? null;
  const trialPhrase =
    intro && intro.price === 0 && intro.periodNumberOfUnits && UNIT_WORD[intro.periodUnit]
      ? `${intro.periodNumberOfUnits}-${UNIT_WORD[intro.periodUnit]} free trial`
      : null;

  // Success is the entitlement going active — close and let the app react.
  useEffect(() => {
    if (visible && isPaid) onClose();
  }, [visible, isPaid, onClose]);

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
    const res = await purchasePackage(selectedPkg);
    if (mountedRef.current) setBusy(false);
    if (res.ok) {
      onClose();
      return;
    }
    if (res.reason === 'cancelled') return;
    if (mountedRef.current) setError(res.message);
  }, [selectedPkg, purchasePackage, onClose]);

  const restore = useCallback(async () => {
    setError(null);
    setRestoring(true);
    const res = await restorePurchases();
    if (mountedRef.current) setRestoring(false);
    if (!res.ok) {
      if (res.reason !== 'cancelled' && mountedRef.current) setError(res.message);
      return;
    }
    setTimeout(() => {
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
      : trialPhrase
        ? `Start ${trialPhrase} — then ${selectedPriceStr}${plan === 'annual' ? '/year' : '/mo'}`
        : `Subscribe — ${selectedPriceStr}${plan === 'annual' ? '/year' : '/mo'}`;

  return {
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
