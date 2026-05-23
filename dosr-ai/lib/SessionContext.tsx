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
import { useAppData, type PostComment } from './AppDataContext';
import { pullProfile, pushProfile } from './profileSync';
import { pullStacks, pushStacks } from './stacksSync';
import { pullDoseLogs, pushDoseLogs } from './doseLogsSync';
import { pullCustomCompounds, pushCustomCompounds } from './customCompoundsSync';
import {
  pullSymptomEntries,
  pushSymptomEntries,
  pullCustomSymptoms,
  pushCustomSymptoms,
} from './symptomsSync';
import { pullPosts, pushPosts, pullPostComments, pushPostComments } from './socialSync';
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

// Merge a cloud collection into the local one by the local numeric id. Cloud
// wins on overlap (it's authoritative once synced); local-only rows are kept
// and appended so a row created offline isn't lost when the cloud is read. The
// local order is preserved to avoid reshuffling lists the UI renders.
function mergeById<T extends { id: string | number }>(local: T[], cloud: T[]): T[] {
  const cloudById = new Map(cloud.map((x) => [x.id, x]));
  const localIds = new Set(local.map((x) => x.id));
  const merged: T[] = local.map((x) => cloudById.get(x.id) ?? x);
  for (const c of cloud) if (!localIds.has(c.id)) merged.push(c);
  return merged;
}

