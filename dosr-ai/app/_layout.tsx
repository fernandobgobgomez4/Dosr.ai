// Root layout — error boundary, launch splash, providers, the top-level
// stack, and a first-launch gate (disclaimer → onboarding).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FloodHost } from '../components/Flood';
import { Stack, useNavigationContainerRef, useRouter, usePathname } from 'expo-router';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { AppState, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from '../lib/ThemeContext';
import { AppDataProvider, useLiftSessions, useFoodLogs, useDoses, useStack, useGymSetup, usePrefs } from '../lib/AppDataContext';
import { SessionProvider, useSession } from '../lib/SessionContext';
import { RevenueCatProvider, useRevenueCat } from '../lib/RevenueCatContext';
import { useOnboardingPaywall } from '../lib/useOnboardingPaywall';
import { DialogHost, UndoHost } from '../components/AppDialogs';
import { usePersistentState } from '../lib/storage';
import { usePendingFirstStep } from '../lib/pendingEmail';
import { useOnboarded, usePendingSignupUserId } from '../lib/onboardingFlag';
import { useLegacyDataMigration } from '../lib/dataMigration';
import { useGymBusy } from '../lib/gymSession';
import {
  hasNotificationPermission,
  scheduleReminderPlan,
  cancelDailyReminder,
  cancelBpReminder,
  scheduleBpReminder,
  cancelSnooze,
} from '../lib/notifications';
import { starterRests } from '../lib/gymPlan';
import { CHECK_IN_COPY, NO_STACK_COPY, cardPlanFrom, openOn, planReminders } from '../lib/reminderPlan';
import { pinLessonFor } from '../lib/firstWeek';
import { useProfile } from '../lib/profile';
import { useWater } from '../lib/water';
import { BUNDLED_LESSONS, PATHS } from '../lib/learn/content';
import { localDateStr } from '../lib/dates';
import { anchorLead } from '../lib/habit';
import { MascotProvider } from '../components/Mascot';
import { PandaProvider } from '../components/Panda';
import { CelebrationProvider } from '../components/Celebration';
import { MoreWheelProvider, MoreWheelOverlay } from '../components/MoreWheel';
import { TourProvider, TourOverlay } from '../components/TourOverlay';
import { FirstOpenTips } from '../components/FirstOpenTips';
import { useTourFlags } from '../lib/tourFlags';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { MilestoneMoments } from '../components/MilestoneMoments';
import { LogEvents, ScreenViews } from '../lib/analytics';
import { ActivationEvents, NotificationOpens } from '../lib/activation';
import { TrialReminderWatcher } from '../lib/trialReminder';
import { ReminderAsk } from '../components/ReminderAsk';
import { ProgressCloudSync } from '../components/ProgressCloudSync';
import { LearnCloudSync } from '../components/LearnCloudSync';
import { VialCloudSync } from '../components/VialCloudSync';
import { WelcomeBack } from '../components/WelcomeBack';
import { StreakGuard } from '../components/StreakGuard';
import { TrialNotice } from '../components/TrialNotice';
import { ProgressGraceNote } from '../components/ProgressGraceNote';
import { Splash } from '../components/Splash';
import { TabBar } from '../components/TabBar';
import FirstDosePaywall from '../components/FirstDosePaywall';
import ProWelcome from '../components/ProWelcome';
import { UpdateNudge } from '../components/UpdateNudge';
import * as Sentry from '@sentry/react-native';
import { scrubBreadcrumb, scrubEvent } from '../lib/sentryScrub';
import { RestPill } from '../components/lifts/RestPill';
import { GymHost, GymPill } from '../components/gym/GymMode';
import { useClaimFlatReminderKeys, useReminderSetting } from '../lib/reminderSettings';
import { useLocalUserId } from '../lib/localUserId';
import { isEmailSignUpInFlight } from '../lib/authFlight';

// Crash + performance reporting. DSN is safe to embed in the client (it is sent
// with every event); the secret SENTRY_AUTH_TOKEN used for source-map uploads
// lives only in the build env, never here.
// Times each screen (and the launch) on real phones. tracesSampleRate alone never started a
// trace under Expo Router: Sentry showed 0 traces ever (checked 11-14).
const sentryNavigation = Sentry.reactNavigationIntegration({ enableTimeToInitialDisplay: true });

Sentry.init({
  dsn: 'https://473d3ee2cddc826f3471d4f6a7f9700c@o4511504708468736.ingest.us.sentry.io/4511504711483392',
  enabled: true,
  tracesSampleRate: 0.2,
  integrations: [sentryNavigation],
  // No health data leaves the phone in a crash report (lib/sentryScrub.ts).
  sendDefaultPii: false,
  beforeBreadcrumb: scrubBreadcrumb,
  beforeSend: scrubEvent,
  beforeSendTransaction: scrubEvent,
});

function RootStack() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
        // animation left at the platform default — an explicit
        // animation:'slide_from_right' triggered the SDK 54 / RN 0.81
        // react-native-screens freeze regression (expo/expo #39587).
      }}
    >
      {/* (tabs) and more switch INSTANTLY (11-08 — the JS-layer slides they
          used to fake were dropped as glitchy). 'none' is the same setting the
          more stack uses internally, and unlike animated transitions it can't
          hit the screens-freeze regression. Auth/onboarding keep the native
          default. */}
      {/* freezeOnBlur (perf, 11-14): the group you can't see stops re-rendering on every
          data change (one water tap redrew all five tabs under an open tool). It catches up
          the moment it's shown again. */}
      <Stack.Screen name="(tabs)" options={{ animation: 'none', freezeOnBlur: true }} />
      <Stack.Screen name="more" options={{ animation: 'none', freezeOnBlur: true }} />
      <Stack.Screen name="disclaimer" />
      <Stack.Screen name="onboarding" />
      <Stack.Screen name="sign-in" />
      <Stack.Screen name="sign-up" />
      <Stack.Screen name="forgot-password" />
      <Stack.Screen name="reset-password" />
      <Stack.Screen name="auth-callback" />
    </Stack>
  );
}

