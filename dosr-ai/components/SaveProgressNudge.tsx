// Home's gentle "Keep your logs" card: an anonymous account with something logged, from the day after
// onboarding (his 12-26 ask; it was once, a week in: C110). "Not now" hides it for a week; Settings keeps
// the row. Never a wall.
// E5 (C19): once an email link lands (an email sign-up, or Save your progress), the same card asks
// for the password at once, since that account has none yet.
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { Btn, Card } from './nutrition/kit';
import { SaveProgressSheet, usePendingSaveEmail } from './SaveProgressSheet';
import { useTheme } from '../lib/ThemeContext';
import { useIsAnonymous } from '../lib/anonAuth';
import { useProfile } from '../lib/profile';
import { usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { track } from '../lib/analytics';
import { haptic } from '../lib/haptics';
import { fonts, SIZE, SPACE, TEXT_SCALE_CAP } from '../lib/theme';

const DAY_MS = 24 * 60 * 60 * 1000;
/** How long "Not now" keeps it away. */
const SNOOZE_MS = 7 * DAY_MS;

export function SaveProgressNudge({ logged }: { /** Something of theirs to lose. */ logged: boolean }) {
  const { colors } = useTheme();
  const anon = useIsAnonymous();
  const [profile] = useProfile();
  const { userId } = useLocalUserId();
  // One "Not now" per card: hiding "Check your email" mustn't hide the password card after it.
  const [snoozed, setSnoozed, snoozeHydrated] = usePersistentState<number>(scopedKey('saveProgressNudgeAt', userId), 0);
  const [linkHidden, setLinkHidden, linkHydrated] = usePersistentState<boolean>(scopedKey('saveProgressLinkHidden', userId), false);
  const [pwHidden, setPwHidden, pwHydrated] = usePersistentState<boolean>(scopedKey('saveProgressPasswordHidden', userId), false);
  const [open, setOpen] = useState(false);
  const [saveEmail] = usePendingSaveEmail();
  // Confirmed by the link, no password yet: asked now, not a week in.
  const needsPassword = !anon && !!saveEmail;
  // A link sent and not tapped yet (an email sign-up, E5): until it is, a reinstall loses the account.
  const linkWaiting = anon && !!saveEmail;
  const opened = profile.openedAt ? Date.parse(profile.openedAt) : NaN;
  const due = needsPassword
    ? pwHydrated && !pwHidden
    : linkWaiting
      ? linkHydrated && !linkHidden
      : anon && logged && snoozeHydrated && Date.now() - snoozed >= SNOOZE_MS && Number.isFinite(opened) && Date.now() - opened >= DAY_MS;
  const hide = () => (needsPassword ? setPwHidden(true) : linkWaiting ? setLinkHidden(true) : setSnoozed(Date.now()));
  if (!due && !open) return null;
  return (
    <>
      {due && (
        <Card pad={SPACE.lg} style={{ gap: SPACE.md }}>
          <View style={{ gap: SPACE.xs }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontFamily: fonts.bold, color: colors.ink }}>
              {needsPassword ? 'Email confirmed' : linkWaiting ? 'Check your email' : 'Keep your logs'}
            </Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 19, fontFamily: fonts.regular, color: colors.mutedHi }}>
              {needsPassword
                ? 'Add a password to sign in on another phone.'
                : linkWaiting
                  ? `Tap the link we sent to ${saveEmail} to keep your account.`
                  : 'A new phone or a reinstall would lose them. A free account keeps them.'}
            </Text>
          </View>
          <Btn
            label={needsPassword ? 'Add password' : linkWaiting ? 'Didn’t get it?' : 'Make an account'}
            onPress={() => {
              track('save_progress_nudge', { action: 'save' });
              setOpen(true);
            }}
            kind="primary"
            size="lg"
          />
          <Pressable
            onPress={() => {
              haptic('light');
              track('save_progress_nudge', { action: 'later' });
              hide();
            }}
            accessibilityRole="button"
            accessibilityHint="Hides this card. Settings still has Save your progress."
            style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: colors.mutedHi }}>Not now</Text>
          </Pressable>
        </Card>
      )}
      {open && <SaveProgressSheet onClose={() => setOpen(false)} />}
    </>
  );
}
