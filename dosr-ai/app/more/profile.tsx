// Profile ("Account") — rebuilt 1:1 from the web original ProfileScreen
// (App.jsx:14653). Profile card, achievement badges, notification toggles,
// data export, retake tutorial, sign out + confirm sheet, brand footer.
//
// Faithful-conversion notes (approved substitutions for web CSS with no 1:1
// React Native equivalent):
//   - Gradients (card bg, avatar, badge tints) -> solid colors.
//   - Glows (box-shadow / radial-gradient blob on the profile card) -> dropped.
//   - Toggles use the shared 38x22 sliding-pill (components/Toggle) so they
//     match Settings exactly; knob slide animated with a Reanimated spring.
//   - Sign-out confirm uses a native Modal (slide); backdrop is a solid dark
//     scrim (web used backdrop-filter blur).
//   - Header is left-aligned, per the web original.
//   - Export buttons are visual only — wired to // TODO (no file APIs added).
//   - Edit + Retake-tutorial buttons are wired to // TODO (modals built later).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePendingEmail } from '../../lib/pendingEmail';
import { usePendingSignupUserId } from '../../lib/onboardingFlag';
import { MOTION } from '../../lib/motion';
import {
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Pressable } from '../../components/Pressable';
import { PRIVACY_URL } from '../../components/Paywall';
import { SignedImage } from '../../components/SignedImage';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { clearPersistentCache, usePersistentState } from '../../lib/storage';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  FadeInDown,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { exitToSignIn } from '../../lib/navigation';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as ImagePicker from 'expo-image-picker';
import { useTheme } from '../../lib/ThemeContext';
import { CARD_DEPTH } from '../../lib/depth';
import { fonts, RADIUS, SCRIM, SIZE, SPACE, TYPE, type Palette } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { useAppData } from '../../lib/AppDataContext';
import { localDateStr } from '../../lib/dates';
import { uploadImage } from '../../lib/storageUploads';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { useStreak } from '../../lib/useStreak';
import { haptic } from '../../lib/haptics';
import { closeDialog, notice } from '../../lib/dialogs';
import { DialogHost } from '../../components/AppDialogs';
import { supabase } from '../../lib/supabase';
import { Icon, type IconName } from '../../components/Icon';
import { DosrLogo, DosrWordmark } from '../../components/Brand';
import { useTour } from '../../components/TourOverlay';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { SOCIAL_ENABLED } from '../../lib/featureFlags';
import { InviteCard } from '../../components/InviteCard';
import { ShutterLoader } from '../../components/ShutterLoader';
import { signOutSocial } from '../../lib/socialAuth';
import { stopNotificationsForSignOut } from '../../lib/reminderSettings';
import { forgetPushToken } from '../../lib/pushToken';
import { useTakenHandle } from '../../lib/profileSync';
import { scopedKey, useLocalUserId } from '../../lib/localUserId';
import { EMPTY_WATER_DAY, WATER_KEYS, type WaterDay, type WaterHistory, type WaterPlan } from '../../lib/water';
import { useBloodPressure } from '../../lib/bloodPressure';
import { useBodyMeasures, useCheckIns } from '../../lib/progress/checkins';
import { useVials } from '../../lib/useVials';
import { bestRun } from '../../lib/habit';
import { DEFAULT_PLAN, NUTRITION_PLAN_KEY, dayTargets, type NutritionPlan } from '../../lib/nutritionPlan';
import { EMPTY_PROFILE, type Profile as OnboardingProfile } from '../../lib/profile';
import { EMPTY_KITCHEN, KITCHEN_KEY, type Kitchen } from '../../lib/kitchen';
import { type SiteRotation } from '../../lib/siteRotation';
import { useOnAccent } from '../../components/nutrition/kit';
import { currentAppVersion } from '../../lib/appRelease';
import * as Updates from 'expo-updates';
import * as Application from 'expo-application';
import * as Device from 'expo-device';
import * as Clipboard from 'expo-clipboard';
import { track } from '../../lib/analytics';

import { AppTextInput, fieldStyle, fieldLabel } from '../../components/Input';
// Uppercase card-section label with the short accent rule — the web `label()`
// helper (App.jsx:2749).
function SectionLabel({ text, colors }: { text: string; colors: Palette }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginBottom: SPACE.md }}>
      <View style={{ width: 14, height: 1, backgroundColor: colors.em }} />
      <Text style={{ ...TYPE.kicker, color: colors.mutedHi }}>
        {text}
      </Text>
    </View>
  );
}

const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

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

