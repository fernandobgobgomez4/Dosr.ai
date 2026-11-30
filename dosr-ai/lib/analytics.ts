// Product analytics (PostHog, 11-16). Answers "where do people drop out of onboarding, who
// sees the paywall, who comes back on day 1 and day 7". Sentry stays the crash tool.
//
// PRIVACY RULE: events carry a fixed name and a few fixed labels, never a health value. No
// compound, dose, food, weight, note, photo or free text, ever. The Events type below is the
// allowlist: adding a property means adding it there, on purpose. No session replay, no
// touch autocapture, no crash capture (Sentry owns that), no IP-based location.
//
// No key (dev, web, a build without EXPO_PUBLIC_POSTHOG_KEY) = every call is a no-op.
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import PostHog from 'posthog-react-native';
import { useAppData } from './AppDataContext';

const KEY = process.env.EXPO_PUBLIC_POSTHOG_KEY;
const HOST = process.env.EXPO_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com';

const client =
  KEY && Platform.OS !== 'web' && !__DEV__
    ? new PostHog(KEY, {
        host: HOST,
        captureAppLifecycleEvents: true, // Application Opened / Installed / Updated = retention
        enableSessionReplay: false,
        errorTracking: { autocapture: false },
        disableGeoip: true,
        preloadFeatureFlags: false,
      })
    : null;

/** Why a coach reply was reported (components/CoachReportSheet). */
export type CoachReportReason = 'unsafe' | 'offensive' | 'other';

type Events = {
  onboarding_step: { step: string; index: number };
  onboarding_done: undefined;
  paywall_shown: { variant: string };
  paywall_closed: undefined;
  // Where the once-per-account onboarding Pro sheet opened (queue #49, so PostHog can measure the
  // placement): right after The Deal, after the food builder saves, or on the first Home after an
  // email confirm. Fires alongside paywall_shown { variant: 'onboarding' }.
  onboarding_paywall: { placement: 'after_deal' | 'after_food_plan' | 'after_verify' };
  purchase: { result: 'ok' | 'cancelled' | 'failed'; plan: string };
  // How onboarding ended: the first-step card, Go to Home, or the food builder; skipped = header Skip used.
  onboarding_exit: { to: 'first_step' | 'home' | 'food_builder'; skipped: boolean };
  // The trial flow's steps (0 safety, 1 reminder, 2 plans) as they're reached.
  paywall_step: { step: number };
  restore: { result: 'ok' | 'none' | 'cancelled' | 'failed' };
  // Account created / signed in (C4 #23): which screen, which way in, how it ended. No address, ever.
  auth: { screen: 'sign_up' | 'sign_in'; method: 'email' | 'apple' | 'google'; result: 'ok' | 'cancelled' | 'failed' };
  log_added: { kind: 'dose' | 'lift' | 'meal' };
  // Profile › Send feedback tapped (the mail app may or may not open).
  feedback_opened: undefined;
  // A coach reply reported (Apple 1.2 / Play AI content): the reply's id (a timestamp) + the reason. Never the text.
  coach_report: { reply: string; reason: CoachReportReason };
  // A compound's "how often" picked where it was added (components/stacks/HowOften). freq is one of
  // the fixed labels (Daily, Every other day, 2x a week, Weekly), never the compound.
  schedule_set: { source: 'onboarding' | 'library' | 'home'; freq: string };
  // This phone filed a new push token (lib/pushToken.ts). Platform only, never the token.
  push_registered: { platform: 'ios' | 'android' };
  gym_mode: { action: 'start' | 'finish' | 'end_early' | 'end_empty' | 'swap' | 'split_saved' | 'undo_set' | 'reorder_today' | 'reorder_plan' };
};

export function track<E extends keyof Events>(event: E, ...props: Events[E] extends undefined ? [] : [Events[E]]) {
  client?.capture(event, props[0]);
}

// Supabase user id only (a random uuid, no email). Reset only after a real sign-out, so the
// anonymous onboarding events and the account that follows stay one person.
let identified: string | null = null;
export function identifyUser(userId: string | null) {
  if (!client || userId === identified) return;
  if (userId) client.identify(userId);
  else if (identified) client.reset();
  identified = userId;
}

// ── log_added ────────────────────────────────────────────────────────────────
// Same rule as MilestoneMoments: every log id carries the moment it was made, so a log only
// counts when it was made on this phone after launch settled. Logs pulled down from the
// account (sign-in, coming back to the app) are history, not the user logging.
const SETTLE_MS = 4000;
const madeAt = (id: string | number) => Number(/\d{13}/.exec(String(id))?.[0] ?? 0);

export function useLogEvents() {
  const { doses, liftSessions, nutritionLogs, hydrated } = useAppData();
  const readyAt = useRef(0);
  const sent = useRef(new Set<string>());
  useEffect(() => {
    if (!client) return;
    const t = setTimeout(() => (readyAt.current = Date.now()), SETTLE_MS);
    return () => clearTimeout(t);
  }, []);

  const scan = (kind: Events['log_added']['kind'], ids: (string | number)[]) => {
    if (!client || !hydrated || !readyAt.current) return;
    for (const id of ids) {
      const key = `${kind}:${id}`;
      if (sent.current.has(key) || madeAt(id) < readyAt.current) continue;
      sent.current.add(key);
      track('log_added', { kind });
    }
  };
  // Keyed on length: an edit never adds a log, and a delete needs no event.
  /* eslint-disable react-hooks/exhaustive-deps */
  useEffect(() => scan('dose', doses.map((d) => d.id)), [doses.length, hydrated]);
  useEffect(() => scan('lift', liftSessions.map((s) => s.id)), [liftSessions.length, hydrated]);
  useEffect(() => scan('meal', nutritionLogs.map((l) => l.id)), [nutritionLogs.length, hydrated]);
  /* eslint-enable react-hooks/exhaustive-deps */
}

/** Mounted once in the root layout, inside AppDataProvider. Renders nothing. */
export function LogEvents() {
  useLogEvents();
  return null;
}
