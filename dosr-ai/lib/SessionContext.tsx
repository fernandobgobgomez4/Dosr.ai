// Session + profile sync provider.
//
// Owns the Supabase auth session and the local-first profile mirror:
//   • Tracks the session (getSession + onAuthStateChange).
//   • On login, pulls the profile row and hydrates AppDataContext (only
//     overwriting local fields the cloud actually has — blank cloud values
//     never wipe local ones, so a fresh sign-up's just-typed handle survives).
//   • Mirrors local profile edits up to Supabase, debounced, with an
//     echo-guard so the pull doesn't immediately bounce back as a push.
//
// Exposes { session, loaded, profileReady } for the startup gate so it can
// wait for the session to resolve + the profile to hydrate before deciding
// where to route (prevents a signed-in returning user being bounced to
// sign-up on a fresh device).
import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import * as Linking from 'expo-linking';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { useAppData } from './AppDataContext';
import { pullProfile, pushProfile } from './profileSync';
import { createSessionFromUrl } from './authDeepLink';

type SessionValue = {
  session: Session | null;
  loaded: boolean; // auth session has resolved at least once
  profileReady: boolean; // profile pulled (or there's no session to pull)
  // True once the signed-in user's email is verified. False while a session
  // exists but the email is still unconfirmed. (No session → false.)
  emailConfirmed: boolean;
  // Re-fetch the session from Supabase — used to pick up an email
  // confirmation the user just completed in their inbox.
  refreshSession: () => void;
};

const SessionContext = createContext<SessionValue>({
  session: null,
  loaded: false,
  profileReady: false,
  emailConfirmed: false,
  refreshSession: () => {},
});

export const useSession = () => useContext(SessionContext);

const PUSH_DEBOUNCE_MS = 600;

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const {
    username,
    userName,
    nickname,
    bio,
    profilePic,
    usernameLastChanged,
    hydrated,
    setUsername,
    setUserName,
    setNickname,
    setBio,
    setProfilePic,
    setUsernameLastChanged,
  } = useAppData();

  const [session, setSession] = useState<Session | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [profileReady, setProfileReady] = useState(false);

  // Snapshot of the last synced profile (JSON). The push effect skips when the
  // current values match this, so a pull-then-rerender doesn't echo a push.
  const snapshotRef = useRef('');

  // ── Track the auth session ────────────────────────────────────────────────
  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setLoaded(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setLoaded(true);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // ── Auth deep links (standalone builds) ───────────────────────────────────
  // The verification link in confirmation emails opens the app via the
  // `dosrai://auth-callback#access_token=…` deep link. setSession() inside
  // createSessionFromUrl then fires onAuthStateChange, which the effect above
  // picks up — so no extra session plumbing is needed here.
  const incomingUrl = Linking.useURL();
  useEffect(() => {
    if (!incomingUrl) return;
    createSessionFromUrl(incomingUrl).catch((e: unknown) => {
      const msg = e instanceof Error ? e.message : String(e);
      console.warn('[auth] deep-link sign-in failed:', msg);
    });
  }, [incomingUrl]);

  const userId = session?.user?.id ?? null;

  // ── Pull profile on login ─────────────────────────────────────────────────
  useEffect(() => {
    if (!userId) {
      // No session — nothing to pull; the gate can proceed on local state.
      setProfileReady(true);
      snapshotRef.current = '';
      return;
    }
    let active = true;
    setProfileReady(false);
    (async () => {
      const p = await pullProfile(userId);
      if (!active) return;
      if (p) {
        // Only overwrite local fields the cloud actually populated.
        if (p.username) setUsername(p.username);
        if (p.fullName) setUserName(p.fullName);
        if (p.nickname) setNickname(p.nickname);
        if (p.bio) setBio(p.bio);
        if (p.avatarUrl) setProfilePic(p.avatarUrl);
        if (p.usernameLastChanged) setUsernameLastChanged(p.usernameLastChanged);
        // Seed the echo-guard with the merged result so an unchanged profile
        // doesn't trigger a redundant push.
        snapshotRef.current = JSON.stringify({
          username: p.username || username,
          userName: p.fullName || userName,
          nickname: p.nickname || nickname,
          bio: p.bio || bio,
          profilePic: p.avatarUrl || profilePic,
          usernameLastChanged: p.usernameLastChanged || usernameLastChanged,
        });
      }
      setProfileReady(true);
    })();
    return () => {
      active = false;
    };
    // Pull is keyed purely on which user is signed in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // ── Mirror local profile edits up (debounced, echo-guarded) ───────────────
  useEffect(() => {
    if (!userId || !hydrated || !profileReady) return;
    const current = JSON.stringify({
      username,
      userName,
      nickname,
      bio,
      profilePic,
      usernameLastChanged,
    });
    if (current === snapshotRef.current) return; // unchanged since last sync

    const t = setTimeout(() => {
      pushProfile(userId, {
        username,
        fullName: userName,
        nickname,
        bio,
        avatarUrl: profilePic,
        usernameLastChanged,
      })
        .then((ok) => {
          // Only advance the echo-guard snapshot on a confirmed write. A
          // failed push (network/RLS/missing column) leaves the snapshot
          // stale so the change is retried on the next render.
          if (ok) snapshotRef.current = current;
        })
        .catch(() => {
          // pushProfile never throws, but stay defensive.
        });
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [
    userId,
    hydrated,
    profileReady,
    username,
    userName,
    nickname,
    bio,
    profilePic,
    usernameLastChanged,
  ]);

  // Email confirmation state — `email_confirmed_at` is set by Supabase once
  // the user clicks the verification link. Null/absent → unconfirmed.
  const emailConfirmed = !!session?.user?.email_confirmed_at;

  // Pull a fresh session from Supabase. onAuthStateChange ('TOKEN_REFRESHED')
  // then updates `session` with the latest user (incl. email_confirmed_at).
  const refreshSession = () => {
    supabase.auth.refreshSession();
  };

  // Auto-detect confirmation: when the app returns to the foreground while a
  // session exists with an unconfirmed email, refresh so the banner clears
  // itself the moment the user comes back from verifying in their inbox.
  const unconfirmed = !!session && !emailConfirmed;
  useEffect(() => {
    if (!unconfirmed) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') supabase.auth.refreshSession();
    });
    return () => sub.remove();
  }, [unconfirmed]);

  const value = useMemo<SessionValue>(
    () => ({ session, loaded, profileReady, emailConfirmed, refreshSession }),
    [session, loaded, profileReady, emailConfirmed],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
