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
import { useAppData, useFoodLogs, useLiftSessions, useWaterCount, type PostComment, useDoses, useStack, useBodyLogs, useGymSetup, usePrefs, useFoodSetup } from './AppDataContext';
import { pullProfile, pushProfile } from './profileSync';
import { placeHeldStack, planBehind, withCloudPlan, withLocal, HELD_STACK_KEY, type HeldStack } from './stackMerge';
import { pullStacks, pushStacks, stackPlanColumns } from './stacksSync';
import { touchedIds } from './syncMarks';
import { syncMarks as marks } from './syncMarksStore';
import { noteDeletes, recordedDeletes } from './syncDeletes';
import { hasSignIn, readSignedIn, runPush } from './pushLane';
import { pullDoseLogs, pushDoseLogs } from './doseLogsSync';
import { prevList } from './syncRows';
import { bumpPush, noteSettled, syncPending, noteSync, resetSyncHealth, retryNow, syncGen, useSyncRetry } from './syncHealth';
import { identifyUser } from './analytics';
import { settleCreatorCode } from './creatorCode';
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
import { keepLocalFields, merge3By, merge3Record, merge3Set, pick3, type Merge3Opts } from './merge3';
import { createWaterSync, type WaterSyncDeps } from './waterSync';
import { flushPersistentWrites, isNewestValue, usePersistentState } from './storage';
import { scopedKey } from './localUserId';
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
import { isPickableAccent, legacyAccent } from './theme';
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
  // The account's own stacks and body stats have arrived on this phone this session (true signed out).
  // For a write that depends on what the account already has: "none on this phone" isn't "none".
  accountDataReady: boolean;
  /** Just the stacks. */
  stacksReady: boolean;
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
  accountDataReady: true,
  stacksReady: true,
});

export const useSession = () => useContext(SessionContext);

// A pull that brings nothing new must not replace the list: every set re-renders the whole
// app and re-saves to disk, and launch used to do that ~18 times in a row (perf, 11-14).
const changed = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);

const SETTING_FIELDS = ['unitSystem', 'mascotChatter', 'homeSections', 'accent', 'theme'];
// Lists saved on the phone under another name than sync's.
const STORED_AS: Record<string, string> = { weights: 'weights_v2', liftSessions: 'liftSessions_v2', restPeriods: 'siteRestPeriods' };
/** Effects run a moment after their render. A pull can land in between, and the rows it brought must not be
 *  measured against the older ones on screen: they would all look like changes made here (D11). */
const newest = (owner: string, name: string, shown: unknown) => isNewestValue(scopedKey(STORED_AS[name] ?? name, owner), shown);
const PROFILE_FIELDS = ['username', 'userName', 'nickname', 'bio', 'profilePic', 'usernameLastChanged'];

// 2 s (was 0.6 s, perf 11-14): a burst of taps is one upload, not one per tap.
const PUSH_DEBOUNCE_MS = 2000;

// Coming back to the app re-pulls at most once a minute (pulling down Control Center flips
// AppState too, and each pull is ~14 small reads).
const FOREGROUND_PULL_MIN_MS = 60_000;

// Social only (off). Every other list merges through lib/syncMarks.ts. Cloud wins on overlap;
// local-only rows are kept and appended. The local order is preserved.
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

// ── What names a row in each synced list (lib/syncMarks.ts) ───────────────────
const idOf = (x: { id: string | number }) => String(x.id);
const dateOf = (x: { date: string }) => x.date;
const wordOf = (x: string) => x;
const entryOf = (x: [string, number]) => x[0];

type PushList<T> = {
  tag: string; // lib/syncHealth's name for the table
  list: string; // lib/syncMarks' name for the list
  rows: T[];
  keyOf: (x: T) => string;
  ready: boolean;
  snapshot: React.RefObject<string>;
  send: (userId: string, rows: T[], prev: T[] | null) => Promise<boolean>;
  /** False for a row that has no cloud row of its own (a stack with no compounds). */
  inCloud?: (x: T) => boolean;
  /** A new row can carry a deleted one's id (a weigh-in's id is its date): sending it clears that record. */
  reusesIds?: boolean;
};

