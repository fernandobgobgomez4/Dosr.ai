// One-time claim of pre-namespacing local data — the fix for a second
// account on the same device inheriting the first account's doses,
// protocols, stacks, etc. (field-confirmed 8/31; became a cloud-corruption
// risk, not just a display quirk, once email confirmation started pushing
// local data to Supabase the moment a new account confirms).
//
// AppDataContext.tsx now reads/writes every field under `${key}:${userId}`
// instead of a flat `${key}`. That isolates accounts going forward, but it
// also means an update that ships this reads EMPTY data on its first launch
// for every existing install — their real data is still sitting under the
// old flat keys. This claims it, once, for whichever account it actually
// belongs to.
//
// THE CLAIM'S JUSTIFICATION — read before changing this: the claimant is
// decided at the very first hydration this build ever completes, using
// whatever userId is already resolved at that instant (session or
// pendingSignupUserId, see useLocalUserId()). That does NOT prove the
// claimant owns the flat data — it only proves the id was already on the
// device before this code ran (pendingSignupUserId is written by user
// action, which can't have happened yet at first hydration). A device where
// a SECOND account already clobbered pendingSignupUserId before this fix's
// first launch would still migrate the flat data to the wrong (second)
// user. That is accepted, not fixed, because: production devices carry one
// account each, so the scenario needing this file's precision is rare; and
// this is a COPY, never a delete — the flat keys are left on disk
// untouched, so a wrong claim is recoverable by hand, and a correct claim
// (the overwhelming majority case) needs no recovery at all.
//
// Locked permanently via the `dataMigrationClaimant` key — not a boolean,
// the claimed id itself (or '_none') — so a later, different account
// signing up on this device can never trigger a second claim, and so the
// original claimant signing back in still resolves to the id that already
// owns the migrated data.
import { useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePersistentState, revive, STORAGE_PREFIX } from './storage';
import { useLocalUserId } from './localUserId';
import { useAppData } from './AppDataContext';

async function readLegacy(flatKey: string): Promise<unknown> {
  const raw = await AsyncStorage.getItem(STORAGE_PREFIX + flatKey);
  if (raw == null) return undefined;
  try {
    return revive(JSON.parse(raw));
  } catch {
    return undefined; // corrupt payload — nothing to migrate for this field
  }
}

// AppDataContext fields: legacy flat key -> the reactive setter that writes
// the namespaced key AppDataContext now reads. Going through the setter
// (not a raw AsyncStorage write) is required — AppDataContext's own
// usePersistentState instances are already mounted and cached by the time
// this runs, and a write that bypasses the hook wouldn't reach that cache.
function buildMigrations(data: ReturnType<typeof useAppData>) {
  return [
    { flatKey: 'doses', set: data.setDoses },
    { flatKey: 'protocols', set: data.setProtocols },
    { flatKey: 'customCompounds', set: data.setCustomCompounds },
    // The 4 Social keys below: while SOCIAL_ENABLED is false their setters are memory-only (lib/storage
    // enabled:false), so on an install that first runs this claim now, the old flat dosr_posts_v2 etc.
    // stay on disk unclaimed. Whoever turns Social back on: re-run this claim for those 4 keys.
    { flatKey: 'posts_v2', set: data.setPosts },
    { flatKey: 'comments_v2', set: data.setPostComments },
    { flatKey: 'socialFriends', set: data.setSocialFriends },
    { flatKey: 'socialThreads', set: data.setSocialThreads },
    { flatKey: 'symptomEntries', set: data.setSymptomEntries },
    { flatKey: 'customSymptoms', set: data.setCustomSymptoms },
    { flatKey: 'userName', set: data.setUserName },
    { flatKey: 'username', set: data.setUsername },
    { flatKey: 'usernameLastChanged', set: data.setUsernameLastChanged },
    { flatKey: 'nickname', set: data.setNickname },
    { flatKey: 'bio', set: data.setBio },
    { flatKey: 'profilePic', set: data.setProfilePic },
    { flatKey: 'followersCount', set: data.setFollowersCount },
    { flatKey: 'followingCount', set: data.setFollowingCount },
    { flatKey: 'homeSections', set: data.setHomeSections },
    { flatKey: 'weights_v2', set: data.setWeights },
    { flatKey: 'liftSessions_v2', set: data.setLiftSessions },
    { flatKey: 'customExercises', set: data.setCustomExercises },
    { flatKey: 'progressPhotos', set: data.setProgressPhotos },
    { flatKey: 'bloodworkDraws', set: data.setBloodworkDraws },
    { flatKey: 'siteLogs', set: data.setSiteLogs },
    { flatKey: 'siteRestPeriods', set: data.setRestPeriods },
    { flatKey: 'nutritionLogs', set: data.setNutritionLogs },
    { flatKey: 'nutritionCustomFoods', set: data.setNutritionCustomFoods },
    { flatKey: 'nutritionGoals', set: data.setNutritionGoals },
    { flatKey: 'water', set: data.setWater },
    { flatKey: 'waterDate', set: data.setWaterDate },
    { flatKey: 'foodFavorites', set: data.setFoodFavorites },
    { flatKey: 'demographics', set: data.setDemographics },
    { flatKey: 'unitSystem', set: data.setUnitSystem },
    { flatKey: 'mascotChatter', set: data.setMascotChatter },
  ] as const;
}

// Fields namespaced the same way but NOT owned by AppDataContext — their
// screens aren't mounted at app boot, so no live usePersistentState instance
// is ever subscribed to them this early, and a raw AsyncStorage copy is
// safe (their own hook's first read, whenever that screen eventually
// mounts, lands after this has already run).
const RAW_FIELDS = ['pkWeightKg', 'sitePosOverrides', 'bloodworkScanConsent', 'aiCoachConsent'];

export function useLegacyDataMigration() {
  const { userId, hydrated: userIdHydrated } = useLocalUserId();
  const [claimant, setClaimant, claimantHydrated] = usePersistentState<string>(
    'dataMigrationClaimant',
    '',
  );
  const data = useAppData();
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    if (!userIdHydrated || !claimantHydrated || !data.hydrated) return;
    if (claimant !== '') return; // already decided — never re-run
    ran.current = true;

    if (!userId) {
      setClaimant('_none');
      return;
    }

    (async () => {
      for (const { flatKey, set } of buildMigrations(data)) {
        const value = await readLegacy(flatKey);
        if (value !== undefined) set(value as never);
      }
      for (const flatKey of RAW_FIELDS) {
        const raw = await AsyncStorage.getItem(STORAGE_PREFIX + flatKey);
        if (raw != null) {
          await AsyncStorage.setItem(`${STORAGE_PREFIX}${flatKey}:${userId}`, raw);
        }
      }
      setClaimant(userId);
    })();
  }, [userIdHydrated, claimantHydrated, claimant, userId, data, setClaimant]);
}
