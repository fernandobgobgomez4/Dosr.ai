// "Continue with Apple" + "Continue with Google", above the email form on
// sign-in and sign-up (11-10). The auth itself lives in lib/socialAuth.ts.
//
// Apple's button is Apple's own (AppleAuthenticationButton, WHITE style on the
// app's black background, per Apple's guidelines). Google's matches the
// screen's secondary buttons, with Google's "G" mark. Renders nothing when
// neither provider is available here (web, an old binary, or a build without
// the Google client IDs), so the screens fall back to email only.
//
// After a provider session lands, this does exactly what an email sign-in does
// (app/sign-in.tsx): the disclaimer line under the buttons is accepted, then
// router.replace('/') and the StartupGate takes it from there (onboarding for
// a new account, the app for a returning one).
import React, { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { enterApp } from '../lib/navigation';
import { Pressable } from './Pressable';
import { useTheme } from '../lib/ThemeContext';
import { usePersistentState } from '../lib/storage';
import { haptic } from '../lib/haptics';
import { track } from '../lib/analytics';
import { RADIUS, SIZE, SPACE, fonts } from '../lib/theme';
import { appleModule, signInWithApple, signInWithGoogle, socialAvailable, type SocialResult } from '../lib/socialAuth';

const BUTTON_HEIGHT = 52;
const BTN_RADIUS = RADIUS.md;

// Google's four-colour "G" (Google sign-in branding requires the mark as-is).
function GoogleG({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <Path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <Path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <Path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </Svg>
  );
}

// Asked once, when this module loads at launch, and cached (C4 #30): the buttons are there on the
// first frame instead of popping in a beat later and pushing the form down under a thumb.
type Avail = { apple: boolean; google: boolean };
let availCache: Avail | null = null;
const availOnce: Promise<Avail> = socialAvailable()
  .catch(() => ({ apple: false, google: false }))
  .then((a) => (availCache = a));

/** Whether either provider button will show (known once the launch check above resolves). */
export function socialShown(): boolean {
  return !!availCache && (availCache.apple || availCache.google);
}

export function SocialSignIn({
  mode,
  onBusyChange,
  onSignedIn,
  stay = false,
  divider = true,
}: {
  mode: 'sign-in' | 'sign-up' | 'save-plan' | 'save-progress';
  onBusyChange?: (busy: boolean) => void;
  // Runs after the session lands, before navigation (sign-up files an invite code).
  onSignedIn?: () => Promise<void> | void;
  /** Stay on this screen once signed in (onboarding's "Save your plan" carries on itself). */
  stay?: boolean;
  /** The "or with email" rule under the buttons. */
  divider?: boolean;
}) {
  const { colors } = useTheme();
  const [disclaimerAccepted, setDisclaimerAccepted] = usePersistentState<boolean>('disclaimerAccepted', false);
  const [avail, setAvail] = useState<Avail>(() => availCache ?? { apple: false, google: false });
  const [busy, setBusy] = useState<'' | 'apple' | 'google'>('');
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    if (availCache) return;
    availOnce.then((a) => {
      if (live) setAvail(a);
    });
    return () => {
      live = false;
    };
  }, []);

  if (!avail.apple && !avail.google) return null;

  const run = async (which: 'apple' | 'google') => {
    if (busy) return;
    setError('');
    setBusy(which);
    onBusyChange?.(true);
    // Continuing under the agree line IS the acceptance: set it on the tap, before the session lands, so the
    // launch gate never flashes /disclaimer while Apple's name save finishes (first-run audit #12).
    const hadAccepted = disclaimerAccepted;
    if (!hadAccepted) setDisclaimerAccepted(true);
    let res: SocialResult;
    try {
      // Save your progress (an anonymous account, C110) only ever links, never signs in elsewhere.
      const link = mode === 'save-progress';
      res = which === 'apple' ? await signInWithApple(link) : await signInWithGoogle(link);
    } catch (e: unknown) {
      res = { status: 'error', message: e instanceof Error ? e.message : 'Sign-in did not finish. Try again.' };
    }
    track('auth', {
      screen: mode === 'sign-up' ? 'sign_up' : mode === 'save-plan' ? 'save_plan' : mode === 'save-progress' ? 'save_progress' : 'sign_in',
      method: which,
      result: res.status === 'ok' ? 'ok' : res.status === 'error' ? 'failed' : 'cancelled',
    });
    if (res.status === 'ok') {
      try {
        await onSignedIn?.();
      } catch {
        // an invite code that fails to file never blocks getting in
      }
      haptic('success');
      setBusy('');
      onBusyChange?.(false);
      if (!stay) enterApp();
      return;
    }
    if (!hadAccepted) setDisclaimerAccepted(false); // cancelled or failed: nothing was accepted
    setBusy('');
    onBusyChange?.(false);
    if (res.status === 'error') {
      haptic('error');
      setError(res.message);
    }
  };

  const label = mode === 'sign-up' ? 'Sign up with' : 'Continue with';
  const AppleAuth = avail.apple ? appleModule() : null;

  return (
    <View style={{ gap: SPACE.md }}>
      {AppleAuth && Platform.OS === 'ios' && (
        <View pointerEvents={busy ? 'none' : 'auto'} style={{ opacity: busy && busy !== 'apple' ? 0.5 : 1 }}>
          <AppleAuth.AppleAuthenticationButton
            buttonType={
              mode === 'sign-up'
                ? AppleAuth.AppleAuthenticationButtonType.SIGN_UP
                : AppleAuth.AppleAuthenticationButtonType.CONTINUE
            }
            buttonStyle={AppleAuth.AppleAuthenticationButtonStyle.WHITE}
            cornerRadius={BTN_RADIUS}
            style={{ width: '100%', height: BUTTON_HEIGHT }}
            onPress={() => run('apple')}
          />
        </View>
      )}
      {avail.google && (
        <Pressable
          onPress={() => {
            haptic('light');
            run('google');
          }}
          disabled={!!busy}
          accessibilityRole="button"
          accessibilityLabel={`${label} Google`}
          style={{
            width: '100%',
            minHeight: BUTTON_HEIGHT,
            borderRadius: BTN_RADIUS,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.sub,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: SPACE.md,
            opacity: busy && busy !== 'google' ? 0.5 : 1,
          }}
        >
          <GoogleG />
          <Text style={{ fontSize: SIZE.md, fontWeight: '700', fontFamily: fonts.bold, color: colors.white, letterSpacing: -0.14 }}>
            {busy === 'google' ? 'One sec…' : `${label} Google`}
          </Text>
        </Pressable>
      )}
      {!!error && (
        <Text
          style={{
            color: colors.red,
            fontSize: SIZE.sm,
            fontWeight: '600',
            textAlign: 'center',
            lineHeight: 17,
            fontFamily: fonts.semibold,
          }}
        >
          {error}
        </Text>
      )}
      {/* "or" rule between the providers and the email form */}
      {divider && (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, marginTop: SPACE.sm }}>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
        <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.semibold, fontWeight: '600', letterSpacing: 1.1, textTransform: 'uppercase' }}>
          or with email
        </Text>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
      </View>
      )}
    </View>
  );
}
