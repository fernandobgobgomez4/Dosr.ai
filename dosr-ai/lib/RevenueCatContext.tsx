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
import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import Purchases, {
  PURCHASES_ERROR_CODE,
  type CustomerInfo,
  type PurchasesOfferings,
  type PurchasesPackage,
  type SubscriptionOption,
} from 'react-native-purchases';
import { useSession } from './SessionContext';
import { proTrial, type ProTrial } from './proTrial';
import { askTrialEligibility } from './trialEligibility';
import { getOpenPaywall, setOpenPaywall, track, trackPaywallSkip, type PaywallPlacement } from './analytics';

// Entitlement identifier configured in the RevenueCat dashboard. Exact spelling
// matters (note the period + capitalization).
export const ENTITLEMENT_ID = 'Dosr.ai Pro';

// Until logIn() is called, RevenueCat identifies the device with an ID it
// generates itself, and those IDs all carry this prefix. Verified against the
// installed SDK, not assumed: @revenuecat/purchases-js documents the format as
// `$RCAnonymousID:<UUID without dashes>` and defines the prefix as this exact
// string. Needed because logOut() REJECTS when the current user is already
// anonymous (PURCHASES_ERROR_CODE.LOG_OUT_ANONYMOUS_USER_ERROR).
const ANONYMOUS_ID_PREFIX = '$RCAnonymousID:';

function isAnonymousAppUserId(id: string | null | undefined): boolean {
  return !id || id.startsWith(ANONYMOUS_ID_PREFIX);
}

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

// Which variant the root's one sheet (components/FirstDosePaywall.tsx, since 10-28) opens in.
// 'default' is every lock. 'first-dose' is components/FirstDosePaywall.tsx,
// shown once, right after a user's first logged dose (lib/useFirstDosePaywall.ts);
// it is built around that entry, so it only makes sense from that moment.
// 'onboarding' is the same sheet with the user's own plan as step 1, shown once
// when onboarding (or the food builder right after it) finishes
// (lib/useOnboardingPaywall.ts).
export type PaywallVariant = 'default' | 'first-dose' | 'onboarding';

type RevenueCatValue = {
  /** A store subscription (RevenueCat). Purchase plumbing, the welcome and Manage read this. */
  isPaid: boolean;
  /** Pro access: a subscription OR the 7-day reverse trial (lib/proTrial.ts, D20). Feature gates read this. */
  isPro: boolean;
  /** The reverse trial still running for this account, or null. */
  trial: ProTrial | null;
  // False until the entitlement state is actually known. `isPaid` collapses
  // "free tier" and "not answered yet" into the same `false`, so a screen that
  // renders a lock straight off `!isPaid` shows it to a paying subscriber
  // during the cold-start window before customerInfo arrives. Gate any
  // *rendered* lock/upsell on this; a lock is correct only once it's true.
  // Action handlers (a tap that opens the paywall) don't need it — they can't
  // fire before the user has had time to tap.
  entitlementsKnown: boolean;
  /** Whose entitlement `isPaid` describes: the signed-in user id it was settled for, null for signed
   *  out, '*' where no store is reachable (free is the answer for anyone). A one-time decision about an
   *  account (lib/progressGrace.ts) waits until this is that account, not the anonymous read before logIn. */
  entitlementsFor: string | null;
  offerings: PurchasesOfferings | null;
  customerInfo: CustomerInfo | null;
  loading: boolean;
  // True when the offerings fetch failed, or succeeded with no current offering
  // for this storefront. The paywall uses it to show an explicit error + Retry
  // instead of a purchasable-looking screen with no prices (Guideline 3.1.2).
  offeringsError: boolean;
  // Re-fetch the offerings (Retry on the paywall's error state).
  refreshOfferings: () => Promise<void>;
  /** `option` (Android only): a Play offer on this package's plan, e.g. a creator's (E6), bought in its place. */
  purchasePackage: (pkg: PurchasesPackage, option?: SubscriptionOption | null) => Promise<PurchaseResult>;
  restorePurchases: () => Promise<PurchaseResult>;
  // App-wide paywall visibility. A single <Paywall> is rendered at the root and
  // reads `paywallVisible`; any screen opens it via presentPaywall(). Kept here
  // (not as an imported component) so this file stays component-free — Paywall
  // itself calls useRevenueCat(), so importing it would be a circular import.
  paywallVisible: boolean;
  paywallVariant: PaywallVariant;
  /**
   * Never opens for a Pro user; `preview` (Settings' dev buttons) opens it anyway.
   * `placement` names the moment for PostHog (lib/analytics.ts); a lock tap leaves it out.
   */
  presentPaywall: (variant?: PaywallVariant, opts?: { preview?: boolean; placement?: PaywallPlacement }) => void;
  dismissPaywall: () => void;
  // The post-purchase screens (components/ProWelcome.tsx). A paywall's purchase or restore
  // calls armWelcome(); it opens the moment the entitlement is active, whichever of the two
  // lands first (C4 #22). presentWelcome opens it now (Settings' preview).
  welcomeVisible: boolean;
  presentWelcome: () => void;
  armWelcome: () => void;
  dismissWelcome: () => void;
};

