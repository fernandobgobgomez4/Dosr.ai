// Verify-email banner — shown on Home while the user's email is unconfirmed.
// Dismissible (hides for this session) and auto-clears the moment the email
// becomes verified, since `emailConfirmed` is derived live from the Supabase
// session (SessionContext refreshes on app foreground).
//
// Three states, because signUp with confirmation ON returns NO session — the
// pre-confirmation window has nothing to read an address from:
//   (a) session + unconfirmed        → address from the session
//   (b) no session + stored address  → address from `dosr_pendingEmail`
//   (c) no session + NO address      → generic copy, taps through to
//       /verify-email to collect the address and resend
//
// (c) is not a rare edge: every account created before `dosr_pendingEmail`
// existed lands there, which is the entire pre-existing unconfirmed cohort.
// A banner that only handled (b) would miss exactly the users it is for.
//
// A signed-out user never reaches Home (sign-out clears `username`, and the
// startup gate bounces `!session && !username` to /sign-in), so "no session on
// Home" means a signup pending confirmation — not a lapsed login.
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { useRouter } from 'expo-router';
import { useTheme } from '../lib/ThemeContext';
import { ACCENTS, RADIUS, SIZE, SPACE, fonts } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { useSession } from '../lib/SessionContext';
import { usePendingEmail, useResendConfirmation } from '../lib/pendingEmail';
import { Icon } from './Icon';

const AMBER = ACCENTS.amber.hi;

export function VerifyEmailBanner() {
  const { colors } = useTheme();
  const router = useRouter();
  const { session, emailConfirmed } = useSession();
  const [pendingEmail, , pendingHydrated] = usePendingEmail();
  const [dismissed, setDismissed] = useState(false);
  const resender = useResendConfirmation();

  const sessionEmail = session?.user?.email ?? '';

  // A confirmed session is the end state — nothing to prompt about.
  if (session && emailConfirmed) return null;
  if (dismissed) return null;
  // A signed-in user with no readable address has nothing actionable.
  if (session && !sessionEmail) return null;
  // Don't choose between (b) and (c) before storage has answered, or the
  // generic copy renders for a frame and then swaps under the user.
  if (!session && !pendingHydrated) return null;

  const address = session ? sessionEmail : pendingEmail;
  const knowsAddress = !!address;

  const body = session
    ? `We sent a link to ${sessionEmail}. Tap it to confirm your account.`
    : knowsAddress
      ? 'Confirm your email to back up your logs and unlock your coach.'
      : "Your account isn't confirmed yet — your logs are only on this phone. Tap to send a new confirmation link.";

  // (c) has no address to resend to, so the whole banner is the affordance:
  // it routes to the screen that collects one.
  const openVerifyScreen = () => {
    haptic('light');
    // Cast per the precedent in app/_layout.tsx:140 — `typedRoutes` builds its
    // union from .expo/types/router.d.ts, which is gitignored and only
    // regenerates when the dev server runs, so a brand-new route isn't in the
    // union yet on a clean checkout.
    router.push('/verify-email' as Parameters<typeof router.push>[0]);
  };

  // Escape for a user who confirmed on another device: with no session this
  // phone has no way to notice, so signing in is the only path that picks the
  // confirmation up.
  const goSignIn = () => {
    haptic('light');
    router.push('/sign-in');
  };

  const inner = (
    <>
      <View style={{ marginTop: 1 }}>
        <Icon name="warn" size={15} color={AMBER} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          style={{
            fontSize: SIZE.sm,
            fontWeight: '700',
            color: colors.white,
            fontFamily: fonts.bold,
            letterSpacing: -0.13,
          }}
        >
          Confirm your email
        </Text>
        <Text
          style={{
            fontSize: SIZE.xs,
            color: colors.mutedHi,
            fontFamily: fonts.regular,
            marginTop: 2,
            lineHeight: 15.5,
          }}
        >
          {body}
        </Text>

        {knowsAddress && !session && (
          <Text
            style={{
              fontSize: SIZE.xs,
              color: colors.muted,
              fontFamily: fonts.mono,
              marginTop: SPACE.xs,
            }}
            numberOfLines={1}
          >
            {address}
          </Text>
        )}

        {knowsAddress && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.lg }}>
            <Pressable
              onPress={() => resender.resend(address)}
              disabled={!resender.canResend}
              hitSlop={12}
              style={{ marginTop: SPACE.sm, paddingVertical: SPACE.sm }}
            >
              <Text
                style={{
                  fontSize: SIZE.xs,
                  fontWeight: '700',
                  fontFamily: fonts.bold,
                  color:
                    resender.state === 'sent' && resender.cooldown === 0
                      ? colors.em
                      : resender.cooldown > 0
                        ? colors.muted
                        : AMBER,
                  letterSpacing: -0.05,
                }}
              >
                {resender.label}
              </Text>
            </Pressable>

            {/* No session means confirmation may have happened on another
                device, which this phone can never detect on its own — signing
                in is the only way it picks that up. A signed-in user already
                has what that would give them. */}
            {!session && (
              <Pressable
                onPress={goSignIn}
                hitSlop={12}
                style={{ marginTop: SPACE.sm, paddingVertical: SPACE.sm }}
              >
                <Text
                  style={{
                    fontSize: SIZE.xs,
                    fontWeight: '700',
                    fontFamily: fonts.bold,
                    color: colors.mutedHi,
                    letterSpacing: -0.05,
                  }}
                >
                  Already confirmed?
                </Text>
              </Pressable>
            )}
          </View>
        )}
      </View>
      <Pressable
        onPress={() => {
          haptic('tick');
          setDismissed(true);
        }}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel="Dismiss"
        style={{
          width: 36,
          height: 36,
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: -6 /* own geometry: pulls the 36 px close target into the corner */,
          marginRight: -6 /* own geometry: pulls the 36 px close target into the corner */,
        }}
      >
        <Icon name="x" size={14} color={colors.muted} />
      </Pressable>
    </>
  );

  const shell = {
    backgroundColor: ACCENTS.amber.dim,
    borderWidth: 1,
    borderColor: ACCENTS.amber.line,
    borderRadius: RADIUS.md,
    paddingVertical: SPACE.md,
    paddingHorizontal: SPACE.md,
    flexDirection: 'row' as const,
    alignItems: 'flex-start' as const,
    gap: SPACE.md,
  };

  if (!knowsAddress) {
    return (
      <Pressable onPress={openVerifyScreen} style={shell}>
        {inner}
      </Pressable>
    );
  }

  return <View style={shell}>{inner}</View>;
}
