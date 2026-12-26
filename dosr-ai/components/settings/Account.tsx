// Settings' account half: who you are (the first row) and the last group: data and privacy, tutorial,
// feedback, sign out, delete account, with their sheets. This was the You page until build 55
// (Fernando 12-26: You and Settings are one page, called Settings).
import React, { useEffect, useRef, useState } from 'react';
import { usePendingEmail } from '../../lib/pendingEmail';
import { usePendingSignupUserId } from '../../lib/onboardingFlag';
import {
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Text,
  View,
} from 'react-native';
import { Pressable } from '../Pressable';
import { PRIVACY_URL } from '../Paywall';
import { SignedImage } from '../SignedImage';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { clearPersistentCache, readPersistentValue } from '../../lib/storage';
import { exitToSignIn } from '../../lib/navigation';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { useAppData, useFoodLogs, useLiftSessions, useDoses, useStack, useBodyLogs, useGymSetup, useFoodSetup } from '../../lib/AppDataContext';
import { localDateStr } from '../../lib/dates';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { haptic } from '../../lib/haptics';
import { closeDialog, notice } from '../../lib/dialogs';
import { DialogHost } from '../AppDialogs';
import { supabase } from '../../lib/supabase';
import { dropLocalSession } from '../../lib/localSession';
import { Icon } from '../Icon';
import { EditProfileModal } from './EditProfileSheet';
import { Group, SettingRow } from './Rows';
import { DosrLogo, DosrWordmark } from '../Brand';
import { useTour } from '../TourOverlay';
import { SOCIAL_ENABLED } from '../../lib/featureFlags';
import { signOutSocial } from '../../lib/socialAuth';
import { stopNotificationsForSignOut } from '../../lib/reminderSettings';
import { forgetPushToken } from '../../lib/pushToken';
import { useTakenHandle } from '../../lib/profileSync';
import { scopedKey, useLocalUserId } from '../../lib/localUserId';
import { EMPTY_WATER_DAY, WATER_KEYS, type WaterDay, type WaterHistory, type WaterPlan } from '../../lib/water';
import type { BPEntry } from '../../lib/bloodPressure';
import type { BodyMeasures } from '../../lib/progress/checkins';
import type { CheckIn } from '../../lib/progress/score';
import type { Vial } from '../../lib/vials';
import { DEFAULT_PLAN, NUTRITION_PLAN_KEY, dayTargets, type NutritionPlan } from '../../lib/nutritionPlan';
import { EMPTY_PROFILE, type Profile as OnboardingProfile } from '../../lib/profile';
import { EMPTY_KITCHEN, KITCHEN_KEY, type Kitchen } from '../../lib/kitchen';
import { type SiteRotation } from '../../lib/siteRotation';
import { Btn } from '../nutrition/kit';
import { currentAppVersion } from '../../lib/appRelease';
import * as Updates from 'expo-updates';
import * as Application from 'expo-application';
import * as Device from 'expo-device';
import * as Clipboard from 'expo-clipboard';
import { track } from '../../lib/analytics';
import { useIsAnonymous } from '../../lib/anonAuth';

import { AppTextInput } from '../Input';
// The real version for the footer (C9 #18; it said "v1.0"), plus the OTA update id, short, so
// support can tell which bundle a phone is on.
const APP_VERSION_LABEL = [
  `v${currentAppVersion() ?? '?'}`,
  Updates.updateId ? Updates.updateId.slice(0, 8) : null,
]
  .filter(Boolean)
  .join(' · ');

// Send feedback: the user's mail app, addressed to the same support inbox as the Library's
// compound-request mail, with the version line support needs. No mail app = show the address.
const FEEDBACK_EMAIL = 'fernandobgobgomez4@gmail.com';
async function sendFeedback() {
  haptic('light');
  track('feedback_opened');
  const body =
    '\n\n\n' +
    `DOSR-AI ${currentAppVersion() ?? '?'} (build ${Application.nativeBuildVersion ?? '?'}) · ` +
    `${Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : Platform.OS} ${Device.osVersion ?? String(Platform.Version)}`;
  const url = `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent('DOSR-AI feedback')}&body=${encodeURIComponent(body)}`;
  // Not canOpenURL: it answers "no" for mailto unless the scheme is declared natively (iOS query
  // schemes, Android package visibility), which would hide working mail apps. A failed open is the no.
  const opened = await Linking.openURL(url).then(
    () => true,
    () => false,
  );
  if (!opened) {
    notice({
      title: 'No mail app found',
      body: `Send your feedback to ${FEEDBACK_EMAIL}. Every message gets read.`,
      icon: 'msg',
      action: { label: 'Copy address', onPress: () =>
          void Clipboard.setStringAsync(FEEDBACK_EMAIL).then(() => {
            haptic('success');
            notice({ title: 'Address copied', body: `Paste it into any email app: ${FEEDBACK_EMAIL}`, icon: 'msg' });
          }),
      },
    });
  }
}

