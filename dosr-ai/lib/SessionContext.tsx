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
import type { ProgressPhoto } from './lifts';
import { useAppData, useFoodLogs, useLiftSessions, useWaterCount, type PostComment, useDoses, useStack, useBodyLogs, useGymSetup, usePrefs, useFoodSetup } from './AppDataContext';
import { pullProfile, pushProfile } from './profileSync';
import { pullStacks, pushStacks } from './stacksSync';
import { pullDoseLogs, pushDoseLogs } from './doseLogsSync';
import { prevList } from './syncRows';
import { bumpPush, noteSync, resetSyncHealth, syncGen, useSyncRetry } from './syncHealth';
import { identifyUser } from './analytics';
import { usePushTokenSync } from './pushToken';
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
  nutrientColumns,
  LOG_LOCAL_FIELDS,
  FOOD_LOCAL_FIELDS,
  type NutritionV2,
  type WaterV2,
} from './nutritionSync';
import { keepLocalFields, merge3By, merge3Record, merge3Rows, merge3Set, pick3 } from './merge3';
import { createWaterSync, type WaterSyncDeps } from './waterSync';
import { usePersistentState } from './storage';
import { scopedKey, useLocalUserId } from './localUserId';
import { DEFAULT_PLAN as DEFAULT_NUTRITION_PLAN, NUTRITION_PLAN_KEY, type NutritionPlan } from './nutritionPlan';
import {
  DEFAULT_PLAN as DEFAULT_WATER_PLAN,
  EMPTY_WATER_DAY,
  WATER_KEYS,
  sumOz,
  type WaterDay,
  type WaterHistory,
  type WaterPlan,
} from './water';
import { EMPTY_KITCHEN, KITCHEN_KEY, type Kitchen } from './kitchen';
import { localDateStr } from './dates';
import { pullDemographics, pushDemographics } from './demographicsSync';
import { pullGymPlan, pullSettings, pushGymPlan, pushSettings } from './settingsSync';
import { revivePlan } from './gymPlan';
import { useTheme } from './ThemeContext';
import { createSessionFromUrl, urlHasAuthError } from './authDeepLink';
import { usePendingEmail } from './pendingEmail';
import { SOCIAL_ENABLED } from './featureFlags';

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
  // The last auth deep link came back with an error (expired / already used). Reset when
  // the next link arrives. /auth-callback shows "Link expired" at once on it (audit #14).
  authLinkFailed: boolean;
};

const SessionContext = createContext<SessionValue>({
  session: null,
  loaded: false,
  profileReady: false,
  emailConfirmed: false,
  refreshSession: () => {},
  recoveryPending: false,
  clearRecoveryPending: () => {},
  authLinkFailed: false,
});

export const useSession = () => useContext(SessionContext);

// A pull that brings nothing new must not replace the list: every set re-renders the whole
// app and re-saves to disk, and launch used to do that ~18 times in a row (perf, 11-14).
const changed = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);

// 2 s (was 0.6 s, perf 11-14): a burst of taps is one upload, not one per tap.
const PUSH_DEBOUNCE_MS = 2000;

