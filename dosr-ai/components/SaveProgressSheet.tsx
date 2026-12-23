// "Save your progress" (E6 / C110, 12-17): an anonymous account (Save your plan's "Not now",
// lib/anonAuth.ts) saved later, from Settings or Home's one-time card a week in. Never a wall.
// Apple / Google link to the same user (no data moves); email sends a confirmation link, and once it's
// tapped the same sheet asks for a password (Supabase lets an anonymous user set one only after that).
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { SocialSignIn, socialShown } from './SocialSignIn';
import { AppTextInput, fieldLabel, fieldStyle } from './Input';
import { Btn, Sheet, SheetTitle, useSheetHandle } from './nutrition/kit';
import { useTheme } from '../lib/ThemeContext';
import { usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { addEmailToAnonymous, setAccountPassword, useIsAnonymous } from '../lib/anonAuth';
import { SAVE_EMAIL_KEY } from '../lib/emailSignUp';
import { haptic } from '../lib/haptics';
import { fonts, SIZE, SPACE, TEXT_SCALE_CAP } from '../lib/theme';

/** The email a link went to, kept until a password is set on it. Per account. */
export function usePendingSaveEmail() {
  const { userId } = useLocalUserId();
  return usePersistentState<string>(scopedKey(SAVE_EMAIL_KEY, userId), '');
}

export function SaveProgressSheet({ onClose }: { onClose: () => void }) {
  const sheetH = useSheetHandle(); // Done falls the sheet away (E5 confirm moments)
  const { colors } = useTheme();
  const anon = useIsAnonymous();
  const [sentTo, setSentTo] = usePendingSaveEmail();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const lab = fieldLabel(colors);
  const field = fieldStyle(colors);
  const line = { fontSize: SIZE.md, lineHeight: 22, fontFamily: fonts.regular, color: colors.mutedHi, textAlign: 'center' as const };

  const sendLink = async () => {
    if (busy || !/\S+@\S+\.\S+/.test(email.trim())) return;
    setBusy(true);
    setError('');
    const r = await addEmailToAnonymous(email);
    setBusy(false);
    if (!r.ok) {
      haptic('error');
      setError(r.error);
      return;
    }
    haptic('success');
    setSentTo(email.trim());
  };
  const savePassword = async () => {
    if (busy || password.length < 6) return;
    setBusy(true);
    setError('');
    const r = await setAccountPassword(password);
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    haptic('success');
    setSentTo('');
    setDone(true);
  };

  // Saved by the email link: one last step, a password so they can sign in on another phone.
  const needsPassword = !anon && !!sentTo;

  return (
    <Sheet onClose={onClose} handle={sheetH}>
      <SheetTitle
        title={done || (!anon && !sentTo) ? 'Saved' : needsPassword ? 'Set a password' : 'Save your progress'}
        sub={
          done || (!anon && !sentTo)
            ? 'Your progress is saved to your account.'
            : needsPassword
              ? `Your email ${sentTo} is confirmed. Add a password to sign in on another phone.`
              : 'It lives on this phone for now. Save it so a new phone or a reinstall doesn’t lose it. Nothing moves, nothing resets.'
        }
        onClose={onClose}
      />
      {done || (!anon && !sentTo) ? (
        <Btn label="Done" onPress={() => sheetH.drop(onClose)} kind="primary" size="xl" />
      ) : needsPassword ? (
        <View style={{ gap: SPACE.md }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={lab}>Password</Text>
          <AppTextInput
            value={password}
            onChangeText={setPassword}
            placeholder="At least 6 characters"
            placeholderTextColor={colors.muted}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="newPassword"
            maxLength={72}
            onSubmitEditing={() => void savePassword()}
            style={field}
          />
          <Btn label={busy ? 'One sec…' : 'Save password'} onPress={() => void savePassword()} disabled={busy || password.length < 6} kind="primary" size="xl" />
        </View>
      ) : sentTo ? (
        <View style={{ gap: SPACE.md }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={line}>
            Check {sentTo}: tap the link in it to finish. Keep using the app meanwhile.
          </Text>
          <Btn label="Use a different email" onPress={() => setSentTo('')} kind="secondary" size="lg" />
        </View>
      ) : (
        <View style={{ gap: SPACE.lg }}>
          {socialShown() && <SocialSignIn mode="save-progress" stay onSignedIn={() => setDone(true)} />}
          <View style={{ gap: SPACE.sm }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={lab}>Email</Text>
            <AppTextInput
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={colors.muted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
              autoCorrect={false}
              maxLength={254}
              onSubmitEditing={() => void sendLink()}
              style={field}
            />
          </View>
          <Btn label={busy ? 'One sec…' : 'Send the link'} onPress={() => void sendLink()} disabled={busy || !/\S+@\S+\.\S+/.test(email.trim())} kind="primary" size="xl" />
        </View>
      )}
      {!!error && (
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.red, fontSize: SIZE.sm, lineHeight: 18, fontFamily: fonts.semibold, textAlign: 'center' }}>
          {error}
        </Text>
      )}
    </Sheet>
  );
}
