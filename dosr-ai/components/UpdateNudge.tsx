// Store-update prompt — asks people on an old store build to install the new
// one, because OTAs stop reaching a build once a newer one ships. Driven
// entirely by public.app_release (see lib/appRelease.ts); with the row's mode
// 'off' this renders nothing and costs one small query per launch.
//
//   nudge → a bottom sheet over a dim scrim. "Not now" hides it for a day
//           (per target version, so a later release asks again straight away).
//   block → the same card, full screen, no way past it. For a broken build.
//
// Mounted once in app/_layout.tsx and held until the launch splash is gone,
// so it never appears underneath or on top of the brand animation.
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Linking, Modal, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../lib/ThemeContext';
import { useOnAccent } from './nutrition/kit';
import { CARD_DEPTH } from '../lib/depth';
import { RADIUS, SCRIM, SIZE, SPACE, fonts, TYPE } from '../lib/theme';
import { MOTION } from '../lib/motion';
import { haptic } from '../lib/haptics';
import { usePersistentState } from '../lib/storage';
import { useGymBusy } from '../lib/gymSession';
import { fetchPendingRelease, storeUrls, type PendingRelease } from '../lib/appRelease';
import { DosrLogo } from './Brand';
import { Icon } from './Icon';

const SNOOZE_MS = 24 * 60 * 60 * 1000;

type Snooze = { version: string; until: number };

const DEFAULT_COPY =
  'This version has everything built in, and future improvements reach you the moment you open the app. It only takes a minute.';
const BLOCK_COPY =
  'This version of DOSR-AI is no longer supported. Update from the store to keep going — your data stays right where it is.';

async function openStore() {
  for (const url of storeUrls) {
    try {
      await Linking.openURL(url);
      return;
    } catch {
      // market:// fails on a device without the Play Store — try the web URL.
    }
  }
}

// While the update card is up, other launch sheets (Welcome back) wait (Home audit 11-21 #5).
let cardUp = false;
const cardListeners = new Set<() => void>();
const setCardUp = (v: boolean) => {
  cardUp = v;
  cardListeners.forEach((l) => l());
};
export const useUpdateCardUp = () =>
  useSyncExternalStore(
    (l) => {
      cardListeners.add(l);
      return () => {
        cardListeners.delete(l);
      };
    },
    () => cardUp,
  );

export function UpdateNudge({ ready }: { ready: boolean }) {
  const [release, setRelease] = useState<PendingRelease | null>(null);
  const [dismissed, setDismissed] = useState(false);
  // Rule 12: a live Gym workout (restored from storage at launch, too) holds the card until it ends.
  const gymBusy = useGymBusy();
  const [snooze, setSnooze, snoozeHydrated] = usePersistentState<Snooze | null>(
    'updateNudgeSnooze',
    null,
  );

  // One check per launch. Fails open: null means nothing to show.
  useEffect(() => {
    let alive = true;
    fetchPendingRelease().then((r) => {
      if (alive) setRelease(r);
    });
    return () => {
      alive = false;
    };
  }, []);

  if (!ready || gymBusy || !release || !snoozeHydrated || dismissed) return null;
  const snoozed =
    release.mode === 'nudge' &&
    snooze?.version === release.latestVersion &&
    snooze.until > Date.now();
  if (snoozed) return null;

  const onLater = () => {
    haptic('light');
    setSnooze({ version: release.latestVersion, until: Date.now() + SNOOZE_MS });
    setDismissed(true);
  };

  return <UpdateCard release={release} onLater={release.mode === 'nudge' ? onLater : null} />;
}

