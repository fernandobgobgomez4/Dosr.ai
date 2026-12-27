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
import { useSegments } from 'expo-router';
import PostHog from 'posthog-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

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

/**
 * Where the one root Pro sheet was opened from. The automatic offers name their moment
 * (onboarding's three, the first dose, a milestone); 'lock' = a tap on a Pro lock or See Pro;
 * 'preview' = Settings' dev preview; 'unknown' = a purchase with no sheet open.
 */
export type PaywallPlacement =
  | 'after_first_log' // 'after_deal' (leaving The Deal) until 12-03, queue #49 B
  | 'no_log_48h'
  | 'after_food_plan'
  | 'after_verify'
  | 'plan_rows' // a tap on Your plan's "Pro adds to this plan" (12-06, paywall-after-plan lab, option B)
  | 'after_plan' // right after Your plan, soft (onboarding v2, E6 / C91, 12-17)
  | 'first_dose'
  | 'milestone_meal'
  | 'milestone_workout'
  | 'milestone_pr'
  | 'milestone_protein'
  | 'lock'
  | 'trial_row' // Settings' "Pro free · N days left" row (D20 reverse trial)
  | 'trial_notice' // the one notice near the trial's end
  | 'kuma_vault' // a Pro outfit's "Unlock with Pro" in Kuma's suit vault (E35)
  | 'progress' // Progress on a free account: the Pro card's button or the dimmed rows under it (E3, C7)
  | 'progress_card' // Progress on a free account: a shelf tapped (E3)
  | 'preview'
  | 'unknown';

/** Why an automatic Pro offer that was due didn't show. */
export type PaywallSkipReason =
  | 'pro_unknown' // the entitlement wasn't known yet (cold start), and a miss is a miss
  | 'already_pro'
  | 'workout_live' // design gate 12: nothing pops up mid-workout
  | 'daily_budget' // today's one automatic sheet was already spent (lib/autoPaywall.ts)
  | 'tour' // the first-run tour was running
  | 'sheet_open'; // the paywall or the Pro welcome was already on screen

/** Why a coach reply was reported (components/CoachReportSheet). */
export type CoachReportReason = 'unsafe' | 'offensive' | 'other';

/** A tapped notification's kind, for notification_opened. Fixed labels only. */
export type NotificationKind =
  | 'dose' | 'dose_snooze' | 'water' | 'vial' | 'bp' | 'trial' | 'streak' | 'rest' | 'royal'
  | 'card_lift' | 'card_food' | 'card_water' | 'lesson' | 'update_nudge' | 'push' | 'other';