// Coming back to the app re-pulls at most once a minute (pulling down Control Center flips
// AppState too, and each pull is ~14 small reads).
const FOREGROUND_PULL_MIN_MS = 60_000;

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
  const { username, userName, nickname, bio, profilePic, usernameLastChanged, setUsername, setUserName, setNickname, setBio, setProfilePic, setUsernameLastChanged, customSymptoms, setCustomSymptoms, posts, setPosts, postComments, setPostComments, setDemographics, mascotChatter, setMascotChatter, homeSections, setHomeSections, socialFriends, setSocialFriends, socialThreads, setSocialThreads } = useAppData();
  const { doses, setDoses, siteLogs, setSiteLogs, restPeriods, setRestPeriods } = useDoses();
  const { protocols, setProtocols, customCompounds, setCustomCompounds, bloodworkDraws, setBloodworkDraws } = useStack();
  const { symptomEntries, setSymptomEntries, weights, setWeights, progressPhotos, setProgressPhotos } = useBodyLogs();
  const { customExercises, setCustomExercises, gymPlan, setGymPlan } = useGymSetup();
  const { hydrated, unitSystem, setUnitSystem } = usePrefs();
  const { setWater, setWaterDate, water, waterDate } = useWaterCount();
  const { setLiftSessions, liftSessions } = useLiftSessions();
  const { setNutritionLogs, nutritionLogs } = useFoodLogs();
  const { nutritionCustomFoods, setNutritionCustomFoods, nutritionGoals, setNutritionGoals, foodFavorites, setFoodFavorites, demographics } = useFoodSetup();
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
  const gymPlanSnapshotRef = useRef('');
  const gymPlanRef = useRef(gymPlan);
  gymPlanRef.current = gymPlan;
  const [gymPlanSyncReady, setGymPlanSyncReady] = useState(false);
  const socialFriendsSnapshotRef = useRef('');
  const socialThreadsSnapshotRef = useRef('');

  // ── Pull again when the app comes back (11-16) ────────────────────────────
  // The pull below used to run only at sign-in, so a log made on another device (or a
  // restored backup) showed up only after a full restart. Each return to the foreground
  // bumps pullTick, which re-runs that effect as a "refresh". A refresh is careful in two
  // ways the first pull doesn't need to be: it skips a list whose local edits haven't
  // reached the cloud yet (the merge would bring a just-deleted row back), and it drops a
  // result if the list changed while the request was out (applying it would undo the edit).
  const [pullTick, setPullTick] = useState(0);
  // A failed push retries when its table's counter bumps (lib/syncHealth.ts); each push effect depends on its own.
  const syncRetry = useSyncRetry();
  const handledPullTickRef = useRef(0);
  const lastPullAtRef = useRef(0);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let prev = AppState.currentState;
    const sub = AppState.addEventListener('change', (next) => {
      const cameBack = prev !== 'active' && next === 'active';
      prev = next;
      if (cameBack && Date.now() - lastPullAtRef.current > FOREGROUND_PULL_MIN_MS) setPullTick((n) => n + 1);
    });
    return () => sub.remove();
  }, []);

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
  // Worked out in render, so it changes in the same render as the link (an effect left the
  // last link's error up for one render, and /auth-callback read it on a good link).
  const authLinkFailed = useMemo(() => urlHasAuthError(incomingUrl), [incomingUrl]);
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
  // What this phone last saw in the cloud, per list (ids): read by merge3Rows on every pull, set
  // from each pull and from each confirmed push. Per account, on disk, so it survives a relaunch.
  // Keyed like the lists themselves (lib/localUserId), so delete-account's wipe takes it with them.
  const { userId: localId, hydrated: localIdHydrated } = useLocalUserId();
  const [syncBase, setSyncBase, syncBaseHydrated0] = usePersistentState<Record<string, string[]>>(scopedKey('syncBase', localId), {});
  const syncBaseHydrated = syncBaseHydrated0 && localIdHydrated && (!userId || localId === userId);
  const syncBaseRef = useRef(syncBase);
  syncBaseRef.current = syncBase;
  // A ref, so the pull and push effects can call it without re-running on it.
  const setSyncBaseRef = useRef(setSyncBase);
  setSyncBaseRef.current = setSyncBase;
  // `owner` = the account the pull/push ran for: one still in flight across a sign-out must
  // not write account A's ids into B's record. Unchanged ids skip the write.
  const baseOwnerRef = useRef(userId);
  baseOwnerRef.current = userId;
  const noteBaseRef = useRef((list: string, items: { id: string | number }[], owner: string | null) => {
    if (owner !== baseOwnerRef.current) return;
    const ids = items.map((x) => String(x.id));
    setSyncBaseRef.current((p) => {
      const was = p[list];
      if (was && was.length === ids.length && was.every((x, i) => x === ids[i])) return p;
      return { ...p, [list]: ids };
    });
  });
  // Analytics knows the account by its random id only (lib/analytics.ts).
  useEffect(() => identifyUser(userId), [userId]);
  // A new account (or signed out) starts with a clean sync record.
  useEffect(() => resetSyncHealth(), [userId]);
  // Files this phone's push token once a day when notifications are already allowed (never asks).
  usePushTokenSync(userId);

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
    const t = setTimeout(() => {
      const current = JSON.stringify({
        username,
        userName,
        nickname,
        bio,
        profilePic,
        usernameLastChanged,
      });
      if (current === snapshotRef.current) return; // unchanged since last sync
      const gen = syncGen();
      pushProfile(userId, {
        username,
        fullName: userName,
        nickname,
        bio,
        avatarUrl: profilePic,
        usernameLastChanged,
      })
        .then((ok) => {
          noteSync('profile', ok, undefined, gen);
          // Only advance the echo-guard snapshot on a confirmed write. A
          // failed push (network/RLS/missing column) leaves the snapshot
          // stale so the change is retried on the next render.
          if (ok) snapshotRef.current = current;
        })
        .catch((e) => noteSync('profile', false, e, gen)); // pushProfile never throws; stay defensive
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [
    syncRetry.profile,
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

  // The lists as of the last commit, so a refresh can tell, after its await, whether the
  // user changed a list while the request was out. Same-object check: any edit makes a new array.
  const latestListsRef = useRef<Record<string, unknown>>({});
  useEffect(() => {
    latestListsRef.current = {
      doses, protocols, customCompounds, symptomEntries, customSymptoms, weights, liftSessions,
      customExercises, progressPhotos, bloodworkDraws, siteLogs, restPeriods, nutritionLogs,
      nutritionCustomFoods,
    };
  });

  // ── Pull doses + protocols on login (after local hydration) ───────────────
  // Waits for AppDataContext to finish hydrating from AsyncStorage so the merge
  // sees the real local data, not the initial empty arrays. Cloud wins per id;
  // local-only rows are kept. A failed pull leaves the relevant *SyncReady
  // false, so the push effects below never run — a collection we couldn't read
  // is never replaced (which would wipe the cloud rows behind it).
  useEffect(() => {
    if (!userId || !hydrated || !syncBaseHydrated) {
      // A return to the app while signed out must not make the next sign-in look like a refresh.
      handledPullTickRef.current = pullTick;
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
      gymPlanSnapshotRef.current = '';
      setGymPlanSyncReady(false);
      socialFriendsSnapshotRef.current = '';
      socialThreadsSnapshotRef.current = '';
      return;
    }
    let active = true;
    // First pull after sign-in/hydration, or a refresh from coming back to the app?
    const refresh = pullTick !== handledPullTickRef.current;
    handledPullTickRef.current = pullTick;
    lastPullAtRef.current = Date.now();
    // Refresh only: every local edit to this list is confirmed in the cloud ('' = unknown).
    const settled = (snap: string, local: unknown) =>
      !refresh || (snap !== '' && snap === JSON.stringify(local));
    // Refresh only: the list is still the one this pull started from.
    const untouched = (key: string, local: unknown) => !refresh || latestListsRef.current[key] === local;
    (async () => {
      if (!settled(dosesSnapshotRef.current, doses)) return;
      const cloud = await pullDoseLogs(userId);
      if (!active || !cloud || !untouched('doses', doses)) return;
      // Three-way (11-19): what this phone last saw in the cloud tells "deleted on another
      // phone" from "new on this one" (merge3Rows, syncBase).
      const { merged, snap, keepBase } = merge3Rows(doses, cloud, syncBaseRef.current.doses);
      if (changed(doses, merged)) setDoses(merged);
      dosesSnapshotRef.current = snap;
      if (keepBase) noteBaseRef.current('doses', cloud, userId);
      setDosesSyncReady(true);
    })();
    (async () => {
      if (!settled(protocolsSnapshotRef.current, protocols)) return;
      const cloud = await pullStacks(userId);
      if (!active || !cloud || !untouched('protocols', protocols)) return;
      // Not three-way: stacks push as a full replace (pushStacks), and a stack with no items
      // has no cloud rows at all, so "missing from the cloud" can't mean "deleted" here.
      const merged = mergeById(protocols, cloud);
      if (changed(protocols, merged)) setProtocols(merged);
      const localOnly = protocols.some((p) => !cloud.some((c) => c.id === p.id));
      protocolsSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      setProtocolsSyncReady(true);
    })();
    (async () => {
      if (!settled(customCompoundsSnapshotRef.current, customCompounds)) return;
      const cloud = await pullCustomCompounds(userId);
      if (!active || !cloud || !untouched('customCompounds', customCompounds)) return;
      // Three-way (11-19): what this phone last saw in the cloud tells "deleted on another
      // phone" from "new on this one" (merge3Rows, syncBase).
      const { merged, snap, keepBase } = merge3Rows(customCompounds, cloud, syncBaseRef.current.customCompounds);
      if (changed(customCompounds, merged)) setCustomCompounds(merged);
      customCompoundsSnapshotRef.current = snap;
      if (keepBase) noteBaseRef.current('customCompounds', cloud, userId);
      setCustomCompoundsSyncReady(true);
    })();
    (async () => {
      if (!settled(symptomEntriesSnapshotRef.current, symptomEntries)) return;
      const cloud = await pullSymptomEntries(userId);
      if (!active || !cloud || !untouched('symptomEntries', symptomEntries)) return;
      // Three-way (11-19): what this phone last saw in the cloud tells "deleted on another
      // phone" from "new on this one" (merge3Rows, syncBase).
      const { merged, snap, keepBase } = merge3Rows(symptomEntries, cloud, syncBaseRef.current.symptomEntries);
      if (changed(symptomEntries, merged)) setSymptomEntries(merged);
      symptomEntriesSnapshotRef.current = snap;
      if (keepBase) noteBaseRef.current('symptomEntries', cloud, userId);
      setSymptomEntriesSyncReady(true);
    })();
    (async () => {
      if (!settled(customSymptomsSnapshotRef.current, customSymptoms)) return;
      const cloud = await pullCustomSymptoms(userId);
      if (!active || !cloud || !untouched('customSymptoms', customSymptoms)) return;
      // Three-way (11-19): what this phone last saw in the cloud tells "deleted on another
      // phone" from "new on this one" (merge3Rows, syncBase).
      const { merged, snap, keepBase } = merge3Rows(customSymptoms, cloud, syncBaseRef.current.customSymptoms);
      if (changed(customSymptoms, merged)) setCustomSymptoms(merged);
      customSymptomsSnapshotRef.current = snap;
      if (keepBase) noteBaseRef.current('customSymptoms', cloud, userId);
      setCustomSymptomsSyncReady(true);
    })();
    (async () => {
      // Social is off: its lists were never loaded from disk (AppDataContext), so no pull, which
      // also keeps *SyncReady false and blocks the push below from replacing the cloud copy.
      if (!SOCIAL_ENABLED) return;
      if (refresh) return; // launch-only: its snapshot is another shape, can't prove it's settled
      const cloud = await pullPosts(userId);
      if (!active || !cloud) return;
      const merged = mergeById(posts, cloud);
      if (changed(posts, merged)) setPosts(merged);
      const localOnly = posts.some((p) => !cloud.some((x) => x.id === p.id));
      postsSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      setPostsSyncReady(true);
    })();
    (async () => {
      // Social is off: its lists were never loaded from disk (AppDataContext), so no pull, which
      // also keeps *SyncReady false and blocks the push below from replacing the cloud copy.
      if (!SOCIAL_ENABLED) return;
      if (refresh) return; // launch-only: its snapshot is another shape, can't prove it's settled
      const cloud = await pullPostComments(userId);
      if (!active || !cloud) return;
      const merged = mergePostComments(postComments, cloud);
      if (changed(postComments, merged)) setPostComments(merged);
      const localOnly = Object.entries(postComments).some(([pid, arr]) =>
        arr.some((c) => !(cloud[pid] ?? []).some((x) => x.id === c.id)),
      );
      postCommentsSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      setPostCommentsSyncReady(true);
    })();
    (async () => {
      if (!settled(weightsSnapshotRef.current, weights)) return;
      const cloud = await pullWeights(userId);
      if (!active || !cloud || !untouched('weights', weights)) return;
      // E24: before migration 0037 the cloud has no source column; a weigh-in imported from Health
      // keeps its tag here while the cloud copy still matches it. After 0037 the tag rides the cloud
      // too (D27), so a reinstall keeps it.
      const merged = mergeByKey(weights, cloud, (w) => w.date).map((m) => {
        const mine = weights.find((x) => x.date === m.date);
        return mine?.source && !m.source && mine.kg === m.kg ? { ...m, source: mine.source } : m;
      });
      if (changed(weights, merged)) setWeights(merged);
      const localOnly = weights.some((w) => !cloud.some((x) => x.date === w.date));
      weightsSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      setWeightsSyncReady(true);
    })();
    (async () => {
      if (!settled(liftSessionsSnapshotRef.current, liftSessions)) return;
      const cloud = await pullLiftSessions(userId);
      if (!active || !cloud || !untouched('liftSessions', liftSessions)) return;
      // A session this phone has MORE sets in (Gym Mode adds sets to one row; the 2 s upload can be
      // cut off by the app being killed) keeps its local copy and stays queued for upload, so a
      // relaunch's first pull can't roll sets back (audit 11-18 #1). Trade-off, accepted: a set
      // deleted on ANOTHER device can come back from a phone that still holds the longer copy.
      // Merged inside the setter, against the list at the moment it applies (audit 11-18): the
      // ref read the list as of the last commit, so a Done tapped in the same few ms as the
      // launch pull landed could still be overwritten by a merge built from the older list.
      const cloudById = new Map(cloud.map((x) => [x.id, x]));
      type L = (typeof liftSessions)[number];
      const localAhead = (l: L) => {
        const c = cloudById.get(l.id);
        return !!c && (l.sets?.length ?? 0) > (c.sets?.length ?? 0);
      };
      let snapshot = '';
      let keepLiftBase = true;
      setLiftSessions((base) => {
        const ahead = new Map(base.filter(localAhead).map((l) => [l.id, l]));
        // Three-way (11-19), as the other lists; rows ahead keep their local copy on top.
        const seen = syncBaseRef.current.liftSessions;
        const three = merge3Rows(base, cloud, seen);
        const merged = three.merged.map((m) => ahead.get(m.id) ?? m);
        keepLiftBase = three.keepBase;
        // Rows ahead must still go up: snapshot = the cloud (known base) or '' (unknown).
        // On a bad read: the merge's own snapshot minus the ahead rows, so only they go up.
        snapshot = !ahead.size
          ? three.snap
          : !seen
            ? ''
            : three.keepBase
              ? JSON.stringify(cloud)
              : JSON.stringify((JSON.parse(three.snap) as L[]).filter((x) => !ahead.has(x.id)));
        // Nothing changed locally but rows are ahead: a new array re-runs the push so they upload.
        return changed(base, merged) ? merged : ahead.size ? [...base] : base;
      });
      liftSessionsSnapshotRef.current = snapshot;
      if (keepLiftBase) noteBaseRef.current('liftSessions', cloud, userId);
      setLiftSessionsSyncReady(true);
    })();
    (async () => {
      if (!settled(customExercisesSnapshotRef.current, customExercises)) return;
      const cloud = await pullCustomExercises(userId);
      if (!active || !cloud || !untouched('customExercises', customExercises)) return;
      // Three-way (11-19): what this phone last saw in the cloud tells "deleted on another
      // phone" from "new on this one" (merge3Rows, syncBase).
      const { merged, snap, keepBase } = merge3Rows(customExercises, cloud, syncBaseRef.current.customExercises);
      if (changed(customExercises, merged)) setCustomExercises(merged);
      customExercisesSnapshotRef.current = snap;
      if (keepBase) noteBaseRef.current('customExercises', cloud, userId);
      setCustomExercisesSyncReady(true);
    })();
    (async () => {
      if (!settled(progressPhotosSnapshotRef.current, progressPhotos)) return;
      const cloud = await pullProgressPhotos(userId);
      if (!active || !cloud || !untouched('progressPhotos', progressPhotos)) return;
      // Three-way (11-19): what this phone last saw in the cloud tells "deleted on another
      // phone" from "new on this one" (merge3Rows, syncBase). On top, the day a photo was added
      // (C25): this phone's own stamp beats the row's first-push day (a photo added offline or
      // before sign-in pushes later). The snapshot gets the same stamps, so it matches what is
      // stored and nothing re-uploads for it.
      const addedLocal = new Map(progressPhotos.filter((p) => p.addedAt).map((p) => [p.id, p.addedAt]));
      const keepAdded = (p: ProgressPhoto): ProgressPhoto => (addedLocal.has(p.id) ? { ...p, addedAt: addedLocal.get(p.id) } : p);
      const three = merge3Rows(progressPhotos, cloud, syncBaseRef.current.progressPhotos);
      const merged = three.merged.map(keepAdded);
      const snap = three.snap ? JSON.stringify((JSON.parse(three.snap) as ProgressPhoto[]).map(keepAdded)) : '';
      const { keepBase } = three;
      if (changed(progressPhotos, merged)) setProgressPhotos(merged);
      progressPhotosSnapshotRef.current = snap;
      if (keepBase) noteBaseRef.current('progressPhotos', cloud, userId);
      setProgressPhotosSyncReady(true);
    })();
    (async () => {
      if (!settled(bloodworkSnapshotRef.current, bloodworkDraws)) return;
      const cloud = await pullBloodworkDraws(userId);
      if (!active || !cloud || !untouched('bloodworkDraws', bloodworkDraws)) return;
      // Three-way (11-19): what this phone last saw in the cloud tells "deleted on another
      // phone" from "new on this one" (merge3Rows, syncBase).
      const { merged, snap, keepBase } = merge3Rows(bloodworkDraws, cloud, syncBaseRef.current.bloodworkDraws);
      if (changed(bloodworkDraws, merged)) setBloodworkDraws(merged);
      bloodworkSnapshotRef.current = snap;
      if (keepBase) noteBaseRef.current('bloodworkDraws', cloud, userId);
      setBloodworkSyncReady(true);
    })();
    (async () => {
      if (!settled(siteLogsSnapshotRef.current, siteLogs)) return;
      const cloud = await pullSiteLogs(userId);
      if (!active || !cloud || !untouched('siteLogs', siteLogs)) return;
      // Three-way (11-19): what this phone last saw in the cloud tells "deleted on another
      // phone" from "new on this one" (merge3Rows, syncBase).
      const { merged, snap, keepBase } = merge3Rows(siteLogs, cloud, syncBaseRef.current.siteLogs);
      if (changed(siteLogs, merged)) setSiteLogs(merged);
      siteLogsSnapshotRef.current = snap;
      if (keepBase) noteBaseRef.current('siteLogs', cloud, userId);
      setSiteLogsSyncReady(true);
    })();
    (async () => {
      if (!settled(restPeriodsSnapshotRef.current, restPeriods)) return;
      const cloud = await pullRestPeriods(userId);
      if (!active || !cloud || !untouched('restPeriods', restPeriods)) return;
      const merged = { ...restPeriods, ...cloud };
      if (changed(restPeriods, merged)) setRestPeriods(merged);
      const localOnly = Object.keys(restPeriods).some((k) => !(k in cloud));
      restPeriodsSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      setRestPeriodsSyncReady(true);
    })();
    (async () => {
      if (!settled(nutritionLogsSnapshotRef.current, nutritionLogs)) return;
      const cloud = await pullNutritionLogs(userId);
      if (!active || !cloud || !untouched('nutritionLogs', nutritionLogs)) return;
      // Three-way (11-19): what this phone last saw in the cloud tells "deleted on another
      // phone" from "new on this one" (merge3Rows, syncBase).
      const three = merge3Rows(nutritionLogs, cloud, syncBaseRef.current.nutritionLogs);
      // A cloud row without nutrients (before migration 0036, or from an older app) keeps the phone's.
      const kept = keepLocalFields(nutritionLogs, three.merged, LOG_LOCAL_FIELDS);
      const merged = kept.list;
      if (changed(nutritionLogs, merged)) setNutritionLogs(merged);
      // three.snap is the CLOUD's view (no kept fields), or '' only with no base yet and rows only
      // here. Behind = the cloud has the column but lacks what the phone kept: that snapshot as is,
      // so the next push upserts just those rows and deletes nothing (never '' for this: a full
      // reconcile deletes rows another phone added since this pull); the bump makes that push run
      // even when nothing local changed (a refresh pull). Not behind: the kept fields count as
      // confirmed too, so a cloud without the column isn't re-sent the same rows.
      const behind = kept.filled && nutrientColumns('nutrition_logs') === true;
      nutritionLogsSnapshotRef.current =
        three.snap === '' || behind
          ? three.snap
          : JSON.stringify(keepLocalFields(nutritionLogs, JSON.parse(three.snap) as typeof nutritionLogs, LOG_LOCAL_FIELDS).list);
      if (three.keepBase) noteBaseRef.current('nutritionLogs', cloud, userId);
      setNutritionLogsSyncReady(true);
      if (behind && three.snap !== '') bumpPush('nutritionLogs');
    })();
    (async () => {
      if (!settled(customFoodsSnapshotRef.current, nutritionCustomFoods)) return;
      const cloud = await pullCustomFoods(userId);
      if (!active || !cloud || !untouched('nutritionCustomFoods', nutritionCustomFoods)) return;
      // Three-way + kept fields: same as the food logs above.
      const three = merge3Rows(nutritionCustomFoods, cloud, syncBaseRef.current.nutritionCustomFoods);
      const kept = keepLocalFields(nutritionCustomFoods, three.merged, FOOD_LOCAL_FIELDS);
      const merged = kept.list;
      if (changed(nutritionCustomFoods, merged)) setNutritionCustomFoods(merged);
      // Behind: same as the food logs above (cloud's view as the snapshot, never '', then push).
      const behind = kept.filled && nutrientColumns('nutrition_custom_foods') === true;
      customFoodsSnapshotRef.current =
        three.snap === '' || behind
          ? three.snap
          : JSON.stringify(keepLocalFields(nutritionCustomFoods, JSON.parse(three.snap) as typeof nutritionCustomFoods, FOOD_LOCAL_FIELDS).list);
      if (three.keepBase) noteBaseRef.current('nutritionCustomFoods', cloud, userId);
      setCustomFoodsSyncReady(true);
      if (behind && three.snap !== '') bumpPush('customFoods');
    })();
    (async () => {
      if (refresh) return; // launch-only: its snapshot is another shape, can't prove it's settled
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
      if (refresh) return; // launch-only: its snapshot is another shape, can't prove it's settled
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
      if (refresh) return; // launch-only: its snapshot is another shape, can't prove it's settled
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
      if (refresh) return; // launch-only, like settings
      const res = await pullGymPlan(userId);
      if (!active || !res) return;
      // The newer plan wins (a phone edited offline keeps its edit).
      const cloud = revivePlan(res.plan);
      const local = gymPlanRef.current;
      const cloudWins = !!cloud && cloud.updatedAt > local.updatedAt;
      // E23: a reinstall's onboarding level survives a cloud plan that never had one (a level already
      // in the cloud is never overwritten). The snapshot stays the cloud's own copy, so the filled-in
      // level is pushed up on the next sync pass.
      const fillLevel = cloud != null && cloudWins && cloud.level == null && local.level != null;
      const applied = cloud != null && cloudWins ? (fillLevel ? { ...cloud, level: local.level } : cloud) : local;
      if (applied !== local) setGymPlan(applied);
      // A local plan strictly newer than the cloud's (an offline edit) or a filled-in level: the snapshot is
      // the cloud's copy, so the first sync pass pushes it at launch (queue #71). In sync: the applied plan,
      // so nothing is re-pushed (revivePlan's key order never matches the raw local object).
      const pushLocal = cloud != null && (local.updatedAt > cloud.updatedAt || fillLevel);
      gymPlanSnapshotRef.current = !cloud ? '' : JSON.stringify(pushLocal ? cloud : applied);
      setGymPlanSyncReady(true);
    })();
    (async () => {
      // Social is off: its lists were never loaded from disk (AppDataContext), so no pull, which
      // also keeps *SyncReady false and blocks the push below from replacing the cloud copy.
      if (!SOCIAL_ENABLED) return;
      if (refresh) return; // launch-only: its snapshot is another shape, can't prove it's settled
      const res = await pullSocialFriends(userId);
      if (!active || !res) return;
      const merged = new Set<string>([...socialFriends, ...res.friends]);
      setSocialFriends(merged);
      const localOnly = [...socialFriends].some((f) => !res.friends.includes(f));
      socialFriendsSnapshotRef.current = localOnly ? '' : JSON.stringify([...merged].sort());
      setSocialFriendsSyncReady(true);
    })();
    (async () => {
      // Social is off: its lists were never loaded from disk (AppDataContext), so no pull, which
      // also keeps *SyncReady false and blocks the push below from replacing the cloud copy.
      if (!SOCIAL_ENABLED) return;
      if (refresh) return; // launch-only: its snapshot is another shape, can't prove it's settled
      const cloud = await pullThreads(userId);
      if (!active || !cloud) return;
      const merged = mergeRecordById(socialThreads, cloud);
      if (changed(socialThreads, merged)) setSocialThreads(merged);
      const localOnly = Object.entries(socialThreads).some(([tid, msgs]) =>
        msgs.some((m) => !(cloud[tid] ?? []).some((x) => x.id === m.id)),
      );
      socialThreadsSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      setSocialThreadsSyncReady(true);
    })();
    return () => {
      active = false;
    };
    // Keyed on user + hydration (+ pullTick: coming back to the app). doses/protocols are
    // read at run time on purpose — adding them as deps would re-pull on every local edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, hydrated, syncBaseHydrated, pullTick]);

  // ── Mirror dose-log edits up (debounced, echo-guarded, changed rows only) ───────
  useEffect(() => {
    if (!userId || !hydrated || !dosesSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify(doses);
      if (current === dosesSnapshotRef.current) return;
      const gen = syncGen();
      pushDoseLogs(userId, doses, prevList(dosesSnapshotRef.current))
        .then((ok) => {
          noteSync('doseLogs', ok, undefined, gen);
          if (ok) {
            dosesSnapshotRef.current = current;
            noteBaseRef.current('doses', doses, userId);
          }
        })
        .catch((e) => noteSync('doseLogs', false, e, gen));
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [syncRetry.doseLogs, userId, hydrated, dosesSyncReady, doses]);

  // ── Mirror protocol edits up (debounced, echo-guarded, replace-all) ───────
  useEffect(() => {
    if (!userId || !hydrated || !protocolsSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify(protocols);
      if (current === protocolsSnapshotRef.current) return;
      const gen = syncGen();
      pushStacks(userId, protocols)
        .then((ok) => {
          noteSync('stacks', ok, undefined, gen);
          if (ok) protocolsSnapshotRef.current = current;
        })
        .catch((e) => noteSync('stacks', false, e, gen));
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [syncRetry.stacks, userId, hydrated, protocolsSyncReady, protocols]);

  // ── Mirror custom-compound edits up (debounced, echo-guarded, changed rows only) ─
  useEffect(() => {
    if (!userId || !hydrated || !customCompoundsSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify(customCompounds);
      if (current === customCompoundsSnapshotRef.current) return;
      const gen = syncGen();
      pushCustomCompounds(userId, customCompounds, prevList(customCompoundsSnapshotRef.current))
        .then((ok) => {
          noteSync('customCompounds', ok, undefined, gen);
          if (ok) {
            customCompoundsSnapshotRef.current = current;
            noteBaseRef.current('customCompounds', customCompounds, userId);
          }
        })
        .catch((e) => noteSync('customCompounds', false, e, gen));
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [syncRetry.customCompounds, userId, hydrated, customCompoundsSyncReady, customCompounds]);

  // ── Mirror symptom-entry edits up (debounced, echo-guarded, changed rows only) ──
  useEffect(() => {
    if (!userId || !hydrated || !symptomEntriesSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify(symptomEntries);
      if (current === symptomEntriesSnapshotRef.current) return;
      const gen = syncGen();
      pushSymptomEntries(userId, symptomEntries, prevList(symptomEntriesSnapshotRef.current))
        .then((ok) => {
          noteSync('symptomEntries', ok, undefined, gen);
          if (ok) {
            symptomEntriesSnapshotRef.current = current;
            noteBaseRef.current('symptomEntries', symptomEntries, userId);
          }
        })
        .catch((e) => noteSync('symptomEntries', false, e, gen));
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [syncRetry.symptomEntries, userId, hydrated, symptomEntriesSyncReady, symptomEntries]);

  // ── Mirror custom-symptom edits up (debounced, echo-guarded, changed rows only) ─
  useEffect(() => {
    if (!userId || !hydrated || !customSymptomsSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify(customSymptoms);
      if (current === customSymptomsSnapshotRef.current) return;
      const gen = syncGen();
      pushCustomSymptoms(userId, customSymptoms, prevList(customSymptomsSnapshotRef.current))
        .then((ok) => {
          noteSync('customSymptoms', ok, undefined, gen);
          if (ok) {
            customSymptomsSnapshotRef.current = current;
            noteBaseRef.current('customSymptoms', customSymptoms, userId);
          }
        })
        .catch((e) => noteSync('customSymptoms', false, e, gen));
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [syncRetry.customSymptoms, userId, hydrated, customSymptomsSyncReady, customSymptoms]);

  // ── Mirror post edits up (debounced, echo-guarded, replace-all) ───────────
  useEffect(() => {
    if (!userId || !hydrated || !postsSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify(posts);
      if (current === postsSnapshotRef.current) return;
      const gen = syncGen();
      pushPosts(userId, posts)
        .then((ok) => {
          noteSync('posts', ok, undefined, gen);
          if (ok) postsSnapshotRef.current = current;
        })
        .catch((e) => noteSync('posts', false, e, gen));
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [syncRetry.posts, userId, hydrated, postsSyncReady, posts]);

  // ── Mirror comment edits up (debounced, echo-guarded, replace-all) ────────
  useEffect(() => {
    if (!userId || !hydrated || !postCommentsSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify(postComments);
      if (current === postCommentsSnapshotRef.current) return;
      const gen = syncGen();
      pushPostComments(userId, postComments)
        .then((ok) => {
          noteSync('postComments', ok, undefined, gen);
          if (ok) postCommentsSnapshotRef.current = current;
        })
        .catch((e) => noteSync('postComments', false, e, gen));
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [syncRetry.postComments, userId, hydrated, postCommentsSyncReady, postComments]);

  // ── Mirror weight-log edits up (debounced, echo-guarded, replace-all) ─────
  useEffect(() => {
    if (!userId || !hydrated || !weightsSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify(weights);
      if (current === weightsSnapshotRef.current) return;
      const gen = syncGen();
      pushWeights(userId, weights)
        .then((ok) => {
          noteSync('weights', ok, undefined, gen);
          if (ok) weightsSnapshotRef.current = current;
        })
        .catch((e) => noteSync('weights', false, e, gen));
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [syncRetry.weights, userId, hydrated, weightsSyncReady, weights]);

  // ── Mirror lift-session edits up (debounced, echo-guarded, changed rows only) ───
  useEffect(() => {
    if (!userId || !hydrated || !liftSessionsSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify(liftSessions);
      if (current === liftSessionsSnapshotRef.current) return;
      const gen = syncGen();
      pushLiftSessions(userId, liftSessions, prevList(liftSessionsSnapshotRef.current))
        .then((ok) => {
          noteSync('liftSessions', ok, undefined, gen);
          if (ok) {
            liftSessionsSnapshotRef.current = current;
            noteBaseRef.current('liftSessions', liftSessions, userId);
          }
        })
        .catch((e) => noteSync('liftSessions', false, e, gen));
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [syncRetry.liftSessions, userId, hydrated, liftSessionsSyncReady, liftSessions]);

  // ── Mirror custom-exercise edits up (debounced, echo-guarded, changed rows only) ─
  useEffect(() => {
    if (!userId || !hydrated || !customExercisesSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify(customExercises);
      if (current === customExercisesSnapshotRef.current) return;
      const gen = syncGen();
      pushCustomExercises(userId, customExercises, prevList(customExercisesSnapshotRef.current))
        .then((ok) => {
          noteSync('customExercises', ok, undefined, gen);
          if (ok) {
            customExercisesSnapshotRef.current = current;
            noteBaseRef.current('customExercises', customExercises, userId);
          }
        })
        .catch((e) => noteSync('customExercises', false, e, gen));
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [syncRetry.customExercises, userId, hydrated, customExercisesSyncReady, customExercises]);

  // ── Mirror progress-photo edits up (debounced, echo-guarded, upload-once, removals deleted) ──
  useEffect(() => {
    if (!userId || !hydrated || !progressPhotosSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify(progressPhotos);
      if (current === progressPhotosSnapshotRef.current) return;
      const gen = syncGen();
      pushProgressPhotos(userId, progressPhotos, prevList(progressPhotosSnapshotRef.current))
        .then((ok) => {
          noteSync('progressPhotos', ok, undefined, gen);
          if (ok) {
            progressPhotosSnapshotRef.current = current;
            noteBaseRef.current('progressPhotos', progressPhotos, userId);
          }
        })
        .catch((e) => noteSync('progressPhotos', false, e, gen));
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [syncRetry.progressPhotos, userId, hydrated, progressPhotosSyncReady, progressPhotos]);

  // ── Mirror bloodwork-draw edits up (debounced, echo-guarded, changed rows only) ──
  useEffect(() => {
    if (!userId || !hydrated || !bloodworkSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify(bloodworkDraws);
      if (current === bloodworkSnapshotRef.current) return;
      const gen = syncGen();
      pushBloodworkDraws(userId, bloodworkDraws, prevList(bloodworkSnapshotRef.current))
        .then((ok) => {
          noteSync('bloodworkDraws', ok, undefined, gen);
          if (ok) {
            bloodworkSnapshotRef.current = current;
            noteBaseRef.current('bloodworkDraws', bloodworkDraws, userId);
          }
        })
        .catch((e) => noteSync('bloodworkDraws', false, e, gen));
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [syncRetry.bloodworkDraws, userId, hydrated, bloodworkSyncReady, bloodworkDraws]);

  // ── Mirror site-log edits up (debounced, echo-guarded, changed rows only) ───────
  useEffect(() => {
    if (!userId || !hydrated || !siteLogsSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify(siteLogs);
      if (current === siteLogsSnapshotRef.current) return;
      const gen = syncGen();
      pushSiteLogs(userId, siteLogs, prevList(siteLogsSnapshotRef.current))
        .then((ok) => {
          noteSync('siteLogs', ok, undefined, gen);
          if (ok) {
            siteLogsSnapshotRef.current = current;
            noteBaseRef.current('siteLogs', siteLogs, userId);
          }
        })
        .catch((e) => noteSync('siteLogs', false, e, gen));
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [syncRetry.siteLogs, userId, hydrated, siteLogsSyncReady, siteLogs]);

  // ── Mirror rest-period edits up (debounced, echo-guarded, jsonb upsert) ───
  useEffect(() => {
    if (!userId || !hydrated || !restPeriodsSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify(restPeriods);
      if (current === restPeriodsSnapshotRef.current) return;
      const gen = syncGen();
      pushRestPeriods(userId, restPeriods)
        .then((ok) => {
          noteSync('restPeriods', ok, undefined, gen);
          if (ok) restPeriodsSnapshotRef.current = current;
        })
        .catch((e) => noteSync('restPeriods', false, e, gen));
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [syncRetry.restPeriods, userId, hydrated, restPeriodsSyncReady, restPeriods]);

  // ── Mirror food-log edits up (debounced, echo-guarded, changed rows only) ───────
  useEffect(() => {
    if (!userId || !hydrated || !nutritionLogsSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify(nutritionLogs);
      if (current === nutritionLogsSnapshotRef.current) return;
      const gen = syncGen();
      pushNutritionLogs(userId, nutritionLogs, prevList(nutritionLogsSnapshotRef.current))
        .then((ok) => {
          noteSync('nutritionLogs', ok, undefined, gen);
          if (ok) {
            nutritionLogsSnapshotRef.current = current;
            noteBaseRef.current('nutritionLogs', nutritionLogs, userId);
          }
        })
        .catch((e) => noteSync('nutritionLogs', false, e, gen));
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [syncRetry.nutritionLogs, userId, hydrated, nutritionLogsSyncReady, nutritionLogs]);

  // ── Mirror custom-food edits up (debounced, echo-guarded, changed rows only) ────
  useEffect(() => {
    if (!userId || !hydrated || !customFoodsSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify(nutritionCustomFoods);
      if (current === customFoodsSnapshotRef.current) return;
      const gen = syncGen();
      pushCustomFoods(userId, nutritionCustomFoods, prevList(customFoodsSnapshotRef.current))
        .then((ok) => {
          noteSync('customFoods', ok, undefined, gen);
          if (ok) {
            customFoodsSnapshotRef.current = current;
            noteBaseRef.current('nutritionCustomFoods', nutritionCustomFoods, userId);
          }
        })
        .catch((e) => noteSync('customFoods', false, e, gen));
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [syncRetry.customFoods, userId, hydrated, customFoodsSyncReady, nutritionCustomFoods]);

  // ── Mirror nutrition prefs (goals + water + favorites) up (jsonb upsert) ──
  useEffect(() => {
    if (!userId || !hydrated || !nutritionPrefsSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify({
        goals: nutritionGoals,
        water,
        waterDate,
        favorites: foodFavorites,
      });
      if (current === nutritionPrefsSnapshotRef.current) return;
      const gen = syncGen();
      pushNutritionPrefs(userId, {
        goals: nutritionGoals,
        water,
        waterDate,
        favorites: foodFavorites,
      })
        .then((ok) => {
          noteSync('nutritionPrefs', ok, undefined, gen);
          if (ok) nutritionPrefsSnapshotRef.current = current;
        })
        .catch((e) => noteSync('nutritionPrefs', false, e, gen));
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [syncRetry.nutritionPrefs, userId, hydrated, nutritionPrefsSyncReady, nutritionGoals, water, waterDate, foodFavorites]);

  // ── Nutrition v2: the plan + water tracker (nutrition_prefs.plan_v2 / water_v2) ──
  // These live in their own storage keys (lib/nutritionPlan.ts, lib/water.ts),
  // not AppDataContext, so this reads the same keys; instances of a key are
  // shared, so writes here reach the screens. Pull is a three-way merge against
  // the last version both sides agreed on (lib/merge3.ts): the plan and water
  // settings stay local only if they changed here since then (an offline edit);
  // today's drinks merge by timestamp, so one undone here stays undone; history
  // keeps the larger total per day. A failed pull (e.g. 0026 not run yet) leaves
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
  // The last doc this device and the cloud agreed on: the cloud's copy after a pull, the sent doc after a push.
  const [nutritionV2Base, setNutritionV2Base, nutritionV2BaseHydrated] = usePersistentState<NutritionV2 | null>(
    v2Key('nutritionV2_synced'),
    null,
  );
  const v2Hydrated = planV2Hydrated && waterPlanV2Hydrated && waterDayV2Hydrated && waterHistoryV2Hydrated && nutritionV2BaseHydrated;
  // The newest local values, read when the pull answers: anything logged while it was in flight
  // (a glass of water tapped on launch) is merged, not overwritten by the copy from when it started.
  const v2Latest = useRef({ plan: nutritionPlanV2, waterPlan: waterPlanV2, day: waterDayV2, history: waterHistoryV2 });
  useEffect(() => {
    v2Latest.current = { plan: nutritionPlanV2, waterPlan: waterPlanV2, day: waterDayV2, history: waterHistoryV2 };
  });
  const [nutritionV2SyncReady, setNutritionV2SyncReady] = useState(false);
  const nutritionV2SnapshotRef = useRef('');

  // The base as the push lane sees it (lib/waterSync.ts): set by this pull and by each successful
  // push, read when a push runs, never from a stale render. The session token drops the results of
  // a push that was still out when the account changed.
  const nutritionV2BaseRef = useRef<NutritionV2 | null>(null);
  const nutritionV2Session = useRef(0);
  // nutritionV2SyncReady as the lane sees it: off in the same tick the account changes, not a render later.
  const nutritionV2ReadyRef = useRef(false);

  useEffect(() => {
    setNutritionV2SyncReady(false);
    nutritionV2SnapshotRef.current = '';
    nutritionV2Session.current += 1;
    nutritionV2BaseRef.current = null; // no base until this account's pull sets one
    nutritionV2ReadyRef.current = false;
    if (!userId || !hydrated || !v2Hydrated) return;
    let active = true;
    (async () => {
      const cloud = await pullNutritionV2(userId);
      if (!active || !cloud) return;
      const local = v2Latest.current;
      const base = nutritionV2Base ?? undefined;
      const plan = pick3(base?.plan ?? undefined, cloud.plan, local.plan);
      const cw = cloud.water;
      let day = local.day;
      if (cw && cw.day.date === local.day.date) {
        const baseEntries = base?.water?.day.date === local.day.date ? base.water.day.entries : undefined;
        const entries = merge3By(baseEntries, cw.day.entries, local.day.entries, (e) => String(e.t));
        day = { date: local.day.date, entries: entries.sort((a, b) => a.t - b.t) };
      } else if (cw && cw.day.date > local.day.date) {
        day = cw.day;
      }
      const history: WaterHistory = { ...(cw?.history ?? {}) };
      for (const [d, oz] of Object.entries(local.history)) history[d] = Math.max(oz, history[d] ?? 0);
      const waterDoc: WaterV2 = { plan: pick3(base?.water?.plan, cw?.plan, local.waterPlan), day, history };
      setNutritionPlanV2(plan);
      setWaterPlanV2(waterDoc.plan);
      setWaterDayV2(day);
      setWaterHistoryV2(history);
      nutritionV2BaseRef.current = cloud;
      setNutritionV2Base(cloud);
      const merged = JSON.stringify({ plan, water: waterDoc });
      // Push only if the merge added something the cloud lacks.
      nutritionV2SnapshotRef.current = merged === JSON.stringify({ plan: cloud.plan, water: cw }) ? merged : '';
      nutritionV2ReadyRef.current = true;
      setNutritionV2SyncReady(true);
    })();
    return () => {
      active = false;
    };
    // Keyed on user + hydration, like the main pull above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, hydrated, v2Hydrated]);

  // Push = pull, merge today's drinks, push (C3 #20), one run at a time: see lib/waterSync.ts.
  const waterSyncDeps = useRef<WaterSyncDeps | null>(null);
  useEffect(() => {
    waterSyncDeps.current = {
      session: () => ({ userId: userId ?? null, token: nutritionV2Session.current }),
      ready: () => nutritionV2ReadyRef.current,
      latest: () => v2Latest.current,
      getSnapshot: () => nutritionV2SnapshotRef.current,
      setSnapshot: (snap) => {
        nutritionV2SnapshotRef.current = snap;
      },
      getBase: () => nutritionV2BaseRef.current,
      setBase: (b) => {
        nutritionV2BaseRef.current = b;
        setNutritionV2Base(b);
      },
      pull: pullNutritionV2,
      push: pushNutritionV2,
      setDay: setWaterDayV2,
      setHistory: setWaterHistoryV2,
      dayOz: (day) => sumOz(day.entries, v2Latest.current.waterPlan),
      today: localDateStr,
      begin: () => {
        const gen = syncGen();
        return (ok, e) => noteSync('nutritionV2', ok, e, gen);
      },
    };
  });
  const [waterSync] = useState(() => createWaterSync(() => waterSyncDeps.current!));

  useEffect(() => {
    if (!userId || !hydrated || !nutritionV2SyncReady) return;
    // The compare (and everything else) runs when the timer fires, on the newest state.
    const t = setTimeout(waterSync.kick, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [syncRetry.nutritionV2, userId, hydrated, nutritionV2SyncReady, nutritionPlanV2, waterPlanV2, waterDayV2, waterHistoryV2, waterSync]);

  // ── Kitchen: pantry + recipes + grocery (nutrition_prefs.kitchen_v2, 0027) ──
  // Pull is the same three-way merge by id (lib/merge3.ts), so a deletion here
  // (a finished shop, a removed recipe) stays deleted and one made on another
  // device arrives. Same failed-pull rule: no pull, no push.
  const [kitchen, setKitchen, kitchenHydratedOwn] = usePersistentState<Kitchen>(v2Key(KITCHEN_KEY), EMPTY_KITCHEN);
  const [kitchenBase, setKitchenBase, kitchenBaseHydrated] = usePersistentState<Kitchen | null>(v2Key(`${KITCHEN_KEY}_synced`), null);
  const kitchenHydrated = kitchenHydratedOwn && kitchenBaseHydrated;
  const kitchenLatest = useRef(kitchen);
  useEffect(() => {
    kitchenLatest.current = kitchen;
  });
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
      const local = kitchenLatest.current;
      const b = kitchenBase ?? undefined;
      const id = (x: { id: string | number }) => String(x.id);
      const merged: Kitchen = cloud
        ? {
            pantry: merge3By(b?.pantry, cloud.pantry, local.pantry, id),
            recipes: merge3By(b?.recipes, cloud.recipes, local.recipes, id),
            grocery: merge3By(b?.grocery, cloud.grocery, local.grocery, id),
            basket: merge3Set(b?.basket, cloud.basket, local.basket),
            planned: merge3Record(b ? (b.planned ?? {}) : undefined, cloud.planned ?? {}, local.planned ?? {}),
          }
        : local;
      setKitchen(merged);
      if (cloud) setKitchenBase(cloud);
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
    const t = setTimeout(() => {
      const current = JSON.stringify(kitchen);
      if (current === kitchenSnapshotRef.current) return;
      const gen = syncGen();
      pushKitchen(userId, kitchen)
        .then((ok) => {
          noteSync('kitchen', ok, undefined, gen);
          if (!ok) return;
          kitchenSnapshotRef.current = current;
          setKitchenBase(kitchen);
        })
        .catch((e) => noteSync('kitchen', false, e, gen));
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
    // setKitchenBase is stable (usePersistentState).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncRetry.kitchen, userId, hydrated, kitchenSyncReady, kitchen]);

  // ── Mirror demographics up (debounced, echo-guarded, jsonb upsert) ────────
  useEffect(() => {
    if (!userId || !hydrated || !demographicsSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify(demographics);
      if (current === demographicsSnapshotRef.current) return;
      const gen = syncGen();
      pushDemographics(userId, demographics)
        .then((ok) => {
          noteSync('demographics', ok, undefined, gen);
          if (ok) demographicsSnapshotRef.current = current;
        })
        .catch((e) => noteSync('demographics', false, e, gen));
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [syncRetry.demographics, userId, hydrated, demographicsSyncReady, demographics]);

  // ── Mirror app settings up (debounced, echo-guarded, jsonb upsert) ────────
  useEffect(() => {
    if (!userId || !hydrated || !settingsSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify({
        unitSystem,
        mascotChatter,
        homeSections,
        accent: accentKey,
        theme: themeKey,
      });
      if (current === settingsSnapshotRef.current) return;
      const gen = syncGen();
      pushSettings(userId, {
        unitSystem,
        mascotChatter,
        homeSections,
        accent: accentKey,
        theme: themeKey,
      })
        .then((ok) => {
          noteSync('settings', ok, undefined, gen);
          if (ok) settingsSnapshotRef.current = current;
        })
        .catch((e) => noteSync('settings', false, e, gen));
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [
    syncRetry.settings,
    userId,
    hydrated,
    settingsSyncReady,
    unitSystem,
    mascotChatter,
    homeSections,
    accentKey,
    themeKey,
  ]);

  // ── Mirror the Gym Mode plan up (debounced, echo-guarded) ─────────────────
  useEffect(() => {
    if (!userId || !hydrated || !gymPlanSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify(gymPlan);
      if (current === gymPlanSnapshotRef.current) return;
      const gen = syncGen();
      pushGymPlan(userId, gymPlan)
        .then((ok) => {
          noteSync('gymPlan', ok, undefined, gen);
          if (ok) gymPlanSnapshotRef.current = current;
        })
        .catch((e) => noteSync('gymPlan', false, e, gen));
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [syncRetry.gymPlan, userId, hydrated, gymPlanSyncReady, gymPlan]);

  // ── Mirror social friends up (debounced, echo-guarded, jsonb upsert) ──────
  useEffect(() => {
    if (!userId || !hydrated || !socialFriendsSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify([...socialFriends].sort());
      if (current === socialFriendsSnapshotRef.current) return;
      const gen = syncGen();
      pushSocialFriends(userId, socialFriends)
        .then((ok) => {
          noteSync('socialFriends', ok, undefined, gen);
          if (ok) socialFriendsSnapshotRef.current = current;
        })
        .catch((e) => noteSync('socialFriends', false, e, gen));
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [syncRetry.socialFriends, userId, hydrated, socialFriendsSyncReady, socialFriends]);

  // ── Mirror DM threads up (debounced, echo-guarded, replace-all) ───────────
  useEffect(() => {
    if (!userId || !hydrated || !socialThreadsSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify(socialThreads);
      if (current === socialThreadsSnapshotRef.current) return;
      const gen = syncGen();
      pushThreads(userId, socialThreads)
        .then((ok) => {
          noteSync('threads', ok, undefined, gen);
          if (ok) socialThreadsSnapshotRef.current = current;
        })
        .catch((e) => noteSync('threads', false, e, gen));
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [syncRetry.threads, userId, hydrated, socialThreadsSyncReady, socialThreads]);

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
    () => ({ session, loaded, profileReady, emailConfirmed, refreshSession, recoveryPending, clearRecoveryPending, authLinkFailed }),
    [session, loaded, profileReady, emailConfirmed, recoveryPending, authLinkFailed],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
