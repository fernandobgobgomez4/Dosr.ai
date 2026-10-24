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
import { AppState, Platform, type AppStateStatus } from 'react-native';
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
import {
  pullPosts,
  pushPosts,
  pullPostComments,
  pushPostComments,
  pullSocialFriends,
  pushSocialFriends,
  pullThreads,
  pushThreads,
} from './socialSync';
import {
  pullWeights,
  pushWeights,
  pullLiftSessions,
  pushLiftSessions,
  pullCustomExercises,
  pushCustomExercises,
  pullProgressPhotos,
  pushProgressPhotos,
} from './progressSync';
import { pullBloodworkDraws, pushBloodworkDraws } from './bloodworkSync';
import { pullSiteLogs, pushSiteLogs, pullRestPeriods, pushRestPeriods } from './sitesSync';
import {
  pullNutritionLogs,
  pushNutritionLogs,
  pullCustomFoods,
  pushCustomFoods,
  pullNutritionPrefs,
  pushNutritionPrefs,
  pullNutritionV2,
  pushNutritionV2,
  pullKitchen,
  pushKitchen,
  type WaterV2,
} from './nutritionSync';
import { usePersistentState } from './storage';
import { scopedKey } from './localUserId';
import { DEFAULT_PLAN as DEFAULT_NUTRITION_PLAN, NUTRITION_PLAN_KEY, type NutritionPlan } from './nutritionPlan';
import {
  DEFAULT_PLAN as DEFAULT_WATER_PLAN,
  EMPTY_WATER_DAY,
  WATER_KEYS,
  type WaterDay,
  type WaterHistory,
  type WaterPlan,
} from './water';
import { EMPTY_KITCHEN, KITCHEN_KEY, type Kitchen } from './kitchen';
import { localDateStr } from './dates';
import { pullDemographics, pushDemographics } from './demographicsSync';
import { pullSettings, pushSettings } from './settingsSync';
import { useTheme } from './ThemeContext';
import { createSessionFromUrl } from './authDeepLink';
import { usePendingEmail } from './pendingEmail';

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
  // Set to true when a password-recovery deep link is processed. StartupGate
  // routes to /reset-password while this is true; reset-password clears it
  // via clearRecoveryPending() after a successful updateUser call.
  recoveryPending: boolean;
  clearRecoveryPending: () => void;
};