// Public auth routes a signed-out user is allowed to sit on. The gate must not
// bounce them back to /sign-in while they're on one of these — e.g. reaching
// /forgot-password from the sign-in screen. (/auth-callback is handled separately
// with an early return above, since it owns its own async forwarding.)
const PUBLIC_AUTH_ROUTES = new Set([
  '/sign-in',
  '/sign-up',
  '/forgot-password',
  '/reset-password',
  // "Send a new link" from sign-in / an expired link: resending needs only the address, no session
  // (audit 11-18 #2). Its "I'll do this later" goes to '/', which the gate sends back to sign-in.
  '/verify-email',
]);

// First-launch routing — session-aware. Once the local flags hydrate AND the
// Supabase session has resolved (plus the profile pull, if signed in), route:
//   new phone → onboarding (signed out) → "Save your plan" → app
//   returning signed-out phone → sign-in → app (or onboarding, for an account that never finished it)
// Since 12-06 (lab 1GuXqoitMzYK85mf9fYtEh) the account is asked for on Your plan, not before
// onboarding: two of every three installs never got past the sign-in screen.
//
// A live Supabase session is the source of truth for authentication: if a
// session exists the user is let into the app regardless of whether a local
// @handle is set (the profile pull fills `username` in afterward). The local
// username is only a *fallback* auth signal for the no-session case — e.g. a
// sign-up still pending email confirmation, which has no session yet but has
// already chosen its handle. We still wait for the profile pull before routing
// a signed-in user so `username` is populated first. Renders nothing.
// `onDecided` (C4 #25): the launch splash stays up until the gate has put a fresh install where
// it belongs, so nobody sees an empty Home flash before sign-up.
function StartupGate({ onDecided }: { onDecided: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const { session, loaded, profileReady, recoveryPending } = useSession();
  const [disclaimerAccepted, , disclaimerHydrated] = usePersistentState<boolean>(
    'disclaimerAccepted',
    false,
  );
  // `username` is now namespaced per account (lib/AppDataContext.tsx), so it
  // can no longer serve as "is there a pending signed-out identity on this
  // device" — that's exactly what pendingSignupUserId already means, more
  // precisely (it's the device-level marker, set on sign-up before any
  // session exists).
  const [pendingSignupUserId, , pendingSignupHydrated] = usePendingSignupUserId();
  // `onboarded` is per-user (see lib/onboardingFlag.ts). `deviceOnboarded` is
  // the device-level "someone has onboarded here" marker — the right signal for
  // the sign-in-vs-sign-up choice, which is asked precisely when there is no
  // user to key on.
  const { onboarded, hydrated: onboardedHydrated, deviceOnboarded } = useOnboarded();

  // The redirect currently in flight. A replace() doesn't change `pathname`
  // until navigation lands, so without this the effect can re-run on an
  // unchanged pathname and fire the same replace again — that's what turned a
  // single mis-evaluation into an infinite loop.
  const lastTarget = useRef<string | null>(null);

  useEffect(() => {
    // Wait for local flags to hydrate and the auth session to resolve.
    if (!disclaimerHydrated || !pendingSignupHydrated || !onboardedHydrated) return;
    if (!loaded) return;
    // If signed in, hold until the profile pull finishes so `username` is
    // populated before we judge whether sign-up is needed. The splash doesn't wait on that
    // network pull: a signed-in launch lands on Home, as it always has.
    if (session && !profileReady) {
      onDecided();
      return;
    }
    // /auth-callback owns its own forwarding (session or recoveryPending
    // arriving async). Don't let the gate bounce a signed-out visit to
    // sign-in while the deep-link URL is still being processed.
    if (pathname === '/auth-callback') {
      onDecided();
      return;
    }

    // The in-flight redirect landed — release it, so the same target can be
    // issued again later if it's legitimately needed (e.g. /sign-in after a
    // second sign-out).
    if (lastTarget.current === pathname) lastTarget.current = null;

    // Never re-issue a replace to where we already are, or to a target whose
    // navigation hasn't landed yet. Turns any mis-evaluation into a single hop
    // instead of a loop.
    const go = (to: string) => {
      if (pathname === to || lastTarget.current === to) return;
      lastTarget.current = to;
      router.replace(to as Parameters<typeof router.replace>[0]);
    };

    // The disclaimer is accepted on sign-up / sign-in (walkthrough #02, 11-05).
    // Anyone signed in without it (an email link on a fresh device, an older
    // install mid-flow) still gets the full screen before the app, below.
    if (recoveryPending) {
      go('/reset-password');
    } else if (!session && !pendingSignupUserId) {
      // Not authenticated: no Supabase session AND no locally-known pending
      // identity. A session alone is enough to pass this gate — a signed-in
      // user is never bounced here just for a missing pendingSignupUserId
      // (that was the sign-in loop). The pendingSignupUserId fallback keeps a
      // sign-up that's pending email confirmation (no session yet, but an id
      // already persisted) inside the app.
      // deviceOnboarded ⇒ a returning signed-out user → sign-in; else new →
      // onboarding, signed out (12-06): the account is asked for on its last
      // screen. The device marker, not the per-user flag: with no session and
      // no handle there is no user to look one up for.
      //
      // ...but only if they're not already sitting on a public auth route or in
      // onboarding. A signed-out user navigating sign-in → /forgot-password (or
      // /reset-password, /sign-up, or "Create one" back to onboarding) is where
      // they're meant to be; don't yank them back to /sign-in.
      if (!PUBLIC_AUTH_ROUTES.has(pathname) && pathname !== '/disclaimer' && pathname !== '/onboarding') {
        go(deviceOnboarded ? '/sign-in' : '/onboarding');
      }
    } else if (isEmailSignUpInFlight()) {
      // An email sign-up's account just landed and its email step is still running (lib/emailSignUp):
      // stay put. It ends signed out (refused: the screen shows why) or moves on itself.
    } else if (!disclaimerAccepted) {
      go('/disclaimer');
    } else if (!onboarded) {
      go('/onboarding');
    }
    // else: authenticated (session or stored handle) + onboarded → stay.
    // Nothing in flight = this screen is where they belong: the splash can go.
    if (!lastTarget.current) onDecided();
  }, [
    disclaimerHydrated,
    pendingSignupHydrated,
    onboardedHydrated,
    loaded,
    session,
    profileReady,
    recoveryPending,
    disclaimerAccepted,
    pendingSignupUserId,
    onboarded,
    deviceOnboarded,
    pathname,
    router,
    onDecided,
  ]);

  return null;
}

// One-time claim of pre-namespacing local data for whichever account this
// device already knew about — see lib/dataMigration.ts for the full design
// note. Must be mounted where useAppData() resolves (inside
// <AppDataProvider>); does NOT need useSession() specifically, so it does
// not need to sit inside <SessionProvider>. Renders nothing.
function LegacyDataMigration() {
  useLegacyDataMigration();
  return null;
}

// Keeps the scheduled dose reminders in step with the app (queue #40, ported
// from feat/reminder-copy): on launch, and whenever a dose is logged, a stack
// changes, or the reminder settings change, the next two weeks are re-planned
// (lib/reminderPlan.ts), so a logged dose silences its own reminder and
// follow-up. settings.tsx only flips the persisted keys and asks for
// permission; scheduling lives here. Renders nothing.
const currentZoneDay = () => {
  const d = new Date();
  return `${Intl.DateTimeFormat().resolvedOptions().timeZone}|${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

function ReminderRearm() {
  const { doses } = useDoses();
  const { protocols, customCompounds } = useStack();
  const { gymPlan, customExercises } = useGymSetup();
  const { hydrated } = usePrefs();
  const { nutritionLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
  const { userId: rid, hydrated: ridReady } = useLocalUserId();
  // Queue #61: the one reminder names whichever card is still open, so it reads what they came
  // for, their training days and what's logged today.
  const [profile, , profileHydrated] = useProfile();
  const water = useWater();
  const [reminderEnabled, setReminderEnabled, reminderEnabledHydrated] = useReminderSetting('reminderEnabled', rid, ridReady);
  const [reminderTime, , reminderTimeHydrated] = useReminderSetting('reminderTime', rid, ridReady);
  const [discreet, , discreetHydrated] = useReminderSetting('reminderDiscreet', rid, ridReady);
  const [anchorKey, , anchorHydrated] = useReminderSetting('reminderAnchor', rid, ridReady);
  const [bpReminder, , bpHydrated] = useReminderSetting('bpReminder', rid, ridReady);
  const ready = hydrated && reminderEnabledHydrated && reminderTimeHydrated && discreetHydrated && anchorHydrated && profileHydrated;
  // Only what changes the plan, as plain values: a second drink or another set doesn't re-plan.
  const today = localDateStr();
  const has = {
    lift: liftSessions.length > 0,
    food: (nutritionLogs?.length ?? 0) > 0,
    water: water.entries.length > 0 || Object.values(water.history).some((oz) => oz > 0),
  };
  const doneToday = {
    lift: liftSessions.some((s) => s.date.slice(0, 10) === today) || gymPlan.lastWorkout?.date === today,
    food: (nutritionLogs || []).some((l) => l.date === today),
    water: water.totalOz > 0,
  };
  const cardKey = JSON.stringify([profile.focus, profile.openedAt, has, doneToday, gymPlan.days, gymPlan.daysChosen, gymPlan.split, gymPlan.lastDone, gymPlan.updatedAt, starterRests(gymPlan, liftSessions)]);
  // The old device-level reminder keys move into the signed-in account's own, once (C9 #3).
  useClaimFlatReminderKeys(rid, ridReady);

  // The plan is built as clock times in the phone's timezone on the day it's made. Coming back to
  // the app in another timezone (a trip), or on a later day, re-plans it (C9 #15). A plain
  // foreground in the same zone on the same day does nothing.
  const [zoneDay, setZoneDay] = useState(currentZoneDay);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') setZoneDay(currentZoneDay());
    });
    return () => sub.remove();
  }, []);

  // Off means nothing is scheduled: a phone whose account signed out or was deleted used to return
  // early here and keep a stale daily check-in forever (C9 #3).
  // On means it's scheduled: sign-out cancels every notification but the account keeps BP ON, so
  // signing back in re-arms it here (S3). scheduleBpReminder cancels first, so a repeat is safe.
  useEffect(() => {
    if (!bpHydrated) return;
    if (!bpReminder) {
      void cancelBpReminder();
      return;
    }
    let live = true; // switched off while the check ran: don't schedule after the cancel
    void hasNotificationPermission().then((ok) => {
      if (live && ok) void scheduleBpReminder(9, 0);
    });
    return () => {
      live = false;
    };
  }, [bpHydrated, bpReminder]);
  useEffect(() => {
    if (ready && !reminderEnabled) void cancelDailyReminder(true);
  }, [ready, reminderEnabled]);

  useEffect(() => {
    if (!ready || !reminderEnabled) return;
    // Debounced: logging a stack writes several doses in a row; plan once.
    const t = setTimeout(async () => {
      // NON-prompting check — this path must never surface a permission prompt.
      const granted = await hasNotificationPermission();
      if (!granted) {
        // Permission was revoked externally — honor the no-lying-toggle
        // invariant: flip the persisted setting off and cancel any stale schedule.
        setReminderEnabled(false);
        await cancelDailyReminder(true);
        return;
      }
      const [h, m] = reminderTime.split(':').map((x) => parseInt(x, 10));
      const hour = Number.isFinite(h) ? h : 9;
      const minute = Number.isFinite(m) ? m : 0;
      const noStack = !protocols || protocols.length === 0;
      const cards = cardPlanFrom({
        focus: profile.focus,
        openedAt: profile.openedAt,
        gymPlan,
        liftSessions,
        has,
        doneToday,
        customExercises,
        lessons: BUNDLED_LESSONS,
        heldPaths: PATHS.filter((p) => p.held).map((p) => p.id),
        // The week-1 lesson reminder opens the same pin lesson Home's Next up shows (IM stack = IM).
        pin: pinLessonFor((protocols || []).flatMap((p) => (p.items || []).map((it) => it.compound)), customCompounds || []),
      });
      // Week-1 lesson days ride along with a plan that names something (a card, or doses on their
      // days). With nothing to name at all, the one daily check-in stays, worded for who they are.
      const base = { hour, minute, discreet, anchor: anchorLead(anchorKey) };
      const dosesOnly = planReminders(protocols, doses, base);
      const plan = cards.order.length || dosesOnly.length ? planReminders(protocols, doses, { ...base, cards }) : dosesOnly;
      await scheduleReminderPlan(plan, { hour, minute, copy: noStack ? CHECK_IN_COPY : NO_STACK_COPY });
      // Everything due today is logged: a pending Snooze has nothing left to remind about.
      if (!openOn(protocols, doses, new Date()).length) await cancelSnooze();
    }, 800);
    return () => clearTimeout(t);
    // setReminderEnabled is stable; everything that changes the plan is listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, reminderEnabled, reminderTime, discreet, anchorKey, doses, protocols, customCompounds, zoneDay, cardKey]);

  return null;
}

// The single app-wide paywall. Rendered inside <RevenueCatProvider>'s subtree so
// it can read visibility from context; any screen opens it via presentPaywall().
// Two sheets, one visible at a time: the shipped one for every lock, and the
// first-dose one (presentPaywall('first-dose'), from lib/useFirstDosePaywall.ts)
// that is built around the entry just logged.
// The Pro welcome: a purchase or restore arms it (lib/usePaywallPurchase.ts) and the
// provider opens it once the entitlement is active, in whatever order those land (C4 #22).
function RootPaywall() {
  const { paywallVisible, dismissPaywall, welcomeVisible, dismissWelcome } = useRevenueCat();
  return (
    <>
      {/* One paywall for every entry point since 10-28: the personal sheet. */}
      <FirstDosePaywall visible={paywallVisible} onClose={dismissPaywall} />
      <ProWelcome visible={welcomeVisible} onClose={dismissWelcome} />
      <OnboardingVerifyOffer />
    </>
  );
}

// Email sign-ups finish onboarding before they have an account, so their onboarding
// Pro sheet waits (lib/useOnboardingPaywall.ts deferUntilVerified): it opens the first
// time they're on Home with a session, once Pro status is known. Renders nothing.
// The 2.5 s wait lets RevenueCat finish logging the new account in (entitlementsKnown
// can still describe the pre-login customer); presentPaywall re-checks Pro when it fires.
function OnboardingVerifyOffer() {
  const { session, profileReady } = useSession();
  const { entitlementsKnown } = useRevenueCat();
  const pathname = usePathname();
  const { verifyPending, offer, defer } = useOnboardingPaywall();
  const router = useRouter();
  // Rule 12: the Pro sheet waits while a Gym workout is live (C9 #29).
  const gymBusy = useGymBusy();
  const { active: touring } = useTourFlags();
  const [firstStep, setFirstStep, firstStepHydrated] = usePendingFirstStep();
  const onHome = pathname === '/';
  // After a first step opens, the Pro sheet waits until they LEAVE Home and come back:
  // 'sent' -> (left Home) 'away' -> (back on Home) cleared. Declared before the offer
  // effect so it updates first in the same commit.
  const hold = useRef<'sent' | 'away' | null>(null);
  useEffect(() => {
    if (hold.current === 'sent' && !onHome) hold.current = 'away';
    else if (hold.current === 'away' && onHome) hold.current = null;
  }, [onHome]);
  // The first-step card they tapped before confirming opens first (audit 11-18 #5). Waits
  // for the profile pull, so StartupGate's own routing can't replace it.
  useEffect(() => {
    if (!firstStepHydrated || !firstStep || !session || !profileReady || !onHome) return;
    hold.current = 'sent';
    setFirstStep('');
    try {
      const to = JSON.parse(firstStep) as Parameters<typeof router.push>[0];
      // The food builder offers Pro when it saves, as it does for everyone else.
      if (to === '/more/nutrition-onboarding') defer();
      setTimeout(() => router.push(to), 60);
    } catch {
      hold.current = null; // a bad value is dropped, never retried
    }
  }, [firstStepHydrated, firstStep, session, profileReady, onHome, setFirstStep, router, defer]);
  useEffect(() => {
    if (!firstStepHydrated || firstStep || hold.current) return;
    // Never over a running tour (it holds its own start while this is pending).
    if (verifyPending && session && entitlementsKnown && onHome && !gymBusy && !touring) offer(2500, 'after_verify');
  }, [firstStepHydrated, firstStep, verifyPending, session, entitlementsKnown, onHome, gymBusy, touring, offer]);
  return null;
}

// Never hold the splash longer than this, even if a token refresh is slow (verifier 11-27).
const SPLASH_MAX_MS = 2000;

function RootLayout() {
  // The splash leaves once its mark has settled AND StartupGate has routed (C4 #25), never
  // later than SPLASH_MAX_MS, so a stuck gate can't trap anyone behind it. On a quick open (C222,
  // returning users) the mark has nothing to settle: the cover waits only on the gate.
  const [splashMin, setSplashMin] = useState(false);
  const [gateDecided, setGateDecided] = useState(false);
  const splashDone = splashMin && gateDecided;
  const endSplash = useCallback(() => setSplashMin(true), []);
  const decide = useCallback(() => setGateDecided(true), []);
  useEffect(() => {
    const t = setTimeout(decide, SPLASH_MAX_MS);
    return () => clearTimeout(t);
  }, [decide]);
  // Hand Sentry the navigator, so every screen change and the app launch become timed
  // traces (slow and frozen frames per screen). Without it Sentry only ever saw errors.
  const navRef = useNavigationContainerRef();
  useEffect(() => {
    if (navRef) sentryNavigation.registerNavigationContainer(navRef);
  }, [navRef]);

  // Geist / Geist Mono — bundled in assets/fonts. Hold behind the native splash
  // until they resolve so text never renders in a fallback face then pops.
  const [fontsLoaded, fontError] = useFonts({
    'Geist-Regular': require('../assets/fonts/Geist-Regular.ttf'),
    'Geist-Bold': require('../assets/fonts/Geist-Bold.ttf'),
    'Geist-Medium': require('../assets/fonts/Geist-Medium.ttf'),
    'Geist-SemiBold': require('../assets/fonts/Geist-SemiBold.ttf'),
    'Geist-ExtraBold': require('../assets/fonts/Geist-ExtraBold.ttf'),
    'Geist-Black': require('../assets/fonts/Geist-Black.ttf'),
    'GeistMono-Regular': require('../assets/fonts/GeistMono-Regular.ttf'),
  });
  if (!fontsLoaded && !fontError) return null;

  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1 }}>
        {/* Keyboard events for every window, Android Modals included (components/SheetKeyboard.tsx, D4). */}
        <KeyboardProvider>
        <SafeAreaProvider>
          <ThemeProvider>
            <AppDataProvider>
              <SessionProvider>
                <RevenueCatProvider>
                <MascotProvider>
                <PandaProvider>
                    <CelebrationProvider>
                      <MoreWheelProvider>
                        <TourProvider>
                          <StatusBar style="light" />
                          {/* RootStack wrapped in flex:1 so the native screen
                              container always fills the column above the
                              fixed-height TabBar — prevents a mis-sized/stale
                              screen from overlapping the tappable area. */}
                          <View style={{ flex: 1 }}>
                            <RootStack />
                            {/* Rest timer (lib/restTimer.ts): floats just above the tab bar on every screen. */}
                            <RestPill floating />
                            {/* Gym Mode live: one pill back in (it stands in for the rest pill). */}
                            <GymPill />
                          </View>
                          <TabBar />
                          <MoreWheelOverlay />
                          {/* Kuma's chat draining back into the corner panda (E5 Fill, lib/flood). */}
                          <FloodHost />
                          {/* Gym Mode (components/gym): a layer over the running app, never a new screen. */}
                          <GymHost />
                          <TourOverlay />
                          {/* First-week, first-open panda line per screen (the tour's other half). */}
                          <FirstOpenTips />
                          <RootPaywall />
                          {/* The app's own confirm / notice sheet and Undo toast (lib/dialogs.ts). */}
                          <UndoHost />
                          <DialogHost />
                          <MilestoneMoments />
                          <LogEvents />
                          <ActivationEvents />
                          <NotificationOpens />
                          <ScreenViews ready={splashDone} />
                          <TrialReminderWatcher />
                          <ReminderAsk />
                          <WelcomeBack />
                          <StreakGuard />
                          <TrialNotice />
                          <ProgressGraceNote />
                          <ProgressCloudSync />
                          <LearnCloudSync />
                          <VialCloudSync />
                          <UpdateNudge ready={splashDone} />
                          <StartupGate onDecided={decide} />
                          <LegacyDataMigration />
                          <ReminderRearm />
                        </TourProvider>
                      </MoreWheelProvider>
                    </CelebrationProvider>
                </PandaProvider>
                </MascotProvider>
                </RevenueCatProvider>
              </SessionProvider>
            </AppDataProvider>
          </ThemeProvider>
        </SafeAreaProvider>
        </KeyboardProvider>
      </GestureHandlerRootView>
      {!splashDone && <Splash onDone={endSplash} />}
    </ErrorBoundary>
  );
}

// Wrap the root so Sentry can capture touch/navigation context with errors.
export default Sentry.wrap(RootLayout);