// postComments is a Record<postId, PostComment[]>, not a flat array — merge each
// post's comment thread by comment id (same cloud-wins + keep-local-only rule).
function mergePostComments(
  local: Record<string, PostComment[]>,
  cloud: Record<string, PostComment[]>,
): Record<string, PostComment[]> {
  const out: Record<string, PostComment[]> = {};
  const postIds = new Set([...Object.keys(local), ...Object.keys(cloud)]);
  for (const pid of postIds) out[pid] = mergeById(local[pid] ?? [], cloud[pid] ?? []);
  return out;
}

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
    doses,
    setDoses,
    protocols,
    setProtocols,
    customCompounds,
    setCustomCompounds,
    symptomEntries,
    setSymptomEntries,
    customSymptoms,
    setCustomSymptoms,
    posts,
    setPosts,
    postComments,
    setPostComments,
  } = useAppData();

  const [session, setSession] = useState<Session | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [profileReady, setProfileReady] = useState(false);

  // Snapshot of the last synced profile (JSON). The push effect skips when the
  // current values match this, so a pull-then-rerender doesn't echo a push.
  const snapshotRef = useRef('');

  // Per-collection sync state. `*SyncReady` is true only after a SUCCESSFUL
  // pull — pushing is gated on it so a failed read never triggers a replace-all
  // that would wipe cloud rows we couldn't see. The snapshot refs are the
  // echo-guard, same idea as the profile one above.
  const [dosesSyncReady, setDosesSyncReady] = useState(false);
  const [protocolsSyncReady, setProtocolsSyncReady] = useState(false);
  const [customCompoundsSyncReady, setCustomCompoundsSyncReady] = useState(false);
  const [symptomEntriesSyncReady, setSymptomEntriesSyncReady] = useState(false);
  const [customSymptomsSyncReady, setCustomSymptomsSyncReady] = useState(false);
  const [postsSyncReady, setPostsSyncReady] = useState(false);
  const [postCommentsSyncReady, setPostCommentsSyncReady] = useState(false);
  const dosesSnapshotRef = useRef('');
  const protocolsSnapshotRef = useRef('');
  const customCompoundsSnapshotRef = useRef('');
  const symptomEntriesSnapshotRef = useRef('');
  const customSymptomsSnapshotRef = useRef('');
  const postsSnapshotRef = useRef('');
  const postCommentsSnapshotRef = useRef('');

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

  // ── Pull doses + protocols on login (after local hydration) ───────────────
  // Waits for AppDataContext to finish hydrating from AsyncStorage so the merge
  // sees the real local data, not the initial empty arrays. Cloud wins per id;
  // local-only rows are kept. A failed pull leaves the relevant *SyncReady
  // false, so the push effects below never run — a collection we couldn't read
  // is never replaced (which would wipe the cloud rows behind it).
  useEffect(() => {
    if (!userId || !hydrated) {
      setDosesSyncReady(false);
      setProtocolsSyncReady(false);
      setCustomCompoundsSyncReady(false);
      setSymptomEntriesSyncReady(false);
      setCustomSymptomsSyncReady(false);
      setPostsSyncReady(false);
      setPostCommentsSyncReady(false);
      dosesSnapshotRef.current = '';
      protocolsSnapshotRef.current = '';
      customCompoundsSnapshotRef.current = '';
      symptomEntriesSnapshotRef.current = '';
      customSymptomsSnapshotRef.current = '';
      postsSnapshotRef.current = '';
      postCommentsSnapshotRef.current = '';
      return;
    }
    let active = true;
    (async () => {
      const cloud = await pullDoseLogs(userId);
      if (!active || !cloud) return;
      const merged = mergeById(doses, cloud);
      setDoses(merged);
      // If local has rows the cloud lacks, leave the snapshot stale ('') so the
      // push effect propagates them up; otherwise seed it to skip an echo push.
      const localOnly = doses.some((d) => !cloud.some((c) => c.id === d.id));
      dosesSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      setDosesSyncReady(true);
    })();
    (async () => {
      const cloud = await pullStacks(userId);
      if (!active || !cloud) return;
      const merged = mergeById(protocols, cloud);
      setProtocols(merged);
      const localOnly = protocols.some((p) => !cloud.some((c) => c.id === p.id));
      protocolsSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      setProtocolsSyncReady(true);
    })();
    (async () => {
      const cloud = await pullCustomCompounds(userId);
      if (!active || !cloud) return;
      const merged = mergeById(customCompounds, cloud);
      setCustomCompounds(merged);
      const localOnly = customCompounds.some((c) => !cloud.some((x) => x.id === c.id));
      customCompoundsSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      setCustomCompoundsSyncReady(true);
    })();
    (async () => {
      const cloud = await pullSymptomEntries(userId);
      if (!active || !cloud) return;
      const merged = mergeById(symptomEntries, cloud);
      setSymptomEntries(merged);
      const localOnly = symptomEntries.some((e) => !cloud.some((x) => x.id === e.id));
      symptomEntriesSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      setSymptomEntriesSyncReady(true);
    })();
    (async () => {
      const cloud = await pullCustomSymptoms(userId);
      if (!active || !cloud) return;
      const merged = mergeById(customSymptoms, cloud);
      setCustomSymptoms(merged);
      const localOnly = customSymptoms.some((c) => !cloud.some((x) => x.id === c.id));
      customSymptomsSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      setCustomSymptomsSyncReady(true);
    })();
    (async () => {
      const cloud = await pullPosts(userId);
      if (!active || !cloud) return;
      const merged = mergeById(posts, cloud);
      setPosts(merged);
      const localOnly = posts.some((p) => !cloud.some((x) => x.id === p.id));
      postsSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      setPostsSyncReady(true);
    })();
    (async () => {
      const cloud = await pullPostComments(userId);
      if (!active || !cloud) return;
      const merged = mergePostComments(postComments, cloud);
      setPostComments(merged);
      const localOnly = Object.entries(postComments).some(([pid, arr]) =>
        arr.some((c) => !(cloud[pid] ?? []).some((x) => x.id === c.id)),
      );
      postCommentsSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      setPostCommentsSyncReady(true);
    })();
    return () => {
      active = false;
    };
    // Keyed on user + hydration. doses/protocols are read at run time on
    // purpose — adding them as deps would re-pull on every local edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, hydrated]);

  // ── Mirror dose-log edits up (debounced, echo-guarded, replace-all) ───────
  useEffect(() => {
    if (!userId || !hydrated || !dosesSyncReady) return;
    const current = JSON.stringify(doses);
    if (current === dosesSnapshotRef.current) return;
    const t = setTimeout(() => {
      pushDoseLogs(userId, doses)
        .then((ok) => {
          if (ok) dosesSnapshotRef.current = current;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [userId, hydrated, dosesSyncReady, doses]);

  // ── Mirror protocol edits up (debounced, echo-guarded, replace-all) ───────
  useEffect(() => {
    if (!userId || !hydrated || !protocolsSyncReady) return;
    const current = JSON.stringify(protocols);
    if (current === protocolsSnapshotRef.current) return;
    const t = setTimeout(() => {
      pushStacks(userId, protocols)
        .then((ok) => {
          if (ok) protocolsSnapshotRef.current = current;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [userId, hydrated, protocolsSyncReady, protocols]);

  // ── Mirror custom-compound edits up (debounced, echo-guarded, replace-all) ─
  useEffect(() => {
    if (!userId || !hydrated || !customCompoundsSyncReady) return;
    const current = JSON.stringify(customCompounds);
    if (current === customCompoundsSnapshotRef.current) return;
    const t = setTimeout(() => {
      pushCustomCompounds(userId, customCompounds)
        .then((ok) => {
          if (ok) customCompoundsSnapshotRef.current = current;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [userId, hydrated, customCompoundsSyncReady, customCompounds]);

  // ── Mirror symptom-entry edits up (debounced, echo-guarded, replace-all) ──
  useEffect(() => {
    if (!userId || !hydrated || !symptomEntriesSyncReady) return;
    const current = JSON.stringify(symptomEntries);
    if (current === symptomEntriesSnapshotRef.current) return;
    const t = setTimeout(() => {
      pushSymptomEntries(userId, symptomEntries)
        .then((ok) => {
          if (ok) symptomEntriesSnapshotRef.current = current;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [userId, hydrated, symptomEntriesSyncReady, symptomEntries]);

  // ── Mirror custom-symptom edits up (debounced, echo-guarded, replace-all) ─
  useEffect(() => {
    if (!userId || !hydrated || !customSymptomsSyncReady) return;
    const current = JSON.stringify(customSymptoms);
    if (current === customSymptomsSnapshotRef.current) return;
    const t = setTimeout(() => {
      pushCustomSymptoms(userId, customSymptoms)
        .then((ok) => {
          if (ok) customSymptomsSnapshotRef.current = current;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [userId, hydrated, customSymptomsSyncReady, customSymptoms]);

  // ── Mirror post edits up (debounced, echo-guarded, replace-all) ───────────
  useEffect(() => {
    if (!userId || !hydrated || !postsSyncReady) return;
    const current = JSON.stringify(posts);
    if (current === postsSnapshotRef.current) return;
    const t = setTimeout(() => {
      pushPosts(userId, posts)
        .then((ok) => {
          if (ok) postsSnapshotRef.current = current;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [userId, hydrated, postsSyncReady, posts]);

  // ── Mirror comment edits up (debounced, echo-guarded, replace-all) ────────
  useEffect(() => {
    if (!userId || !hydrated || !postCommentsSyncReady) return;
    const current = JSON.stringify(postComments);
    if (current === postCommentsSnapshotRef.current) return;
    const t = setTimeout(() => {
      pushPostComments(userId, postComments)
        .then((ok) => {
          if (ok) postCommentsSnapshotRef.current = current;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [userId, hydrated, postCommentsSyncReady, postComments]);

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
