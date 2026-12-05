// Confirm-email screen. TWO entry points, both landing here without a session:
//
//   1. Onboarding handoff — the post-signup prompt. Placed after onboarding
//      rather than inside sign-up because the startup gate reads
//      "no session + no username" as unauthenticated: any screen between
//      signUp() and the step-1 handle write widens a window where killing the
//      app strands the user with an account they cannot sign into. By the time
//      onboarding finishes, `username` is set and `onboarded` is true, so the
//      gate falls through every branch and this route survives.
//   2. VerifyEmailBanner state (c) — a user with no stored address, which is
//      every account created before `dosr_pendingEmail` was written at signup.
//
// Hence two modes: name the address when we know it, collect one when we don't.
// An address entered here is persisted, so the banner upgrades to its named
// state from then on.
//
// There is deliberately no back chevron: entry 1 would send the user back into
// onboarding. Both entries leave via "I'll do this later", which lands on Home.
import React, { useState } from 'react';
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
import { useTheme } from '../lib/ThemeContext';
import { useOnAccent } from '../components/nutrition/kit';
import { useSession } from '../lib/SessionContext';
import { usePendingEmail, usePendingFirstStep, useResendConfirmation } from '../lib/pendingEmail';
import { usePendingSignupUserId } from '../lib/onboardingFlag';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../lib/theme';
import { Backdrop } from '../components/Backdrop';
import { haptic } from '../lib/haptics';

