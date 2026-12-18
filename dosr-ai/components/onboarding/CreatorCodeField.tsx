// "Have a creator code?" on the Pro sheet (D1, 12-17; moved off the welcome screen in E6 / C96).
// Quiet by default: one link. Tapped, it opens a code box + Add, the same row InviteCard uses. A live
// code is recorded (on the phone, PostHog, RevenueCat; filed on the account now if signed in, else
// at sign-in), then the store takes over: iOS opens Apple's offer-code sheet, where the creator's
// App Store offer code is redeemed; Android buys the creator's Play offer if one is tagged with the
// code (the sheet's Subscribe button says so). The app never sets a price itself (Apple 3.1.1).
// A code typed but never added is kept unchecked when the sheet goes; the server files it only if live.
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { AppTextInput, fieldStyle } from '../Input';
import { useTheme } from '../../lib/ThemeContext';
import { useLocalUserId } from '../../lib/localUserId';
import { useSession } from '../../lib/SessionContext';
import { haptic } from '../../lib/haptics';
import { RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, TYPE, fonts } from '../../lib/theme';
import {
  fileCreatorCodeNow,
  getPendingCreatorCode,
  getPendingCreatorHandle,
  presentAppleCodeSheet,
  keepUncheckedCreatorCode,
  lookupCreatorCode,
  normalizeCreatorCode,
  setPendingCreatorCode,
} from '../../lib/creatorCode';

const BAD = "That code isn't active. Check the spelling with the creator.";
const SHAPE = 'Codes are 3 to 20 letters and numbers, like ALEX.';
const OFFLINE = "Couldn't check the code. Check your connection and try again.";

/** `onCode`: the live code once added (or already kept on this phone), so the sheet can look for its Play offer. */
export function CreatorCodeField({ onCode }: { onCode?: (code: string) => void }) {
  const { colors } = useTheme();
  const { session } = useSession();
  const { userId } = useLocalUserId();
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;
  const [open, setOpen] = useState(false);
  const [entry, setEntry] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false); // Return then Add must not check twice
  const [handle, setHandle] = useState<string | null>(null);
  const [error, setError] = useState('');

  // Coming back to the welcome screen (or reopening the app mid-onboarding): show the code kept.
  // Read from the phone, no network.
  useEffect(() => {
    let live = true;
    getPendingCreatorHandle().then((h) => live && h && setHandle(h));
    // A code kept from before: the sheet still looks for its Play offer.
    getPendingCreatorCode().then((c) => live && c && onCodeRef.current?.(c));
    return () => {
      live = false;
    };
  }, []);

  // Typed but never added (they closed the sheet instead): keep it when the field goes, so
  // the creator still gets credit. The server files it only if it's a live code.
  const entryRef = useRef('');
  const addedRef = useRef(false);
  entryRef.current = entry;
  useEffect(
    () => () => {
      const code = normalizeCreatorCode(entryRef.current);
      if (code && !addedRef.current) void keepUncheckedCreatorCode(code);
    },
    [],
  );

  const add = async () => {
    if (busyRef.current) return;
    const code = normalizeCreatorCode(entry);
    if (!code) {
      haptic('error');
      setError(SHAPE);
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setError('');
    const r = await lookupCreatorCode(code);
    busyRef.current = false;
    setBusy(false);
    if (!r.ok) {
      haptic('error');
      setError(r.reason === 'offline' ? OFFLINE : BAD);
      return;
    }
    haptic('success');
    addedRef.current = true;
    await setPendingCreatorCode(code, r.handle);
    setHandle(r.handle);
    setOpen(false);
    onCode?.(code);
    // Signed in: the account gets it now. Signed out: it waits on the phone for sign-in.
    if (session) void fileCreatorCodeNow(userId);
    // iOS: Apple's sheet, where the creator's offer code is redeemed (a beat, so the line lands first).
    if (Platform.OS === 'ios') setTimeout(() => void presentAppleCodeSheet(code), 600);
  };

  if (handle && !open) {
    return (
      <Pressable
        onPress={() => setOpen(true)}
        feel="dim"
        accessibilityRole="button"
        accessibilityLabel={`Supporting ${handle}. Tap to change the code`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, minHeight: 44, marginTop: SPACE.sm }}
      >
        <Icon name="check" size={14} color={colors.em} strokeWidth={2.2} />
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.body, flex: 1, color: colors.mutedHi }}>
          Supporting <Text style={{ color: colors.white, fontFamily: fonts.semibold }}>{handle}</Text>.
          {Platform.OS === 'ios' ? ' If they have an offer, enter their code in Apple’s box.' : ' Any offer they have shows on Subscribe.'}
        </Text>
      </Pressable>
    );
  }

  if (!open) {
    return (
      <Pressable
        onPress={() => setOpen(true)}
        feel="dim"
        hitSlop={8}
        accessibilityRole="button"
        style={{ alignSelf: 'center', minHeight: 44, justifyContent: 'center' }}
      >
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: colors.em }}>
          Have a creator code?
        </Text>
      </Pressable>
    );
  }

  return (
    <View style={{ marginTop: SPACE.md, gap: SPACE.sm }}>
      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
        <AppTextInput
          value={entry}
          onChangeText={(t) => {
            setEntry(t.toUpperCase());
            addedRef.current = false;
            setError('');
          }}
          placeholder="Creator code"
          placeholderTextColor={colors.muted}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          maxLength={24}
          returnKeyType="done"
          onSubmitEditing={add}
          invalid={!!error}
          accessibilityLabel="Creator code, optional"
          style={{ ...fieldStyle(colors), flex: 1, minWidth: 0, minHeight: 44, fontFamily: fonts.semibold, letterSpacing: 1 }}
        />
        <Pressable
          onPress={add}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Add creator code"
          style={{
            minHeight: 44,
            paddingHorizontal: SPACE.lg,
            borderRadius: RADIUS.md,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.emDim,
            borderWidth: 1,
            borderColor: colors.emLine,
            opacity: busy ? 0.5 : 1,
          }}
        >
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.em }}>
            {busy ? 'Checking' : 'Add'}
          </Text>
        </Pressable>
      </View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.body, color: error ? colors.amber : colors.mutedHi }}>
        {error || 'From a creator you follow. It supports them.'}
      </Text>
    </View>
  );
}