// ── Edit profile bottom sheet ───────────────────────────────────────────────
// Tap-to-change photo, free-text nickname / bio, and username with a 14-day
// cooldown enforced on save. Username was chosen at sign-up; usernameLastChanged
// is a Unix ms timestamp (0 = never changed).
function EditProfileModal({
  visible,
  onClose,
  initialUsername,
  initialNickname,
  initialBio,
  initialProfilePic,
  usernameLastChanged,
  userId,
  onSave,
}: {
  userId: string;
  visible: boolean;
  onClose: () => void;
  initialUsername: string;
  initialNickname: string;
  initialBio: string;
  initialProfilePic: string;
  usernameLastChanged: number;
  onSave: (data: {
    username: string;
    nickname: string;
    bio: string;
    profilePic: string;
    usernameChanged: boolean;
  }) => void;
}) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C9 #20)
  const [usernameVal, setUsernameVal] = useState(initialUsername);
  const [nicknameVal, setNicknameVal] = useState(initialNickname);
  const [bioVal, setBioVal] = useState(initialBio);
  const [pic, setPic] = useState(initialProfilePic);
  // A photo upload in flight: Save waits for it, or the new photo is dropped (S4). The counter
  // lets a reopened sheet or a newer pick ignore an older upload that lands late.
  const [uploading, setUploading] = useState(false);
  const pickSeq = useRef(0);

  // Reset draft state every time the modal re-opens so a cancelled edit doesn't
  // bleed into the next session.
  useEffect(() => {
    if (visible) {
      setUsernameVal(initialUsername);
      setNicknameVal(initialNickname);
      setBioVal(initialBio);
      setPic(initialProfilePic);
      pickSeq.current += 1;
      setUploading(false);
    }
  }, [visible, initialUsername, initialNickname, initialBio, initialProfilePic]);

  // The cloud refused this handle as taken (lib/profileSync): the rest of the profile saved, and
  // the handle never took, so it must not sit behind the 14-day lock (C9 #7).
  const takenHandle = useTakenHandle(userId);
  const handleRefused = !!takenHandle && takenHandle === initialUsername;
  const elapsed = Date.now() - usernameLastChanged;
  const usernameLocked = !handleRefused && usernameLastChanged > 0 && elapsed < FOURTEEN_DAYS_MS;
  const daysRemaining = Math.max(
    1,
    Math.ceil((FOURTEEN_DAYS_MS - elapsed) / (24 * 60 * 60 * 1000)),
  );

  const pickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      // Drawn inside this sheet (lab TFTeMJiRds2yS4eDcwo3Lk, 4-B): the fix is one tap away.
      Keyboard.dismiss(); // the notice sits where the keyboard would be
      notice({
        title: 'Photo access needed',
        body: 'DOSR-AI needs access to your photos to change your profile picture. Turn it on in Settings, then try again.',
        icon: 'camera',
        action: { label: 'Open Settings', onPress: () => void Linking.openSettings() },
      });
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (res.canceled || !res.assets?.[0]) return;
    const asset = res.assets[0];
    // Copy into documentDirectory so the URI survives across restarts.
    let uri = asset.uri;
    try {
      const ext = (asset.uri.split('.').pop() || 'jpg').split('?')[0];
      const dest = `${FileSystem.documentDirectory}avatar_${Date.now()}.${ext}`;
      await FileSystem.copyAsync({ from: asset.uri, to: dest });
      uri = dest;
    } catch {
      // keep the picker URI
    }
    // Show the pick at once while it uploads to private Storage (S4). On failure keep the old
    // photo: a phone-only file path must never reach the cloud profile (S5).
    const prev = pic;
    const seq = ++pickSeq.current;
    setPic(uri);
    setUploading(true);
    const uploaded = await uploadImage(uri, 'avatars');
    if (seq !== pickSeq.current) return;
    setUploading(false);
    if (uploaded) {
      setPic(uploaded);
      return;
    }
    setPic(prev);
    Keyboard.dismiss();
    notice({
      title: "Couldn't upload your photo",
      body: "Try again when you're online.",
      icon: 'camera',
      warn: true,
    });
  };

  // A tap above the sheet puts the keyboard away first; only a second tap closes it, so typed
  // text isn't lost (S6, same as the delete sheet).
  const closeFromScrim = () => {
    if (Keyboard.isVisible()) {
      Keyboard.dismiss();
      return;
    }
    onClose();
  };

  const trySave = () => {
    if (uploading) return;
    // Optional (C9 #7): Social is off, so nobody sees the handle; a nickname or photo saves without one.
    const cleanedUsername = usernameVal.trim().replace(/^@/, '');
    const usernameChanged = cleanedUsername !== initialUsername && !usernameLocked;
    haptic('success');
    onSave({
      username: usernameLocked ? initialUsername : cleanedUsername,
      nickname: nicknameVal.trim(),
      bio: bioVal.trim(),
      profilePic: pic,
      usernameChanged,
    });
  };

  const IS = { ...fieldStyle(colors) };
  const labelStyle = fieldLabel(colors);
  const initials = (nicknameVal || usernameVal || 'A')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => {
        // Android back closes a notice drawn in this sheet first, then the sheet.
        if (!closeDialog()) onClose();
      }}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={{ flex: 1, backgroundColor: SCRIM, justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={closeFromScrim} />
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: RADIUS.sheet,
              borderTopRightRadius: RADIUS.sheet,
              borderWidth: 1,
              borderColor: colors.border,
              maxHeight: '92%',
            }}
          >
            <ScrollView
              contentContainerStyle={{ paddingTop: SPACE.xl, paddingHorizontal: SPACE.xl, paddingBottom: 32 /* own geometry: scroll-end clearance */ }}
              keyboardShouldPersistTaps="handled"
            >
              <View
                style={{
                  width: 44,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: colors.border,
                  alignSelf: 'center',
                  marginBottom: SPACE.lg,
                }}
              />

              {/* Header */}
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  marginBottom: SPACE.xl,
                  gap: SPACE.md,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontSize: SIZE.xl,
                      fontWeight: '800',
                      color: colors.white,
                      fontFamily: fonts.extrabold,
                      letterSpacing: -0.55,
                    }}
                  >
                    Edit profile
                  </Text>
                  <Text
                    style={{
                      fontSize: SIZE.sm,
                      color: colors.mutedHi,
                      marginTop: SPACE.xs,
                      fontFamily: fonts.regular,
                      lineHeight: 17,
                    }}
                  >
                    Update your photo, handle, and bio.
                  </Text>
                </View>
                <Pressable
                  onPress={onClose}
                  hitSlop={6}
                  style={{
                    backgroundColor: colors.sub,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: RADIUS.md,
                    width: 40,
                    height: 40,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="x" size={14} color={colors.muted} />
                </Pressable>
              </View>

              {/* Avatar */}
              <View style={{ alignItems: 'center', marginBottom: SPACE.xl }}>
                <Pressable onPress={pickImage} disabled={uploading} style={{ position: 'relative' }}>
                  {pic ? (
                    <SignedImage
                      path={pic}
                      contentFit="cover"
                      style={{
                        width: 104,
                        height: 104,
                        borderRadius: RADIUS.pill,
                        borderWidth: 2,
                        borderColor: colors.emLine,
                      }}
                    />
                  ) : (
                    <View
                      style={{
                        width: 104,
                        height: 104,
                        borderRadius: RADIUS.pill,
                        backgroundColor: colors.em,
                        borderWidth: 2,
                        borderColor: colors.emLine,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 32, // own geometry: initials in the fixed 104pt avatar
                          fontFamily: fonts.extrabold,
                          fontWeight: '800',
                          color: onAccent,
                          letterSpacing: -0.6,
                        }}
                      >
                        {initials}
                      </Text>
                    </View>
                  )}
                  <View
                    style={{
                      position: 'absolute',
                      bottom: 0,
                      right: 0,
                      backgroundColor: uploading ? colors.surface : colors.em,
                      borderRadius: 16,
                      width: 32,
                      height: 32,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderWidth: 2,
                      borderColor: colors.surface,
                    }}
                  >
                    {uploading ? (
                      <ShutterLoader size={16} label="Uploading photo" />
                    ) : (
                      <Icon name="camera" size={14} color={onAccent} strokeWidth={2.4} />
                    )}
                  </View>
                </Pressable>
                <Text
                  style={{
                    fontSize: SIZE.xs,
                    color: colors.mutedHi,
                    marginTop: SPACE.md,
                    fontFamily: fonts.regular,
                  }}
                >
                  Tap to change photo
                </Text>
              </View>

              {/* Username */}
              <View style={{ marginBottom: SPACE.lg }}>
                <Text style={labelStyle}>Username (optional)</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View
                    style={{
                      backgroundColor: colors.bg,
                      borderTopLeftRadius: RADIUS.md,
                      borderBottomLeftRadius: RADIUS.md,
                      borderWidth: 1,
                      borderRightWidth: 0,
                      borderColor: colors.border,
                      paddingHorizontal: SPACE.md,
                      paddingVertical: SPACE.md,
                      opacity: usernameLocked ? 0.5 : 1,
                    }}
                  >
                    <Text
                      style={{ fontSize: SIZE.md, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '700' }}
                    >
                      @
                    </Text>
                  </View>
                  <AppTextInput
                    maxLength={80}
                    value={usernameVal}
                    onChangeText={(v) => setUsernameVal(v.replace(/^@/, ''))}
                    editable={!usernameLocked}
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder="your_handle"
                    placeholderTextColor={colors.muted}
                    style={[
                      IS,
                      {
                        flex: 1,
                        borderTopLeftRadius: 0,
                        borderBottomLeftRadius: 0,
                        opacity: usernameLocked ? 0.5 : 1,
                      },
                    ]}
                  />
                </View>
                {handleRefused && usernameVal.trim().replace(/^@/, '') === takenHandle ? (
                  <Text
                    style={{ fontSize: SIZE.xs, color: colors.red, marginTop: SPACE.sm, fontFamily: fonts.regular, lineHeight: 15 }}
                  >
                    @{takenHandle} is taken. Pick another, or leave it blank. The rest of your profile saved.
                  </Text>
                ) : usernameLocked ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: SPACE.sm,
                      marginTop: SPACE.sm,
                    }}
                  >
                    <Icon name="clock" size={11} color={colors.amber} strokeWidth={2} />
                    <Text
                      style={{ fontSize: SIZE.xs, color: colors.amber, fontFamily: fonts.regular, lineHeight: 15 }}
                    >
                      Locked — changeable again in {daysRemaining} day{daysRemaining === 1 ? '' : 's'}.
                    </Text>
                  </View>
                ) : (
                  <Text
                    style={{
                      fontSize: SIZE.xs,
                      color: colors.mutedHi,
                      marginTop: SPACE.sm,
                      fontFamily: fonts.regular,
                      lineHeight: 14,
                    }}
                  >
                    Username locks for 14 days after every change — pick carefully.
                  </Text>
                )}
              </View>

              {/* Nickname */}
              <View style={{ marginBottom: SPACE.lg }}>
                <Text style={labelStyle}>Nickname</Text>
                <AppTextInput
                  maxLength={80}
                  value={nicknameVal}
                  onChangeText={setNicknameVal}
                  placeholder="What people call you"
                  placeholderTextColor={colors.muted}
                  style={IS}
                />
              </View>

              {/* Bio */}
              <View style={{ marginBottom: SPACE.xl }}>
                <Text style={labelStyle}>Bio</Text>
                <AppTextInput
                  value={bioVal}
                  onChangeText={setBioVal}
                  placeholder="A short bio — goals, stack focus, whatever you want."
                  placeholderTextColor={colors.muted}
                  multiline
                  style={[IS, { minHeight: 96, textAlignVertical: 'top', lineHeight: 20 }]}
                  maxLength={280}
                />
              </View>

              <Pressable
                onPress={trySave}
                disabled={uploading}
                style={{
                  backgroundColor: uploading ? colors.sub : colors.em,
                  paddingVertical: SPACE.lg,
                  minHeight: 52,
                  borderRadius: RADIUS.md,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: SPACE.sm,
                }}
              >
                {!uploading && <Icon name="check" size={15} color={onAccent} strokeWidth={2.5} />}
                <Text
                  style={{
                    fontSize: SIZE.md,
                    fontWeight: '800',
                    fontFamily: fonts.extrabold,
                    color: uploading ? colors.muted : onAccent,
                    letterSpacing: -0.14,
                  }}
                >
                  {uploading ? 'Uploading photo…' : 'Save changes'}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
      {/* iOS won't stack a second Modal: notices from this sheet draw inside it. */}
      <DialogHost inline />
    </Modal>
  );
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