import { AppTextInput, fieldStyle } from '../components/Input';
export default function VerifyEmail() {
  // Signed up on THIS phone (onboarding ran here): its logs wait on this phone for the confirm.
  // Arriving from sign-in on another phone, that line would be untrue (audit 11-18).
  const [pendingSignupUserId] = usePendingSignupUserId();
  const signedUpHere = !!pendingSignupUserId;
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on an accent fill: white on Crimson (C4 #21)
  const router = useRouter();
  const { session } = useSession();
  const [pendingEmail, setPendingEmail] = usePendingEmail();
  const resender = useResendConfirmation();
  // The first step they tapped at the end of onboarding (C4 #3).
  const [firstStep, setFirstStep] = usePendingFirstStep();

  const known = session?.user?.email || pendingEmail || '';
  const [typed, setTyped] = useState('');

  const typedOk = /\S+@\S+\.\S+/.test(typed.trim());
  const address = known || typed.trim();
  // `canResend` carries the persisted cooldown AND its hydration state, so the
  // button stays disabled until storage has answered rather than briefly
  // offering a send that Supabase would reject.
  const canSend = (known ? true : typedOk) && resender.canResend;

  const send = () => {
    if (!canSend) return;
    // Remember what was typed so the banner can name the inbox next time.
    if (!known && typedOk) setPendingEmail(typed.trim());
    resender.resend(address);
  };

  // "Later" still opens the first step they tapped (C4 #3), but only with no session: with one,
  // OnboardingVerifyOffer (app/_layout.tsx) opens it on Home and keeps the Pro sheet's locked timing.
  const later = () => {
    haptic('tick');
    router.replace('/');
    if (session || !firstStep) return;
    setFirstStep('');
    try {
      const to = JSON.parse(firstStep) as Parameters<typeof router.push>[0];
      setTimeout(() => router.push(to), 60);
    } catch {
      // a bad value is dropped, never retried
    }
  };

  // Confirming on another device (the link opened on a laptop) leaves this
  // phone with no session and no way to learn the account is now confirmed —
  // the foreground auto-refresh in SessionContext is gated on a session
  // existing, so it cannot help here. Signing in is the only path that picks
  // the confirmation up, so it has to be offered rather than left as a
  // dead end.
  const alreadyConfirmed = () => {
    haptic('tick');
    router.replace('/sign-in');
  };

  const IS = { ...fieldStyle(colors), width: '100%' as const };

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the Obsidian backdrop sits over it, outside the ScrollView.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ flex: 1, paddingHorizontal: SPACE.xl, paddingTop: 34 /* own geometry: above the scale */, paddingBottom: 28 /* own geometry: scroll-end clearance */ }}>
            <Text
              style={{
                fontSize: SIZE.xs,
                color: colors.mutedHi,
                fontFamily: fonts.semibold,
                letterSpacing: 1.1,
                textTransform: 'uppercase',
              }}
            >
              One last thing
            </Text>
            <Text
              style={{
                fontSize: SIZE.xl,
                fontFamily: fonts.extrabold,
                color: colors.white,
                letterSpacing: -0.6,
                marginTop: SPACE.xs,
              }}
            >
              Confirm your email
            </Text>

            <Text
              style={{
                fontSize: SIZE.sm,
                color: colors.mutedHi,
                fontFamily: fonts.regular,
                marginTop: SPACE.sm,
                lineHeight: 18.75,
              }}
            >
              {!signedUpHere
                ? known
                  ? `Tap the link we sent to ${known} to finish setting up your account. Didn't get it? Send a new one below.`
                  : "Enter the email you signed up with and we'll send a fresh confirmation link."
                : known
                  ? `We sent a link to ${known}. Until you confirm it, your logs live only on this phone — confirming backs them up and unlocks your coach.`
                  : "Enter the email you signed up with and we'll send a fresh confirmation link. Until you confirm it, your logs live only on this phone — confirming backs them up and unlocks your coach."}
            </Text>

            {!known && (
              <View style={{ marginTop: SPACE.xl }}>
                <Text
                  style={{
                    fontSize: SIZE.xs,
                    color: colors.mutedHi,
                    fontFamily: fonts.bold,
                    letterSpacing: 1,
                    textTransform: 'uppercase',
                    marginBottom: SPACE.sm,
                  }}
                >
                  Email
                </Text>
                <AppTextInput
                  maxLength={80}
                  autoFocus
                  autoCapitalize="none"
                  keyboardType="email-address"
                  textContentType="username"
                  autoComplete="email"
                  autoCorrect={false}
                  value={typed}
                  onChangeText={setTyped}
                  placeholder="you@example.com"
                  placeholderTextColor={colors.muted}
                  style={IS}
                />
              </View>
            )}

            <View style={{ marginTop: SPACE.xl }}>
              <Pressable
                onPress={send}
                disabled={!canSend}
                style={{
                  width: '100%',
                  backgroundColor: canSend ? colors.em : colors.sub,
                  paddingVertical: SPACE.lg,
                  minHeight: 52,
                  borderRadius: RADIUS.md,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text
                  maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  style={{
                    fontSize: SIZE.md,
                    fontFamily: fonts.extrabold,
                    letterSpacing: -0.14,
                    color: canSend ? onAccent : colors.muted,
                  }}
                >
                  {known || resender.state !== 'idle'
                    ? resender.label
                    : 'Send confirmation link'}
                </Text>
              </Pressable>
            </View>

            {resender.state === 'sent' && (
              <Text
                style={{
                  fontSize: SIZE.sm,
                  color: colors.mutedHi,
                  fontFamily: fonts.regular,
                  marginTop: SPACE.md,
                  lineHeight: 17.5,
                }}
              >
                Sent to {address}. If nothing arrives in a few minutes, check your spam
                folder — and double-check the address, since a typo will look the same as a
                successful send.
              </Text>
            )}

            {!!resender.error && (
              <Text
                style={{
                  color: colors.red,
                  fontSize: SIZE.sm,
                  marginTop: SPACE.md,
                  lineHeight: 17,
                  fontFamily: fonts.semibold,
                }}
              >
                {resender.error}
              </Text>
            )}

            <Pressable
              onPress={alreadyConfirmed}
              hitSlop={6}
              style={{
                marginTop: SPACE.lg,
                paddingVertical: SPACE.md,
                minHeight: 44,
                justifyContent: 'center',
              }}
            >
              <Text
                style={{
                  textAlign: 'center',
                  color: colors.mutedHi,
                  fontSize: SIZE.sm,
                  fontFamily: fonts.semibold,
                }}
              >
                Already confirmed? <Text style={{ color: colors.em }}>Sign in</Text>
              </Text>
            </Pressable>

            <Pressable
              onPress={later}
              hitSlop={6}
              style={{
                marginTop: 2,
                paddingVertical: SPACE.md,
                minHeight: 44,
                justifyContent: 'center',
              }}
            >
              <Text
                style={{
                  textAlign: 'center',
                  color: colors.mutedHi,
                  fontSize: SIZE.sm,
                  fontFamily: fonts.semibold,
                }}
              >
                I&apos;ll do this later
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
    </View>
  );
}
