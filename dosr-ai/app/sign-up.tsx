// Sign Up — account creation backed by Supabase auth.
// One step (walkthrough #02, 11-05): email + password → supabase.auth.signUp(),
// then straight into onboarding. The @username and nickname step is gone:
// onboarding's first screen already asks their name (it fills the nickname
// too), and the username is only used by Social, which is off; they can set
// one on Profile any time (profiles.username is nullable). The disclaimer is
// an agree line on this screen ("Agree and create account", full text a tap
// away) instead of its own screen before it.
//
// Apple / Google (11-10) sit above the email form: components/SocialSignIn.tsx.
// They return a session at once (no confirmation email), so none of the
// pending-signup bookkeeping below applies to them; the gate routes the new
// account to onboarding. Their invite code can't ride in sign-up metadata
// (signInWithIdToken takes none), so it is redeemed in-app right after.
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Pressable } from '../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ShutterLoader } from '../components/ShutterLoader';
import { useEmailSignUp } from '../lib/emailSignUp';
import { useTheme } from '../lib/ThemeContext';
import { useOnAccent } from '../components/nutrition/kit';
import { haptic } from '../lib/haptics';
import { ACCENTS, fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../lib/theme';
import { Backdrop } from '../components/Backdrop';
import { DosrLogo } from '../components/Brand';
import { clearPendingInviteCode, getPendingInviteCode, normalizeInviteCode, redeemInviteCode } from '../lib/referrals';
import { INVITES_ENABLED } from '../lib/featureFlags';
import { SocialSignIn } from '../components/SocialSignIn';

import { AppTextInput, fieldStyle, fieldLabel } from '../components/Input';
export default function SignUp() {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on an accent fill: white on Crimson (C4 #21)
  const router = useRouter();
  const emailSignUp = useEmailSignUp('sign_up');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Optional friend's invite code (referrals, 11-08). Opened and filled when
  // the app was reached through an invite link (app/invite/[code].tsx).
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invite, setInvite] = useState('');
  const [inviteFromLink, setInviteFromLink] = useState(false);
  useEffect(() => {
    getPendingInviteCode().then((c) => {
      // Invites are dormant (C39): an old invite link files the code quietly, no field shows.
      if (!c || !INVITES_ENABLED) return;
      setInvite(c);
      setInviteOpen(true);
      setInviteFromLink(true);
    });
  }, []);
  const inviteCode = normalizeInviteCode(invite);
  const inviteBad = invite.trim().length > 0 && !inviteCode;

  const emailOk = /\S+@\S+\.\S+/.test(email.trim());
  const passwordOk = password.length >= 6;
  const accountReady = emailOk && passwordOk && !busy;


  // Create the Supabase account, then straight into onboarding.
  const createAccount = async () => {
    if (!accountReady) return;
    if (inviteBad) {
      haptic('error');
      setError('Invite codes are 6 letters and numbers, like K7QM2P. Fix it or clear the field.');
      return;
    }
    setError('');
    setBusy(true);
    const res = await emailSignUp(email, password, inviteCode);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.replace('/onboarding');
  };

  // A provider account files the friend's code through the referrals function
  // (the same path as entering it in the app later). Fire and forget: getting
  // in never waits on it. Kept for a retry only if the call never got through.
  const redeemAfterSocial = () => {
    if (!inviteCode) return;
    redeemInviteCode(inviteCode).then(({ result }) => {
      if (result !== 'offline') clearPendingInviteCode();
    });
  };

  const IS = { ...fieldStyle(colors), width: '100%' as const };
  const LS = fieldLabel(colors);
  const kicker = {
    fontSize: SIZE.xs,
    color: colors.mutedHi,
    fontFamily: fonts.semibold,
    letterSpacing: 1.1,
    textTransform: 'uppercase' as const,
  };

  const primary = (label: string, onPress: () => void, disabled = false) => {
    const off = disabled || busy;
    return (
      <Pressable
        onPress={onPress}
        disabled={off}
        style={{
          width: '100%',
          backgroundColor: off ? colors.sub : colors.em,
          paddingVertical: SPACE.lg,
          minHeight: 52,
          borderRadius: RADIUS.md,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: SPACE.sm,
        }}
      >
        {busy && <ShutterLoader size={14} label="Creating your account" />}
        <Text
          maxFontSizeMultiplier={TEXT_SCALE_CAP}
          style={{
            fontSize: SIZE.md,
            fontFamily: fonts.extrabold,
            letterSpacing: -0.14,
            color: off ? colors.muted : onAccent,
          }}
        >
          {busy ? 'One sec…' : label}
        </Text>
      </Pressable>
    );
  };

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the Obsidian backdrop sits over it, outside the ScrollView.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={{ height: SPACE.xl }} />

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
        >
          <View
            style={{ flex: 1, paddingHorizontal: SPACE.xl, paddingTop: SPACE.xl, paddingBottom: 28 /* own geometry: scroll-end clearance */ }}
          >
            {/* Email + password */}
            <>
                <View style={{ marginBottom: SPACE.xl, alignItems: 'center' }}>
                  <View style={{ marginBottom: SPACE.lg }}>
                    <DosrLogo size={56} accent={colors.em} />
                  </View>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[kicker, { textAlign: 'center' }]}>Welcome</Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.xxl,
                      fontFamily: fonts.extrabold,
                      color: colors.white,
                      letterSpacing: -0.84,
                      marginTop: SPACE.xs,
                      textAlign: 'center',
                    }}
                  >
                    Create your account
                  </Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.sm,
                      color: colors.mutedHi,
                      fontFamily: fonts.regular,
                      marginTop: SPACE.sm,
                      lineHeight: 19.5,
                      maxWidth: 300,
                      textAlign: 'center',
                    }}
                  >
                    Sign up with email to keep your stack, logs, and protocols.
                  </Text>
                </View>

                <View style={{ marginBottom: SPACE.lg }}>
                  <SocialSignIn mode="sign-up" onSignedIn={redeemAfterSocial} />
                </View>

                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Email</Text>
                <AppTextInput
                  maxLength={254}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  textContentType="username"
                  autoComplete="email"
                  autoCorrect={false}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  placeholderTextColor={colors.muted}
                  style={IS}
                />

                <View style={{ marginTop: SPACE.lg }}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Password</Text>
                  <AppTextInput
                    maxLength={128}
                    secureTextEntry
                    textContentType="newPassword"
                    autoComplete="new-password"
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="••••••••"
                    placeholderTextColor={colors.muted}
                    style={IS}
                  />
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.xs,
                      color: password.length > 0 && !passwordOk ? ACCENTS.amber.hi : colors.mutedHi,
                      fontFamily: fonts.regular,
                      marginTop: SPACE.sm,
                    }}
                  >
                    At least 6 characters.
                  </Text>
                </View>

                {/* Friend's invite code — optional, hidden behind a link so the screen stays one step. */}
                {inviteOpen ? (
                  <View style={{ marginTop: SPACE.lg }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Invite code (optional)</Text>
                    <AppTextInput
                      maxLength={8}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      value={invite}
                      onChangeText={(t) => {
                        setInvite(t.toUpperCase());
                        setInviteFromLink(false);
                      }}
                      placeholder="6 letters"
                      placeholderTextColor={colors.muted}
                      accessibilityLabel="Friend's invite code, optional"
                      style={{ ...IS, fontFamily: fonts.mono, letterSpacing: 1.5, borderColor: inviteCode ? colors.emLine : colors.border }}
                    />
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                      style={{
                        fontSize: SIZE.xs,
                        color: inviteBad ? ACCENTS.amber.hi : colors.mutedHi,
                        fontFamily: fonts.regular,
                        marginTop: SPACE.sm,
                      }}
                    >
                      {inviteBad
                        ? 'Codes are 6 letters and numbers.'
                        : inviteFromLink
                          ? 'From your invite link. Your friend gets credit once you log your first dose.'
                          : 'Your friend gets credit once you log your first dose.'}
                    </Text>
                  </View>
                ) : INVITES_ENABLED && (
                  <Pressable onPress={() => setInviteOpen(true)} feel="dim" hitSlop={8} accessibilityRole="button" style={{ marginTop: SPACE.lg, alignSelf: 'flex-start' }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: colors.em }}>Have an invite code?</Text>
                  </Pressable>
                )}

                {!!error && (
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      color: colors.red,
                      fontSize: SIZE.sm,
                      marginTop: SPACE.lg,
                      lineHeight: 17,
                      fontFamily: fonts.semibold,
                    }}
                  >
                    {error}
                  </Text>
                )}

                <View style={{ marginTop: SPACE.xl }}>
                  {primary('Agree and create account', createAccount, !accountReady)}
                </View>

                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  style={{
                    marginTop: SPACE.lg,
                    fontSize: SIZE.sm,
                    lineHeight: 17,
                    color: colors.mutedHi,
                    fontFamily: fonts.regular,
                    textAlign: 'center',
                  }}
                >
                  DOSR-AI is a tracking and education tool, not medical advice. Always talk to a licensed
                  professional before changing anything you take.{' '}
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    onPress={() => router.push('/disclaimer?view=1' as never)}
                    style={{ color: colors.em, fontFamily: fonts.semibold }}
                  >
                    Read the full disclaimer
                  </Text>
                </Text>

                <Pressable
                  onPress={() => router.replace('/sign-in')}
                  hitSlop={6}
                  style={{ marginTop: SPACE.lg, paddingVertical: SPACE.md, minHeight: 44, justifyContent: 'center' }}
                >
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      textAlign: 'center',
                      color: colors.mutedHi,
                      fontSize: SIZE.sm,
                      fontFamily: fonts.semibold,
                    }}
                  >
                    Already have an account? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.em }}>Sign in</Text>
                  </Text>
                </Pressable>
            </>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
    </View>
  );
}