async function dropLocalSession(): Promise<void> {
  const auth = supabase.auth as unknown as { _removeSession?: () => Promise<void>; storageKey?: string };
  try {
    if (typeof auth._removeSession === 'function') {
      await auth._removeSession(); // clears storage and tells every listener SIGNED_OUT
    } else if (auth.storageKey) {
      const k = auth.storageKey;
      await AsyncStorage.multiRemove([k, `${k}-code-verifier`, `${k}-user`]);
    }
  } catch {
    // nothing more this phone can do; the sign-in screen still follows
  }
}

export default function ProfileScreen() {
  const router = useRouter();
  const tutorial = useTour();
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C9 #20)
  const {
    userName,
    nickname,
    bio,
    profilePic,
    username,
    usernameLastChanged,
    followersCount,
    followingCount,
    doses,
    protocols,
    symptomEntries,
    weights,
    liftSessions,
    bloodworkDraws,
    siteLogs,
    customCompounds,
    customSymptoms,
    customExercises,
    nutritionLogs,
    nutritionGoals,
    nutritionCustomFoods,
    foodFavorites,
    demographics,
    progressPhotos,
    gymPlan,
    machineSetups,
    restPeriods,
    setUsername,
    setNickname,
    setBio,
    setProfilePic,
    setUsernameLastChanged,
  } = useAppData();
  // The export reads the same per-account stores the app's own screens read (C9 #8).
  const { userId: exportUserId } = useLocalUserId();
  const [waterPlan] = usePersistentState<WaterPlan | null>(scopedKey(WATER_KEYS.plan, exportUserId), null);
  const [waterDay] = usePersistentState<WaterDay>(scopedKey(WATER_KEYS.day, exportUserId), EMPTY_WATER_DAY);
  const [waterHistory] = usePersistentState<WaterHistory>(scopedKey(WATER_KEYS.history, exportUserId), {});
  // Same keys as lib/aasMode, lib/nutritionPlan, lib/profile, lib/kitchen and lib/siteRotation, read
  // directly (their hooks carry effects, and each adds its own auth listener).
  const [aasPhase] = usePersistentState<unknown>(scopedKey('aasPhase', exportUserId), null);
  const [nutritionPlan] = usePersistentState<NutritionPlan>(scopedKey(NUTRITION_PLAN_KEY, exportUserId), DEFAULT_PLAN);
  const [onboardingProfile] = usePersistentState<OnboardingProfile>(scopedKey('profile', exportUserId), EMPTY_PROFILE);
  const [kitchen] = usePersistentState<Kitchen>(scopedKey(KITCHEN_KEY, exportUserId), EMPTY_KITCHEN);
  const [siteRotation] = usePersistentState<SiteRotation | null>(scopedKey('siteRotation', exportUserId), null);
  const { entries: bpEntries } = useBloodPressure();
  const { checkins } = useCheckIns();
  const { measures: bodyMeasures } = useBodyMeasures();
  const { all: vials } = useVials();

  const { isPaid, presentPaywall } = useRevenueCat();
  const [, setPendingSignupUserId] = usePendingSignupUserId();
  const [, setPendingEmail] = usePendingEmail();

  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  // The sheet stays up while the sign-out runs, and a second tap does nothing (S1).
  const [signingOut, setSigningOut] = useState(false);
  const signingOutRef = useRef(false);
  const [authProvider, setAuthProvider] = useState<string | null>(null);
  const [showEdit, setShowEdit] = useState(false);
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
    if (!isPaid) {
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
    if (!isPaid) {
      promptUpgrade();
      return;
    }
    if (exportBusy) return;
    setExportBusy('json');
    try {
      haptic('medium');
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

  const { streak } = useStreak();
  // Badges are earned for good (C9 #17): the best run ever, not today's streak, so a 30-day badge
  // doesn't go dark the day a streak breaks (WelcomeBack does the same). The streak's own sources.
  const bestEver = useMemo(() => {
    const dates = [
      ...(doses || []).map((d) => d.date),
      ...(nutritionLogs || []).map((l) => l.date),
      ...(liftSessions || []).map((l) => l.date),
      ...(weights || []).map((l) => l.date),
      ...(symptomEntries || []).map((l) => l.date),
      ...(siteLogs || []).map((l) => l.date),
    ].map((d) => (d || '').slice(0, 10)).filter(Boolean);
    return Math.max(streak, bestRun(dates).len);
  }, [doses, nutritionLogs, liftSessions, weights, symptomEntries, siteLogs, streak]);
  const displayName = nickname || userName || 'Friend';
  const initials = displayName
    .split(' ')
    .map((w) => w[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();
  // A handle the cloud refused isn't theirs: don't show it as if it were (C9 #7).
  const refusedHandle = useTakenHandle(exportUserId);
  const handleAt = username && username !== refusedHandle ? `@${username}` : '@set_your_handle';
  const providerLabel =
    authProvider === 'google'
      ? 'Google'
      : authProvider === 'apple'
        ? 'Apple'
        : authProvider === 'phone'
          ? 'Phone'
          : 'DOSR-AI';

  // Achievement badges — six streak tiers, 3x2 grid. Outline icon, fills +
  // tints when unlocked.
  const badges: { ic: IconName; l: string; unlocked: boolean; c: string }[] = [
    { ic: 'spark', l: '1 Day', unlocked: bestEver >= 1, c: colors.em },
    { ic: 'flame', l: '3 Days', unlocked: bestEver >= 3, c: colors.amber },
    { ic: 'star', l: '1 Week', unlocked: bestEver >= 7, c: colors.cyan },
    { ic: 'badge', l: '2 Weeks', unlocked: bestEver >= 14, c: colors.violet },
    { ic: 'flame', l: '1 Month', unlocked: bestEver >= 30, c: colors.red },
    { ic: 'shield', l: '2 Months', unlocked: bestEver >= 60, c: colors.em },
  ];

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

  const card = {
    backgroundColor: colors.card,
    ...CARD_DEPTH,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: RADIUS.lg,
    paddingVertical: SPACE.lg,
    paddingHorizontal: SPACE.lg,
  } as const;

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the fixed
    // Obsidian backdrop sits over it, outside the ScrollView, so it never scrolls or re-renders with it.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      {/* "handled": with the Invite card's code field open, the first tap on Add submits (S8). */}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.md, paddingBottom: 100 /* own geometry: scroll-end clearance */, gap: SPACE.md }}
      >
        {/* Back + Settings. Since 11-05 Profile is the wheel's "You" wedge (Progress
            took its tab), and Settings, which lost its own wedge, opens from here. */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={{
              width: 36,
              height: 36,
              borderRadius: RADIUS.md,
              backgroundColor: colors.sub,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="chevL" size={16} color={colors.muted} strokeWidth={2} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/more/settings' as never)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Settings"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: SPACE.sm,
              height: 36,
              paddingHorizontal: SPACE.md,
              borderRadius: RADIUS.md,
              backgroundColor: colors.sub,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <Icon name="face" size={14} color={colors.mutedHi} strokeWidth={2} />
            <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, fontWeight: '600', color: colors.text }}>Settings</Text>
          </Pressable>
        </View>

        {/* Header — left-aligned per the web original */}
        <View style={{ marginBottom: 2 }}>
          <Text
            style={{
              fontSize: SIZE.xs,
              fontFamily: fonts.semibold,
              color: colors.mutedHi,
              fontWeight: '600',
              letterSpacing: 1.1,
              textTransform: 'uppercase',
            }}
          >
            You
          </Text>
          <Text
            style={{
              fontSize: SIZE.xxl,
              fontFamily: fonts.extrabold,
              fontWeight: '800',
              color: colors.white,
              lineHeight: 31,
              marginTop: SPACE.xs,
              letterSpacing: -0.8,
            }}
          >
            Profile
          </Text>
        </View>

        {/* Profile card */}
        <Animated.View
          entering={FadeInDown.duration(MOTION.duration.base).delay(0)}
          style={{
            backgroundColor: colors.card,
            ...CARD_DEPTH,
            borderWidth: 1,
            borderColor: colors.emLine,
            borderRadius: RADIUS.lg,
            padding: SPACE.lg,
            gap: SPACE.md,
            overflow: 'hidden',
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.lg }}>
            {profilePic ? (
              <SignedImage
                path={profilePic}
                contentFit="cover"
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: RADIUS.pill,
                  borderWidth: 2,
                  borderColor: colors.emLine,
                }}
              />
            ) : (
              <View
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: RADIUS.pill,
                  backgroundColor: colors.em,
                  borderWidth: 2,
                  borderColor: colors.emLine,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text
                  style={{
                    fontSize: 20, // own geometry: initials in the fixed 64pt avatar
                    fontFamily: fonts.extrabold,
                    fontWeight: '800',
                    color: onAccent,
                    letterSpacing: -0.4,
                  }}
                >
                  {initials}
                </Text>
              </View>
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                style={{
                  fontSize: SIZE.lg,
                  fontFamily: fonts.extrabold,
                  fontWeight: '800',
                  color: colors.white,
                  letterSpacing: -0.34,
                }}
              >
                {displayName}
              </Text>
              {SOCIAL_ENABLED && (
              <Text
                style={{
                  fontSize: SIZE.xs,
                  fontFamily: fonts.mono,
                  color: colors.em,
                  marginTop: 1,
                  fontWeight: '600',
                }}
              >
                {handleAt}
              </Text>
              )}
            </View>
            <Pressable
              onPress={() => {
                haptic('light');
                setShowEdit(true);
              }}
              hitSlop={6}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: SPACE.xs,
                backgroundColor: colors.emDim,
                borderWidth: 1,
                borderColor: colors.emLine,
                borderRadius: RADIUS.md,
                paddingVertical: SPACE.md,
                paddingHorizontal: SPACE.lg,
                minHeight: 44,
              }}
            >
              <Icon name="edit" size={12} color={colors.em} strokeWidth={2} />
              <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.bold, fontWeight: '700', color: colors.em }}>
                Edit
              </Text>
            </Pressable>
          </View>

          {bio ? (
            <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.regular, color: colors.text, lineHeight: 19 }}>
              {bio}
            </Text>
          ) : null}

          {/* Followers / Following (only with the social feed on) */}
          {SOCIAL_ENABLED && (
          <View
            style={{
              flexDirection: 'row',
              gap: SPACE.lg,
              paddingTop: SPACE.sm,
              borderTopWidth: 1,
              borderTopColor: colors.sub,
            }}
          >
            {[
              { v: followersCount, l: 'Followers' },
              { v: followingCount, l: 'Following' },
            ].map((s) => (
              <View key={s.l} style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.xs }}>
                <AnimatedNumber
                  value={s.v}
                  style={{
                    fontSize: SIZE.md,
                    fontFamily: fonts.extrabold,
                    color: colors.white,
                    fontWeight: '800',
                    letterSpacing: -0.3,
                  }}
                />
                <Text
                  style={{
                    fontSize: SIZE.xs,
                    fontFamily: fonts.semibold,
                    color: colors.mutedHi,
                    fontWeight: '600',
                    letterSpacing: 0.6,
                    textTransform: 'uppercase',
                  }}
                >
                  {s.l}
                </Text>
              </View>
            ))}
          </View>
          )}
        </Animated.View>

        {/* Invite friends — referral progress + code (11-08) */}
        <InviteCard delay={30} />

        {/* Achievements — 3x2 streak tier grid */}
        <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(55)} style={card}>
          <SectionLabel text="Achievements" colors={colors} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm }}>
            {badges.map((b) => (
              <View
                key={b.l}
                style={{
                  width: '31.5%',
                  backgroundColor: b.unlocked ? b.c + '1a' : colors.surface,
                  borderWidth: 1,
                  borderColor: b.unlocked ? b.c + '55' : colors.border,
                  borderRadius: RADIUS.md,
                  paddingTop: SPACE.lg,
                  paddingBottom: SPACE.md,
                  paddingHorizontal: SPACE.sm,
                  alignItems: 'center',
                  gap: SPACE.sm,
                  opacity: b.unlocked ? 1 : 0.45,
                }}
              >
                <Icon
                  name={b.ic}
                  size={26}
                  color={b.unlocked ? b.c : colors.muted}
                  strokeWidth={1.8}
                  filled={b.unlocked}
                />
                <Text
                  style={{
                    fontSize: 10.5, // own geometry: label in a fixed one-third-width badge tile
                    fontFamily: fonts.bold,
                    color: b.unlocked ? b.c : colors.muted,
                    fontWeight: '700',
                    letterSpacing: 0.3,
                    lineHeight: 13,
                    textAlign: 'center',
                  }}
                >
                  {b.l}
                </Text>
              </View>
            ))}
          </View>
        </Animated.View>

        {/* Notifications. The real controls live in Settings › Reminders; this card used to
            hold three local toggles that controlled nothing (C9 #1), so it is now one row there. */}
        <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(110)} style={card}>
          <SectionLabel text="Notifications" colors={colors} />
          <Pressable
            onPress={() => router.push('/more/settings' as never)}
            accessibilityRole="button"
            accessibilityLabel="Reminders, in Settings"
            style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, fontWeight: '600', color: colors.text }}>
                Reminders
              </Text>
              <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.regular, color: colors.mutedHi, marginTop: 1 }}>
                Daily reminder, discreet mode and the weekly BP check live in Settings
              </Text>
            </View>
            <Icon name="chevR" size={14} color={colors.muted} strokeWidth={2} />
          </Pressable>
        </Animated.View>

        {/* Data — both export buttons write a file and open the share sheet
            via expo-sharing. */}
        <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(165)} style={card}>
          <SectionLabel text="Your data" colors={colors} />
          {/* The privacy promise (competitor research #6, 11-03): this audience logs
              sensitive compounds, and rival trackers headline privacy. Every line
              here must stay true: rows are owner-only (RLS, audited 11-03), there
              are no ad/tracking SDKs, AI features go to Anthropic only to answer. */}
          <View style={{ gap: SPACE.sm, marginBottom: SPACE.md }}>
            {[
              'Your logs live on your phone and in your private account, so they sync. Only you can read them.',
              "We never sell your data or share it with advertisers.",
              'AI features (coach, food photos, lab scans) send only what they need to answer you, to our AI provider.',
              'Name compounds however you like. You never have to type a real product name.',
            ].map((line) => (
              <View key={line} style={{ flexDirection: 'row', gap: SPACE.sm }}>
                <Icon name="shield" size={13} color={colors.em} />
                <Text style={{ flex: 1, fontSize: SIZE.sm, lineHeight: 18, color: colors.text, fontFamily: fonts.regular }}>{line}</Text>
              </View>
            ))}
            <Pressable onPress={() => Linking.openURL(PRIVACY_URL)} hitSlop={6} style={{ alignSelf: 'flex-start', marginTop: 2 }}>
              <Text style={{ fontSize: SIZE.sm, fontWeight: '700', color: colors.em, fontFamily: fonts.bold }}>Read the privacy policy ›</Text>
            </Pressable>
          </View>
          <View style={{ gap: SPACE.sm }}>
            {(
              [
                { kind: 'csv', icon: 'file', label: 'Export stacks (CSV)', onPress: exportProtocolsCsv },
                { kind: 'json', icon: 'upload', label: 'Export all my data (JSON)', onPress: exportLogsJson },
              ] as { kind: 'csv' | 'json'; icon: IconName; label: string; onPress: () => void }[]
            ).map((b) => {
              const busy = exportBusy === b.kind;
              return (
                <Pressable
                  key={b.label}
                  onPress={b.onPress}
                  disabled={!!exportBusy}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: SPACE.sm,
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: RADIUS.md,
                    paddingVertical: SPACE.md,
                    paddingHorizontal: SPACE.lg,
                    minHeight: 44,
                    opacity: exportBusy && !busy ? 0.5 : 1,
                  }}
                >
                  <Icon name={b.icon} size={14} color={colors.em} />
                  <Text style={{ flex: 1, fontSize: SIZE.sm, fontFamily: fonts.semibold, fontWeight: '600', color: colors.em }}>
                    {b.label}
                  </Text>
                  {busy && (
                    <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>
                      Preparing…
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        </Animated.View>

        {/* Retake tutorial — restarts the TourOverlay spotlight tour. */}
        <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(220)}>
          <Pressable
            onPress={() => tutorial.start()}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: SPACE.sm,
              backgroundColor: colors.card,
              ...CARD_DEPTH,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: RADIUS.md,
              paddingVertical: SPACE.md,
              paddingHorizontal: SPACE.lg,
              minHeight: 44,
            }}
          >
            <Icon name="rotate" size={14} color={colors.em} strokeWidth={2} />
            <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: colors.text }}>
              Retake tutorial
            </Text>
          </Pressable>
        </Animated.View>

        {/* Send feedback: opens mail to support with the version line prefilled. */}
        <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(245)}>
          <Pressable
            onPress={() => void sendFeedback()}
            accessibilityRole="button"
            accessibilityLabel="Send feedback by email"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: SPACE.sm,
              backgroundColor: colors.card,
              ...CARD_DEPTH,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: RADIUS.md,
              paddingVertical: SPACE.md,
              paddingHorizontal: SPACE.lg,
              minHeight: 44,
            }}
          >
            <Icon name="msg" size={14} color={colors.em} strokeWidth={2} />
            <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: colors.text }}>
              Send feedback
            </Text>
          </Pressable>
        </Animated.View>

        {/* Sign out */}
        <Animated.View entering={FadeInDown.duration(MOTION.duration.base).delay(275)}>
          <Pressable
            onPress={() => {
              haptic('light');
              setShowSignOutConfirm(true);
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: SPACE.sm,
              backgroundColor: 'transparent',
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: RADIUS.md,
              paddingVertical: SPACE.md,
              paddingHorizontal: SPACE.lg,
              minHeight: 44,
            }}
          >
            <Icon name="arrowR" size={14} color={colors.red} strokeWidth={2} />
            <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: colors.red }}>
              Sign out
            </Text>
          </Pressable>
        </Animated.View>

        {/* Delete account — danger zone. Opens the typed-confirmation modal. */}
        <Pressable
          onPress={() => {
            haptic('light');
            setDeleteConfirmText('');
            setDeleteAccountVisible(true);
          }}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: SPACE.sm,
            backgroundColor: colors.redDim,
            borderWidth: 1,
            borderColor: colors.redLine,
            borderRadius: RADIUS.md,
            paddingVertical: SPACE.md,
            paddingHorizontal: SPACE.lg,
          }}
        >
          <Icon name="warn" size={14} color={colors.red} strokeWidth={2} />
          <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: colors.red }}>
            Delete account
          </Text>
        </Pressable>

        {/* Brand footer */}
        <View style={{ alignItems: 'center', paddingBottom: SPACE.xs, gap: SPACE.sm }}>
          <DosrLogo size={28} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
            <DosrWordmark size={11} color={colors.muted} accent={colors.em} />
            <Text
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
      </ScrollView>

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
          style={{ flex: 1, backgroundColor: SCRIM, justifyContent: 'flex-end' }}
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
              <Text
                style={{
                  fontSize: SIZE.lg,
                  fontFamily: fonts.extrabold,
                  fontWeight: '800',
                  color: colors.white,
                  letterSpacing: -0.5,
                  textAlign: 'center',
                }}
              >
                Delete account
              </Text>
              <Text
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

            <Text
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
                color: colors.white,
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
                <Text
                  style={{
                    fontSize: SIZE.sm,
                    fontFamily: fonts.extrabold,
                    fontWeight: '800',
                    color:
                      deleteConfirmText.trim() === 'DELETE' && !deleting ? '#fff' : colors.muted,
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
                <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: colors.text }}>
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

      {/* Edit profile sheet */}
      <EditProfileModal
        visible={showEdit}
        onClose={() => setShowEdit(false)}
        initialUsername={username}
        initialNickname={nickname}
        initialBio={bio}
        initialProfilePic={profilePic}
        usernameLastChanged={usernameLastChanged}
        userId={exportUserId}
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
          style={{ flex: 1, backgroundColor: SCRIM, justifyContent: 'flex-end' }}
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
              <Text
                style={{
                  fontSize: SIZE.lg,
                  fontFamily: fonts.extrabold,
                  fontWeight: '800',
                  color: colors.white,
                  letterSpacing: -0.5,
                  textAlign: 'center',
                }}
              >
                Sign out of {providerLabel}?
              </Text>
              <Text
                style={{
                  fontSize: SIZE.sm,
                  fontFamily: fonts.regular,
                  color: colors.mutedHi,
                  lineHeight: 19,
                  textAlign: 'center',
                  maxWidth: 300,
                }}
              >
                Your data stays in your account and on this phone. Sign back in any time to pick
                up where you left off.
              </Text>
            </View>
            <View style={{ gap: SPACE.sm }}>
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
                <Text style={{ fontSize: SIZE.md, fontFamily: fonts.extrabold, fontWeight: '800', color: signingOut ? colors.muted : '#fff' }}>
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
                <Text style={{ fontSize: SIZE.md, fontFamily: fonts.bold, fontWeight: '700', color: colors.text }}>
                  Cancel
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
    </View>
  );
}
