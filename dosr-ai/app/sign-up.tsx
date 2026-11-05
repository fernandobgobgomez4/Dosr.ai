// Sign Up — account creation backed by Supabase auth.
// Two steps:
//   0) Email + password → supabase.auth.signUp(). Creates the account.
//   1) Pick a @username + nickname → persisted locally (AppDataContext), then
//      on to onboarding.
//
// The previous provider/OTP picker (Google/Apple/phone) was a visual stub with
// no real auth. It's replaced here by real email/password sign-up. Wiring the
// OAuth providers (Google/Apple) is a deliberate later phase.
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Pressable } from '../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../lib/ThemeContext';
import { useAppData } from '../lib/AppDataContext';
import { supabase } from '../lib/supabase';
import { usePendingSignupUserId } from '../lib/onboardingFlag';
import { usePendingEmail, useConfirmationSentAt } from '../lib/pendingEmail';
import { getAuthRedirectUri } from '../lib/authDeepLink';
import { haptic } from '../lib/haptics';
import { fonts } from '../lib/theme';
import { DosrLogo } from '../components/Brand';
import { Icon } from '../components/Icon';

// Rotating ring — RN stand-in for the web build's CSS spin loader.
function Spinner({ size, color }: { size: number; color: string }) {
  const rot = useSharedValue(0);
  useEffect(() => {
    rot.value = withRepeat(withTiming(360, { duration: 800, easing: Easing.linear }), -1);
  }, [rot]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${rot.value}deg` }] }));
  return (
    <Animated.View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 2,
          borderColor: color,
          borderTopColor: 'transparent',
        },
        style,
      ]}
    />
  );
}

// One progress pill in the header. Active step widens to 18px.
function StepDot({ index, step }: { index: number; step: number }) {
  const { colors } = useTheme();
  const w = useSharedValue(index === step ? 18 : 5);
  useEffect(() => {
    w.value = withTiming(index === step ? 18 : 5, { duration: 240 });
  }, [index, step, w]);
  const style = useAnimatedStyle(() => ({ width: w.value }));
  return (
    <Animated.View
      style={[
        { height: 5, borderRadius: 3, backgroundColor: index <= step ? colors.em : colors.sub },
        style,
      ]}
    />
  );
}

export default function SignUp() {
  const { colors } = useTheme();
  const router = useRouter();
  const { setUsername, setNickname, setUsernameLastChanged } = useAppData();
  const [, setPendingSignupUserId] = usePendingSignupUserId();
  const [, setPendingEmail] = usePendingEmail();
  const [, setConfirmSentAt] = useConfirmationSentAt();

  const [step, setStep] = useState(0); // 0 email/password, 1 handle/nickname
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [uname, setUname] = useState('');
  const [nick, setNick] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const emailOk = /\S+@\S+\.\S+/.test(email.trim());
  const passwordOk = password.length >= 6;
  const accountReady = emailOk && passwordOk && !busy;

  const unameOk = uname.trim().length >= 3 && uname.trim().length <= 24;
  const nickOk = nick.trim().length >= 1 && nick.trim().length <= 30;
  const handleReady = unameOk && nickOk && !busy;

  // Step 0 → create the Supabase account, then advance to the handle step.
  const createAccount = async () => {
    if (!accountReady) return;
    setError('');
    setBusy(true);
    const { data, error: authError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      // Confirmation email links back into the app via the dosrai:// scheme.
      options: { emailRedirectTo: getAuthRedirectUri() },
    });
    setBusy(false);
    if (authError) {
      haptic('error');
      setError(authError.message);
      return;
    }
    // Email confirmation is on, so this returns a user but NO session. Keep the
    // id: it's the only thing identifying this account until the user confirms,
    // and it's what onboarding completion gets filed under in the meantime
    // (lib/onboardingFlag.ts).
    if (data.user?.id) setPendingSignupUserId(data.user.id);
    // The address itself, kept for the whole pre-confirmation window: it is the
    // only way to name the inbox or to call resend() before a session exists.
    setPendingEmail(email.trim());
    // signUp sends the first confirmation email itself, so Supabase's per-user
    // interval starts NOW. Record it or the first Resend the user reaches —
    // on /verify-email, after onboarding — would be enabled and fail.
    setConfirmSentAt(Date.now());
    haptic('success');
    setStep(1);
  };

  // Step 1 → persist the handle/nickname locally and head into onboarding.
  //
  // The handle is written HERE, not after a later confirm step. Between
  // signUp() and this write the device holds an account with no session and no
  // username, which the startup gate reads as "not authenticated" and bounces
  // to sign-in/sign-up — so every screen added between the two widens a
  // lockout window. The confirm-email prompt therefore lives AFTER onboarding
  // (see app/onboarding.tsx → /verify-email), where `username` is already set
  // and the gate falls through.
  const finish = () => {
    if (!handleReady) return;
    haptic('success');
    setUsername(uname.trim());
    setNickname(nick.trim());
    setUsernameLastChanged(Date.now());
    router.replace('/onboarding');
  };

  const onBack = () => {
    if (step === 1) {
      setError('');
      setStep(0);
    }
  };

  const IS = {
    width: '100%' as const,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 11,
    paddingVertical: 13,
    paddingHorizontal: 14,
    color: colors.white,
    fontSize: 14,
    fontFamily: fonts.medium,
    fontWeight: '500' as const,
  };
  const LS = {
    fontSize: 10,
    color: colors.mutedHi,
    fontWeight: '700' as const,
    fontFamily: fonts.bold,
    letterSpacing: 1,
    textTransform: 'uppercase' as const,
    marginBottom: 6,
  };
  const kicker = {
    fontSize: 11,
    color: colors.mutedHi,
    fontWeight: '600' as const,
    fontFamily: fonts.semibold,
    letterSpacing: 1.1,
    textTransform: 'uppercase' as const,
  };
  const stepTitle = {
    fontSize: 24,
    fontWeight: '800' as const,
    fontFamily: fonts.extrabold,
    color: colors.white,
    letterSpacing: -0.6,
    marginTop: 4,
  };
  const stepDesc = {
    fontSize: 12.5,
    color: colors.mutedHi,
    fontFamily: fonts.regular,
    marginTop: 6,
    lineHeight: 18.75,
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
          paddingVertical: 16,
          minHeight: 52,
          borderRadius: 13,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
        }}
      >
        {busy && <Spinner size={14} color={colors.muted} />}
        <Text
          style={{
            fontSize: 15,
            fontWeight: '800',
            fontFamily: fonts.extrabold,
            letterSpacing: -0.14,
            color: off ? colors.muted : '#000',
          }}
        >
          {busy ? 'One sec…' : label}
        </Text>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* Header — back chevron, step pills, spacer */}
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingHorizontal: 22,
            paddingTop: 22,
            paddingBottom: 8,
          }}
        >
          <Pressable
            onPress={onBack}
            disabled={step === 0}
            hitSlop={6}
            style={{
              width: 36,
              height: 36,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: step === 0 ? 0 : 1,
            }}
          >
            <Icon name="chevL" size={18} color={colors.mutedHi} />
          </Pressable>
          <View style={{ flexDirection: 'row', gap: 5 }}>
            {[0, 1].map((i) => (
              <StepDot key={i} index={i} step={step} />
            ))}
          </View>
          <View style={{ width: 30 }} />
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
        >
          <View
            style={{ flex: 1, paddingHorizontal: 22, paddingTop: 22, paddingBottom: 28 }}
          >
            {/* ── Step 0 — email + password ────────────────────────────── */}
            {step === 0 && (
              <>
                <View style={{ marginBottom: 24, alignItems: 'center' }}>
                  <View style={{ marginBottom: 14 }}>
                    <DosrLogo size={56} />
                  </View>
                  <Text style={[kicker, { textAlign: 'center' }]}>Welcome</Text>
                  <Text
                    style={{
                      fontSize: 28,
                      fontWeight: '800',
                      fontFamily: fonts.extrabold,
                      color: colors.white,
                      letterSpacing: -0.84,
                      marginTop: 4,
                      textAlign: 'center',
                    }}
                  >
                    Create your account
                  </Text>
                  <Text
                    style={{
                      fontSize: 13,
                      color: colors.mutedHi,
                      fontFamily: fonts.regular,
                      marginTop: 8,
                      lineHeight: 19.5,
                      maxWidth: 300,
                      textAlign: 'center',
                    }}
                  >
                    Sign up with email to keep your stack, logs, and protocols.
                  </Text>
                </View>

                <Text style={LS}>Email</Text>
                <TextInput
                  maxLength={254}
                  autoFocus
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

                <View style={{ marginTop: 16 }}>
                  <Text style={LS}>Password</Text>
                  <TextInput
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
                  <Text
                    style={{
                      fontSize: 10.5,
                      color: password.length > 0 && !passwordOk ? '#fbbf24' : colors.mutedHi,
                      fontFamily: fonts.regular,
                      marginTop: 6,
                    }}
                  >
                    At least 6 characters.
                  </Text>
                </View>

                {!!error && (
                  <Text
                    style={{
                      color: '#ef4444',
                      fontSize: 12.5,
                      fontWeight: '600',
                      marginTop: 14,
                      lineHeight: 17,
                      fontFamily: fonts.semibold,
                    }}
                  >
                    {error}
                  </Text>
                )}

                <View style={{ marginTop: 22 }}>
                  {primary('Continue', createAccount, !accountReady)}
                </View>

                <Pressable
                  onPress={() => router.replace('/sign-in')}
                  hitSlop={6}
                  style={{ marginTop: 16, paddingVertical: 12, minHeight: 44, justifyContent: 'center' }}
                >
                  <Text
                    style={{
                      textAlign: 'center',
                      color: colors.mutedHi,
                      fontSize: 13,
                      fontWeight: '600',
                      fontFamily: fonts.semibold,
                    }}
                  >
                    Already have an account? <Text style={{ color: colors.em }}>Sign in</Text>
                  </Text>
                </Pressable>
              </>
            )}

            {/* ── Step 1 — username & nickname ─────────────────────────── */}
            {step === 1 && (
              <>
                <View style={{ marginBottom: 22 }}>
                  <Text style={kicker}>Last step</Text>
                  <Text style={stepTitle}>Pick a username & nickname</Text>
                  <Text style={stepDesc}>
                    Username is your @handle (changeable once every 14 days). Nickname is how
                    the app addresses you.
                  </Text>
                </View>

                <Text style={LS}>Username</Text>
                <View style={{ position: 'relative' }}>
                  <View
                    style={{
                      position: 'absolute',
                      left: 14,
                      top: 0,
                      bottom: 0,
                      justifyContent: 'center',
                      zIndex: 1,
                    }}
                  >
                    <Text style={{ color: colors.mutedHi, fontSize: 15, fontFamily: fonts.mono }}>
                      @
                    </Text>
                  </View>
                  <TextInput
                    autoFocus
                    autoCapitalize="none"
                    textContentType="none"
                    autoComplete="off"
                    autoCorrect={false}
                    value={uname}
                    onChangeText={(t) => setUname(t.replace(/[^a-zA-Z0-9_]/g, ''))}
                    placeholder="your_handle"
                    placeholderTextColor={colors.muted}
                    maxLength={24}
                    style={[IS, { paddingLeft: 30, fontFamily: fonts.mono }]}
                  />
                </View>
                <Text
                  style={{
                    fontSize: 10.5,
                    color: uname.length > 0 && !unameOk ? '#fbbf24' : colors.mutedHi,
                    fontFamily: fonts.regular,
                    marginTop: 6,
                    lineHeight: 14.7,
                  }}
                >
                  3–24 characters. Letters, numbers, underscores.
                </Text>

                <View style={{ marginTop: 16 }}>
                  <Text style={LS}>Nickname</Text>
                  <TextInput
                    maxLength={80}
                    textContentType="nickname"
                    autoComplete="name"
                    value={nick}
                    onChangeText={(t) => setNick(t.slice(0, 30))}
                    placeholder="What people call you"
                    placeholderTextColor={colors.muted}
                    style={IS}
                  />
                  <Text
                    style={{
                      fontSize: 10.5,
                      color: colors.mutedHi,
                      fontFamily: fonts.regular,
                      marginTop: 6,
                    }}
                  >
                    Shown on your profile and in messages. You can change this anytime.
                  </Text>
                </View>

                <View style={{ marginTop: 22 }}>{primary('Create account', finish, !handleReady)}</View>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
