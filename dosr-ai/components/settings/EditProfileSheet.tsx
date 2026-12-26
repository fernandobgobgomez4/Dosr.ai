// Edit photo, name, username and bio: the sheet behind the first row of Settings. Moved out of the old
// You page in build 55.
import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Linking, Modal, Platform, ScrollView, Text, View } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { Pressable } from '../Pressable';
import { SignedImage } from '../SignedImage';
import { DialogHost } from '../AppDialogs';
import { Icon } from '../Icon';
import { AppTextInput, fieldLabel, fieldStyle } from '../Input';
import { useOnAccent } from '../nutrition/kit';
import { ShutterLoader } from '../ShutterLoader';
import { closeDialog, notice } from '../../lib/dialogs';
import { haptic } from '../../lib/haptics';
import { useTakenHandle } from '../../lib/profileSync';
import { uploadImage } from '../../lib/storageUploads';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';

const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

// ── Edit profile bottom sheet ───────────────────────────────────────────────
// Tap-to-change photo, free-text nickname / bio, and username with a 14-day
// cooldown enforced on save. Username was chosen at sign-up; usernameLastChanged
// is a Unix ms timestamp (0 = never changed).
export function EditProfileModal({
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
        <View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}>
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
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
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
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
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
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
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
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={labelStyle}>Username (optional)</Text>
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
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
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
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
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
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                      style={{ fontSize: SIZE.xs, color: colors.amber, fontFamily: fonts.regular, lineHeight: 15 }}
                    >
                      Locked: you can change it again in {daysRemaining} day{daysRemaining === 1 ? '' : 's'}.
                    </Text>
                  </View>
                ) : (
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.xs,
                      color: colors.mutedHi,
                      marginTop: SPACE.sm,
                      fontFamily: fonts.regular,
                      lineHeight: 14,
                    }}
                  >
                    Locks for 14 days after a change.
                  </Text>
                )}
              </View>

              {/* Nickname */}
              <View style={{ marginBottom: SPACE.lg }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={labelStyle}>Nickname</Text>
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
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={labelStyle}>Bio</Text>
                <AppTextInput
                  value={bioVal}
                  onChangeText={setBioVal}
                  placeholder="Anything you like."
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
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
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
