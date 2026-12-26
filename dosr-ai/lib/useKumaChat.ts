// Kuma's chat for any screen: the chat page (app/more/assistant.tsx) and Home's Kuma card. The state is shared
// (lib/kumaChat.ts), so a message sent in one shows in the other, with the same consent, daily limit and history.
//
// Consent: the cloud coach sends the message, the history and the tracked data to Anthropic through the
// coach-reply Edge Function. Nothing goes until "I Agree" is granted and loaded; until then the message waits
// (`consentNeeded`) and the screen shows components/KumaConsent.tsx.
import { useCallback, useEffect, useId, useMemo, useState, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { aiAllowed, type AiAnswer } from './aiConsent';
import { track } from './analytics';
import { useAppData, useBodyLogs, useDoses, useFoodLogs, useFoodSetup, useGymSetup, useLiftSessions, usePrefs, useStack } from './AppDataContext';
import { buildCoachReply, buildCoachSuggestions, coachGreeting, type CoachContext, type CoachSuggestion } from './coachReply';
import { deviceTimeZone, localDateStr } from './dates';
import { haptic } from './haptics';
import { createKumaChat, FREE_DAILY_LIMIT, type KumaMessage, type KumaSend, type KumaSendResult, type KumaTurn } from './kumaChat';
import { scopedKey } from './localUserId';
import { useHasTargets, useSafeGoals } from './nutritionPlan';
import { useRevenueCat } from './RevenueCatContext';
import { useSession } from './SessionContext';
import { onPersistentWipe, readPersistentValue, usePersistentState } from './storage';
import { supabase } from './supabase';
import { useStreak } from './useStreak';
import { useToday } from './useToday';

export type { KumaMessage, KumaSendResult } from './kumaChat';

export type KumaChat = {
  /** The greeting alone until they start chatting (its id is 'seed'). */
  messages: KumaMessage[];
  /** A reply is on its way (asked here or on another screen). */
  thinking: boolean;
  /** Clear your text box on 'sent' only: on 'consent' and 'limit' they keep what they typed. */
  send: (text: string) => Promise<KumaSendResult>;
  /** Turned off in Settings: show <KumaChatOff> in place of the text box. Never asked isn't off. */
  off: boolean;
  /** Opens the consent question again; "I Agree" turns the chat back on. */
  turnOn: () => void;
  /** A message sent from THIS screen waits for consent, or turnOn was tapped: show <KumaConsent>. */
  consentNeeded: boolean;
  /** "I Agree": records it and sends the message that waited. */
  acceptConsent: () => Promise<KumaSendResult>;
  /** "Not now": drops the message, sends nothing. */
  dismissConsent: () => void;
  /** Free messages used today. */
  used: number;
  /** Free messages a day. */
  limit: number;
  /** Out of free messages for today. Never true for Pro, or while we don't know yet. */
  capped: boolean;
  /** Hide a reported reply. */
  removeMessage: (id: string) => void;
  /** Starter questions made from their own logs. */
  suggestions: CoachSuggestion[];
};

const chat = createKumaChat(AsyncStorage, localDateStr);
onPersistentWipe(chat.wipe); // account deletion

/** Only the weigh-ins the user typed into DOSR-AI: Health imports carry a `source` (lib/health.ts) and never
 *  leave for the AI coach (Apple's HealthKit rules + the privacy policy, C4 12-10). */
const ownWeights = (ws: { date: string; kg: number; source?: string }[]) => ws.filter((w) => !w.source).map(({ date, kg }) => ({ date, kg }));

/**
 * Ask the coach-reply Edge Function (server-side Anthropic). The reply, or null on any failure: the caller then
 * answers on-device. Never throws.
 *
 * ⚠️ It sends the message, the history and the full CoachContext to a third party, so it's locked here: without
 * this account's yes (aiCoachConsent), or once it's turned off in Settings, nothing is sent.
 */
async function getCloudCoachReply(uid: string, text: string, ctx: CoachContext, history: KumaTurn[]): Promise<string | null> {
  if (!(await aiAllowed('aiCoachConsent', uid))) return null;
  try {
    const { data, error } = await supabase.functions.invoke('coach-reply', {
      // The function runs on an always-UTC server, so it can't derive the user's
      // calendar day itself — "doses today" would be wrong for every non-UTC
      // user. Send the device's local day-key and IANA zone and let it use ours.
      body: {
        message: text,
        history,
        context: ctx,
        localDate: localDateStr(),
        timeZone: deviceTimeZone(),
      },
      timeout: 45_000, // a dead connection falls back like any error instead of 'typing…' forever
    });
    if (error) {
      console.warn('[coach-reply] edge function error:', error.message);
      track('coach_reply', { source: 'offline', reason: 'function_error' });
      return null;
    }
    const reply = (data as { reply?: unknown })?.reply;
    // The server's error is one of its own fixed strings ("daily limit reached", "anthropic 529"…).
    const why = (data as { error?: unknown })?.error;
    if (typeof reply === 'string' && reply.trim().length > 0) {
      // A reply WITH an error is the at-capacity line (global cap): shown, but an outage, not a cloud reply.
      track('coach_reply', typeof why === 'string' ? { source: 'capacity', reason: why.slice(0, 40) } : { source: 'cloud' });
      return reply;
    }
    track('coach_reply', { source: 'offline', reason: typeof why === 'string' ? why.slice(0, 40) : 'no_reply' });
    return null;
  } catch (e) {
    console.warn('[coach-reply] call failed:', e instanceof Error ? e.message : e);
    track('coach_reply', { source: 'offline', reason: 'thrown' });
    return null;
  }
}

// Where a reply came from (competitor research #8, 11-03): 63% of people don't
// trust AI health answers, and "based on YOUR data" is the coach's edge over a
// generic chatbot, so every reply says what it was grounded in.
function basisOf(ctx: CoachContext): string {
  const from = new Date(Date.now() - 13 * 86400000);
  const key = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(from.getDate()).padStart(2, '0')}`;
  const recent = <T extends { date: string }>(xs: T[] | undefined) => (xs || []).filter((x) => (x.date || '') >= key);
  const parts: string[] = [];
  const d = recent(ctx.doses as { date: string }[]).length;
  if (d) parts.push(`${d} dose${d === 1 ? '' : 's'}`);
  const meals = new Set(recent(ctx.nutritionLogs as { date: string }[]).map((x) => x.date)).size;
  if (meals) parts.push(`${meals} day${meals === 1 ? '' : 's'} of meals`);
  const lifts = recent(ctx.liftSessions as { date: string }[]).length;
  if (lifts) parts.push(`${lifts} lift${lifts === 1 ? '' : 's'}`);
  const w = recent(ctx.weights as { date: string }[]).length;
  if (w) parts.push(`${w} weigh-in${w === 1 ? '' : 's'}`);
  return parts.length ? `Based on your last 14 days: ${parts.join(' · ')}` : 'Log a few days and answers get personal.';
}

export function useKumaChat(): KumaChat {
  const { userName } = useAppData();
  const { doses } = useDoses();
  const { protocols } = useStack();
  const { weights } = useBodyLogs();
  const { customExercises } = useGymSetup();
  const { unitSystem } = usePrefs();
  const { demographics } = useFoodSetup();
  const nutritionGoals = useSafeGoals();
  const { nutritionLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
  // No goals sent until they're theirs: the coach must never coach to the app's defaults (11-18).
  const hasTargets = useHasTargets();
  const { streak } = useStreak();
  const { session } = useSession();
  const uid = session?.user?.id ?? '';
  const { isPro, entitlementsKnown, presentPaywall } = useRevenueCat();
  // Stored per account under dosr_, so deleting the account wipes it and a re-created one is asked again.
  const consentKey = scopedKey('aiCoachConsent', uid);
  const [granted, setGranted, consentLoaded] = usePersistentState<AiAnswer>(consentKey, null);
  const off = !!uid && consentLoaded && granted === false;
  const [turningOn, setTurningOn] = useState(false);
  const today = useToday();
  const owner = useId();

  const state = useSyncExternalStore(
    useCallback((fn: () => void) => chat.subscribe(uid, fn), [uid]),
    () => chat.state(uid),
  );
  // Leaving the screen, or switching account, with the question open is a "Not now".
  useEffect(() => () => chat.dismiss(uid, owner), [uid, owner]);

  // Everything the coach knows about them.
  const ctx = useMemo<CoachContext>(
    () => ({
      userName,
      protocols,
      doses,
      weights: ownWeights(weights),
      liftSessions,
      customExercises,
      nutritionLogs,
      nutritionGoals: hasTargets ? nutritionGoals : null,
      streak,
      demographics,
      unitSystem,
    }),
    [userName, protocols, doses, weights, liftSessions, customExercises, nutritionLogs, nutritionGoals, streak, demographics, unitSystem, hasTargets],
  );
  const suggestions = useMemo(() => buildCoachSuggestions(ctx), [ctx]);
  const [opened] = useState(() => Date.now() - 60000);
  const seed = useMemo<KumaMessage>(() => ({ id: 'seed', role: 'assistant', text: coachGreeting(userName), ts: opened }), [userName, opened]);
  // Not started yet: the greeting follows their name as it loads.
  const messages = useMemo(() => {
    const m = state.messages;
    return !m.length || (m.length === 1 && m[0].id === 'seed') ? [seed] : m;
  }, [state.messages, seed]);

  const how: KumaSend = {
    owner,
    isPro,
    entitlementsKnown,
    seed,
    reply: async (text, history) => {
      // On any failure the on-device reply answers, so there is never an error bubble or an empty reply.
      const cloud = await getCloudCoachReply(uid, text, ctx, history);
      return { text: cloud ?? buildCoachReply(text, ctx), ...(cloud === null ? { local: true } : {}), basis: basisOf(ctx) };
    },
    onSent: () => haptic('light'),
    onLimit: () => presentPaywall(),
  };
  const used = state.count.date === today ? state.count.count : 0;

  return {
    messages,
    thinking: state.thinking,
    // Not loaded yet: read it first, so someone who already agreed isn't asked again.
    send: async (text) => chat.send(uid, text, (consentLoaded ? granted : await readPersistentValue<AiAnswer>(consentKey, null)) === true, how),
    off,
    turnOn: () => {
      haptic('light');
      setTurningOn(true);
    },
    consentNeeded: (state.waiting[owner] !== undefined || (off && turningOn)) && !(consentLoaded && granted),
    acceptConsent: () => {
      haptic('success');
      setGranted(true);
      setTurningOn(false);
      return chat.accept(uid, how);
    },
    dismissConsent: () => {
      setTurningOn(false);
      chat.dismiss(uid, owner);
    },
    used,
    limit: FREE_DAILY_LIMIT,
    capped: entitlementsKnown && !isPro && used >= FREE_DAILY_LIMIT,
    removeMessage: (id) => chat.remove(uid, id),
    suggestions,
  };
}
