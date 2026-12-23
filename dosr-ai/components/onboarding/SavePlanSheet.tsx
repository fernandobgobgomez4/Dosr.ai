// "Save your plan" (12-06, lab 1GuXqoitMzYK85mf9fYtEh): the account ask, moved from the first
// screen to the last. Your plan's first tap opens it, so the account protects something they
// already built instead of being the price of getting in.
//
// Apple and Google are the one-tap way (components/SocialSignIn, staying on this screen). Email is
// one field (E5, C19): lib/emailSignUp makes the account at once and sends the link to finish it, so
// the plan syncs while the email waits; the password comes after the link (Save your progress).
// An email that already has an account opens a password field to sign in with it right here. Continuing under the agree line accepts the
// disclaimer, as on the sign-in and sign-up screens.
//
// E18 (D14 lab HACNxsZJPe8NGKGgqJgora, his pick P1): "Keep your plan", with the plan's four numbers
// (PlanStrip) so the ask names what it keeps, and "Free" up front. The real Apple / Google buttons.
//
// "Not now" (C92 / C110, E6 12-17): a clear way past it. It makes an anonymous account (lib/anonAuth.ts)
// that the plan is saved onto, and they go into the app; Apple, Google or email save it later.
// `onNotNow` resolves to an error to show, or null once it's on its way. `onClose` (the ✕, the disclaimer link) only
// closes the sheet over Your plan.
//
// `onAccount` runs once an account exists (a session; an email sign-up has one at once);
// app/onboarding.tsx then saves the plan onto it and carries on to where they were headed.
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from '../Pressable';
import { SocialSignIn, socialShown } from '../SocialSignIn';
import { AppTextInput, fieldLabel, fieldStyle } from '../Input';
import { Btn, Sheet, SheetTitle } from '../nutrition/kit';
import { PlanStrip } from './PlanStrip';
import { useTheme } from '../../lib/ThemeContext';
import { useEmailSignUp } from '../../lib/emailSignUp';
import { usePersistentState } from '../../lib/storage';
import { supabase } from '../../lib/supabase';
import { track } from '../../lib/analytics';
import { authMessage } from '../../lib/authErrors';
import { haptic } from '../../lib/haptics';
import { clearPendingInviteCode, getPendingInviteCode, normalizeInviteCode, redeemInviteCode } from '../../lib/referrals';
import { fonts, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';

export function SavePlanSheet({ onClose, onAccount, onNotNow }: { onClose: () => void; onAccount: () => void; onNotNow?: () => Promise<string | null> }) {
  const { colors } = useTheme();
  const router = useRouter();
  const emailSignUp = useEmailSignUp('save_plan');
  const [disclaimerAccepted, setDisclaimerAccepted] = usePersistentState<boolean>('disclaimerAccepted', false);
  const social = socialShown();
  const [emailOpen, setEmailOpen] = useState(!social);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [exists, setExists] = useState(false);

  const emailOk = /\S+@\S+\.\S+/.test(email.trim());
  const passwordOk = password.length >= 6;
  // A password only to sign in to an existing account; a new one sets it after the link.
  const canSubmit = emailOk && (!exists || passwordOk) && !busy;

  const create = async () => {
    if (!canSubmit) return;
    setError('');
    setBusy(true);
    // A friend's invite link (app/invite/[code].tsx) rides along, as on the sign-up screen.
    const invite = normalizeInviteCode(await getPendingInviteCode());
    const res = await emailSignUp(email, invite);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      setExists(!!res.exists);
      return;
    }
    onAccount();
  };

  // The email already has an account: sign in with what they typed. Their account wins
  // (app/onboarding.tsx decides that once the session lands).
  const signIn = async () => {
    if (!canSubmit) return;
    setError('');
    setBusy(true);
    // Accepted on the tap, before the session lands, so the launch gate never jumps to /disclaimer
    // and takes the plan with it (same order as SocialSignIn).
    const hadAccepted = disclaimerAccepted;
    if (!hadAccepted) setDisclaimerAccepted(true);
    const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (authError) {
      if (!hadAccepted) setDisclaimerAccepted(false);
      haptic('error');
      track('auth', { screen: 'save_plan', method: 'email', result: 'failed' });
      if (/not confirmed/i.test(authError.message)) {
        // An older sign-up that never confirmed (its link has likely expired): send a fresh one.
        const { error: resendError } = await supabase.auth.resend({ type: 'signup', email: email.trim() });
        setError(resendError ? 'Confirm your email first: tap the link we sent you.' : 'Confirm your email first. We sent you a new link.');
        return;
      }
      setError(authMessage(authError));
      return;
    }
    track('auth', { screen: 'save_plan', method: 'email', result: 'ok' });
    haptic('success');
    onAccount();
  };

  // Apple / Google can't carry an invite code in sign-up, so it's filed right after (as sign-up does).
  // Fire and forget: saving the plan never waits on it.
  const afterSocial = () => {
    getPendingInviteCode().then((raw) => {
      const code = normalizeInviteCode(raw);
      if (!code) return;
      return redeemInviteCode(code).then(({ result }) => {
        if (result !== 'offline') clearPendingInviteCode();
      });
    }).catch(() => {
      // kept for a retry later; saving the plan never waits on it
    });
    onAccount();
  };

  const field = fieldStyle(colors);
  const lab = fieldLabel(colors);

  return (
    <Sheet onClose={busy ? () => {} : onClose} top="full">
      <SheetTitle
        title="Keep your plan"
        sub="Free. Your plan, logs and streak live on your account, so a new phone never loses them."
        onClose={onClose}
      />
      <PlanStrip />
      <SocialSignIn mode="save-plan" stay divider={false} onBusyChange={setBusy} onSignedIn={afterSocial} />
      {emailOpen ? (
        <View style={{ gap: SPACE.md }}>
          <View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={lab}>Email</Text>
            <AppTextInput
              value={email}
              onChangeText={(t) => {
                setEmail(t);
                setExists(false);
              }}
              placeholder="you@example.com"
              placeholderTextColor={colors.muted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="username"
              autoCorrect={false}
              maxLength={254}
              returnKeyType={exists ? 'next' : 'go'}
              onSubmitEditing={() => void (exists ? undefined : create())}
              style={field}
            />
          </View>
          {exists && (
          <View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={lab}>Password</Text>
            <AppTextInput
              value={password}
              onChangeText={setPassword}
              placeholder="At least 6 characters"
              placeholderTextColor={colors.muted}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="password"
              maxLength={72}
              returnKeyType="go"
              autoFocus
              onSubmitEditing={() => void signIn()}
              style={field}
            />
          </View>
          )}
          {!!error && (
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.red, fontSize: SIZE.sm, lineHeight: 17, fontFamily: fonts.semibold, textAlign: 'center' }}>
              {error}
            </Text>
          )}
          <Btn
            label={busy ? 'One sec…' : exists ? 'Sign in with this email' : 'Create account'}
            onPress={() => void (exists ? signIn() : create())}
            disabled={!canSubmit}
            kind="primary"
            size="xl"
          />
        </View>
      ) : (
        <Pressable
          onPress={() => {
            haptic('light');
            setEmailOpen(true);
          }}
          accessibilityRole="button"
          style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.mutedHi }}>Use email instead</Text>
        </Pressable>
      )}
      {onNotNow && (
        <Pressable
          onPress={async () => {
            if (busy) return;
            haptic('light');
            setError('');
            setBusy(true);
            // Under the agree line: continuing is the acceptance, as with Apple, Google or email.
            setDisclaimerAccepted(true);
            const err = await onNotNow();
            setBusy(false);
            if (err) {
              if (!disclaimerAccepted) setDisclaimerAccepted(false);
              setError(err);
            }
          }}
          disabled={busy}
          accessibilityRole="button"
          accessibilityHint="Goes into the app. Save your plan with Apple, Google or email later in Settings."
          style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.bold, color: colors.ink }}>{busy ? 'One sec…' : 'Not now'}</Text>
        </Pressable>
      )}
      {onNotNow && (
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 18, color: colors.mutedHi, fontFamily: fonts.regular, textAlign: 'center' }}>
          Not now keeps your plan on this phone. Save it later in Settings, or a new phone or reinstall loses it.
        </Text>
      )}
      {!emailOpen && !!error && (
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.red, fontSize: SIZE.sm, lineHeight: 17, fontFamily: fonts.semibold, textAlign: 'center' }}>
          {error}
        </Text>
      )}
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 17, color: colors.mutedHi, fontFamily: fonts.regular, textAlign: 'center' }}>
        By continuing you agree to the{' '}
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
          onPress={() => {
            // The sheet is a modal: close it so the disclaimer shows. Their plan stays put underneath.
            onClose();
            router.push('/disclaimer?view=1' as never);
          }}
          style={{ color: colors.em, fontFamily: fonts.semibold }}
        >
          disclaimer
        </Text>
        : a tracking and education tool, not medical advice.
      </Text>
    </Sheet>
  );
}