type Events = {
  // Which screen is up (E6, 12-13), so a funnel can show where people leave. `screen` is the route's
  // file pattern ('learn/[id]', 'more/food', 'home'), never an id or a value, or a big sheet that acts
  // as a screen ('sheet/gym_mode', 'sheet/log_dose', 'sheet/kuma_closet'). Sent once per change.
  screen_view: { screen: string };
  onboarding_step: { step: string; index: number };
  // Onboarding v2 (E6, C99): each screen as it comes on (its id, its place in their flow, its chapter
  // 0-3 or null), and each one answered (skipped = Skip took it, with defaults). Never an answer.
  // first_open (E13, C26): true only on this install's first launch (firstOpen() below), so a returning
  // person seeing the intro again isn't read as a new person who dropped.
  onboarding_step_viewed: { step: string; index: number; chapter: number | null; first_open: boolean };
  // Each onboarding screen as it's left (E13): how long it was up, and how it was left. next/back = another
  // screen; away = onboarding itself was left (Sign in, into the app); background = the app went to the
  // background (a bounce shows as this with no later step). The clock restarts when they come back.
  onboarding_step_left: { step: string; index: number; ms_on_screen: number; to: 'next' | 'back' | 'away' | 'background' };
  // The intro's "I already have an account · Sign in" tapped (E13): a returning person, not a drop-off.
  intro_sign_in_tapped: { first_open: boolean };
  onboarding_step_answered: { step: string; skipped: boolean };
  // Save your plan's "Not now" (C92): into the app with the plan kept on this phone.
  save_plan_skipped: undefined;
  // Home's one "Save your progress" card for an anonymous account a week in (C110).
  save_progress_nudge: { action: 'save' | 'later' };
  // First-open questions (onboarding v2 moved them out of setup): which one, and answered or put off.
  first_open_ask: { ask: 'food' | 'lift' | 'where' | 'cmpd'; result: 'answered' | 'later' };
  onboarding_done: undefined;
  paywall_shown: { variant: string; placement: PaywallPlacement };
  // step = the trial flow's step on screen when they closed it (0 safety, 1 reminder, 2 plans;
  // -1 = the sheet never reported one). A close that comes with a purchase is not sent.
  paywall_closed: { variant: string; placement: PaywallPlacement; step: number };
  // An automatic offer that was due but didn't open, and why. Once per placement + reason per run.
  paywall_skipped: { placement: PaywallPlacement; reason: PaywallSkipReason };
  // Where the once-per-account onboarding Pro sheet opened (queue #49, so PostHog can measure the
  // placement): right after their first log (12-03, option B; 'after_deal' before that), on a Home
  // 48 hours after The Deal with no log, after the food builder saves, or on the first Home after an
  // email confirm. Fires alongside paywall_shown { variant: 'onboarding' }.
  onboarding_paywall: { placement: 'after_first_log' | 'no_log_48h' | 'after_food_plan' | 'after_verify' | 'plan_rows' | 'after_plan' };
  // variant + placement = the sheet that was open when they bought ('unknown' if none was).
  purchase: { result: 'ok' | 'cancelled' | 'failed'; plan: string; variant: string; placement: PaywallPlacement };
  // A plan's buy button tapped, before the store's own sheet (D20): started vs purchase = the store's drop.
  purchase_started: { plan: string; variant: string; placement: PaywallPlacement; step: number };
  // The reverse trial's end notice (D20): shown, and what they tapped.
  trial_notice: { action: 'shown' | 'keep_pro' | 'dismiss' };
  // How onboarding ended: the first-step card, Go to Home, or the food builder; skipped = header Skip used.
  onboarding_exit: { to: 'first_step' | 'home' | 'account'; skipped: boolean };
  // The first log on Your plan (E3, C133): its sheet opened, a log made, or Later tapped. card = the
  // lead card (dose, lift, food, water).
  onboarding_first_log_opened: { card: 'dose' | 'lift' | 'food' | 'water' };
  onboarding_first_log: { card: 'dose' | 'lift' | 'food' | 'water' };
  onboarding_first_log_skipped: { card: 'dose' | 'lift' | 'food' | 'water' };
  // "Save your plan" opened on Your plan (12-06): what they tapped that asked for the account.
  save_plan_shown: { from: 'first_step' | 'home' | 'pro' };
  // The trial flow's steps (0 safety, 1 reminder, 2 plans) as they're reached.
  paywall_step: { step: number };
  // Each paywall screen as it comes on screen (D20): step 0 safety, 1 reminder, 2 plans; stepped = the
  // three-step trial flow (false = straight to the plain plans sheet, step 2).
  paywall_view: { variant: string; placement: PaywallPlacement; step: number; stepped: boolean };
  restore: { result: 'ok' | 'none' | 'cancelled' | 'failed' };
  // Account created / signed in (C4 #23): which screen, which way in, how it ended. No address, ever.
  auth: { screen: 'sign_up' | 'sign_in' | 'save_plan' | 'save_progress'; method: 'email' | 'apple' | 'google' | 'anonymous'; result: 'ok' | 'cancelled' | 'failed' };
  // source 'onboarding' = made from Your plan's first-log button (E3), so the funnel can see its lift.
  // first (E6, 12-27) = this account's first log of any kind, sent once. A drink counts each time one is
  // logged. Gym Mode sends one lift per set and one for the lift itself, so lifts read high: count people.
  log_added: { kind: 'dose' | 'lift' | 'meal' | 'water'; source?: 'onboarding'; first?: true };
  // A logger came up (E6, 12-27), so a log started and dropped can be told from one never tried. source =
  // the route file pattern it opened on ('home', 'onboarding', 'more/food'), or 'hand' = a card tapped on
  // Home. Not sent for editing an old log. Gym Mode has gym_mode { start }.
  log_opened: { kind: 'dose' | 'food' | 'lift' | 'water'; source: string };
  // The tour (E6, 12-27): started by itself or from Settings (coming back to it isn't a new start), read to
  // the end, or stopped at a note: closed with its X, or left alone until it went by itself.
  tour_started: { from: 'auto' | 'settings' };
  tour_done: undefined;
  tour_skipped: { step: number; how: 'close' | 'idle' };
  // Profile › Send feedback tapped (the mail app may or may not open).
  feedback_opened: undefined;
  // A coach reply reported (Apple 1.2 / Play AI content): the reply's id (a timestamp) + the reason. Never the text.
  coach_report: { reply: string; reason: CoachReportReason };
  // Each Kuma reply (E1): from the cloud, or the offline coach because the cloud failed, and why
  // (a fixed code or the server's fixed error string). Never the message or the reply.
  // 'capacity' = the server's all-users daily cap was hit; the user saw its "at capacity" line.
  coach_reply: { source: 'cloud' | 'offline' | 'capacity'; reason?: string };
  // A compound's "how often" picked where it was added (components/stacks/HowOften). freq is one of
  // the fixed labels (Daily, Every other day, 2x a week, Weekly), never the compound.
  schedule_set: { source: 'onboarding' | 'library' | 'home'; freq: string };
  // This phone filed a new push token (lib/pushToken.ts). Platform only, never the token.
  push_registered: { platform: 'ios' | 'android' };
  // Creator codes (D1, 12-17): a live code typed on the welcome screen ('entered'), then filed on the
  // account ('filed'). The code is a creator's public marketing label (ALEX), not a health value.
  // 'redeem_sheet' = Apple's offer-code sheet opened for it (iOS); 'play_offer' = the creator's Play offer found (Android).
  creator_code: { result: 'entered' | 'filed' | 'redeem_sheet' | 'play_offer'; code: string };
  // Activation (D7, his C119; lib/activation.ts): once per account, worked out on the phone from its own
  // logs. two_day = logs on 2 different days within the first 3 (the main number); setup = a first log
  // and a reminder on within 24 hours; 3of7 = logs on 3 of the first 7 days. days_since_install: 0 = install day.
  activated_two_day: { days_since_install: number };
  activated_setup: { days_since_install: number };
  activated_3of7: { days_since_install: number };
  // A store free trial began (D7): sent with purchase { ok } when the bought plan's entitlement comes back
  // in its free trial period (RevenueCat periodType TRIAL; a paid intro price is not a trial). The app's own 7-day reverse trial
  // (lib/proTrial) is not this; it starts with the account.
  trial_started: { plan: string; period_type: 'TRIAL'; placement: PaywallPlacement };
  // A Learn lesson read to its end for the first time (lib/learn/progress markRead). family = its home
  // (dose / lift / food / water), never the lesson id: a compound lesson's id says what they take.
  // has_action = it also asks them to do something. A reinstall before Learn's cloud copy lands can send a re-read again.
  lesson_completed: { family: 'dose' | 'lift' | 'food' | 'water'; has_action: boolean };
  // A notification tapped (lib/activation's NotificationOpens): which kind, from its id prefix or data.
  // action = the button pressed ('open' for the notification itself, 'log', 'snooze').
  notification_opened: { kind: NotificationKind; action: 'open' | 'log' | 'snooze' | 'other' };
  // The App Store / Play rating sheet was asked for (lib/reviewPrompt): which happy moment. The store
  // may still decide not to show it; this is the ask.
  review_prompt_shown: { moment: 'pr' | 'first-week' | 'good-week' };
  gym_mode: { action: 'start' | 'finish' | 'end_early' | 'end_empty' | 'swap' | 'split_saved' | 'undo_set' | 'reorder_today' | 'reorder_plan' | 'fix_set' | 'level_set'; level?: 0 | 1 | 2 };
};