// Delete account: remove this account's own files from the documents folder (avatar, progress and
// lab photo copies). A file goes only when its exact name is a file URI in this account's own
// records, so another account's files on a shared phone are never touched (C9 #11).
function fileNamesIn(value: unknown, dir: string, out = new Set<string>()): Set<string> {
  if (typeof value === 'string') {
    if (value.startsWith(dir)) {
      const name = value.slice(dir.length).split('?')[0];
      if (name && !name.includes('/')) out.add(name);
    }
  } else if (Array.isArray(value)) {
    for (const v of value) fileNamesIn(v, dir, out);
  } else if (value && typeof value === 'object') {
    for (const v of Object.values(value)) fileNamesIn(v, dir, out);
  }
  return out;
}
async function removeOwnFiles(records: unknown) {
  const dir = FileSystem.documentDirectory;
  if (!dir) return;
  try {
    const own = fileNamesIn(records, dir);
    if (!own.size) return;
    const names = await FileSystem.readDirectoryAsync(dir);
    await Promise.all(
      names.filter((n) => own.has(n)).map((n) => FileSystem.deleteAsync(dir + n, { idempotent: true }).catch(() => undefined)),
    );
  } catch {
    // nothing to remove
  }
}

// supabase-js keeps the session when its logout call fails (no signal, a timeout) and drops it only
// on 401/403/404, so a sign-out on a bad connection used to open the same account on the next
// launch (S1). Now the session leaves this phone first, always. The push-token removal and reading
// the token get 3 s together; the server logout is then sent without waiting and without the auth
// lock, so a late answer can't touch a session signed in after it. If the token can't be read in
// time, no server logout is sent and that server session stays until it is revoked; this phone is
// still signed out.
const SIGN_OUT_SERVER_MS = 3000;
async function signOutThisPhone(): Promise<void> {
  let token: string | undefined;
  let cleared = false;
  await Promise.race([
    (async () => {
      await forgetPushToken(); // needs the session, so before it goes
      const { data } = await supabase.auth.getSession();
      token = data.session?.access_token;
      // A slow token refresh that finished after the session was cleared saved it again: clear it
      // once more. A new sign-in waits behind this read in auth-js, so this is the same account.
      if (cleared && data.session) await dropLocalSession();
    })().catch(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, SIGN_OUT_SERVER_MS)),
  ]);
  cleared = true;
  await dropLocalSession();
  if (token) void supabase.auth.admin.signOut(token).catch(() => undefined);
}

/** Who you are: photo, name, plan. Opens the edit sheet. */
export function ProfileRow() {
  const { colors } = useTheme();
  const { userName, nickname, bio, profilePic, username, usernameLastChanged, setUsername, setNickname, setBio, setProfilePic, setUsernameLastChanged } = useAppData();
  const { userId } = useLocalUserId();
  const { isPaid, isPro } = useRevenueCat();
  const [showEdit, setShowEdit] = useState(false);
  const displayName = nickname || userName || 'Friend';
  const initials = displayName
    .split(' ')
    .map((w) => w[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();
  // A handle the cloud refused isn't theirs: don't show it as if it were (C9 #7).
  const refusedHandle = useTakenHandle(userId);
  const handleAt = username && username !== refusedHandle ? `@${username}` : '@set_your_handle';
  return (
    <>
        <Pressable
          onPress={() => { haptic('light'); setShowEdit(true); }}
          accessibilityRole="button"
          accessibilityLabel={`${displayName}. Edit photo and name`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.xs }}
        >
          {profilePic ? (
            <SignedImage path={profilePic} contentFit="cover" style={{ width: 48, height: 48, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: colors.emLine }} />
          ) : (
            <View style={{ width: 48, height: 48, borderRadius: RADIUS.pill, backgroundColor: colors.emDim, borderWidth: 1, borderColor: colors.emLine, alignItems: 'center', justifyContent: 'center' }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.extrabold, color: colors.em }}>{initials}</Text>
            </View>
          )}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.lg, fontFamily: fonts.extrabold, color: colors.ink, letterSpacing: -0.3 }}>{displayName}</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.xs, fontFamily: fonts.regular, color: colors.mutedHi, marginTop: 1 }}>
              {SOCIAL_ENABLED ? `${handleAt} · ` : ''}{isPaid ? 'DOSR-AI Pro' : isPro ? 'Pro free week' : 'Free plan'}
            </Text>
          </View>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.bold, color: colors.em }}>Edit</Text>
        </Pressable>
      <EditProfileModal
        visible={showEdit}
        onClose={() => setShowEdit(false)}
        initialUsername={username}
        initialNickname={nickname}
        initialBio={bio}
        initialProfilePic={profilePic}
        usernameLastChanged={usernameLastChanged}
        userId={userId}
        onSave={(data) => {
          if (data.usernameChanged) {
            setUsername(data.username);
            setUsernameLastChanged(Date.now());
          }
          setNickname(data.nickname);
          setBio(data.bio);
          setProfilePic(data.profilePic);
          setShowEdit(false);
        }}
      />
    </>
  );
}