// Split from the gate above so it can be rendered directly (previews, tests).
export function UpdateCard({
  release,
  onLater,
}: {
  release: PendingRelease;
  onLater: (() => void) | null;
}) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on an accent fill: white on Crimson (C4 #21)
  const insets = useSafeAreaInsets();
  const block = release.mode === 'block';

  const scrim = useSharedValue(0);
  const rise = useSharedValue(block ? 0 : 60);
  const fade = useSharedValue(0);
  const turn = useSharedValue(-60);

  useEffect(() => {
    setCardUp(true);
    return () => setCardUp(false);
  }, []);

  useEffect(() => {
    scrim.value = withTiming(1, { duration: MOTION.duration.base });
    rise.value = withSpring(0, MOTION.spring.soft);
    fade.value = withTiming(1, { duration: MOTION.duration.base });
    // The shutter settles into place — one slow turn, then still.
    turn.value = withDelay(
      120,
      withTiming(0, { duration: 1100, easing: Easing.out(Easing.cubic) }),
    );
    haptic('light');
  }, [scrim, rise, fade, turn]);

  const scrimStyle = useAnimatedStyle(() => ({ opacity: scrim.value }));
  const cardStyle = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ translateY: rise.value }],
  }));
  const logoStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));

  const body = release.message ?? (block ? BLOCK_COPY : DEFAULT_COPY);

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onLater ?? (() => {})}>
      <View style={{ flex: 1, justifyContent: block ? 'center' : 'flex-end' }}>
        <Animated.View
          style={[
            { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: block ? colors.bg : SCRIM },
            block ? null : scrimStyle,
          ]}
        >
          {onLater && <Pressable style={{ flex: 1 }} onPress={onLater} accessibilityLabel="Not now" />}
        </Animated.View>

        <Animated.View
          style={[
            {
              marginHorizontal: SPACE.md,
              marginBottom: block ? 0 : Math.max(insets.bottom, SPACE.md),
              paddingHorizontal: SPACE.xl,
              paddingTop: SPACE.xl,
              paddingBottom: SPACE.lg,
              borderRadius: RADIUS.lg,
              backgroundColor: colors.card,
              ...CARD_DEPTH,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
            },
            cardStyle,
          ]}
        >
          <View
            style={{
              width: 78,
              height: 78,
              borderRadius: 39,
              backgroundColor: colors.emDim,
              borderWidth: 1,
              borderColor: colors.emLine,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Animated.View style={logoStyle}>
              <DosrLogo size={50} accent={colors.em} />
            </Animated.View>
          </View>

          <Text style={{ ...TYPE.kicker, color: colors.em, marginTop: SPACE.lg }}>
            {block ? 'Update required' : `Version ${release.latestVersion}`}
          </Text>
          <Text
            style={{
              fontSize: SIZE.xl,
              fontWeight: '800',
              fontFamily: fonts.extrabold,
              color: colors.white,
              letterSpacing: -0.6,
              textAlign: 'center',
              marginTop: SPACE.sm,
            }}
          >
            {block ? 'Time to update' : 'A fresh DOSR-AI is ready'}
          </Text>
          <Text
            style={{
              fontSize: SIZE.md,
              fontFamily: fonts.regular,
              color: colors.mutedHi,
              lineHeight: 21,
              textAlign: 'center',
              marginTop: SPACE.sm,
              maxWidth: 310,
            }}
          >
            {body}
          </Text>

          <Pressable
            onPress={() => {
              haptic('medium');
              openStore();
            }}
            style={({ pressed }) => ({
              marginTop: SPACE.xl,
              alignSelf: 'stretch',
              height: 52,
              borderRadius: RADIUS.lg,
              backgroundColor: colors.em,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: SPACE.sm,
              opacity: pressed ? 0.85 : 1,
              transform: [{ scale: pressed ? 0.98 : 1 }],
            })}
          >
            <Text style={{ fontSize: SIZE.md, fontWeight: '700', fontFamily: fonts.bold, color: onAccent, letterSpacing: -0.2 }}>
              Update now
            </Text>
            <Icon name="arrowR" size={16} color={onAccent} strokeWidth={2.6} />
          </Pressable>

          {onLater ? (
            <Pressable onPress={onLater} hitSlop={8} style={{ paddingVertical: SPACE.lg, paddingHorizontal: SPACE.xl }}>
              <Text style={{ fontSize: SIZE.md, fontFamily: fonts.semibold, fontWeight: '600', color: colors.mutedHi }}>
                Not now
              </Text>
            </Pressable>
          ) : (
            <View style={{ height: 14 }} />
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}