export function track<E extends keyof Events>(event: E, ...props: Events[E] extends undefined ? [] : [Events[E]]) {
  client?.capture(event, props[0]);
}

// ── First open (E13, C26) ───────────────────────────────────────────────────
// True for the whole of this install's first launch, false on every launch after. A device-level
// marker outside the dosr_ prefix, so signing out or deleting the account (which wipes dosr_ keys)
// doesn't make the next launch look like a new install. A phone already holding dosr_ keys when the
// marker is missing is an update from a build before this one: not a first open. Started at import,
// before any screen has written a key. Known limit: Android's auto backup can restore the marker on a
// reinstall, so that reinstall reads as a returning launch.
const LAUNCHED_KEY = 'analytics:launched_v1';
const firstOpenP: Promise<boolean> = client
  ? (async () => {
      try {
        // One read decides both: the marker, and whether an older build left keys behind.
        const keys = await AsyncStorage.getAllKeys();
        if (keys.includes(LAUNCHED_KEY)) return false;
        const updated = keys.some((k) => k.startsWith('dosr_'));
        await AsyncStorage.setItem(LAUNCHED_KEY, '1');
        return !updated;
      } catch {
        return false;
      }
    })()
  : Promise.resolve(false);
export function firstOpen(): Promise<boolean> {
  return firstOpenP;
}