const RevenueCatContext = createContext<RevenueCatValue | null>(null);

// How long a purchase's arm waits for the entitlement to land (C4 #22).
const WELCOME_ARM_MS = 2 * 60 * 1000;

function computeIsPaid(info: CustomerInfo | null): boolean {
  return !!info?.entitlements.active[ENTITLEMENT_ID];
}

/** Paid and past the store's free trial (E2, 12-12): the entitlement is active during the App Store /
 *  Play intro trial too (periodType 'TRIAL'), so anything kept for good after a purchase (Kuma's Pro
 *  outfits) waits for this, not for isPaid. A discounted intro price ('INTRO') counts as paid. */
export function isPaidBeyondTrial(info: CustomerInfo | null): boolean {
  const e = info?.entitlements.active[ENTITLEMENT_ID];
  return !!e && e.periodType !== 'TRIAL';
}

export function RevenueCatProvider({ children }: { children: React.ReactNode }) {
  const { session, loaded: sessionLoaded } = useSession();
  const userId = session?.user?.id ?? null;
  // The reverse trial (D20): from the account's created_at, the same field the server reads. `now`
  // ticks every 10 minutes and on each return to the app, so the trial ends on time without a restart.
  const createdAt = userId ? session?.user?.created_at ?? null : null;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 10 * 60 * 1000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') setNow(Date.now()); });
    return () => { clearInterval(t); sub.remove(); };
  }, []);
  // Kept by value: the 10-minute tick only re-renders consumers when the days left (or the end) change.
  const rawTrial = proTrial(createdAt, now);
  const trialEnd = rawTrial?.endsAt ?? 0;
  const trialLeft = rawTrial?.daysLeft ?? 0;
  const trial = useMemo<ProTrial | null>(() => (trialEnd ? { endsAt: trialEnd, daysLeft: trialLeft } : null), [trialEnd, trialLeft]);

  const [offerings, setOfferings] = useState<PurchasesOfferings | null>(null);
  const [customerInfo, setCustomerInfo] = useState<CustomerInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [offeringsError, setOfferingsError] = useState(false);
  const [entitlementsKnown, setEntitlementsKnown] = useState(false);
  const [entitlementsFor, setEntitlementsFor] = useState<string | null>(null);
  const [paywallVisible, setPaywallVisible] = useState(false);
  const [paywallVariant, setPaywallVariant] = useState<PaywallVariant>('default');
  const [welcomeVisible, setWelcomeVisible] = useState(false);
  const presentWelcome = useCallback(() => setWelcomeVisible(true), []);
  const dismissWelcome = useCallback(() => setWelcomeVisible(false), []);
  // Armed by a paywall that just bought or restored (C4 #22). The arm is the time it was set
  // (0 = none) and lapses after WELCOME_ARM_MS, on sign-out or an account switch, so a later Pro
  // arrival can't open "You're set". An account already Pro when it's armed is never armed.
  // silenceClose is one-shot: only the close that comes with this purchase skips paywall_closed.
  const [welcomeArmedAt, setWelcomeArmedAt] = useState(0);
  const silenceCloseRef = useRef(false);
  const disarmWelcome = useCallback(() => {
    silenceCloseRef.current = false;
    setWelcomeArmedAt(0);
  }, []);
  // State, not a ref: the identify effect below has to WAIT for configure(),
  // and a ref mutation triggers no re-render, so a ref would let that effect
  // skip once and never retry.
  const [configured, setConfigured] = useState(false);

  // Global paywall controls — the single root <Paywall> instance reacts to these.
  // The one gate every paywall passes: a Pro user never sees it, whichever screen asks
  // (Alex 1.0.5 got one with Pro). A ref, so the callback stays stable for its callers.
  const isPaidRef = useRef(false);
  useEffect(() => {
    isPaidRef.current = computeIsPaid(customerInfo);
  }, [customerInfo]);
  // In the trial nothing offers Pro on its own; only their own tap on the trial row or notice opens it.
  const trialRef = useRef(false);
  useEffect(() => {
    trialRef.current = !!trial;
  }, [trial]);
  // Callers arm in the same tick the purchase's customer info is set, before this provider's
  // isPaidRef effect has run, so isPaidRef still says whether they were Pro BEFORE it.
  const armWelcome = useCallback(() => {
    if (isPaidRef.current) return;
    silenceCloseRef.current = true;
    setWelcomeArmedAt(Date.now());
  }, []);
  useEffect(() => {
    if (!welcomeArmedAt) return;
    const t = setTimeout(disarmWelcome, WELCOME_ARM_MS - (Date.now() - welcomeArmedAt));
    return () => clearTimeout(t);
  }, [welcomeArmedAt, disarmWelcome]);
  // Sign-out or another account: whatever was armed belonged to the last one.
  useEffect(() => disarmWelcome(), [userId, disarmWelcome]);
  const presentPaywall = useCallback(
    (variant: PaywallVariant = 'default', opts?: { preview?: boolean; placement?: PaywallPlacement }) => {
      const placement: PaywallPlacement = opts?.preview ? 'preview' : (opts?.placement ?? 'lock');
      const trialAsk = placement === 'trial_row' || placement === 'trial_notice';
      if ((isPaidRef.current || (trialRef.current && !trialAsk)) && !opts?.preview) {
        // An automatic offer whose timer outlived their free tier (went Pro during the wait).
        if (placement !== 'lock') trackPaywallSkip(placement, 'already_pro');
        return;
      }
      setPaywallVariant(variant);
      setPaywallVisible(true);
      setOpenPaywall({ variant, placement });
      if (!opts?.preview) track('paywall_shown', { variant, placement });
    },
    [],
  );
  const dismissPaywall = useCallback(() => {
    setPaywallVisible(false);
    if (silenceCloseRef.current) silenceCloseRef.current = false;
    else track('paywall_closed', getOpenPaywall());
    setOpenPaywall(null);
  }, []);
  // Order-proof (C4 #22): the purchase's customer info and the sheet's close can land in either
  // order or in one batched render; the welcome only needs a fresh arm and "Pro".
  useEffect(() => {
    if (!welcomeArmedAt || !computeIsPaid(customerInfo)) return;
    const fresh = Date.now() - welcomeArmedAt < WELCOME_ARM_MS;
    disarmWelcome();
    if (fresh) setWelcomeVisible(true);
  }, [welcomeArmedAt, customerInfo, disarmWelcome]);

  // ── Configure the SDK once, then fetch offerings + subscribe to updates.
  // Customer info is NOT fetched here — the identify effect below owns it, so
  // an anonymous read can't land after logIn() and clobber the identified
  // customer.
  useEffect(() => {
    if (!purchasesAvailable) {
      // No store connection here (Expo Go / web / test key in release). Treat it
      // as an offerings error so the paywall never shows a priceless buy button.
      setOfferingsError(true);
      setLoading(false);
      // ⚠ LOAD-BEARING. In this branch customerInfo stays null FOREVER by
      // design — the SDK is never configured, so nothing ever resolves the
      // entitlement. "Free tier" IS the final answer here, so it is known, and
      // must be marked so. Leave this out and every entitlementsKnown-gated
      // lock below silently stops rendering in Expo Go / web / test-key builds
      // — i.e. the whole free tier unlocks itself. That is a far worse bug than
      // the cold-start flash this flag exists to fix.
      setEntitlementsKnown(true);
      setEntitlementsFor('*');
      return;
    }
    let active = true;
    try {
      Purchases.configure({ apiKey: apiKey as string });
      setConfigured(true);
    } catch (e) {
      // Native module unavailable (Expo Go / web) — degrade gracefully.
      console.warn('[RevenueCat] configure failed; SDK unavailable here:', e);
      setOfferingsError(true);
      setLoading(false);
      // Same reasoning as the !purchasesAvailable branch above: configure()
      // threw, so the identify effect never runs and customerInfo never
      // resolves. Free tier is the final answer — mark it known or the locks
      // never render.
      setEntitlementsKnown(true);
      setEntitlementsFor('*');
      return;
    }

    const onUpdate = (info: CustomerInfo) => {
      if (!active) return;
      setCustomerInfo(info);
      // Real customer info from the SDK — the entitlement is now known, even if
      // this landed before the identify effect finished.
      setEntitlementsKnown(true);
    };
    Purchases.addCustomerInfoUpdateListener(onUpdate);

    (async () => {
      try {
        const offs = await Purchases.getOfferings();
        // A fetch that succeeds but carries no current offering (offering not
        // configured, or not available in this storefront) is just as unusable
        // as a failure — flag both.
        if (active) {
          setOfferings(offs);
          void askTrialEligibility([offs?.current?.annual, offs?.current?.monthly].flatMap((x) => (x ? [x.product.identifier] : [])));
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
  //
  // Gated on `configured` so it can never run before configure(), AND on
  // `sessionLoaded` so it can't act on a session that hasn't resolved yet.
  // The second gate is not belt-and-braces — without it this effect is WRONG:
  // configure() is synchronous while Supabase reads its session asynchronously
  // from AsyncStorage, so the first pass would always see userId === null while
  // RevenueCat still holds the uid it persisted last launch, read that as
  // "signed out while identified", and log a returning user OUT on every cold
  // start. `loaded` means "auth resolved at least once" (null session included)
  // and is never reset to false, so sign-out still de-identifies normally.
  //
  // The current RevenueCat app user ID is read FIRST and compared, because:
  //   • auth events repeat (TOKEN_REFRESHED fires often) and a re-identify to
  //     the ID we already hold is a pointless network round trip;
  //   • logOut() rejects outright when the user is already anonymous, which is
  //     the state of every launch that has no session.
  //
  // Also the single owner of `customerInfo` seeding — see the mount effect.
  useEffect(() => {
    if (!purchasesAvailable || !configured || !sessionLoaded) return;
    let active = true;
    // Every exit path from the async body below settles the entitlement — a
    // resolved customer, or null on de-identify. Whatever the outcome, the
    // question "is this user Pro?" has an answer afterwards, so this is the one
    // place that flips entitlementsKnown.
    const settle = (info: CustomerInfo | null) => {
      if (!active) return;
      setCustomerInfo(info);
      setEntitlementsKnown(true);
      setEntitlementsFor(userId);
    };
    (async () => {
      try {
        const currentId = await Purchases.getAppUserID();
        if (!active) return;

        if (userId) {
          // Already identified as this user (relaunch, token refresh, provider
          // remount) — read the cached customer instead of re-issuing logIn.
          if (currentId === userId) {
            settle(await Purchases.getCustomerInfo());
            return;
          }
          // logIn() FROM the anonymous state is what aliases an existing
          // anonymous subscriber onto this uid rather than starting a fresh
          // customer — so this path must never logOut() first. Its returned
          // customerInfo is authoritative; no follow-up fetch to race with it.
          const { customerInfo: info } = await Purchases.logIn(userId);
          settle(info);
          return;
        }

        // Signed out. Already anonymous → nothing to de-identify; just seed
        // state so a purchase restored on this device still reads as Pro.
        if (isAnonymousAppUserId(currentId)) {
          settle(await Purchases.getCustomerInfo());
          return;
        }

        try {
          await Purchases.logOut();
        } catch (e) {
          // Benign if we raced into an anonymous state between the read above
          // and here; any other failure is worth surfacing.
          const code = String((e as { code?: unknown })?.code ?? '');
          if (code !== String(PURCHASES_ERROR_CODE.LOG_OUT_ANONYMOUS_USER_ERROR)) {
            console.warn('[RevenueCat] logOut failed:', e);
          }
        }
        // Drop the previous customer outright either way — a signed-out user
        // must not keep Pro-derived UI from the account that just left.
        settle(null);
      } catch (e) {
        console.warn('[RevenueCat] identify failed:', e);
        // Fail OPEN here, unlike the mount effect's degrade branches — this is
        // the one path a genuine subscriber can land on. The likeliest way to
        // reach it is logIn() rejecting on the network, which is exactly what a
        // paying user hits on a bad connection.
        //
        // getCustomerInfo() reads RevenueCat's local customer-info cache, so it
        // still returns a real entitlement offline. (The SDK ships
        // invalidateCustomerInfoCache() specifically to clear what this call
        // reads — you can't invalidate a cache nothing consults.) A subscriber
        // recovers their actual status instead of being redacted.
        try {
          settle(await Purchases.getCustomerInfo());
          // A cached read after a failed logIn may still be the anonymous customer: good enough to
          // render locks, not to decide anything once per account on (entitlementsFor).
          if (active) setEntitlementsFor(null);
        } catch (cacheErr) {
          // Nothing locally recoverable either. Deliberately leave
          // entitlementsKnown FALSE so no lock renders at all: an unresolvable
          // error should cost a little revenue from a free user, never lock a
          // paying subscriber out of their own data for the session.
          console.warn('[RevenueCat] cached customerInfo unavailable:', cacheErr);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [configured, sessionLoaded, userId]);

  // Retry path for the paywall's error state. Mirrors the initial fetch above.
  const refreshOfferings = useCallback(async () => {
    if (!purchasesAvailable || !configured) {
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
  }, [configured]);

  const purchasePackage = useCallback(async (pkg: PurchasesPackage, option?: SubscriptionOption | null): Promise<PurchaseResult> => {
    if (!purchasesAvailable) return { ok: false, reason: 'not_loaded', message: NOT_LOADED_MSG };
    // The sheet that sold it, read before the store's own sheet (the close can't land until after).
    const { variant, placement } = getOpenPaywall();
    try {
      track('purchase_started', { plan: pkg.packageType, variant, placement, step: getOpenPaywall().step });
      const { customerInfo: info } = option ? await Purchases.purchaseSubscriptionOption(option) : await Purchases.purchasePackage(pkg);
      setCustomerInfo(info);
      track('purchase', { result: 'ok', plan: pkg.packageType, variant, placement });
      // A store free trial (D7): the entitlement comes back in its free trial period (a paid intro is not one).
      if (info.entitlements.active[ENTITLEMENT_ID]?.periodType === 'TRIAL') track('trial_started', { plan: pkg.packageType, period_type: 'TRIAL', placement });
      return { ok: true };
    } catch (e) {
      console.warn('[RevenueCat] purchasePackage failed:', e);
      const err = mapPurchaseError(e);
      track('purchase', { result: err.reason === 'cancelled' ? 'cancelled' : 'failed', plan: pkg.packageType, variant, placement });
      return { ok: false, ...err };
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
      isPro: computeIsPaid(customerInfo) || !!trial,
      trial,
      entitlementsKnown,
      entitlementsFor,
      offerings,
      customerInfo,
      loading,
      offeringsError,
      refreshOfferings,
      purchasePackage,
      restorePurchases,
      paywallVisible,
      paywallVariant,
      presentPaywall,
      dismissPaywall,
      welcomeVisible,
      presentWelcome,
      armWelcome,
      dismissWelcome,
    }),
    [
      customerInfo,
      trial,
      entitlementsKnown,
      entitlementsFor,
      offerings,
      loading,
      offeringsError,
      refreshOfferings,
      purchasePackage,
      restorePurchases,
      paywallVisible,
      paywallVariant,
      presentPaywall,
      dismissPaywall,
      welcomeVisible,
      presentWelcome,
      armWelcome,
      dismissWelcome,
    ],
  );

  return <RevenueCatContext.Provider value={value}>{children}</RevenueCatContext.Provider>;
}

export function useRevenueCat(): RevenueCatValue {
  const ctx = useContext(RevenueCatContext);
  if (!ctx) throw new Error('useRevenueCat must be used within <RevenueCatProvider>');
  return ctx;
}
