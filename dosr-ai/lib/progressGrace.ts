// Progress grace week (E7, his call C12, 12-14): Progress was free in 1.0.x and is Pro from 1.1. An
// account that had it free gets, on its first 1.1 open, one note ("Progress is now part of Pro…") and 7
// more days of Progress, from that open. Progress only: every other Pro gate is untouched, and nothing
// pretends to be a RevenueCat purchase.
//
// Who qualifies, without a release date baked in: an account first seen by 1.1 while its 7-day reverse
// trial (lib/proTrial.ts, D20) is still running is a 1.1 account (or nearly new), and is marked 'none':
// the trial already shows it Progress. A subscriber is marked 'none' too. An account first seen with
// neither had Progress free on 1.0.x: its grace starts now.
//
// Stored once per account in the server's user_metadata.progress_grace (ISO start, or 'none'), the same
// place onboarding keeps its flag (lib/onboardingFlag.ts): it comes with every session, so a reinstall
// keeps it and never starts a second week. A local copy covers the time before that write lands.
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { usePersistentState } from './storage';
import { scopedKey, useLocalUserId } from './localUserId';
import { useSession } from './SessionContext';

export const PROGRESS_GRACE_DAYS = 7;
const DAY = 86_400_000;
export type GraceMark = string | null; // ISO start, 'none', or null (not decided yet)

/** The grace's end for a mark, or 0 when there is none. */
export function graceEnd(mark: GraceMark): number {
  if (!mark || mark === 'none') return 0;
  const t = Date.parse(mark);
  return Number.isFinite(t) ? t + PROGRESS_GRACE_DAYS * DAY : 0;
}

/** This account's mark: the server's when it has one, else this device's copy. */
export function useGraceMark() {
  const { session } = useSession();
  const { userId, hydrated: userHydrated } = useLocalUserId();
  const [local, setLocal, localHydrated] = usePersistentState<GraceMark>(scopedKey('progressGrace', userId), null);
  const raw = session?.user?.user_metadata?.progress_grace;
  const server: GraceMark = typeof raw === 'string' ? raw : null;
  return { mark: server ?? local, server, setLocal, hydrated: userHydrated && localHydrated };
}

/** Progress still open on a free account through its grace week. Re-checked on each return to the app. */
export function useProgressGrace(): { active: boolean; endsAt: number } {
  const { mark } = useGraceMark();
  const endsAt = graceEnd(mark);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') setNow(Date.now()); });
    const t = endsAt > now ? setTimeout(() => setNow(Date.now()), Math.min(endsAt - now + 1000, 2 ** 31 - 1)) : null;
    return () => { sub.remove(); if (t) clearTimeout(t); };
  }, [endsAt, now]);
  return { active: endsAt > now, endsAt };
}