// ── The open paywall ────────────────────────────────────────────────────────
// One root sheet (app/_layout.tsx), so one open paywall at a time: RevenueCatContext sets it on
// open and clears it on close, the sheet reports its step, and purchase / paywall_closed read it.
type OpenPaywall = { variant: string; placement: PaywallPlacement; step: number };
let openPaywall: OpenPaywall | null = null;
export function setOpenPaywall(p: { variant: string; placement: PaywallPlacement } | null) {
  // A second open while the sheet is up (a milestone timer over a lock tap) keeps the step
  // already reached, or the close/purchase would read -1 for someone on the plans step.
  openPaywall = p ? { ...p, step: openPaywall?.step ?? -1 } : null;
}
export function setOpenPaywallStep(step: number) {
  if (openPaywall) openPaywall.step = step;
}
export function getOpenPaywall(): OpenPaywall {
  return openPaywall ?? { variant: 'unknown', placement: 'unknown', step: -1 };
}

// Once per decision: the same placement skipped for the same reason is sent once per app run,
// so a hook that re-checks on a re-render can't flood PostHog.
const skipsSent = new Set<string>();
export function trackPaywallSkip(placement: PaywallPlacement, reason: PaywallSkipReason) {
  const key = `${placement}:${reason}`;
  if (skipsSent.has(key)) return;
  skipsSent.add(key);
  track('paywall_skipped', { placement, reason });
}

// Supabase user id only (a random uuid, no email). Reset only after a real sign-out, so the
// anonymous onboarding events and the account that follows stay one person.
let identified: string | null = null;
export function identifyUser(userId: string | null) {
  if (!client || userId === identified) return;
  if (userId) client.identify(userId);
  else if (identified) {
    client.reset();
    skipsSent.clear(); // the next account's skips are its own decisions
  }
  identified = userId;
}

// Creator codes (D1): every event from here on carries the creator's code, so any funnel can be
// split by creator (PostHog: breakdown by the event property creator_code). Cleared by reset() on
// sign-out; lib/creatorCode.ts sets it again for an account that has one.
export function setCreatorProperty(code: string) {
  void client?.register({ creator_code: code });
}

// ── log_added ────────────────────────────────────────────────────────────────
// Where the next logs come from, while a screen other than the app's own log buttons has a log sheet up
// (onboarding's first log, E3). null = the usual places. Read as each log lands.
let logSource: 'onboarding' | null = null;
export function setLogSource(s: 'onboarding' | null) {
  logSource = s;
}