const SessionContext = createContext<SessionValue>({
  session: null,
  loaded: false,
  profileReady: false,
  emailConfirmed: false,
  refreshSession: () => {},
  recoveryPending: false,
  clearRecoveryPending: () => {},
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

// Like mergeById but for a collection whose identity isn't `id` (e.g. weights,
// keyed by date). Cloud wins on key overlap; local-only rows are kept.
function mergeByKey<T>(local: T[], cloud: T[], key: (x: T) => string | number): T[] {
  const cloudByKey = new Map(cloud.map((x) => [key(x), x] as const));
  const localKeys = new Set(local.map(key));
  const merged: T[] = local.map((x) => cloudByKey.get(key(x)) ?? x);
  for (const c of cloud) if (!localKeys.has(key(c))) merged.push(c);
  return merged;
}

// Generic Record<key, T[]> merge (per-key mergeById) — used for DM threads.
function mergeRecordById<T extends { id: string | number }>(
  local: Record<string, T[]>,
  cloud: Record<string, T[]>,
): Record<string, T[]> {
  const out: Record<string, T[]> = {};
  const keys = new Set([...Object.keys(local), ...Object.keys(cloud)]);
  for (const k of keys) out[k] = mergeById(local[k] ?? [], cloud[k] ?? []);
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
    weights,
    setWeights,
    liftSessions,
    setLiftSessions,
    customExercises,
    setCustomExercises,
    progressPhotos,
    setProgressPhotos,
    bloodworkDraws,
    setBloodworkDraws,
    siteLogs,
    setSiteLogs,
    restPeriods,
    setRestPeriods,
    nutritionLogs,
    setNutritionLogs,
    nutritionCustomFoods,
    setNutritionCustomFoods,
    nutritionGoals,
    setNutritionGoals,
    water,
    setWater,
    waterDate,
    setWaterDate,
    foodFavorites,
    setFoodFavorites,
    demographics,
    setDemographics,
    unitSystem,
    setUnitSystem,
    mascotChatter,
    setMascotChatter,
    homeSections,
    setHomeSections,
    socialFriends,
    setSocialFriends,
    socialThreads,
    setSocialThreads,
  } = useAppData();
  const { accentKey, setAccentKey, themeKey, setThemeKey } = useTheme();

  const [session, setSession] = useState<Session | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [recoveryPending, setRecoveryPending] = useState(false);
  const clearRecoveryPending = () => setRecoveryPending(false);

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
  const [weightsSyncReady, setWeightsSyncReady] = useState(false);
  const [liftSessionsSyncReady, setLiftSessionsSyncReady] = useState(false);
  const [customExercisesSyncReady, setCustomExercisesSyncReady] = useState(false);
  const [progressPhotosSyncReady, setProgressPhotosSyncReady] = useState(false);
  const [bloodworkSyncReady, setBloodworkSyncReady] = useState(false);
  const [siteLogsSyncReady, setSiteLogsSyncReady] = useState(false);
  const [restPeriodsSyncReady, setRestPeriodsSyncReady] = useState(false);
  const [nutritionLogsSyncReady, setNutritionLogsSyncReady] = useState(false);
  const [customFoodsSyncReady, setCustomFoodsSyncReady] = useState(false);
  const [nutritionPrefsSyncReady, setNutritionPrefsSyncReady] = useState(false);
  const [demographicsSyncReady, setDemographicsSyncReady] = useState(false);
  const [settingsSyncReady, setSettingsSyncReady] = useState(false);
  const [socialFriendsSyncReady, setSocialFriendsSyncReady] = useState(false);
  const [socialThreadsSyncReady, setSocialThreadsSyncReady] = useState(false);
  const dosesSnapshotRef = useRef('');
  const protocolsSnapshotRef = useRef('');
  const customCompoundsSnapshotRef = useRef('');
  const symptomEntriesSnapshotRef = useRef('');
  const customSymptomsSnapshotRef = useRef('');
  const postsSnapshotRef = useRef('');
  const postCommentsSnapshotRef = useRef('');
  const weightsSnapshotRef = useRef('');
  const liftSessionsSnapshotRef = useRef('');
  const customExercisesSnapshotRef = useRef('');
  const progressPhotosSnapshotRef = useRef('');
  const bloodworkSnapshotRef = useRef('');
  const siteLogsSnapshotRef = useRef('');
  const restPeriodsSnapshotRef = useRef('');
  const nutritionLogsSnapshotRef = useRef('');
  const customFoodsSnapshotRef = useRef('');
  const nutritionPrefsSnapshotRef = useRef('');
  const demographicsSnapshotRef = useRef('');
  const settingsSnapshotRef = useRef('');
  const socialFriendsSnapshotRef = useRef('');
  const socialThreadsSnapshotRef = useRef('');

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
    createSessionFromUrl(incomingUrl)
      .then((result) => {
        if (result?.type === 'recovery') setRecoveryPending(true);
      })
      .catch((e: unknown) => {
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
      setWeightsSyncReady(false);
      setLiftSessionsSyncReady(false);
      setCustomExercisesSyncReady(false);
      setProgressPhotosSyncReady(false);
      setBloodworkSyncReady(false);
      setSiteLogsSyncReady(false);
      setRestPeriodsSyncReady(false);
      setNutritionLogsSyncReady(false);
      setCustomFoodsSyncReady(false);
      setNutritionPrefsSyncReady(false);
      setDemographicsSyncReady(false);
      setSettingsSyncReady(false);
      setSocialFriendsSyncReady(false);
      setSocialThreadsSyncReady(false);
      dosesSnapshotRef.current = '';
      protocolsSnapshotRef.current = '';
      customCompoundsSnapshotRef.current = '';
      symptomEntriesSnapshotRef.current = '';
      customSymptomsSnapshotRef.current = '';
      postsSnapshotRef.current = '';
      postCommentsSnapshotRef.current = '';
      weightsSnapshotRef.current = '';
      liftSessionsSnapshotRef.current = '';
      customExercisesSnapshotRef.current = '';
      progressPhotosSnapshotRef.current = '';
      bloodworkSnapshotRef.current = '';
      siteLogsSnapshotRef.current = '';
      restPeriodsSnapshotRef.current = '';
      nutritionLogsSnapshotRef.current = '';
      customFoodsSnapshotRef.current = '';
      nutritionPrefsSnapshotRef.current = '';
      demographicsSnapshotRef.current = '';
      settingsSnapshotRef.current = '';
      socialFriendsSnapshotRef.current = '';
      socialThreadsSnapshotRef.current = '';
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
    (async () => {
      const cloud = await pullWeights(userId);
      if (!active || !cloud) return;
      const merged = mergeByKey(weights, cloud, (w) => w.date);
      setWeights(merged);
      const localOnly = weights.some((w) => !cloud.some((x) => x.date === w.date));
      weightsSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      setWeightsSyncReady(true);
    })();
    (async () => {
      const cloud = await pullLiftSessions(userId);
      if (!active || !cloud) return;
      const merged = mergeById(liftSessions, cloud);
      setLiftSessions(merged);
      const localOnly = liftSessions.some((l) => !cloud.some((x) => x.id === l.id));
      liftSessionsSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      setLiftSessionsSyncReady(true);
    })();
    (async () => {
      const cloud = await pullCustomExercises(userId);
      if (!active || !cloud) return;
      const merged = mergeById(customExercises, cloud);
      setCustomExercises(merged);
      const localOnly = customExercises.some((e) => !cloud.some((x) => x.id === e.id));
      customExercisesSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      setCustomExercisesSyncReady(true);
    })();
    (async () => {
      const cloud = await pullProgressPhotos(userId);
      if (!active || !cloud) return;
      const merged = mergeById(progressPhotos, cloud);
      setProgressPhotos(merged);
      const localOnly = progressPhotos.some((e) => !cloud.some((x) => x.id === e.id));
      progressPhotosSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      setProgressPhotosSyncReady(true);
    })();
    (async () => {
      const cloud = await pullBloodworkDraws(userId);
      if (!active || !cloud) return;
      const merged = mergeById(bloodworkDraws, cloud);
      setBloodworkDraws(merged);
      const localOnly = bloodworkDraws.some((d) => !cloud.some((x) => x.id === d.id));
      bloodworkSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      setBloodworkSyncReady(true);
    })();
    (async () => {
      const cloud = await pullSiteLogs(userId);
      if (!active || !cloud) return;
      const merged = mergeById(siteLogs, cloud);
      setSiteLogs(merged);
      const localOnly = siteLogs.some((l) => !cloud.some((x) => x.id === l.id));
      siteLogsSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      setSiteLogsSyncReady(true);
    })();
    (async () => {
      const cloud = await pullRestPeriods(userId);
      if (!active || !cloud) return;
      const merged = { ...restPeriods, ...cloud };
      setRestPeriods(merged);
      const localOnly = Object.keys(restPeriods).some((k) => !(k in cloud));
      restPeriodsSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      setRestPeriodsSyncReady(true);
    })();
    (async () => {
      const cloud = await pullNutritionLogs(userId);
      if (!active || !cloud) return;
      const merged = mergeById(nutritionLogs, cloud);
      setNutritionLogs(merged);
      const localOnly = nutritionLogs.some((l) => !cloud.some((x) => x.id === l.id));
      nutritionLogsSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      setNutritionLogsSyncReady(true);
    })();
    (async () => {
      const cloud = await pullCustomFoods(userId);
      if (!active || !cloud) return;
      const merged = mergeById(nutritionCustomFoods, cloud);
      setNutritionCustomFoods(merged);
      const localOnly = nutritionCustomFoods.some((fd) => !cloud.some((x) => x.id === fd.id));
      customFoodsSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      setCustomFoodsSyncReady(true);
    })();
    (async () => {
      const cloud = await pullNutritionPrefs(userId);
      if (!active || !cloud) return;
      if (cloud.goals) setNutritionGoals(cloud.goals);
      // Water is a TODAY-only counter: adopt the cloud value only when the cloud
      // row was written on this same local day (another device, same day).
      // A stale day-key — or null, on rows predating migration 0022 — means the
      // count has expired, so leave the local (already-zeroed) value alone.
      const today = localDateStr();
      const cloudWaterIsToday = cloud.waterDate === today;
      if (cloudWaterIsToday && typeof cloud.water === 'number') {
        setWaterDate(today);
        setWater(cloud.water);
      }
      // Favorites are set-like — union local + cloud so neither side loses one.
      const mergedFavs = Array.from(new Set([...foodFavorites, ...cloud.favorites]));
      setFoodFavorites(mergedFavs);
      // Push local up if the cloud row is missing pieces or lacks a local fav.
      const localOnly =
        !cloud.goals ||
        cloud.water == null ||
        !cloudWaterIsToday ||
        foodFavorites.some((fav) => !cloud.favorites.includes(fav));
      nutritionPrefsSnapshotRef.current = localOnly
        ? ''
        : JSON.stringify({
            goals: cloud.goals,
            water: cloud.water,
            waterDate: cloud.waterDate,
            favorites: mergedFavs,
          });
      setNutritionPrefsSyncReady(true);
    })();
    (async () => {
      const res = await pullDemographics(userId);
      if (!active || !res) return;
      if (res.demographics) setDemographics(res.demographics); // cloud wins if present
      const localOnly = !res.demographics && demographics != null;
      demographicsSnapshotRef.current = localOnly
        ? ''
        : JSON.stringify(res.demographics ?? demographics);
      setDemographicsSyncReady(true);
    })();
    (async () => {
      const res = await pullSettings(userId);
      if (!active || !res) return;
      const c = res.settings;
      if (c) {
        if (c.unitSystem) setUnitSystem(c.unitSystem);
        if (typeof c.mascotChatter === 'boolean') setMascotChatter(c.mascotChatter);
        if (c.homeSections) setHomeSections(c.homeSections);
        if (c.accent) setAccentKey(c.accent);
        if (c.theme) setThemeKey(c.theme);
      }
      // Snapshot the post-apply local values so an unchanged settings bundle
      // doesn't echo a push; '' (no cloud row yet) forces local up.
      settingsSnapshotRef.current = c
        ? JSON.stringify({
            unitSystem: c.unitSystem ?? unitSystem,
            mascotChatter: typeof c.mascotChatter === 'boolean' ? c.mascotChatter : mascotChatter,
            homeSections: c.homeSections ?? homeSections,
            accent: c.accent ?? accentKey,
            theme: c.theme ?? themeKey,
          })
        : '';
      setSettingsSyncReady(true);
    })();
    (async () => {
      const res = await pullSocialFriends(userId);
      if (!active || !res) return;
      const merged = new Set<string>([...socialFriends, ...res.friends]);
      setSocialFriends(merged);
      const localOnly = [...socialFriends].some((f) => !res.friends.includes(f));
      socialFriendsSnapshotRef.current = localOnly ? '' : JSON.stringify([...merged].sort());
      setSocialFriendsSyncReady(true);
    })();
    (async () => {
      const cloud = await pullThreads(userId);
      if (!active || !cloud) return;
      const merged = mergeRecordById(socialThreads, cloud);
      setSocialThreads(merged);
      const localOnly = Object.entries(socialThreads).some(([tid, msgs]) =>
        msgs.some((m) => !(cloud[tid] ?? []).some((x) => x.id === m.id)),
      );
      socialThreadsSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      setSocialThreadsSyncReady(true);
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

  // ── Mirror weight-log edits up (debounced, echo-guarded, replace-all) ─────
  useEffect(() => {
    if (!userId || !hydrated || !weightsSyncReady) return;
    const current = JSON.stringify(weights);
    if (current === weightsSnapshotRef.current) return;
    const t = setTimeout(() => {
      pushWeights(userId, weights)
        .then((ok) => {
          if (ok) weightsSnapshotRef.current = current;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [userId, hydrated, weightsSyncReady, weights]);

  // ── Mirror lift-session edits up (debounced, echo-guarded, replace-all) ───
  useEffect(() => {
    if (!userId || !hydrated || !liftSessionsSyncReady) return;
    const current = JSON.stringify(liftSessions);
    if (current === liftSessionsSnapshotRef.current) return;
    const t = setTimeout(() => {
      pushLiftSessions(userId, liftSessions)
        .then((ok) => {
          if (ok) liftSessionsSnapshotRef.current = current;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [userId, hydrated, liftSessionsSyncReady, liftSessions]);

  // ── Mirror custom-exercise edits up (debounced, echo-guarded, replace-all) ─
  useEffect(() => {
    if (!userId || !hydrated || !customExercisesSyncReady) return;
    const current = JSON.stringify(customExercises);
    if (current === customExercisesSnapshotRef.current) return;
    const t = setTimeout(() => {
      pushCustomExercises(userId, customExercises)
        .then((ok) => {
          if (ok) customExercisesSnapshotRef.current = current;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [userId, hydrated, customExercisesSyncReady, customExercises]);

  // ── Mirror progress-photo edits up (debounced, echo-guarded, upload-once) ──
  useEffect(() => {
    if (!userId || !hydrated || !progressPhotosSyncReady) return;
    const current = JSON.stringify(progressPhotos);
    if (current === progressPhotosSnapshotRef.current) return;
    const t = setTimeout(() => {
      pushProgressPhotos(userId, progressPhotos)
        .then((ok) => {
          if (ok) progressPhotosSnapshotRef.current = current;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [userId, hydrated, progressPhotosSyncReady, progressPhotos]);

  // ── Mirror bloodwork-draw edits up (debounced, echo-guarded, replace-all) ──
  useEffect(() => {
    if (!userId || !hydrated || !bloodworkSyncReady) return;
    const current = JSON.stringify(bloodworkDraws);
    if (current === bloodworkSnapshotRef.current) return;
    const t = setTimeout(() => {
      pushBloodworkDraws(userId, bloodworkDraws)
        .then((ok) => {
          if (ok) bloodworkSnapshotRef.current = current;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [userId, hydrated, bloodworkSyncReady, bloodworkDraws]);

  // ── Mirror site-log edits up (debounced, echo-guarded, replace-all) ───────
  useEffect(() => {
    if (!userId || !hydrated || !siteLogsSyncReady) return;
    const current = JSON.stringify(siteLogs);
    if (current === siteLogsSnapshotRef.current) return;
    const t = setTimeout(() => {
      pushSiteLogs(userId, siteLogs)
        .then((ok) => {
          if (ok) siteLogsSnapshotRef.current = current;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [userId, hydrated, siteLogsSyncReady, siteLogs]);

  // ── Mirror rest-period edits up (debounced, echo-guarded, jsonb upsert) ───
  useEffect(() => {
    if (!userId || !hydrated || !restPeriodsSyncReady) return;
    const current = JSON.stringify(restPeriods);
    if (current === restPeriodsSnapshotRef.current) return;
    const t = setTimeout(() => {
      pushRestPeriods(userId, restPeriods)
        .then((ok) => {
          if (ok) restPeriodsSnapshotRef.current = current;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [userId, hydrated, restPeriodsSyncReady, restPeriods]);

  // ── Mirror food-log edits up (debounced, echo-guarded, replace-all) ───────
  useEffect(() => {
    if (!userId || !hydrated || !nutritionLogsSyncReady) return;
    const current = JSON.stringify(nutritionLogs);
    if (current === nutritionLogsSnapshotRef.current) return;
    const t = setTimeout(() => {
      pushNutritionLogs(userId, nutritionLogs)
        .then((ok) => {
          if (ok) nutritionLogsSnapshotRef.current = current;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [userId, hydrated, nutritionLogsSyncReady, nutritionLogs]);

  // ── Mirror custom-food edits up (debounced, echo-guarded, replace-all) ────
  useEffect(() => {
    if (!userId || !hydrated || !customFoodsSyncReady) return;
    const current = JSON.stringify(nutritionCustomFoods);
    if (current === customFoodsSnapshotRef.current) return;
    const t = setTimeout(() => {
      pushCustomFoods(userId, nutritionCustomFoods)
        .then((ok) => {
          if (ok) customFoodsSnapshotRef.current = current;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [userId, hydrated, customFoodsSyncReady, nutritionCustomFoods]);

  // ── Mirror nutrition prefs (goals + water + favorites) up (jsonb upsert) ──
  useEffect(() => {
    if (!userId || !hydrated || !nutritionPrefsSyncReady) return;
    const current = JSON.stringify({
      goals: nutritionGoals,
      water,
      waterDate,
      favorites: foodFavorites,
    });
    if (current === nutritionPrefsSnapshotRef.current) return;
    const t = setTimeout(() => {
      pushNutritionPrefs(userId, {
        goals: nutritionGoals,
        water,
        waterDate,
        favorites: foodFavorites,
      })
        .then((ok) => {
          if (ok) nutritionPrefsSnapshotRef.current = current;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [userId, hydrated, nutritionPrefsSyncReady, nutritionGoals, water, waterDate, foodFavorites]);

  // ── Nutrition v2: the plan + water tracker (nutrition_prefs.plan_v2 / water_v2) ──
  // These live in their own storage keys (lib/nutritionPlan.ts, lib/water.ts),
  // not AppDataContext, so this reads the same keys; instances of a key are
  // shared, so writes here reach the screens. Pull: the cloud plan and water
  // settings win when present; today's drinks union by timestamp; history keeps
  // the larger total per day. A failed pull (e.g. 0026 not run yet) leaves
  // pushing off.
  const v2Key = (base: string) => scopedKey(base, userId ?? '');
  const [nutritionPlanV2, setNutritionPlanV2, planV2Hydrated] = usePersistentState<NutritionPlan>(
    v2Key(NUTRITION_PLAN_KEY),
    DEFAULT_NUTRITION_PLAN,
  );
  const [waterPlanV2, setWaterPlanV2, waterPlanV2Hydrated] = usePersistentState<WaterPlan>(
    v2Key(WATER_KEYS.plan),
    DEFAULT_WATER_PLAN,
  );
  const [waterDayV2, setWaterDayV2, waterDayV2Hydrated] = usePersistentState<WaterDay>(
    v2Key(WATER_KEYS.day),
    EMPTY_WATER_DAY,
  );
  const [waterHistoryV2, setWaterHistoryV2, waterHistoryV2Hydrated] = usePersistentState<WaterHistory>(
    v2Key(WATER_KEYS.history),
    {},
  );
  const v2Hydrated = planV2Hydrated && waterPlanV2Hydrated && waterDayV2Hydrated && waterHistoryV2Hydrated;
  const [nutritionV2SyncReady, setNutritionV2SyncReady] = useState(false);
  const nutritionV2SnapshotRef = useRef('');

  useEffect(() => {
    setNutritionV2SyncReady(false);
    nutritionV2SnapshotRef.current = '';
    if (!userId || !hydrated || !v2Hydrated) return;
    let active = true;
    (async () => {
      const cloud = await pullNutritionV2(userId);
      if (!active || !cloud) return;
      const plan = cloud.plan ?? nutritionPlanV2;
      const cw = cloud.water;
      let day = waterDayV2;
      if (cw && cw.day.date === waterDayV2.date) {
        const byT = new Map([...waterDayV2.entries, ...cw.day.entries].map((e) => [e.t, e]));
        day = { date: waterDayV2.date, entries: [...byT.values()].sort((a, b) => a.t - b.t) };
      } else if (cw && cw.day.date > waterDayV2.date) {
        day = cw.day;
      }
      const history: WaterHistory = { ...(cw?.history ?? {}) };
      for (const [d, oz] of Object.entries(waterHistoryV2)) history[d] = Math.max(oz, history[d] ?? 0);
      const waterDoc: WaterV2 = { plan: cw?.plan ?? waterPlanV2, day, history };
      setNutritionPlanV2(plan);
      setWaterPlanV2(waterDoc.plan);
      setWaterDayV2(day);
      setWaterHistoryV2(history);
      const merged = JSON.stringify({ plan, water: waterDoc });
      // Push only if the merge added something the cloud lacks.
      nutritionV2SnapshotRef.current = merged === JSON.stringify({ plan: cloud.plan, water: cw }) ? merged : '';
      setNutritionV2SyncReady(true);
    })();
    return () => {
      active = false;
    };
    // Keyed on user + hydration, like the main pull above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, hydrated, v2Hydrated]);

  useEffect(() => {
    if (!userId || !hydrated || !nutritionV2SyncReady) return;
    const doc = {
      plan: nutritionPlanV2,
      water: { plan: waterPlanV2, day: waterDayV2, history: waterHistoryV2 },
    };
    const current = JSON.stringify(doc);
    if (current === nutritionV2SnapshotRef.current) return;
    const t = setTimeout(() => {
      pushNutritionV2(userId, doc)
        .then((ok) => {
          if (ok) nutritionV2SnapshotRef.current = current;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [userId, hydrated, nutritionV2SyncReady, nutritionPlanV2, waterPlanV2, waterDayV2, waterHistoryV2]);

  // ── Kitchen: pantry + recipes + grocery (nutrition_prefs.kitchen_v2, 0027) ──
  // Pull merges by id (local wins on a clash, it's the newer edit); the basket
  // is a union. Same failed-pull rule: no pull, no push.
  const [kitchen, setKitchen, kitchenHydrated] = usePersistentState<Kitchen>(v2Key(KITCHEN_KEY), EMPTY_KITCHEN);
  const [kitchenSyncReady, setKitchenSyncReady] = useState(false);
  const kitchenSnapshotRef = useRef('');

  useEffect(() => {
    setKitchenSyncReady(false);
    kitchenSnapshotRef.current = '';
    if (!userId || !hydrated || !kitchenHydrated) return;
    let active = true;
    (async () => {
      const res = await pullKitchen(userId);
      if (!active || !res) return;
      const cloud = res.kitchen;
      const merged: Kitchen = cloud
        ? {
            pantry: mergeById(cloud.pantry, kitchen.pantry),
            recipes: mergeById(cloud.recipes, kitchen.recipes),
            grocery: mergeById(cloud.grocery, kitchen.grocery),
            basket: Array.from(new Set([...cloud.basket, ...kitchen.basket])),
            planned: { ...(cloud.planned ?? {}), ...(kitchen.planned ?? {}) },
          }
        : kitchen;
      setKitchen(merged);
      const json = JSON.stringify(merged);
      kitchenSnapshotRef.current = cloud && json === JSON.stringify(cloud) ? json : '';
      setKitchenSyncReady(true);
    })();
    return () => {
      active = false;
    };
    // Keyed on user + hydration, like the main pull above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, hydrated, kitchenHydrated]);

  useEffect(() => {
    if (!userId || !hydrated || !kitchenSyncReady) return;
    const current = JSON.stringify(kitchen);
    if (current === kitchenSnapshotRef.current) return;
    const t = setTimeout(() => {
      pushKitchen(userId, kitchen)
        .then((ok) => {
          if (ok) kitchenSnapshotRef.current = current;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [userId, hydrated, kitchenSyncReady, kitchen]);

  // ── Mirror demographics up (debounced, echo-guarded, jsonb upsert) ────────
  useEffect(() => {
    if (!userId || !hydrated || !demographicsSyncReady) return;
    const current = JSON.stringify(demographics);
    if (current === demographicsSnapshotRef.current) return;
    const t = setTimeout(() => {
      pushDemographics(userId, demographics)
        .then((ok) => {
          if (ok) demographicsSnapshotRef.current = current;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [userId, hydrated, demographicsSyncReady, demographics]);

  // ── Mirror app settings up (debounced, echo-guarded, jsonb upsert) ────────
  useEffect(() => {
    if (!userId || !hydrated || !settingsSyncReady) return;
    const current = JSON.stringify({
      unitSystem,
      mascotChatter,
      homeSections,
      accent: accentKey,
      theme: themeKey,
    });
    if (current === settingsSnapshotRef.current) return;
    const t = setTimeout(() => {
      pushSettings(userId, {
        unitSystem,
        mascotChatter,
        homeSections,
        accent: accentKey,
        theme: themeKey,
      })
        .then((ok) => {
          if (ok) settingsSnapshotRef.current = current;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [
    userId,
    hydrated,
    settingsSyncReady,
    unitSystem,
    mascotChatter,
    homeSections,
    accentKey,
    themeKey,
  ]);

  // ── Mirror social friends up (debounced, echo-guarded, jsonb upsert) ──────
  useEffect(() => {
    if (!userId || !hydrated || !socialFriendsSyncReady) return;
    const current = JSON.stringify([...socialFriends].sort());
    if (current === socialFriendsSnapshotRef.current) return;
    const t = setTimeout(() => {
      pushSocialFriends(userId, socialFriends)
        .then((ok) => {
          if (ok) socialFriendsSnapshotRef.current = current;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [userId, hydrated, socialFriendsSyncReady, socialFriends]);

  // ── Mirror DM threads up (debounced, echo-guarded, replace-all) ───────────
  useEffect(() => {
    if (!userId || !hydrated || !socialThreadsSyncReady) return;
    const current = JSON.stringify(socialThreads);
    if (current === socialThreadsSnapshotRef.current) return;
    const t = setTimeout(() => {
      pushThreads(userId, socialThreads)
        .then((ok) => {
          if (ok) socialThreadsSnapshotRef.current = current;
        })
        .catch(() => {});
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [userId, hydrated, socialThreadsSyncReady, socialThreads]);

  // Email confirmation state — `email_confirmed_at` is set by Supabase once
  // the user clicks the verification link. Null/absent → unconfirmed.
  const emailConfirmed = !!session?.user?.email_confirmed_at;

  // Retire the pre-confirmation address once it has served its purpose. Held
  // only to name the inbox and to feed resend() while there was no session to
  // read the address from; a confirmed session supersedes it, and leaving it
  // set would keep showing a prompt to someone who is already done.
  const [pendingEmail, setPendingEmail] = usePendingEmail();
  useEffect(() => {
    if (emailConfirmed && pendingEmail) setPendingEmail('');
  }, [emailConfirmed, pendingEmail, setPendingEmail]);

  // Pull a fresh session from Supabase. onAuthStateChange ('TOKEN_REFRESHED')
  // then updates `session` with the latest user (incl. email_confirmed_at).
  const refreshSession = () => {
    supabase.auth.refreshSession();
  };

  // Auto-detect confirmation: when the app returns to the foreground while a
  // session exists with an unconfirmed email, refresh so the banner clears
  // itself the moment the user comes back from verifying in their inbox.
  const unconfirmed = !!session && !emailConfirmed;
  // Mirrored into a ref because the AppState handler below is registered ONCE
  // and must never re-subscribe just because this flag flipped.
  const unconfirmedRef = useRef(unconfirmed);
  useEffect(() => {
    unconfirmedRef.current = unconfirmed;
  }, [unconfirmed]);

  // ── Token auto-refresh + foreground confirmation check ────────────────────
  // A single AppState listener owns both.
  //
  // supabase-js renews the access token on a JS setInterval. The OS suspends
  // JS timers while an app is backgrounded, so a session backgrounded past
  // token expiry wakes with a dead token and no tick left to renew it — every
  // authenticated request then goes out with only the anon key and the server
  // rejects it (this is what broke the cloud AI coach). `autoRefreshToken: true`
  // is not sufficient on React Native; the documented fix is to drive the
  // refresher off foreground/background transitions, which is what this does.
  //
  // Registered with [] deps: exactly one subscription for the provider's life,
  // so it can neither double-subscribe nor churn. Cleanup removes the listener
  // AND stops the ticker, so nothing survives unmount.
  useEffect(() => {
    // Web: never. In a browser supabase-js already manages refresh via its own
    // visibility-change callback — and startAutoRefresh() explicitly REMOVES
    // that callback, so calling it here would replace working built-in
    // behavior with an AppState that never meaningfully changes on web.
    if (Platform.OS === 'web') return;

    const apply = (state: AppStateStatus) => {
      if (state === 'active') {
        // Idempotent: the SDK clears any existing ticker before starting a new
        // one, so repeated 'active' transitions can't stack timers.
        supabase.auth.startAutoRefresh().catch(() => {});
        // Pre-existing behavior, preserved verbatim — catch a confirmation the
        // user just completed in their inbox.
        if (unconfirmedRef.current) supabase.auth.refreshSession();
      } else {
        supabase.auth.stopAutoRefresh().catch(() => {});
      }
    };

    // AppState only emits on CHANGE. A cold start already in the foreground
    // never fires 'active', so without priming from the current state the
    // refresher would stay dead until the first background round trip — i.e.
    // the bug would survive first launch. Prime it.
    apply(AppState.currentState);

    const sub = AppState.addEventListener('change', apply);
    return () => {
      sub.remove();
      supabase.auth.stopAutoRefresh().catch(() => {});
    };
  }, []);

  const value = useMemo<SessionValue>(
    () => ({ session, loaded, profileReady, emailConfirmed, refreshSession, recoveryPending, clearRecoveryPending }),
    [session, loaded, profileReady, emailConfirmed, recoveryPending],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
