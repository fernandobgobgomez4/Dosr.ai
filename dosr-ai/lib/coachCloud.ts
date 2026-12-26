// Kuma's one route to the cloud, locked on this account's yes. lib/foodAi.check.ts tests the lock.
import { aiAllowed } from './aiConsent';
import { track } from './analytics';
import type { CoachContext } from './coachReply';
import { deviceTimeZone, localDateStr } from './dates';
import type { KumaTurn } from './kumaChat';
import { supabase } from './supabase';

/**
 * Ask the coach-reply Edge Function (server-side Anthropic). The reply, or null on any failure: the caller then
 * answers on-device. Never throws.
 *
 * ⚠️ It sends the message, the history and the full CoachContext to a third party, so it's locked here: without
 * this account's yes (aiCoachConsent), or once it's turned off in Settings, nothing is sent.
 */
export async function getCloudCoachReply(uid: string, text: string, ctx: CoachContext, history: KumaTurn[]): Promise<string | null> {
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
