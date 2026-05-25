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
  type CustomerInfo,
  type PurchasesOfferings,
  type PurchasesPackage,
} from 'react-native-purchases';
import { useSession } from './SessionContext';

// Entitlement identifier configured in the RevenueCat dashboard. Exact spelling
// matters (note the period + capitalization).
const ENTITLEMENT_ID = 'Dosr.ai Pro';

const apiKey = Constants.expoConfig?.extra?.revenueCatApiKey as string | undefined;

// Native module absent in Expo Go / web → skip all SDK calls there.
const purchasesAvailable = Platform.OS !== 'web' && !!apiKey;

type RevenueCatValue = {
  isPaid: boolean;
  offerings: PurchasesOfferings | null;
  customerInfo: CustomerInfo | null;
  loading: boolean;
  purchasePackage: (pkg: PurchasesPackage) => Promise<void>;
  restorePurchases: () => Promise<void>;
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
  const configuredRef = useRef(false);

  // ── Configure the SDK once, then fetch initial state + subscribe to updates.
  useEffect(() => {
    if (!purchasesAvailable) {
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
        if (active) setOfferings(offs);
      } catch (e) {
        console.warn('[RevenueCat] getOfferings failed:', e);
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
  useEffect(() => {
    if (!purchasesAvailable || !configuredRef.current) return;
    let active = true;
    (async () => {
      try {
        if (userId) {
          const { customerInfo: info } = await Purchases.logIn(userId);
          if (active) setCustomerInfo(info);
        } else {
          const info = await Purchases.logOut();
          if (active) setCustomerInfo(info);
        }
      } catch (e) {
        console.warn('[RevenueCat] logIn/logOut failed:', e);
      }
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  const purchasePackage = useCallback(async (pkg: PurchasesPackage) => {
    if (!purchasesAvailable) return;
    try {
      const { customerInfo: info } = await Purchases.purchasePackage(pkg);
      setCustomerInfo(info);
    } catch (e) {
      console.warn('[RevenueCat] purchasePackage failed:', e);
    }
  }, []);

  const restorePurchases = useCallback(async () => {
    if (!purchasesAvailable) return;
    try {
      const info = await Purchases.restorePurchases();
      setCustomerInfo(info);
    } catch (e) {
      console.warn('[RevenueCat] restorePurchases failed:', e);
    }
  }, []);

  const value = useMemo<RevenueCatValue>(
    () => ({
      isPaid: computeIsPaid(customerInfo),
      offerings,
      customerInfo,
      loading,
      purchasePackage,
      restorePurchases,
    }),
    [customerInfo, offerings, loading, purchasePackage, restorePurchases],
  );

  return <RevenueCatContext.Provider value={value}>{children}</RevenueCatContext.Provider>;
}

export function useRevenueCat(): RevenueCatValue {
  const ctx = useContext(RevenueCatContext);
  if (!ctx) throw new Error('useRevenueCat must be used within <RevenueCatProvider>');
  return ctx;
}