// Has this account logged anything before? null = not known yet, and a first is never claimed on a guess.
// lib/logEvents keeps it: from the account's own logs, and a flag so deleting a log can't make a second first.
let loggedBefore: boolean | null = null;
export function setLoggedBefore(v: boolean | null) {
  loggedBefore = v;
}
export function trackLogAdded(kind: Events['log_added']['kind']) {
  const first = loggedBefore === false;
  loggedBefore = true;
  track('log_added', { kind, ...(logSource ? { source: logSource } : null), ...(first ? { first } : null) });
}

// ── log_opened (E6, 12-27) ───────────────────────────────────────────────────
// The card tap and its sheet are two moments (the card is measured, then its sheet mounts), so the tap
// leaves a note that the next logger to mount picks up. It goes stale: a tap can open Gym Mode instead.
const HAND_MS = 1500;
let handAt = 0;
/** One of Home's cards was tapped. */
export function logOpenedFromHand() {
  handAt = Date.now();
}
// Loggers on screen by kind: one that opens inside another (One lift in the lift card) isn't a second open.
const loggersUp = new Map<string, number>();
/** Call at the top of a logger: it counts as opened when it mounts. `on` false = not a new log (an edit). */
export function useLogOpened(kind: Events['log_opened']['kind'], on = true) {
  const screen = screenFromSegments(useSegments());
  const send = () => {
    const source = Date.now() - handAt < HAND_MS ? 'hand' : screen;
    handAt = 0;
    track('log_opened', { kind, source });
  };
  const opened = useRef(send);
  opened.current = send;
  useEffect(() => {
    if (!on) return;
    const up = loggersUp.get(kind) ?? 0;
    loggersUp.set(kind, up + 1);
    if (!up) opened.current();
    return () => {
      loggersUp.set(kind, (loggersUp.get(kind) ?? 1) - 1);
    };
  }, [kind, on]);
}

// ── Screen views (E6, 12-13) ────────────────────────────────────────────────
// The route comes from useSegments, which gives the route FILE pattern ('[id]', not the id), with
// groups like '(tabs)' and 'index' dropped. A big sheet that acts as a screen covers the route while
// it's mounted; when it closes, the route under it is sent again (that's where they went back to).
// The paywall has its own paywall_view events, so it isn't one of these.
// Nothing is sent until the startup gate has put them on their first real screen: the app always
// starts on Home under the splash, so without the wait every new install would "reach Home" first.
export type SheetScreen = 'gym_mode' | 'log_dose' | 'kuma_closet';
let screensReady = false;
let routeScreen = '';
const openSheets: SheetScreen[] = [];
let lastScreen = '';
function sendScreen() {
  const top = openSheets[openSheets.length - 1];
  const screen = top ? `sheet/${top}` : routeScreen;
  if (!screensReady || !screen || screen === lastScreen) return;
  lastScreen = screen;
  track('screen_view', { screen });
}
/** 'learn/[id]' for /learn/sets-reps-rest, 'home' for the Home tab. */
export function screenFromSegments(segments: readonly string[]): string {
  const parts = segments.filter((p) => !(p.startsWith('(') && p.endsWith(')')) && p !== 'index');
  return parts.length ? parts.join('/') : 'home';
}
/** Mounted once in the root layout. `ready` = the launch splash is done (the gate has routed them). */
export function ScreenViews({ ready }: { ready: boolean }) {
  const screen = screenFromSegments(useSegments());
  useEffect(() => {
    if (!ready) return;
    screensReady = true;
    routeScreen = screen;
    sendScreen();
  }, [screen, ready]);
  return null;
}
/** Call at the top of a sheet that acts as a screen; it counts as open while mounted. */
export function useSheetView(name: SheetScreen) {
  useEffect(() => {
    openSheets.push(name);
    sendScreen();
    return () => {
      const i = openSheets.lastIndexOf(name);
      if (i >= 0) openSheets.splice(i, 1);
      // A tick later, so a close that also navigates (Kuma's "Ask") sends the new screen, not the old one.
      setTimeout(sendScreen, 0);
    };
  }, [name]);
}
