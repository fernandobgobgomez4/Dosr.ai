// RevenueCat provider — initializes the Purchases SDK, identifies the signed-in
// Supabase user, and exposes subscription state to the app.
//
// Scope (this pass): install + initialize + expose context only. NO gating
// logic and NO paywall UI yet — those are separate, later tasks.
//
// react-native-purchases is a NATIVE module: it isn't present in Expo Go or on
// web, so every SDK call is guarded — the provider degrades to a "not paid"
// no-op there and the app keeps running. RevenueCat only truly activates in a
// dev/production build.
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import Purchases, {
  PURCHASES_ERROR_CODE,
  type CustomerInfo,
  type PurchasesOfferings,
  type PurchasesPackage,
} from 'react-native-purchases';
import { useSession } from './SessionContext';

// Entitlement identifier configured in the RevenueCat dashboard. Exact spelling
// matters (note the period + capitalization).
const ENTITLEMENT_ID = 'Dosr.ai Pro';

// Real RevenueCat keys are platform-specific (appl_ for iOS, goog_ for Android),
// so resolve the key by platform; fall back to the original single field if a
// platform-specific one isn't set (keeps the current test-key setup working).
const apiKey = ((Platform.OS === 'ios'
  ? Constants.expoConfig?.extra?.revenueCatApiKeyIos
  : Constants.expoConfig?.extra?.revenueCatApiKeyAndroid) ??
  Constants.expoConfig?.extra?.revenueCatApiKey) as string | undefined;

// Native module absent in Expo Go / web → skip all SDK calls there.
// Skip RC init for a TEST key in a release/distribution build — RevenueCat hard-crashes that combo. Gates fall back to free tier. Real goog_/appl_ keys init normally; test key in dev (__DEV__) is fine.
const isTestKeyInRelease = !!apiKey && apiKey.startsWith('test_') && !__DEV__;
const purchasesAvailable = Platform.OS !== 'web' && !!apiKey && !isTestKeyInRelease;

// Result of a purchase/restore so the UI can show real failure messages.
// `cancelled` carries an empty message — the UI stays silent (user backed out).
export type PurchaseResult =
  | { ok: true }
  | {
      ok: false;
      reason: 'cancelled' | 'declined' | 'network' | 'not_loaded' | 'unknown';
      message: string;
    };

const NOT_LOADED_MSG = 'Subscription options are still loading. Please try again in a moment.';

// Map a react-native-purchases error to a UI-friendly reason + message. User
// cancellation is detected via `userCancelled` (most reliable) or its error
// code, and is NOT surfaced as an error.
function mapPurchaseError(e: unknown): {
  reason: 'cancelled' | 'declined' | 'network' | 'unknown';
  message: string;
} {
  const err = (e ?? {}) as { code?: unknown; message?: string; userCancelled?: boolean };
  const code = String(err.code ?? '');
  const msg = typeof err.message === 'string' ? err.message : '';
  if (err.userCancelled === true || code === String(PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR)) {
    return { reason: 'cancelled', message: '' };
  }
  if (code === String(PURCHASES_ERROR_CODE.NETWORK_ERROR)) {
    return { reason: 'network', message: 'Network error — check your connection and try again.' };
  }
  if (
    code === String(PURCHASES_ERROR_CODE.PURCHASE_NOT_ALLOWED_ERROR) ||
    code === String(PURCHASES_ERROR_CODE.PURCHASE_INVALID_ERROR) ||
    code === String(PURCHASES_ERROR_CODE.STORE_PROBLEM_ERROR)
  ) {
    return {
      reason: 'declined',
      message: msg || 'The purchase couldn’t be completed. Please try again.',
    };
  }
  return { reason: 'unknown', message: msg || 'Something went wrong. Please try again.' };
}

type RevenueCatValue = {
  isPaid: boolean;
  offerings: PurchasesOfferings | null;
  customerInfo: CustomerInfo | null;
  loading: boolean;
  // True when the offerings fetch failed, or succeeded with no current offering
  // for this storefront. The paywall uses it to show an explicit error + Retry
  // instead of a purchasable-looking screen with no prices (Guideline 3.1.2).
  offeringsError: boolean;
  // Re-fetch the offerings (Retry on the paywall's error state).
  refreshOfferings: () => Promise<void>;
  purchasePackage: (pkg: PurchasesPackage) => Promise<PurchaseResult>;
  restorePurchases: () => Promise<PurchaseResult>;
  // App-wide paywall visibility. A single <Paywall> is rendered at the root and
  // reads `paywallVisible`; any screen opens it via presentPaywall(). Kept here
  // (not as an imported component) so this file stays component-free — Paywall
  // itself calls useRevenueCat(), so importing it would be a circular import.
  paywallVisible: boolean;
  presentPaywall: () => void;
  dismissPaywall: () => void;
};

const RevenueCatContext = createContext<RevenueCatValue | null>(null);

function computeIsPaid(info: CustomerInfo | null): boolean {
  return !!info?.entitlements.active[ENTITLEMENT_ID];
}

