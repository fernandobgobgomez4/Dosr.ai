// "Got a creator code?" on the onboarding welcome screen (D1, 12-17). Quiet by default: one link
// under the name field. Tapped, it opens a code box + Add, the same row InviteCard uses. A live
// code turns into one line, "Supporting @alex. Your price doesn't change." It never blocks
// "Let's go": the code is optional and is checked when Add is tapped. A code typed but never
// added is kept unchecked when the step goes (unless a checked one is already kept); the server
// files it only if it's live.
// The code waits on the phone until there's an account (lib/creatorCode.ts files it).
import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { AppTextInput, fieldStyle } from '../Input';
import { useTheme } from '../../lib/ThemeContext';
import { haptic } from '../../lib/haptics';
import { RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, TYPE, fonts } from '../../lib/theme';
import {
  getPendingCreatorHandle,
  keepUncheckedCreatorCode,
  lookupCreatorCode,
  normalizeCreatorCode,
  setPendingCreatorCode,
} from '../../lib/creatorCode';

const BAD = "That code isn't active. Check the spelling with the creator.";
const SHAPE = 'Codes are 3 to 20 letters and numbers, like ALEX.';
const OFFLINE = "Couldn't check the code. Check your connection and try again.";

export function CreatorCodeField() {
  const { colors } = useTheme();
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
    return () => {
      live = false;
    };
  }, []);

  // Typed but never added (they tapped "Let's go" instead): keep it when the welcome step goes, so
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
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.caption, flex: 1, color: colors.mutedHi }}>
          Supporting <Text style={{ color: colors.white, fontFamily: fonts.semibold }}>{handle}</Text>. Your price doesn&apos;t change.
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
        style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: SPACE.xs }}
      >
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: colors.em }}>
          Got a creator code?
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
          style={{ ...fieldStyle(colors), flex: 1, minWidth: 0, minHeight: 44, fontFamily: fonts.mono, letterSpacing: 1.5 }}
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
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.caption, color: error ? colors.amber : colors.muted }}>
        {error || 'From a creator you follow. It supports them and never changes your price.'}
      </Text>
    </View>
  );
}