/** Data and privacy, tutorial, feedback, sign out, delete account, and the version line. */
export function AccountGroup({ onSaveFirst }: { /** Opens Save your progress, from an unsaved account's sign-out warning. */ onSaveFirst: () => void }) {
  const tutorial = useTour();
  const { colors } = useTheme();
  const { userName, nickname, profilePic, username, customSymptoms, setUsername, setNickname, setBio, setProfilePic, setUsernameLastChanged } = useAppData();
  const { doses, siteLogs, restPeriods } = useDoses();
  const { protocols, bloodworkDraws, customCompounds } = useStack();
  const { symptomEntries, weights, progressPhotos } = useBodyLogs();
  const { customExercises, gymPlan, machineSetups } = useGymSetup();
  const { nutritionGoals, nutritionCustomFoods, foodFavorites, demographics } = useFoodSetup();
  const { nutritionLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
  // The export reads the same per-account stores the app's own screens read (C9 #8).
  const { userId: exportUserId } = useLocalUserId();
  // The rest of the export (water, kitchen, vials, check-ins…) is read when Export is tapped, not held
  // here: 13 store hooks used to load and re-render this whole page on open, for one button (D24).
  // Same keys as lib/water, lib/aasMode, lib/nutritionPlan, lib/profile, lib/kitchen, lib/siteRotation,
  // lib/bloodPressure, lib/progress/checkins and lib/useVials.
  const readOwn = <T,>(key: string, initial: T) => readPersistentValue<T>(scopedKey(key, exportUserId), initial);

  const { isPro, presentPaywall } = useRevenueCat();
  const [, setPendingSignupUserId] = usePendingSignupUserId();
  const [, setPendingEmail] = usePendingEmail();

  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  // E6 / C110: an anonymous account ("Not now" on Save your plan) is warned before it signs out.
  const anon = useIsAnonymous();
  const [dataOpen, setDataOpen] = useState(false); // Y1: Your data opens in place
  // The sheet stays up while the sign-out runs, and a second tap does nothing (S1).
  const [signingOut, setSigningOut] = useState(false);
  const signingOutRef = useRef(false);
  const [authProvider, setAuthProvider] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState<'csv' | 'json' | null>(null);

  // Quote a CSV field — wrap in quotes when it has commas, quotes, or newlines;
  // double-up embedded quotes per RFC 4180.
  const csvCell = (v: unknown): string => {
    const s = v == null ? '' : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  // The export is the whole health log in plain text: write it to the cache (not backed up) and
  // remove it once the share sheet is done with it (C9 #11).
  const shareFile = async (filename: string, body: string, mime: string) => {
    const uri = `${FileSystem.cacheDirectory}${filename}`;
    await FileSystem.writeAsStringAsync(uri, body, {
      encoding: FileSystem.EncodingType.UTF8,
    });
    try {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        notice({ title: "Couldn't share the export", body: "Sharing isn't available on this device, so the file couldn't be sent anywhere. Nothing in the app changed.", icon: 'share' });
        return;
      }
      await Sharing.shareAsync(uri, { mimeType: mime, dialogTitle: filename });
    } finally {
      await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
    }
  };

  const exportProtocolsCsv = async () => {
    if (!isPro) {
      promptUpgrade();
      return;
    }
    if (exportBusy) return;
    setExportBusy('csv');
    try {
      haptic('medium');
      const header = [
        'stack_name', 'stack_weeks', 'compound', 'dose', 'frequency', 'start_date', 'end_date', 'titration',
      ];
      const rows: string[] = [header.join(',')];
      for (const p of protocols || []) {
        const items = Array.isArray(p.items) ? p.items : [];
        if (items.length === 0) {
          rows.push([p.name, p.weeks ?? '', '', '', '', '', '', ''].map(csvCell).join(','));
          continue;
        }
        for (const it of items) {
          rows.push(
            [
              p.name,
              p.weeks ?? '',
              it.compound,
              it.dose,
              typeof it.freq === 'string' ? it.freq : JSON.stringify(it.freq),
              it.startDate ?? '',
              it.endDate ?? '',
              it.titration ?? '',
            ].map(csvCell).join(','),
          );
        }
      }
      const stamp = localDateStr();
      await shareFile(`dosrai_protocols_${stamp}.csv`, rows.join('\n'), 'text/csv');
    } catch {
      notice({ title: "Export didn't finish", body: 'Nothing was lost: your data is still on this phone. Try again, and if it keeps failing, restart the app.', icon: 'upload', warn: true, action: { label: 'Try again', onPress: () => void exportProtocolsCsv() } });
    } finally {
      setExportBusy(null);
    }
  };

  const exportLogsJson = async () => {
    if (!isPro) {
      promptUpgrade();
      return;
    }
    if (exportBusy) return;
    setExportBusy('json');
    try {
      haptic('medium');
      const [waterPlan, waterDay, waterHistory, aasPhase, nutritionPlan, onboardingProfile, kitchen, siteRotation, bpEntries, checkins, bodyMeasures, vials] = await Promise.all([
        readOwn<WaterPlan | null>(WATER_KEYS.plan, null),
        readOwn<WaterDay>(WATER_KEYS.day, EMPTY_WATER_DAY),
        readOwn<WaterHistory>(WATER_KEYS.history, {}),
        readOwn<unknown>('aasPhase', null),
        readOwn<NutritionPlan>(NUTRITION_PLAN_KEY, DEFAULT_PLAN),
        readOwn<OnboardingProfile>('profile', EMPTY_PROFILE),
        readOwn<Kitchen>(KITCHEN_KEY, EMPTY_KITCHEN),
        readOwn<SiteRotation | null>('siteRotation', null),
        readOwn<BPEntry[]>('bpEntries', []),
        readOwn<CheckIn[]>('checkins', []),
        readOwn<BodyMeasures>('bodyMeasures', {}),
        readOwn<Vial[]>('vials', []),
      ]);
      const payload = {
        // v2 (C9 #8): every pillar, not just doses and lifts.
        exportVersion: 2,
        exportedAt: new Date().toISOString(),
        user: { username, nickname, userName },
        demographics: demographics ?? null,
        doses: doses ?? [],
        stacks: protocols ?? [],
        customCompounds: customCompounds ?? [],
        vials: vials ?? [],
        siteLogs: siteLogs ?? [],
        symptomEntries: symptomEntries ?? [],
        customSymptoms: customSymptoms ?? [],
        weights: weights ?? [],
        checkIns: checkins ?? [],
        bodyMeasures: bodyMeasures ?? {},
        progressPhotos: progressPhotos ?? [],
        // Onboarding answers: focus, training days, goal direction, goal weight.
        profile: onboardingProfile,
        bloodPressure: bpEntries ?? [],
        labs: bloodworkDraws ?? [],
        liftSessions: liftSessions ?? [],
        customExercises: customExercises ?? [],
        gymPlan: gymPlan ?? null,
        machineSetups: machineSetups ?? {},
        aasPhase: aasPhase ?? null,
        siteRestPeriods: restPeriods ?? {},
        siteRotation: siteRotation ?? null,
        food: {
          logs: nutritionLogs ?? [],
          goals: nutritionGoals ?? null,
          customFoods: nutritionCustomFoods ?? [],
          favorites: foodFavorites ?? [],
          plan: nutritionPlan,
          targets: dayTargets(nutritionPlan, demographics, nutritionGoals),
        },
        kitchen,
        water: { plan: waterPlan, today: waterDay, history: waterHistory ?? {} },
      };
      const stamp = localDateStr();
      await shareFile(
        `dosrai_logs_${stamp}.json`,
        JSON.stringify(payload, null, 2),
        'application/json',
      );
    } catch {
      notice({ title: "Export didn't finish", body: 'Nothing was lost: your data is still on this phone. Try again, and if it keeps failing, restart the app.', icon: 'upload', warn: true, action: { label: 'Try again', onPress: () => void exportLogsJson() } });
    } finally {
      setExportBusy(null);
    }
  };

  // Account deletion — typed "DELETE" gate + loading state for the irreversible
  // data wipe. This deletes the user's data rows + local storage and signs out;
  // the auth.users record itself is purged server-side later (service-role only).
  const [deleteAccountVisible, setDeleteAccountVisible] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  // Auth provider drives the confirm-sheet label ("Sign out of Google?").
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setAuthProvider(data.session?.user?.app_metadata?.provider ?? null);
    });
  }, []);

  const providerLabel =
    authProvider === 'google'
      ? 'Google'
      : authProvider === 'apple'
        ? 'Apple'
        : authProvider === 'phone'
          ? 'Phone'
          : 'DOSR-AI';

  const doSignOut = async () => {
    if (signingOutRef.current) return;
    signingOutRef.current = true;
    setSigningOut(true);
    haptic('medium');
    // The profile is NOT cleared here any more (C9 #13): its keys are per account already, and
    // blanking them before signOut let a slow sign-out's debounced push write nulls over the
    // cloud profile.
    // This phone stops getting pushes for this account, then the session leaves it (S1).
    await signOutThisPhone();
    // Nothing this phone scheduled may keep firing for a signed-out account (C9 #3).
    await stopNotificationsForSignOut();
    // An email sign-up that was never confirmed lives on this id; without clearing it, the next
    // launch lets a signed-out phone into Home (audit 11-18 #16).
    setPendingSignupUserId('');
    setPendingEmail(''); // a stale address would be offered a resend after sign-out
    // Google remembers the last account on the phone; forget it so the next
    // "Continue with Google" shows the picker. No-op for email and Apple.
    signOutSocial();
    setShowSignOutConfirm(false);
    exitToSignIn(); // nothing of this account stays mounted (sweep #3)
  };

  // ── Data export (Pro-only) ────────────────────────────────────────────────
  // Non-Pro users go straight to the app-wide <Paywall> (rendered at the root,
  // opened via the global trigger) instead of a dead-end alert that named Pro
  // without offering any way to buy it.
  const promptUpgrade = () => {
    presentPaywall();
  };

  // ── Account deletion (Option B: data + local wipe + sign out) ─────────────
  // Deletes the user's rows from every per-user table, clears all local
  // storage, then signs out. Does NOT delete the auth.users record (requires a
  // service-role key, which must never be in the client) — that is purged by a
  // server-side job within the policy's 30-day window. Every table below has an
  // RLS "delete using (auth.uid() = user_id)" policy. All are scoped by
  // `user_id` EXCEPT `profiles`, whose primary key is `id`.
  const handleDeleteAccount = async () => {
    Keyboard.dismiss(); // a result notice draws at the bottom of this sheet, where the keyboard is
    setDeleting(true);
    try {
      const { data } = await supabase.auth.getSession();
      const userId = data.session?.user?.id;
      if (!userId) {
        notice({ title: 'Not signed in', body: "Couldn't find your account, so nothing was deleted. Please try again.", icon: 'user', warn: true });
        return;
      }

      // 1) Delete all server-side data via the delete-account Edge Function. It
      //    runs with service_role: clears the user's Storage objects, deletes the
      //    profiles row, then auth.admin.deleteUser — which cascades every
      //    user_id-owned table. The uid comes from the JWT (auto-attached by the
      //    shared client), so the body is empty. Must run while the session is
      //    still valid; fail-fast so we never wipe local data on a server error.
      const { error: fnErr } = await supabase.functions.invoke('delete-account', {
        body: {},
      });
      if (fnErr) {
        // Plain lines, not the SDK's text ("Edge Function returned a non-2xx status code") (C9 #36).
        const status = (fnErr as { context?: { status?: number } }).context?.status;
        const why =
          fnErr.name === 'FunctionsFetchError'
            ? "You're offline, so nothing was deleted. Connect to the internet and try again."
            : status === 401
              ? 'Your sign-in has expired, so nothing was deleted. Sign out, sign back in, then try again.'
              : "Our server couldn't finish it, so nothing was deleted. Try again in a minute.";
        notice({ title: 'Account not deleted', body: `${why} You're still signed in.`, icon: 'warn', warn: true });
        return; // do NOT proceed to local wipe / sign out
      }

      // Check-in photos are matched by name below: read them before the wipe empties the store.
      const checkins = await readOwn<CheckIn[]>('checkins', []);

      // 2) Clear this user's local storage. getAllKeys + filter catches every
      //    dosr_-prefixed usePersistentState key plus the raw aiCoach:${userId}
      //    chat-history key (written without the prefix).
      //
      //    Namespaced keys (dosr_<field>:<uid>, see lib/localUserId.ts) belong
      //    to ONE account — only remove this user's own. A blanket dosr_*
      //    wipe (the pre-namespacing behavior) would also delete a DIFFERENT
      //    account's data on a shared/reused device, which is the exact bug
      //    namespacing exists to prevent. Flat keys (no `:` suffix — theme,
      //    disclaimerAccepted, reminder settings, etc.) are device-level and
      //    still wipe unconditionally, matching prior behavior.
      try {
        // First drop any write still queued (lib/storage coalesces them), so it can't land
        // after the wipe and put this account's data back.
        clearPersistentCache();
        const allKeys = await AsyncStorage.getAllKeys();
        const toRemove = allKeys.filter((k) => {
          if (k === `aiCoach:${userId}`) return true;
          if (!k.startsWith('dosr_')) return false;
          const withoutPrefix = k.slice('dosr_'.length);
          const colonIdx = withoutPrefix.lastIndexOf(':');
          if (colonIdx === -1) return true; // device-level — wipe as before
          return withoutPrefix.slice(colonIdx + 1) === userId; // namespaced — only this user's
        });
        if (toRemove.length) await AsyncStorage.multiRemove(toRemove);
        // usePersistentState keeps a module-level value cache shared by every
        // mounted instance; wiping storage underneath it would leave the
        // deleted values still being served from memory.
        clearPersistentCache();
      } catch {
        // Best-effort: a failed local wipe shouldn't block sign-out.
      }
      // This account's own files: avatar, progress and lab photo copies, matched by exact name
      // in its records (C9 #11). Best-effort, like the wipe above.
      await removeOwnFiles([profilePic, progressPhotos, bloodworkDraws, checkins]);

      // 3) Clear identity context + sign out (same pattern as doSignOut).
      setPendingSignupUserId('');
      setPendingEmail('');
      setUsername('');
      setNickname('');
      setBio('');
      setProfilePic('');
      setUsernameLastChanged(0);
      // The account is already deleted server-side, so the session is invalid —
      // signOut may error/no-op. Swallow it so a post-deletion hiccup can't fall
      // through to the outer catch and show a false 'Deletion failed'.
      try {
        await supabase.auth.signOut();
      } catch {
        // already signed out / session gone — nothing to do
      }
      // The account is gone: cancel everything it had scheduled (daily check-in, water, streak,
      // restock, BP). After the server delete, so a failed delete leaves reminders alone (C9 #3).
      await stopNotificationsForSignOut();
      signOutSocial();

      setDeleteAccountVisible(false);
      exitToSignIn();
      // This sheet and screen are gone now, so the root host says it, on the sign-in screen, once
      // the sheet's Modal has finished closing (iOS won't present one while another is closing).
      setTimeout(() => notice({ title: 'Account deleted', body: 'Your account and all associated data have been deleted.', icon: 'check' }), 700);
    } catch {
      notice({ title: 'Deletion failed', body: 'Something went wrong while deleting your account. Please try again.', icon: 'warn', warn: true });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
        <Group title="Account">
          <SettingRow title="Data and privacy" value={dataOpen ? undefined : 'Export'} open={dataOpen} onPress={() => { haptic('light'); setDataOpen((o) => !o); }} />
          {dataOpen && (
            <View style={{ paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, gap: SPACE.sm }}>
              {/* The privacy promise (competitor research #6, 11-03). Every line here must stay true: rows
                  are owner-only (RLS, audited 11-03), there are no ad/tracking SDKs, AI features go to
                  Anthropic only to answer. */}
              {['Only you can read your logs.', 'Never sold. Never shared with advertisers.', 'AI features send our AI provider only what they need to answer you.'].map((line) => (
                <View key={line} style={{ flexDirection: 'row', gap: SPACE.sm }}>
                  <Icon name="shield" size={13} color={colors.em} />
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.body, flex: 1, lineHeight: 18, color: colors.text }}>{line}</Text>
                </View>
              ))}
            </View>
          )}
          {dataOpen && <SettingRow title="Privacy policy" onPress={() => { haptic('light'); void Linking.openURL(PRIVACY_URL); }} />}
          {dataOpen && <SettingRow title="Export stacks" value={exportBusy === 'csv' ? 'Preparing…' : 'CSV'} onPress={() => void exportProtocolsCsv()} />}
          {dataOpen && <SettingRow title="Export everything" value={exportBusy === 'json' ? 'Preparing…' : 'JSON'} onPress={() => void exportLogsJson()} />}
          <SettingRow title="Retake tutorial" onPress={() => tutorial.start()} />
          <SettingRow title="Send feedback" onPress={() => void sendFeedback()} />
          <SettingRow title="Sign out" danger onPress={() => { haptic('light'); setShowSignOutConfirm(true); }} />
          <SettingRow title="Delete account" danger onPress={() => { haptic('light'); setDeleteConfirmText(''); setDeleteAccountVisible(true); }} />
        </Group>

        {/* Brand footer */}
        <View style={{ alignItems: 'center', paddingBottom: SPACE.xs, gap: SPACE.sm }}>
          <DosrLogo size={28} accent={colors.em} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
            <DosrWordmark size={11} color={colors.muted} accent={colors.em} />
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{
                fontSize: SIZE.xs,
                fontFamily: fonts.bold,
                color: colors.muted,
                letterSpacing: 1.33,
                fontWeight: '700',
              }}
            >
              · {APP_VERSION_LABEL}
            </Text>
          </View>
        </View>

      {/* Delete account sheet — irreversible. Requires typing DELETE to enable
          the destructive button. */}
      <Modal
        visible={deleteAccountVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (closeDialog()) return; // Android back closes a notice drawn in this sheet first
          if (!deleting) setDeleteAccountVisible(false);
        }}
      >
        {/* The typed DELETE field sits at the bottom: keep it and the button above the keyboard,
            and let a scrim tap put the keyboard away before it closes the sheet (C9 #10). */}
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable
          style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}
          onPress={() => {
            if (Keyboard.isVisible()) {
              Keyboard.dismiss();
              return;
            }
            if (!deleting) setDeleteAccountVisible(false);
          }}
        >
          <Pressable
            onPress={() => {}}
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: RADIUS.sheet,
              borderTopRightRadius: RADIUS.sheet,
              borderWidth: 1,
              borderColor: colors.border,
              paddingHorizontal: 20, // own geometry: screen gutter 20
              paddingTop: SPACE.xl,
              paddingBottom: SPACE.xl,
            }}
          >
            <View
              style={{
                width: 40,
                height: 4,
                borderRadius: 2,
                backgroundColor: colors.border,
                alignSelf: 'center',
                marginBottom: SPACE.lg,
              }}
            />
            <View style={{ alignItems: 'center', gap: SPACE.md, marginBottom: SPACE.lg }}>
              <View
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: RADIUS.pill,
                  backgroundColor: colors.redDim,
                  borderWidth: 1,
                  borderColor: colors.redLine,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="warn" size={26} color={colors.red} strokeWidth={2.2} />
              </View>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: SIZE.lg,
                  fontFamily: fonts.extrabold,
                  fontWeight: '800',
                  color: colors.ink,
                  letterSpacing: -0.5,
                  textAlign: 'center',
                }}
              >
                Delete account
              </Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: SIZE.sm,
                  fontFamily: fonts.regular,
                  color: colors.mutedHi,
                  lineHeight: 19,
                  textAlign: 'center',
                  maxWidth: 320,
                }}
              >
                This permanently deletes your account and all of your data: logs, stacks,
                bloodwork, nutrition, photos and progress. This can&apos;t be undone, and you&apos;ll be
                signed out right away. If you subscribe, cancel in your App Store or Google Play
                subscriptions too: deleting your account doesn&apos;t stop billing.
              </Text>
            </View>

            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{
                fontSize: SIZE.xs,
                fontFamily: fonts.bold,
                color: colors.mutedHi,
                fontWeight: '700',
                letterSpacing: 0.4,
                marginBottom: SPACE.sm,
                textAlign: 'center',
              }}
            >
              Type DELETE to confirm
            </Text>
            <AppTextInput
              maxLength={80}
              value={deleteConfirmText}
              onChangeText={setDeleteConfirmText}
              placeholder="DELETE"
              placeholderTextColor={colors.muted}
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!deleting}
              style={{
                backgroundColor: colors.bg,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: RADIUS.md,
                paddingVertical: SPACE.md,
                paddingHorizontal: SPACE.md,
                color: colors.ink,
                fontSize: SIZE.md,
                fontFamily: fonts.mono,
                fontWeight: '600',
                textAlign: 'center',
                letterSpacing: 2,
                marginBottom: SPACE.lg,
              }}
            />

            <View style={{ gap: SPACE.sm }}>
              <Pressable
                onPress={handleDeleteAccount}
                disabled={deleteConfirmText.trim() !== 'DELETE' || deleting}
                style={{
                  backgroundColor:
                    deleteConfirmText.trim() === 'DELETE' && !deleting ? colors.red : colors.sub,
                  borderRadius: RADIUS.md,
                  paddingVertical: SPACE.md,
                  alignItems: 'center',
                }}
              >
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  style={{
                    fontSize: SIZE.sm,
                    fontFamily: fonts.extrabold,
                    fontWeight: '800',
                    color:
                      deleteConfirmText.trim() === 'DELETE' && !deleting ? '#fff' : colors.muted, // on-fill
                  }}
                >
                  {deleting ? 'Deleting…' : 'Delete my account'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setDeleteAccountVisible(false)}
                disabled={deleting}
                style={{
                  backgroundColor: 'transparent',
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: RADIUS.md,
                  paddingVertical: SPACE.md,
                  alignItems: 'center',
                  opacity: deleting ? 0.5 : 1,
                }}
              >
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: colors.text }}>
                  Cancel
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
        </KeyboardAvoidingView>
        {/* The deletion results draw inside this sheet (lab TFTeMJiRds2yS4eDcwo3Lk, 4-B). */}
        <DialogHost inline />
      </Modal>

      {/* Sign-out confirm sheet */}
      <Modal
        visible={showSignOutConfirm}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!signingOut) setShowSignOutConfirm(false);
        }}
      >
        <Pressable
          style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}
          onPress={() => {
            if (!signingOut) setShowSignOutConfirm(false);
          }}
        >
          <Pressable
            onPress={() => {}}
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: RADIUS.sheet,
              borderTopRightRadius: RADIUS.sheet,
              borderWidth: 1,
              borderColor: colors.border,
              paddingHorizontal: 20, // own geometry: screen gutter 20
              paddingTop: SPACE.xl,
              paddingBottom: SPACE.xl,
            }}
          >
            <View
              style={{
                width: 40,
                height: 4,
                borderRadius: 2,
                backgroundColor: colors.border,
                alignSelf: 'center',
                marginBottom: SPACE.lg,
              }}
            />
            <View style={{ alignItems: 'center', gap: SPACE.md, marginBottom: SPACE.lg }}>
              <View
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: RADIUS.pill,
                  backgroundColor: colors.redDim,
                  borderWidth: 1,
                  borderColor: colors.redLine,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="warn" size={26} color={colors.red} strokeWidth={2.2} />
              </View>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: SIZE.lg,
                  fontFamily: fonts.extrabold,
                  fontWeight: '800',
                  color: colors.ink,
                  letterSpacing: -0.5,
                  textAlign: 'center',
                }}
              >
                {anon ? 'Sign out and lose your progress?' : `Sign out of ${providerLabel}?`}
              </Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: SIZE.sm,
                  fontFamily: fonts.regular,
                  color: colors.mutedHi,
                  lineHeight: 19,
                  textAlign: 'center',
                  maxWidth: 300,
                }}
              >
                {anon
                  ? 'This account isn’t saved to Apple, Google or an email, so there’s no way back into it. Signing out loses everything on it. Save it first.'
                  : 'Your data stays in your account and on this phone. Sign back in any time to pick up where you left off.'}
              </Text>
            </View>
            <View style={{ gap: SPACE.sm }}>
              {anon && (
                <Btn
                  label="Save it first"
                  onPress={() => {
                    setShowSignOutConfirm(false);
                    onSaveFirst();
                  }}
                  kind="primary"
                  size="lg"
                />
              )}
              <Pressable
                onPress={doSignOut}
                disabled={signingOut}
                style={{
                  backgroundColor: signingOut ? colors.sub : colors.red,
                  borderRadius: RADIUS.md,
                  paddingVertical: SPACE.lg,
                  minHeight: 52,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text
                  maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  style={{
                    fontSize: SIZE.md,
                    fontFamily: fonts.extrabold,
                    fontWeight: '800',
                    color: signingOut ? colors.muted : '#fff', // on-fill
                  }}
                >
                  {signingOut ? 'Signing out…' : 'Sign out'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setShowSignOutConfirm(false)}
                disabled={signingOut}
                style={{
                  opacity: signingOut ? 0.5 : 1,
                  backgroundColor: 'transparent',
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: RADIUS.md,
                  paddingVertical: SPACE.md,
                  minHeight: 44,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.bold, fontWeight: '700', color: colors.text }}>
                  Cancel
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