export function RevenueCatProvider({ children }: { children: React.ReactNode }) {
  const { session } = useSession();
  const userId = session?.user?.id ?? null;

  const [offerings, setOfferings] = useState<PurchasesOfferings | null>(null);
  const [customerInfo, setCustomerInfo] = useState<CustomerInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [offeringsError, setOfferingsError] = useState(false);
  const [paywallVisible, setPaywallVisible] = useState(false);
  const configuredRef = useRef(false);

  // Global paywall controls — the single root <Paywall> instance reacts to these.
  const presentPaywall = useCallback(() => setPaywallVisible(true), []);
  const dismissPaywall = useCallback(() => setPaywallVisible(false), []);

  // ── Configure the SDK once, then fetch initial state + subscribe to updates.
  useEffect(() => {
    if (!purchasesAvailable) {
      // No store connection here (Expo Go / web / test key in release). Treat it
      // as an offerings error so the paywall never shows a priceless buy button.
      setOfferingsError(true);
      setLoading(false);
      return;
    }
    let active = true;
    try {
      Purchases.configure({ apiKey: apiKey as string });
      configuredRef.current = true;
    } catch (e) {
      // Native module unavailable (Expo Go / web) — degrade gracefully.
      console.warn('[RevenueCat] configure failed; SDK unavailable here:', e);
      setOfferingsError(true);
      setLoading(false);
      return;
    }

    const onUpdate = (info: CustomerInfo) => {
      if (active) setCustomerInfo(info);
    };
    Purchases.addCustomerInfoUpdateListener(onUpdate);

    (async () => {
      try {
        const info = await Purchases.getCustomerInfo();
        if (active) setCustomerInfo(info);
      } catch (e) {
        console.warn('[RevenueCat] getCustomerInfo failed:', e);
      }
      try {
        const offs = await Purchases.getOfferings();
        // A fetch that succeeds but carries no current offering (offering not
        // configured, or not available in this storefront) is just as unusable
        // as a failure — flag both.
        if (active) {
          setOfferings(offs);
          setOfferingsError(!offs?.current);
        }
      } catch (e) {
        console.warn('[RevenueCat] getOfferings failed:', e);
        if (active) setOfferingsError(true);
      }
      if (active) setLoading(false);
    })();

    return () => {
      active = false;
      try {
        Purchases.removeCustomerInfoUpdateListener(onUpdate);
      } catch {
        /* no-op */
      }
    };
  }, []);

  // ── Identify / de-identify the user with RevenueCat as the session changes.
  // Serialized through a promise chain: two rapid session emissions can both
  // pass the isAnonymous() check and double-fire logOut — the second one makes
  // the SDK console.error internally (red box in dev) before our catch ever
  // sees it. One auth call in flight at a time makes that impossible.
  const rcAuthChainRef = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    if (!purchasesAvailable || !configuredRef.current) return;
    let active = true;
    rcAuthChainRef.current = rcAuthChainRef.current.then(async () => {
      try {
        if (userId) {
          const { customerInfo: info } = await Purchases.logIn(userId);
          if (active) setCustomerInfo(info);
        } else if (!(await Purchases.isAnonymous())) {
          // Signed out → drop to the anonymous RC user. logOut() THROWS if
          // the current user is already anonymous (fresh install, repeated
          // session-null emission), so it is guarded, never assumed.
          const info = await Purchases.logOut();
          if (active) setCustomerInfo(info);
        }
      } catch (e) {
        console.warn('[RevenueCat] logIn/logOut failed:', e);
      }
    });
    return () => {
      active = false;
    };
  }, [userId]);

  // Retry path for the paywall's error state. Mirrors the initial fetch above.
  const refreshOfferings = useCallback(async () => {
    if (!purchasesAvailable || !configuredRef.current) {
      setOfferingsError(true);
      return;
    }
    try {
      const offs = await Purchases.getOfferings();
      setOfferings(offs);
      setOfferingsError(!offs?.current);
    } catch (e) {
      console.warn('[RevenueCat] refreshOfferings failed:', e);
      setOfferingsError(true);
    }
  }, []);

  const purchasePackage = useCallback(async (pkg: PurchasesPackage): Promise<PurchaseResult> => {
    if (!purchasesAvailable) return { ok: false, reason: 'not_loaded', message: NOT_LOADED_MSG };
    try {
      const { customerInfo: info } = await Purchases.purchasePackage(pkg);
      setCustomerInfo(info);
      return { ok: true };
    } catch (e) {
      console.warn('[RevenueCat] purchasePackage failed:', e);
      return { ok: false, ...mapPurchaseError(e) };
    }
  }, []);

  const restorePurchases = useCallback(async (): Promise<PurchaseResult> => {
    if (!purchasesAvailable) return { ok: false, reason: 'not_loaded', message: NOT_LOADED_MSG };
    try {
      const info = await Purchases.restorePurchases();
      setCustomerInfo(info);
      return { ok: true };
    } catch (e) {
      console.warn('[RevenueCat] restorePurchases failed:', e);
      return { ok: false, ...mapPurchaseError(e) };
    }
  }, []);

  const value = useMemo<RevenueCatValue>(
    () => ({
      isPaid: computeIsPaid(customerInfo),
      offerings,
      customerInfo,
      loading,
      offeringsError,
      refreshOfferings,
      purchasePackage,
      restorePurchases,
      paywallVisible,
      presentPaywall,
      dismissPaywall,
    }),
    [
      customerInfo,
      offerings,
      loading,
      offeringsError,
      refreshOfferings,
      purchasePackage,
      restorePurchases,
      paywallVisible,
      presentPaywall,
      dismissPaywall,
    ],
  );

  return <RevenueCatContext.Provider value={value}>{children}</RevenueCatContext.Provider>;
}

export function useRevenueCat(): RevenueCatValue {
  const ctx = useContext(RevenueCatContext);
  if (!ctx) throw new Error('useRevenueCat must be used within <RevenueCatProvider>');
  return ctx;
}
