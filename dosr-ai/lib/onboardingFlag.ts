// Onboarding completion — recorded per user, not per device.
//
// Completion used to live under a single global `dosr_onboarded` key, so a
// second account created on the same device inherited the first account's
// "already onboarded" state and was dropped into the app with none of its own
// setup. Completion is now stored under `dosr_onboarded:${userId}`.
//
// WHICH user id, given email confirmation is ON? `supabase.auth.signUp()`
// returns `data.user` with an id but NO session, so a fresh signup spends the
// whole pre-confirmation window with nothing to read an id from. sign-up.tsx
// persists that returned id as `pendingSignupUserId` and this hook falls back
// to it. The alternative — treating the pre-confirmation window as "not
// onboarded" — has nowhere to write completion TO, so finishing onboarding
// would bounce straight back into onboarding: the exact loop being fixed here.
//
// The legacy global key is kept, but only as a device-level marker meaning
// "some account has completed onboarding on this device". It decides sign-in
// vs sign-up for a signed-out visitor (which is not a per-user question — there
// is no user yet), and it seeds the one-time migration below. It is never
// cleared on sign-out.
import { useCallback, useEffect } from 'react';
import { usePersistentState } from './storage';
import { useSession } from './SessionContext';

// Key used when no user id is known at all — signed out, or a signup that
// predates `pendingSignupUserId`. Its value is not what `onboarded` reports in
// that case (the device marker is), it just keeps the hook call unconditional.
const NO_USER_KEY = 'onboarded:_none';

// Migration state for the legacy global key:
//   ''        not yet evaluated (first run on this build)
//   'inherit' the legacy flag was already set before per-user keys existed —
//             the first session-backed user adopts it
//   'done'    nothing left to adopt; the legacy key is no longer read here
type MigrationState = '' | 'inherit' | 'done';

// The id supabase.auth.signUp() handed back, persisted across the
// pre-confirmation window. Exported so sign-up.tsx writes the same key.
export function usePendingSignupUserId() {
  return usePersistentState<string>('pendingSignupUserId', '');
}

export function useOnboarded() {
  const { session } = useSession();
  const [pendingSignupUserId, , pendingHydrated] = usePendingSignupUserId();

  const sessionUserId = session?.user?.id ?? '';
  const userId = sessionUserId || pendingSignupUserId;
  // An account created by sign-up ON THIS DEVICE must never adopt the legacy
  // device flag — that inheritance is the fresh-account-skips-onboarding bug.
  const createdHere = !!pendingSignupUserId && userId === pendingSignupUserId;

  const [userOnboarded, setUserOnboarded, userOnboardedHydrated] = usePersistentState<boolean>(
    userId ? `onboarded:${userId}` : NO_USER_KEY,
    false,
  );
  const [deviceOnboarded, setDeviceOnboarded, deviceOnboardedHydrated] =
    usePersistentState<boolean>('onboarded', false);
  const [migration, setMigration, migrationHydrated] = usePersistentState<MigrationState>(
    'onboardedMigration',
    '',
  );

  // Four dedicated keys — deliberately NOT AppDataContext's ~24-key composite
  // `hydrated`, where one slow or failing key would strand every user at the
  // gate. Each resolves via usePersistentState's per-key `finally`, so a failed
  // read still lands.
  const hydrated =
    pendingHydrated && userOnboardedHydrated && deviceOnboardedHydrated && migrationHydrated;

  // Evaluated synchronously rather than only inside the effects below: between
  // hydration and an effect landing there is a render where the gate would
  // otherwise read `onboarded: false` and bounce a returning user into
  // onboarding. On the very first run `migration` is still '' — the live
  // device flag is the honest answer then, since nothing has overwritten it.
  const legacyPending = migration === '' ? deviceOnboarded : migration === 'inherit';
  const inheritsLegacy = legacyPending && !!sessionUserId && !createdHere;

  // First run on this build: freeze whether there is anything to adopt, BEFORE
  // any new setOnboarded() write can make a fresh device look like an upgraded
  // one.
  useEffect(() => {
    if (!hydrated || migration !== '') return;
    setMigration(deviceOnboarded ? 'inherit' : 'done');
  }, [hydrated, migration, deviceOnboarded, setMigration]);

  // One-time migration: hand the legacy flag to the first session-backed user,
  // then stop reading the legacy key for this decision.
  useEffect(() => {
    if (!hydrated || migration !== 'inherit') return;
    if (!sessionUserId || createdHere) return;
    if (!userOnboarded) setUserOnboarded(true);
    setMigration('done');
  }, [hydrated, migration, sessionUserId, createdHere, userOnboarded, setUserOnboarded, setMigration]);

  // No user id at all → the device marker is all there is to go on. Reporting
  // false there would re-run onboarding for anyone mid-signup on the previous
  // build, so prefer the marker: re-showing onboarding is recoverable, but this
  // path has no per-user key to record the recovery in.
  const onboarded = userId ? userOnboarded || inheritsLegacy : deviceOnboarded;

  const setOnboarded = useCallback(
    (v: boolean) => {
      // Device marker first — it outlives sign-out and drives sign-in vs
      // sign-up for the next signed-out visit.
      setDeviceOnboarded(v);
      if (userId) setUserOnboarded(v);
    },
    [userId, setDeviceOnboarded, setUserOnboarded],
  );

  return { onboarded, setOnboarded, hydrated, deviceOnboarded };
}