/** Mirror one list up: debounced, skipped when nothing changed, and the marks go only once it's confirmed. */
function usePushList<T>(userId: string | null, { tag, list, rows, keyOf, ready, snapshot, send, inCloud, reusesIds }: PushList<T>) {
  const retry = useSyncRetry()[tag];
  const how = useRef({ keyOf, send, inCloud, reusesIds });
  useEffect(() => {
    how.current = { keyOf, send, inCloud, reusesIds };
  });
  // Rows in a push the cloud hasn't confirmed. It may have them or not (the answer can be lost after the
  // write landed), so they're sent again, or deleted, whatever the snapshot says.
  const out = useRef({ owner: '', rows: new Map<string, T>() });
  useEffect(() => {
    if (!userId || !ready) return;
    const t = setTimeout(() => {
      const current = JSON.stringify(rows);
      const h = how.current;
      if (out.current.owner !== userId) out.current = { owner: userId, rows: new Map() };
      const unsure = out.current.rows;
      if (current === snapshot.current && !unsure.size) {
        marks.pushed(userId, list, rows, h.keyOf, h.inCloud); // changed and changed back: nothing is waiting
        return;
      }
      runPush(tag, (gen) => {
        const base = prevList<T>(snapshot.current);
        const here = new Set(rows.map(h.keyOf));
        const prev = base && [...base.filter((x) => !unsure.has(h.keyOf(x))), ...[...unsure].filter(([id]) => !here.has(id)).map(([, x]) => x)];
        const ids = touchedIds(prev, rows, h.keyOf);
        for (const x of [...(prev ?? []), ...rows]) if (ids.has(h.keyOf(x))) unsure.set(h.keyOf(x), x);
        // On disk before it's sent, so a kill in between still knows what may have landed.
        marks.sending(userId, list, [...ids]);
        return async () => {
          await flushPersistentWrites();
          if (gen !== syncGen()) return false;
          if (!(await tellDeletes(userId, list, rows, h.keyOf, gen, h.reusesIds, h.inCloud)) || gen !== syncGen()) return false;
          return h.send(userId, rows, prev);
        };
      }, () => {
        unsure.clear();
        snapshot.current = current;
        marks.pushed(userId, list, rows, h.keyOf, h.inCloud);
      });
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [retry, userId, ready, rows, tag, list, snapshot]);
}

/** Record this list's deletes before the push that makes them: another phone that finds a row gone must find
 *  why. False = no answer, so the push waits. */
async function tellDeletes<T>(userId: string, list: string, rows: T[], keyOf: (x: T) => string, gen: number, reusesIds?: boolean, inCloud?: (x: T) => boolean) {
  const { add, clear } = marks.deletesFor(userId, list, rows, keyOf, reusesIds, inCloud);
  if (!add.length && !clear.length) return true;
  const noted = await noteDeletes(list, add, clear);
  if (noted === 'done' && gen === syncGen()) marks.deletesTold(userId, list, add, clear);
  return noted !== 'failed';
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const { username, userName, nickname, bio, profilePic, usernameLastChanged, setUsername, setUserName, setNickname, setBio, setProfilePic, setUsernameLastChanged, customSymptoms, setCustomSymptoms, posts, setPosts, postComments, setPostComments, setDemographics, mascotChatter, setMascotChatter, homeSections, setHomeSections, socialFriends, setSocialFriends, socialThreads, setSocialThreads } = useAppData();
  const { doses, setDoses, siteLogs, setSiteLogs, restPeriods, setRestPeriods } = useDoses();
  const { protocols, setProtocols, customCompounds, setCustomCompounds, bloodworkDraws, setBloodworkDraws } = useStack();
  const { symptomEntries, setSymptomEntries, weights, setWeights, progressPhotos, setProgressPhotos } = useBodyLogs();
  const { customExercises, setCustomExercises, gymPlan, setGymPlan } = useGymSetup();
  const { hydrated: dataHydrated, dataOwner, unitSystem, setUnitSystem } = usePrefs();
  const { setWater, setWaterDate, water, waterDate } = useWaterCount();
  const { setLiftSessions, liftSessions } = useLiftSessions();
  const { setNutritionLogs, nutritionLogs } = useFoodLogs();
  const { nutritionCustomFoods, setNutritionCustomFoods, nutritionGoals, setNutritionGoals, foodFavorites, setFoodFavorites, demographics } = useFoodSetup();
  const { accentKey, setAccentKey, themeKey, setThemeKey, hydrated: themeHydrated } = useTheme();
  // The settings pull compares the cloud's legacy accent with this phone's own; it reads these at
  // run time so the stored accent has loaded first (else a Steel phone reads as the default, E21).
  const accentNowRef = useRef(accentKey);
  accentNowRef.current = accentKey;
  const themeHydratedRef = useRef(themeHydrated);
  themeHydratedRef.current = themeHydrated;

  const [session, setSession] = useState<Session | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const profileReadRef = useRef(false);
  const [profileSyncReady, setProfileSyncReady] = useState(false); // the profile was read, so it may be sent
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
  // What this account has had a good first pull of since launch. A launch with no connection leaves the
  // rest out, so coming back to the app reads those as a first pull, not a refresh (they used to wait for a restart).
  const pulledRef = useRef(new Set<string>());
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
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      setLoaded(true);
      // Signed in again (same account, after an expiry): push what waited now, not on the next app
      // open. The timed retries may be spent, and the "Not synced" sheet promised it sends on its own.
      if (s && (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED')) retryNow(true);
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

  // ── What this phone changed and the cloud doesn't have yet (lib/syncMarks.ts, D10) ──
  // Loaded per account, before that account's first pull.
  const [marksFor, setMarksFor] = useState('');
  useEffect(() => {
    if (!dataHydrated || !dataOwner) {
      if (!dataOwner) marks.close();
      return;
    }
    let active = true;
    void marks.open(dataOwner).then((ok) => {
      if (active && ok) setMarksFor(dataOwner);
    });
    return () => {
      active = false;
      setMarksFor(''); // signing back in to the same account loads them again before anything syncs
    };
  }, [dataHydrated, dataOwner]);
  // The lists on screen are this signed-in account's own, and so are its marks. The session and the lists
  // learn of an account switch separately; syncing in between would mix two accounts.
  const hydrated = dataHydrated && !!userId && dataOwner === userId && marksFor === userId;

  // Every change to a synced list or value is noted here as it lands, from any screen. The pulls below
  // tell the marks what they applied, so only changes made on this phone count.
  const waterDayRef = useRef<string | null>(null);
  useEffect(() => {
    if (!dataHydrated || !dataOwner) return;
    const look = <T,>(list: string, rows: T[], keyOf: (x: T) => string) => newest(dataOwner, list, rows) && marks.track(dataOwner, list, rows, keyOf);
    look('doses', doses, idOf);
    look('protocols', protocols, idOf);
    look('customCompounds', customCompounds, idOf);
    look('symptomEntries', symptomEntries, idOf);
    look('customSymptoms', customSymptoms, idOf);
    look('weights', weights, dateOf);
    look('liftSessions', liftSessions, idOf);
    look('customExercises', customExercises, idOf);
    look('progressPhotos', progressPhotos, idOf);
    look('bloodworkDraws', bloodworkDraws, idOf);
    look('siteLogs', siteLogs, idOf);
    look('nutritionLogs', nutritionLogs, idOf);
    look('nutritionCustomFoods', nutritionCustomFoods, idOf);
    look('foodFavorites', foodFavorites, wordOf);
    if (newest(dataOwner, 'restPeriods', restPeriods)) marks.track(dataOwner, 'restPeriods', Object.entries(restPeriods), entryOf);
  }, [dataHydrated, dataOwner, marksFor, doses, protocols, customCompounds, symptomEntries, customSymptoms, weights, liftSessions, customExercises,
    progressPhotos, bloodworkDraws, siteLogs, nutritionLogs, nutritionCustomFoods, foodFavorites, restPeriods]);
  useEffect(() => {
    if (!dataHydrated || !dataOwner) return;
    const values = { username, userName, nickname, bio, profilePic, usernameLastChanged, demographics, nutritionGoals, unitSystem, mascotChatter, homeSections };
    for (const [name, v] of Object.entries(values)) if (newest(dataOwner, name, v)) marks.trackDoc(dataOwner, name, v);
    if (themeHydrated) {
      if (isNewestValue('accent', accentKey)) marks.trackDoc(dataOwner, 'accent', accentKey);
      if (isNewestValue('theme', themeKey)) marks.trackDoc(dataOwner, 'theme', themeKey);
    }
    if (!newest(dataOwner, 'waterDate', waterDate) || !newest(dataOwner, 'water', water)) return;
    // The count starts over at midnight: that isn't someone changing it.
    const newDay = waterDayRef.current !== null && waterDayRef.current !== `${dataOwner}|${waterDate}`;
    waterDayRef.current = `${dataOwner}|${waterDate}`;
    if (newDay) marks.adoptDoc(dataOwner, 'water', water);
    else marks.trackDoc(dataOwner, 'water', water);
  }, [dataHydrated, dataOwner, marksFor, username, userName, nickname, bio, profilePic, usernameLastChanged, demographics, nutritionGoals, unitSystem,
    mascotChatter, homeSections, themeHydrated, accentKey, themeKey, water, waterDate]);
  /** Take a cloud value, unless this phone changed it since it last synced. True = taken. */
  const take = <T,>(name: string, cloud: T, set: (v: T) => void): boolean => {
    if (!userId || marks.docWaiting(userId, name)) return false;
    set(cloud);
    marks.adoptDoc(userId, name, cloud);
    return true;
  };

  // Analytics knows the account by its random id only (lib/analytics.ts).
  useEffect(() => identifyUser(userId), [userId]);
  // Creator codes (D1): files a code typed before the account existed, and tags analytics with it.
  useEffect(() => void settleCreatorCode(userId), [userId]);
  // A new account (or signed out) starts with a clean sync record; its 12 h clock comes back from the phone.
  useEffect(() => resetSyncHealth(userId), [userId]);
  // Files this phone's push token once a day when notifications are already allowed (never asks).
  usePushTokenSync(userId);

  // ── Pull profile on login ─────────────────────────────────────────────────
  useEffect(() => {
    if (!userId || !hydrated) {
      // No session — nothing to pull; the gate can proceed on local state. Signed in, a moment: this
      // account's own copy and marks are still loading.
      setProfileReady(!userId);
      setProfileSyncReady(false);
      profileReadRef.current = false;
      snapshotRef.current = '';
      return;
    }
    if (profileReadRef.current) return; // back in the app: only a read that never worked runs again
    let active = true;
    (async () => {
      const p = (await hasSignIn()) ? await pullProfile(userId) : undefined;
      if (!active) return;
      if (p) {
        // Only overwrite local fields the cloud actually populated, and none this phone changed since it
        // last synced. An emptied field isn't kept over a saved one: a field that failed to load looks the same.
        const field = <T extends string | number>(name: string, cloud: T, local: T, set: (v: T) => void): T => {
          if (cloud && !(local && marks.docWaiting(userId, name))) {
            set(cloud);
            marks.adoptDoc(userId, name, cloud);
          }
          return cloud || (marks.docOwed(userId, name) ? cloud : local);
        };
        // Seed the echo-guard with the cloud's own values: an unchanged profile isn't sent back, and a
        // field kept from this phone is, also when the cloud has none (D11).
        snapshotRef.current = JSON.stringify({
          username: field('username', p.username, username, setUsername),
          userName: field('userName', p.fullName, userName, setUserName),
          nickname: field('nickname', p.nickname, nickname, setNickname),
          bio: field('bio', p.bio, bio, setBio),
          profilePic: field('profilePic', p.avatarUrl, profilePic, setProfilePic),
          usernameLastChanged: field('usernameLastChanged', p.usernameLastChanged, usernameLastChanged, setUsernameLastChanged),
        });
        marks.docsPulled(userId, PROFILE_FIELDS);
        noteSettled('profile', snapshotRef.current);
      }
      // A failed read sends nothing: this phone may hold an older or empty profile. The change stays marked.
      if (p !== undefined) {
        profileReadRef.current = true;
        setProfileSyncReady(true);
      }
      setProfileReady(true);
    })();
    return () => {
      active = false;
    };
    // Keyed on which user is signed in (their own data loaded), and coming back to the app.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, hydrated, pullTick]);

  // ── Mirror local profile edits up (debounced, echo-guarded) ───────────────
  useEffect(() => {
    if (!userId || !hydrated || !profileSyncReady) return;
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
      runPush('profile', () => {
        snapshotRef.current = ''; // unknown until it's confirmed: the write can land and its answer be lost
        return () => pushProfile(userId, { username, fullName: userName, nickname, bio, avatarUrl: profilePic, usernameLastChanged });
      }, () => {
        snapshotRef.current = current;
        const sent = { username, userName, nickname, bio, profilePic, usernameLastChanged };
        for (const [name, v] of Object.entries(sent)) marks.docPushed(userId, name, v);
      });
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [
    syncRetry.profile,
    userId,
    hydrated,
    profileSyncReady,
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
  const waterNowRef = useRef({ water, date: waterDate });
  useEffect(() => {
    latestListsRef.current = {
      doses, protocols, customCompounds, symptomEntries, customSymptoms, weights, liftSessions,
      customExercises, progressPhotos, bloodworkDraws, siteLogs, restPeriods, nutritionLogs,
      nutritionCustomFoods,
    };
    waterNowRef.current = { water, date: waterDate };
  });

  // ── Pull doses + protocols on login (after local hydration) ───────────────
  // Waits for AppDataContext to finish hydrating from AsyncStorage so the merge
  // sees the real local data, not the initial empty arrays. Cloud wins per id;
  // local-only rows are kept. A failed pull leaves the relevant *SyncReady
  // false, so the push effects below never run — a collection we couldn't read
  // is never replaced (which would wipe the cloud rows behind it).
  useEffect(() => {
    if (!userId || !hydrated) {
      // A return to the app while signed out must not make the next sign-in look like a refresh.
      handledPullTickRef.current = pullTick;
      pulledRef.current.clear();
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
    // One list: read it, merge it into the list as it is when the answer lands (a row logged meanwhile is
    // kept), and leave the push to send whatever only this phone has. The rules are lib/merge3.ts
    // merge3Rows; what counts as changed or deleted here is lib/syncMarks.ts.
    const pullList = async <T,>(o: {
      tag: string;
      list: string;
      rows: T[];
      keyOf: (x: T) => string;
      pull: (userId: string) => Promise<T[] | null>;
      set: React.Dispatch<React.SetStateAction<T[]>>;
      snapshot: React.RefObject<string>;
      ready: (v: boolean) => void;
      combine?: Merge3Opts<T>['combine'];
      combineEdited?: Merge3Opts<T>['combineEdited'];
      /** The cloud has a column for something only this phone still knows: send those rows again. */
      behind?: (merged: T[], cloud: T[]) => boolean;
    }) => {
      const again = refresh && pulledRef.current.has(o.list);
      // Refresh only: skip a list with something still unsent, and drop the answer if the list changed
      // while the request was out (a push may have landed in between, so the answer is older than it).
      if (again && o.snapshot.current !== JSON.stringify(o.rows)) return;
      const cloud = await readSignedIn(() => o.pull(userId));
      if (!active || !cloud) return;
      const missing = marks.missingThere(userId, o.list, cloud, o.keyOf);
      const deletedThere = missing.length ? await readSignedIn(() => recordedDeletes(userId, o.list, missing)) : undefined;
      if (deletedThere === null) return; // couldn't ask: decide nothing, as if the pull had failed
      const allPending = await syncPending(o.tag);
      if (!active || (again && latestListsRef.current[o.list] !== o.rows)) return;
      let snap = '';
      let toSend = false;
      o.set((base) => {
        const m = marks.merge(userId, o.list, base, cloud, { key: o.keyOf, combine: o.combine, combineEdited: o.combineEdited, deletedThere, allPending });
        const behind = !!o.behind?.(m.merged, cloud);
        toSend = m.toSend || behind;
        snap = behind ? JSON.stringify(cloud) : m.snap;
        return changed(base, m.merged) ? m.merged : base;
      });
      o.snapshot.current = snap;
      noteSettled(o.tag, toSend ? '' : snap);
      pulledRef.current.add(o.list);
      o.ready(true);
      if (toSend) bumpPush(o.tag); // even when nothing on this phone changed
    };
    // Launch-only values: read once per account, again only if that read never worked.
    const once = (name: string) => refresh && pulledRef.current.has(name);

    void pullList({ tag: 'doseLogs', list: 'doses', rows: doses, keyOf: idOf, pull: pullDoseLogs, set: setDoses, snapshot: dosesSnapshotRef, ready: setDosesSyncReady });
    void pullList({
      tag: 'stacks', list: 'protocols', rows: protocols, keyOf: idOf, pull: pullStacks, set: setProtocols, snapshot: protocolsSnapshotRef, ready: setProtocolsSyncReady,
      combine: withLocal,
      combineEdited: withCloudPlan,
      behind: (merged, cloud) => stackPlanColumns() === true && planBehind(merged, cloud),
    });
    void pullList({
      tag: 'customCompounds', list: 'customCompounds', rows: customCompounds, keyOf: idOf, pull: pullCustomCompounds, set: setCustomCompounds,
      snapshot: customCompoundsSnapshotRef, ready: setCustomCompoundsSyncReady,
      // riskSetByUser has no cloud column (E17b): keep this device's marker when the cloud row wins.
      combine: (l, c) => (l.riskSetByUser === true && c.riskSetByUser !== true ? { ...c, riskSetByUser: true } : c),
    });
    void pullList({ tag: 'symptomEntries', list: 'symptomEntries', rows: symptomEntries, keyOf: idOf, pull: pullSymptomEntries, set: setSymptomEntries, snapshot: symptomEntriesSnapshotRef, ready: setSymptomEntriesSyncReady });
    void pullList({ tag: 'customSymptoms', list: 'customSymptoms', rows: customSymptoms, keyOf: idOf, pull: pullCustomSymptoms, set: setCustomSymptoms, snapshot: customSymptomsSnapshotRef, ready: setCustomSymptomsSyncReady });
    (async () => {
      // Social is off: its lists were never loaded from disk (AppDataContext), so no pull, which
      // also keeps *SyncReady false and blocks the push below from replacing the cloud copy.
      if (!SOCIAL_ENABLED) return;
      if (once('posts')) return;
      const cloud = await readSignedIn(() => pullPosts(userId));
      if (!active || !cloud) return;
      const merged = mergeById(posts, cloud);
      if (changed(posts, merged)) setPosts(merged);
      const localOnly = posts.some((p) => !cloud.some((x) => x.id === p.id));
      postsSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      pulledRef.current.add('posts');
      noteSettled('posts', postsSnapshotRef.current);
      setPostsSyncReady(true);
    })();
    (async () => {
      // Social is off: its lists were never loaded from disk (AppDataContext), so no pull, which
      // also keeps *SyncReady false and blocks the push below from replacing the cloud copy.
      if (!SOCIAL_ENABLED) return;
      if (once('postComments')) return;
      const cloud = await readSignedIn(() => pullPostComments(userId));
      if (!active || !cloud) return;
      const merged = mergePostComments(postComments, cloud);
      if (changed(postComments, merged)) setPostComments(merged);
      const localOnly = Object.entries(postComments).some(([pid, arr]) =>
        arr.some((c) => !(cloud[pid] ?? []).some((x) => x.id === c.id)),
      );
      postCommentsSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      pulledRef.current.add('postComments');
      noteSettled('postComments', postCommentsSnapshotRef.current);
      setPostCommentsSyncReady(true);
    })();
    void pullList({
      tag: 'weights', list: 'weights', rows: weights, keyOf: dateOf, pull: pullWeights, set: setWeights, snapshot: weightsSnapshotRef, ready: setWeightsSyncReady,
      // E24: before migration 0037 the cloud has no source column; a weigh-in imported from Health
      // keeps its tag here while the cloud copy still matches it. After 0037 the tag rides the cloud
      // too (D27), so a reinstall keeps it.
      combine: (l, c) => (l.source && !c.source && l.kg === c.kg ? { ...c, source: l.source } : c),
    });
    void pullList({
      tag: 'liftSessions', list: 'liftSessions', rows: liftSessions, keyOf: idOf, pull: pullLiftSessions, set: setLiftSessions, snapshot: liftSessionsSnapshotRef, ready: setLiftSessionsSyncReady,
      // A session this phone has MORE sets in keeps its local copy and is sent again, so a relaunch's
      // first pull can't roll sets back (audit 11-18 #1). Trade-off, accepted: a set deleted on
      // ANOTHER device can come back from a phone that still holds the longer copy.
      combine: (l, c) => ((l.sets?.length ?? 0) > (c.sets?.length ?? 0) ? l : c),
    });
    void pullList({ tag: 'customExercises', list: 'customExercises', rows: customExercises, keyOf: idOf, pull: pullCustomExercises, set: setCustomExercises, snapshot: customExercisesSnapshotRef, ready: setCustomExercisesSyncReady });
    void pullList({
      tag: 'progressPhotos', list: 'progressPhotos', rows: progressPhotos, keyOf: idOf, pull: pullProgressPhotos, set: setProgressPhotos, snapshot: progressPhotosSnapshotRef, ready: setProgressPhotosSyncReady,
      // The day it was added (C25): this phone's own stamp beats the row's first-push day (a photo
      // added offline or before sign-in pushes later). An edited photo keeps the uploaded image.
      combine: (l, c) => (l.addedAt ? { ...c, addedAt: l.addedAt } : c),
      combineEdited: (l, c) => ({ ...l, dataUrl: c.dataUrl || l.dataUrl }),
    });
    void pullList({ tag: 'bloodworkDraws', list: 'bloodworkDraws', rows: bloodworkDraws, keyOf: idOf, pull: pullBloodworkDraws, set: setBloodworkDraws, snapshot: bloodworkSnapshotRef, ready: setBloodworkSyncReady });
    void pullList({ tag: 'siteLogs', list: 'siteLogs', rows: siteLogs, keyOf: idOf, pull: pullSiteLogs, set: setSiteLogs, snapshot: siteLogsSnapshotRef, ready: setSiteLogsSyncReady });
    (async () => {
      const again = refresh && pulledRef.current.has('restPeriods');
      if (again && restPeriodsSnapshotRef.current !== JSON.stringify(restPeriods)) return;
      const cloud = await readSignedIn(() => pullRestPeriods(userId));
      if (!active || !cloud) return;
      const deletedThere = await readSignedIn(() => recordedDeletes(userId, 'restPeriods', marks.missingThere(userId, 'restPeriods', Object.entries(cloud), entryOf)));
      if (!active || !deletedThere || (again && latestListsRef.current.restPeriods !== restPeriods)) return;
      let snap = '';
      let toSend = false;
      setRestPeriods((base) => {
        const m = marks.merge(userId, 'restPeriods', Object.entries(base), Object.entries(cloud), { key: entryOf, deletedThere });
        const merged = Object.fromEntries(m.merged);
        toSend = m.toSend;
        snap = toSend ? '' : JSON.stringify(merged);
        return changed(base, merged) ? merged : base;
      });
      restPeriodsSnapshotRef.current = snap;
      noteSettled('restPeriods', snap);
      pulledRef.current.add('restPeriods');
      setRestPeriodsSyncReady(true);
      if (toSend) bumpPush('restPeriods');
    })();
    // A cloud row without nutrients (before migration 0036, or from an older app) keeps the phone's. Behind =
    // the cloud has the column but lacks what the phone kept: only those rows go up again.
    void pullList({
      tag: 'nutritionLogs', list: 'nutritionLogs', rows: nutritionLogs, keyOf: idOf, pull: pullNutritionLogs, set: setNutritionLogs, snapshot: nutritionLogsSnapshotRef, ready: setNutritionLogsSyncReady,
      combine: (l, c) => keepLocalFields([l], [c], LOG_LOCAL_FIELDS).list[0],
      behind: (merged, cloud) => nutrientColumns('nutrition_logs') === true && keepLocalFields(merged, cloud, LOG_LOCAL_FIELDS).filled,
    });
    void pullList({
      tag: 'customFoods', list: 'nutritionCustomFoods', rows: nutritionCustomFoods, keyOf: idOf, pull: pullCustomFoods, set: setNutritionCustomFoods, snapshot: customFoodsSnapshotRef, ready: setCustomFoodsSyncReady,
      combine: (l, c) => keepLocalFields([l], [c], FOOD_LOCAL_FIELDS).list[0],
      behind: (merged, cloud) => nutrientColumns('nutrition_custom_foods') === true && keepLocalFields(merged, cloud, FOOD_LOCAL_FIELDS).filled,
    });
    (async () => {
      if (once('nutritionPrefs')) return;
      const cloud = await readSignedIn(() => pullNutritionPrefs(userId));
      if (!active || !cloud) return;
      // One saved list, not a row each: a phone with an older copy can write back one that was deleted. Adding
      // it again clears its record first, so one still on record is gone (D11).
      const deletedThere = await readSignedIn(() => recordedDeletes(userId, 'foodFavorites', [...cloud.favorites, ...marks.missingThere(userId, 'foodFavorites', cloud.favorites, wordOf)]));
      if (!active || !deletedThere) return;
      const cloudFavs = cloud.favorites.filter((f) => !deletedThere.has(f));
      if (cloud.goals) take('nutritionGoals', cloud.goals, setNutritionGoals);
      // Water is a TODAY-only counter: adopt the cloud value only when the cloud
      // row was written on this same local day (another device, same day).
      // A stale day-key — or null, on rows predating migration 0022 — means the
      // count has expired, so leave the local (already-zeroed) value alone.
      const today = localDateStr();
      const cloudWaterIsToday = cloud.waterDate === today;
      const mine = waterNowRef.current;
      const keepMine = mine.date === today && mine.water > 0 && marks.docWaiting(userId, 'water');
      if (cloudWaterIsToday && typeof cloud.water === 'number' && !keepMine) {
        setWaterDate(today);
        setWater(cloud.water);
        waterDayRef.current = `${userId}|${today}`;
        marks.adoptDoc(userId, 'water', cloud.water);
      }
      // Favorites are a set: every one from either side, except one taken off here and not sent yet.
      let mergedFavs = cloudFavs;
      let favsToSend = false;
      setFoodFavorites((base) => {
        const m = marks.merge(userId, 'foodFavorites', base, cloudFavs, { key: wordOf, deletedThere });
        mergedFavs = m.merged;
        favsToSend = m.toSend || cloudFavs.length !== cloud.favorites.length;
        return changed(base, m.merged) ? m.merged : base;
      });
      // Push local up if the cloud row is missing pieces or this phone's favorites differ.
      const localOnly = !cloud.goals || cloud.water == null || !cloudWaterIsToday || favsToSend;
      nutritionPrefsSnapshotRef.current = localOnly
        ? ''
        : JSON.stringify({
            goals: cloud.goals,
            water: cloud.water,
            waterDate: cloud.waterDate,
            favorites: mergedFavs,
          });
      marks.docsPulled(userId, ['nutritionGoals', 'water']);
      noteSettled('nutritionPrefs', marks.docWaiting(userId, 'nutritionGoals') || keepMine ? '' : nutritionPrefsSnapshotRef.current);
      pulledRef.current.add('nutritionPrefs');
      setNutritionPrefsSyncReady(true);
    })();
    (async () => {
      if (once('demographics')) return;
      const res = await readSignedIn(() => pullDemographics(userId));
      if (!active || !res) return;
      if (res.demographics) take('demographics', res.demographics, setDemographics); // the cloud's, unless changed here since
      const localOnly = !res.demographics && demographics != null;
      demographicsSnapshotRef.current = localOnly
        ? ''
        : JSON.stringify(res.demographics ?? demographics);
      marks.docsPulled(userId, ['demographics']);
      noteSettled('demographics', marks.docWaiting(userId, 'demographics') ? '' : demographicsSnapshotRef.current);
      pulledRef.current.add('demographics');
      setDemographicsSyncReady(true);
    })();
    (async () => {
      if (once('settings')) return;
      const res = await readSignedIn(() => pullSettings(userId));
      if (!active || !res) return;
      for (let i = 0; i < 40 && !themeHydratedRef.current; i++) await new Promise((r) => setTimeout(r, 50));
      if (!active) return;
      const mine = accentNowRef.current;
      const c0 = res.settings;
      // A legacy accent (Emerald) that is just this phone's own pick written the old way (every accent
      // but Violet reads as Emerald there) keeps the phone's pick, e.g. before migration 0038 runs (E21).
      const c =
        c0?.accent && !isPickableAccent(c0.accent) && c0.accent === legacyAccent(mine)
          ? { ...c0, accent: mine }
          : c0;
      if (c) {
        if (c.unitSystem) take('unitSystem', c.unitSystem, setUnitSystem);
        if (typeof c.mascotChatter === 'boolean') take('mascotChatter', c.mascotChatter, setMascotChatter);
        if (c.homeSections) take('homeSections', c.homeSections, setHomeSections);
        if (c.accent) take('accent', c.accent, setAccentKey);
        if (c.theme) take('theme', c.theme, setThemeKey);
      }
      // Snapshot the cloud's values (this phone's where it has none), so an unchanged settings bundle
      // doesn't echo a push and one kept from this phone does; '' (no cloud row yet) forces local up.
      const orMine = <T,>(name: string, cloud: T | null | undefined, local: T) => cloud ?? (marks.docWaiting(userId, name) ? null : local);
      settingsSnapshotRef.current = c
        ? JSON.stringify({
            unitSystem: orMine('unitSystem', c.unitSystem, unitSystem),
            mascotChatter: orMine('mascotChatter', c.mascotChatter, mascotChatter),
            homeSections: orMine('homeSections', c.homeSections, homeSections),
            accent: orMine('accent', c.accent, accentKey),
            theme: orMine('theme', c.theme, themeKey),
          })
        : '';
      marks.docsPulled(userId, SETTING_FIELDS);
      noteSettled('settings', SETTING_FIELDS.some((f) => marks.docWaiting(userId, f)) ? '' : settingsSnapshotRef.current);
      pulledRef.current.add('settings');
      setSettingsSyncReady(true);
    })();
    (async () => {
      if (once('gymPlan')) return;
      const res = await readSignedIn(() => pullGymPlan(userId));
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
      noteSettled('gymPlan', pushLocal ? '' : gymPlanSnapshotRef.current); // a newer local plan is still owed
      pulledRef.current.add('gymPlan');
      setGymPlanSyncReady(true);
    })();
    (async () => {
      // Social is off: its lists were never loaded from disk (AppDataContext), so no pull, which
      // also keeps *SyncReady false and blocks the push below from replacing the cloud copy.
      if (!SOCIAL_ENABLED) return;
      if (once('socialFriends')) return;
      const res = await readSignedIn(() => pullSocialFriends(userId));
      if (!active || !res) return;
      const merged = new Set<string>([...socialFriends, ...res.friends]);
      setSocialFriends(merged);
      const localOnly = [...socialFriends].some((f) => !res.friends.includes(f));
      socialFriendsSnapshotRef.current = localOnly ? '' : JSON.stringify([...merged].sort());
      pulledRef.current.add('socialFriends');
      noteSettled('socialFriends', socialFriendsSnapshotRef.current);
      setSocialFriendsSyncReady(true);
    })();
    (async () => {
      // Social is off: its lists were never loaded from disk (AppDataContext), so no pull, which
      // also keeps *SyncReady false and blocks the push below from replacing the cloud copy.
      if (!SOCIAL_ENABLED) return;
      if (once('threads')) return;
      const cloud = await readSignedIn(() => pullThreads(userId));
      if (!active || !cloud) return;
      const merged = mergeRecordById(socialThreads, cloud);
      if (changed(socialThreads, merged)) setSocialThreads(merged);
      const localOnly = Object.entries(socialThreads).some(([tid, msgs]) =>
        msgs.some((m) => !(cloud[tid] ?? []).some((x) => x.id === m.id)),
      );
      socialThreadsSnapshotRef.current = localOnly ? '' : JSON.stringify(merged);
      pulledRef.current.add('threads');
      noteSettled('threads', socialThreadsSnapshotRef.current);
      setSocialThreadsSyncReady(true);
    })();
    return () => {
      active = false;
    };
    // Keyed on user + hydration (+ pullTick: coming back to the app). doses/protocols are
    // read at run time on purpose — adding them as deps would re-pull on every local edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, hydrated, pullTick]);

  // ── Mirror the lists up (usePushList: debounced, echo-guarded) ────────────
  // Only changed rows go up and only removed ids are deleted (lib/syncRows.ts pushChanged); stacks and
  // weigh-ins have no row id of their own, so they are replaced, leaving rows another phone added.
  const up = hydrated ? userId : null;
  usePushList(up, { tag: 'doseLogs', list: 'doses', rows: doses, keyOf: idOf, ready: dosesSyncReady, snapshot: dosesSnapshotRef, send: pushDoseLogs });
  usePushList(up, {
    tag: 'stacks', list: 'protocols', rows: protocols, keyOf: idOf, ready: protocolsSyncReady, snapshot: protocolsSnapshotRef,
    send: (uid, rows, prev) => pushStacks(uid, rows, prev, marks.knownIds(uid, 'protocols', rows, idOf)),
    inCloud: (p) => Array.isArray(p.items) && p.items.length > 0,
  });
  usePushList(up, { tag: 'customCompounds', list: 'customCompounds', rows: customCompounds, keyOf: idOf, ready: customCompoundsSyncReady, snapshot: customCompoundsSnapshotRef, send: pushCustomCompounds });
  usePushList(up, { tag: 'symptomEntries', list: 'symptomEntries', rows: symptomEntries, keyOf: idOf, ready: symptomEntriesSyncReady, snapshot: symptomEntriesSnapshotRef, send: pushSymptomEntries });
  usePushList(up, { tag: 'customSymptoms', list: 'customSymptoms', rows: customSymptoms, keyOf: idOf, ready: customSymptomsSyncReady, snapshot: customSymptomsSnapshotRef, send: pushCustomSymptoms });
  usePushList(up, {
    tag: 'weights', list: 'weights', rows: weights, keyOf: dateOf, ready: weightsSyncReady, snapshot: weightsSnapshotRef,
    send: (uid, rows, prev) => pushWeights(uid, rows, prev, marks.knownIds(uid, 'weights', rows, dateOf)),
    reusesIds: true,
  });
  usePushList(up, { tag: 'liftSessions', list: 'liftSessions', rows: liftSessions, keyOf: idOf, ready: liftSessionsSyncReady, snapshot: liftSessionsSnapshotRef, send: pushLiftSessions });
  usePushList(up, { tag: 'customExercises', list: 'customExercises', rows: customExercises, keyOf: idOf, ready: customExercisesSyncReady, snapshot: customExercisesSnapshotRef, send: pushCustomExercises });
  usePushList(up, { tag: 'progressPhotos', list: 'progressPhotos', rows: progressPhotos, keyOf: idOf, ready: progressPhotosSyncReady, snapshot: progressPhotosSnapshotRef, send: pushProgressPhotos });
  usePushList(up, { tag: 'bloodworkDraws', list: 'bloodworkDraws', rows: bloodworkDraws, keyOf: idOf, ready: bloodworkSyncReady, snapshot: bloodworkSnapshotRef, send: pushBloodworkDraws });
  usePushList(up, { tag: 'siteLogs', list: 'siteLogs', rows: siteLogs, keyOf: idOf, ready: siteLogsSyncReady, snapshot: siteLogsSnapshotRef, send: pushSiteLogs });
  usePushList(up, { tag: 'nutritionLogs', list: 'nutritionLogs', rows: nutritionLogs, keyOf: idOf, ready: nutritionLogsSyncReady, snapshot: nutritionLogsSnapshotRef, send: pushNutritionLogs });
  usePushList(up, { tag: 'customFoods', list: 'nutritionCustomFoods', rows: nutritionCustomFoods, keyOf: idOf, ready: customFoodsSyncReady, snapshot: customFoodsSnapshotRef, send: pushCustomFoods });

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

  // ── Mirror rest-period edits up (debounced, echo-guarded, jsonb upsert) ───
  useEffect(() => {
    if (!userId || !hydrated || !restPeriodsSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify(restPeriods);
      if (current === restPeriodsSnapshotRef.current) return;
      runPush('restPeriods', (gen) => {
        restPeriodsSnapshotRef.current = ''; // unknown until it's confirmed: the write can land and its answer be lost
        const entries = Object.entries(restPeriods);
        marks.sending(userId, 'restPeriods', entries.map(entryOf));
        return async () => (await tellDeletes(userId, 'restPeriods', entries, entryOf, gen, true)) && gen === syncGen() && pushRestPeriods(userId, restPeriods);
      }, () => {
        restPeriodsSnapshotRef.current = current;
        marks.pushed(userId, 'restPeriods', Object.entries(restPeriods), entryOf);
      });
    }, PUSH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [syncRetry.restPeriods, userId, hydrated, restPeriodsSyncReady, restPeriods]);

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
      runPush('nutritionPrefs', (gen) => {
        nutritionPrefsSnapshotRef.current = ''; // unknown until it's confirmed: the write can land and its answer be lost
        marks.sending(userId, 'foodFavorites', foodFavorites);
        return async () => (await tellDeletes(userId, 'foodFavorites', foodFavorites, wordOf, gen, true)) && gen === syncGen() && pushNutritionPrefs(userId, { goals: nutritionGoals, water, waterDate, favorites: foodFavorites });
      }, () => {
        nutritionPrefsSnapshotRef.current = current;
        marks.docPushed(userId, 'nutritionGoals', nutritionGoals);
        marks.docPushed(userId, 'water', water);
        marks.pushed(userId, 'foodFavorites', foodFavorites, wordOf);
      });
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
    if (userId && hydrated && v2Hydrated && pulledRef.current.has('nutritionV2')) return; // only a read that never worked runs again
    setNutritionV2SyncReady(false);
    nutritionV2SnapshotRef.current = '';
    nutritionV2Session.current += 1;
    nutritionV2BaseRef.current = null; // no base until this account's pull sets one
    nutritionV2ReadyRef.current = false;
    if (!userId || !hydrated || !v2Hydrated) return;
    let active = true;
    (async () => {
      const cloud = await readSignedIn(() => pullNutritionV2(userId));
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
      pulledRef.current.add('nutritionV2');
      noteSettled('nutritionV2', nutritionV2SnapshotRef.current);
      setNutritionV2SyncReady(true);
    })();
    return () => {
      active = false;
    };
    // Keyed on user + hydration, like the main pull above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, hydrated, v2Hydrated, pullTick]);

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
      pull: (id, signal) => readSignedIn(() => pullNutritionV2(id, signal)),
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
    if (userId && hydrated && kitchenHydrated && pulledRef.current.has('kitchen')) return; // as above
    setKitchenSyncReady(false);
    kitchenSnapshotRef.current = '';
    if (!userId || !hydrated || !kitchenHydrated) return;
    let active = true;
    (async () => {
      const res = await readSignedIn(() => pullKitchen(userId));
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
      noteSettled('kitchen', kitchenSnapshotRef.current);
      pulledRef.current.add('kitchen');
      setKitchenSyncReady(true);
    })();
    return () => {
      active = false;
    };
    // Keyed on user + hydration, like the main pull above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, hydrated, kitchenHydrated, pullTick]);

  useEffect(() => {
    if (!userId || !hydrated || !kitchenSyncReady) return;
    const t = setTimeout(() => {
      const current = JSON.stringify(kitchen);
      if (current === kitchenSnapshotRef.current) return;
      runPush('kitchen', () => {
        kitchenSnapshotRef.current = ''; // unknown until it's confirmed: the write can land and its answer be lost
        return () => pushKitchen(userId, kitchen);
      }, () => {
        kitchenSnapshotRef.current = current;
        setKitchenBase(kitchen);
      });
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
      runPush('demographics', () => {
        demographicsSnapshotRef.current = ''; // unknown until it's confirmed: the write can land and its answer be lost
        return () => pushDemographics(userId, demographics);
      }, () => {
        demographicsSnapshotRef.current = current;
        marks.docPushed(userId, 'demographics', demographics);
      });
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
      const sent = { unitSystem, mascotChatter, homeSections, accent: accentKey, theme: themeKey };
      const settle = () => {
        for (const [name, v] of Object.entries(sent)) marks.docPushed(userId, name, v);
      };
      if (current === settingsSnapshotRef.current) return settle(); // changed and changed back: nothing is waiting
      runPush('settings', () => {
        settingsSnapshotRef.current = ''; // unknown until it's confirmed: the write can land and its answer be lost
        return () => pushSettings(userId, sent);
      }, () => {
        settingsSnapshotRef.current = current;
        settle();
      });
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
      runPush('gymPlan', () => {
        gymPlanSnapshotRef.current = ''; // unknown until it's confirmed: the write can land and its answer be lost
        return () => pushGymPlan(userId, gymPlan);
      }, () => {
        gymPlanSnapshotRef.current = current;
      });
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

  const stacksReady = !userId || (hydrated && protocolsSyncReady);
  const firstReadsDone = profileSyncReady && dosesSyncReady && protocolsSyncReady && customCompoundsSyncReady && symptomEntriesSyncReady && customSymptomsSyncReady
    && weightsSyncReady && liftSessionsSyncReady && customExercisesSyncReady && progressPhotosSyncReady && bloodworkSyncReady && siteLogsSyncReady
    && restPeriodsSyncReady && nutritionLogsSyncReady && customFoodsSyncReady && nutritionPrefsSyncReady && demographicsSyncReady && settingsSyncReady
    && gymPlanSyncReady && nutritionV2SyncReady && kitchenSyncReady;
  const accountDataReady = stacksReady && (!userId || demographicsSyncReady);
  // Onboarding's stack, held because the account's own hadn't arrived (app/onboarding.tsx): in it goes as soon
  // as both are here, in whichever order. The stack and the cleared hold land in one disk write.
  const [heldStack, setHeldStack, heldHydrated] = usePersistentState<HeldStack | null>(scopedKey(HELD_STACK_KEY, userId ?? ''), null);
  useEffect(() => {
    if (!userId || !stacksReady || !heldHydrated || !heldStack) return;
    setProtocols((base) => placeHeldStack(base, heldStack));
    setHeldStack(null);
  }, [userId, stacksReady, heldHydrated, heldStack, setProtocols, setHeldStack]);
  // A first read that got no answer is tried again while the app stays open, less and less often.
  const firstTries = useRef(0);
  useEffect(() => {
    if (!userId || !hydrated || firstReadsDone) {
      firstTries.current = 0;
      return;
    }
    const t = setTimeout(() => {
      firstTries.current += 1;
      setPullTick((n) => n + 1);
    }, Math.min(600_000, 30_000 * 2 ** firstTries.current));
    return () => clearTimeout(t);
  }, [userId, hydrated, firstReadsDone, pullTick]);
  const value = useMemo<SessionValue>(
    () => ({ session, loaded, profileReady, emailConfirmed, refreshSession, recoveryPending, clearRecoveryPending, authLinkFailed, accountDataReady, stacksReady }),
    [session, loaded, profileReady, emailConfirmed, recoveryPending, authLinkFailed, accountDataReady, stacksReady],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
