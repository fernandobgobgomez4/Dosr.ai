// components/TourCard.tsx — the docked caption card (TOUR_SPEC_V2 §1.2–1.3,
// §6 stage 3).
//
// The plate clamped to the top or bottom screen edge. EVERYTHING the tour
// says or offers lives inside it — progress, mascot, body, skip step, skip
// tour, Next/hint — nothing floats (spec §2.2), and the card carries no tail
// toward page content (§1.2 — that is what made v1's bubbles cover their own
// targets). Entry pops from the docked edge on MOTION.spring.pop; same-dock
// step changes crossfade the content inside the static plate (the overlay
// re-keys the card on dock flips so it re-racks from the other edge).
//
// Look (Alex-picked "Option B", fine-tuned): app-style kicker "STEP 2 OF 3"
// over a thin accent progress bar; below it the jar speaks the step copy in
// the app's own speech-bubble style — same recipe as MascotCorner's bubble
// (card-toned surface, accent emLine border, little 45° tail), tail aimed at
// the jar INSIDE the card, never at the page. Body copy is 17pt/24 (§1.3
// floor) and supports **emphasis** spans rendered bold-white so the thing
// being described ("**Log Dose**") reads at a glance.

import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from './Pressable';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Mascot, type MascotPose } from './Mascot';
import { RADIUS, SIZE, SPACE, fonts, TYPE } from '../lib/theme';
import { useTheme } from '../lib/ThemeContext';
import { useOnAccent } from './nutrition/kit';
import { MOTION } from '../lib/motion';

// ── Fine-tune knobs (pt) ─────────────────────────────────────────────────────
const SIDE_MARGIN = 0; //   0 = plate runs full-bleed into the side edges
const FREE_CORNER_RADIUS = RADIUS.lg;
const PAD_H = SPACE.lg;
const MASCOT_SIZE = 52;
const BODY_SIZE = SIZE.lg; // spec §1.3 floor is 17 — do not go below
const BODY_LINE = 24;
const NEXT_HEIGHT = 46;
const CHIP_MIN_HEIGHT = 44;
const SKIP_SIZE = SIZE.sm;

export type TourCardProps = {
  dock: 'top' | 'bottom';
  /** 0-based current step. */
  stepIndex: number;
  stepCount: number;
  /** ≥17pt body copy, max 2 sentences / 140 chars (§3). Supports **bold**. */
  body: string;
  pose: MascotPose;
  /** Arm aim toward the hole (normalized direction) — stage 6 wiring. */
  pointAt?: { x: number; y: number } | null;
  /** Rising edge fires the jar's one-shot sparkle (gate completion). */
  sparkle?: boolean;
  /** Gated step: Next is replaced by the hint chip until `stamp` is set. */
  gated?: boolean;
  /** Imperative gate hint, ≤60 chars (§3). */
  hint?: string | null;
  /** Post-gate stamp, e.g. "Nice — got it". Set → stamp + Next show. */
  stamp?: string | null;
  /** Corner-mascot step: the corner jar is the subject, so the card hides
   *  its own — one mascot on screen, ever (spec §2.1). */
  hideMascot?: boolean;
  /** Skip-tour confirm: replaces the action zone with End tour / Keep going. */
  confirming?: boolean;
  onConfirmEnd?: () => void;
  onCancelEnd?: () => void;
  onNext: () => void;
  onSkipStep: () => void;
  onSkipTour: () => void;
};

/** Split "a **b** c" into plain/bold spans. Bold renders white for pop. */
function BodyText({ body }: { body: string }) {
  const { colors } = useTheme();
  const parts = body.split('**');
  return (
    <Text
      style={{
        fontFamily: fonts.regular,
        fontSize: BODY_SIZE,
        lineHeight: BODY_LINE,
        color: colors.text,
      }}
    >
      {parts.map((part, i) => // index key: items have no identity (text segments)
        i % 2 === 1 ? (
          <Text
            key={i}
            style={{ fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}
          >
            {part}
          </Text>
        ) : (
          <Text key={i}>{part}</Text>
        ),
      )}
    </Text>
  );
}

export default function TourCard({
  dock,
  stepIndex,
  stepCount,
  body,
  pose,
  pointAt = null,
  sparkle,
  gated = false,
  hint = null,
  stamp = null,
  hideMascot = false,
  confirming = false,
  onConfirmEnd,
  onCancelEnd,
  onNext,
  onSkipStep,
  onSkipTour,
}: TourCardProps) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on an accent fill: white on Crimson (C4 #21)
  const insets = useSafeAreaInsets();

  // Dock changes CROSS-FADE: fade out on the current edge, swap, pop in
  // from the new one. renderDock lags the dock prop by the fade-out, so a
  // top→bottom flip (a dock change between steps) never hard-teleports a blanked card
  // down the screen. Everything below renders from renderDock, not dock.
  const [renderDock, setRenderDock] = useState(dock);
  const slide = useSharedValue(renderDock === 'top' ? -24 : 24);
  const fade = useSharedValue(0);
  useEffect(() => {
    if (dock === renderDock) return;
    fade.value = withTiming(0, { duration: MOTION.duration.fast });
    const id = setTimeout(() => setRenderDock(dock), MOTION.duration.fast);
    return () => clearTimeout(id);
  }, [dock, renderDock, fade]);
  // Extrude from the docked edge: ±24pt pop-spring + quick fade. Runs on
  // mount and again each time renderDock lands on a new edge.
  useEffect(() => {
    slide.value = renderDock === 'top' ? -24 : 24;
    fade.value = 0;
    slide.value = withSpring(0, MOTION.spring.pop);
    fade.value = withTiming(1, { duration: MOTION.duration.fast });
  }, [renderDock, slide, fade]);

  const plateStyle = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ translateY: slide.value }],
  }));

  const isLast = stepIndex >= stepCount - 1;
  const progress = (stepIndex + 1) / stepCount;
  const showHint = !confirming && gated && !stamp && !!hint;
  const showNext = !confirming && (!gated || !!stamp);

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        {
          position: 'absolute',
          left: SIDE_MARGIN,
          right: SIDE_MARGIN,
          ...(renderDock === 'top' ? { top: 0 } : { bottom: 0 }),
        },
        plateStyle,
      ]}
    >
      <View
        style={{
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: colors.borderHi,
          ...(renderDock === 'top'
            ? {
                borderTopWidth: 0,
                borderBottomLeftRadius: FREE_CORNER_RADIUS,
                borderBottomRightRadius: FREE_CORNER_RADIUS,
                paddingTop: insets.top,
              }
            : {
                borderBottomWidth: 0,
                borderTopLeftRadius: FREE_CORNER_RADIUS,
                borderTopRightRadius: FREE_CORNER_RADIUS,
                paddingBottom: Math.max(insets.bottom, 10),
              }),
          overflow: 'hidden',
        }}
      >
        {/* Content updates IN PLACE on step change (the plate's pop carries
            the motion). Deliberately NO entering/exiting layout animations
            and NO per-step re-key: both produce removed subtrees, and
            removed subtrees are what RN 0.81/new-arch reparents into
            "ghost" buttons floating over the card on device. */}
        <View>
          {/* ── Header: step kicker + thin accent progress bar ── */}
          <View style={{ paddingHorizontal: PAD_H, paddingTop: SPACE.md, gap: SPACE.sm }}>
            <Text style={{ ...TYPE.kicker, color: colors.mutedHi }}>
              Step {stepIndex + 1} of {stepCount}
            </Text>
            <View
              style={{
                height: 3,
                borderRadius: 3,
                backgroundColor: colors.sub,
                overflow: 'hidden',
              }}
            >
              <View
                style={{
                  width: `${Math.round(progress * 100)}%`,
                  height: '100%',
                  borderRadius: 3,
                  backgroundColor: colors.em,
                }}
              />
            </View>
          </View>

          {/* ── Body: the jar speaking the step, app bubble style ── */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: SPACE.md,
              paddingHorizontal: PAD_H,
              paddingVertical: SPACE.md,
            }}
          >
            {hideMascot ? (
              <View style={{ width: MASCOT_SIZE, height: MASCOT_SIZE }} />
            ) : (
              <Mascot pose={pose} size={MASCOT_SIZE} pointAt={pointAt} sparkle={sparkle} />
            )}
            <View
              style={{
                flex: 1,
                backgroundColor: colors.cardHi,
                borderWidth: 1,
                borderColor: colors.emLine,
                borderRadius: RADIUS.md,
                paddingHorizontal: SPACE.md,
                paddingTop: 9, // own geometry: optical centring of the bubble text
                paddingBottom: SPACE.md,
              }}
            >
              {/* Tail aims at the jar inside the card — never at the page. */}
              <View
                style={{
                  position: 'absolute',
                  left: -5.5,
                  top: '50%',
                  marginTop: -5 /* own geometry: centres the 10 px tail */,
                  width: 10,
                  height: 10,
                  backgroundColor: colors.cardHi,
                  borderLeftWidth: 1,
                  borderBottomWidth: 1,
                  borderColor: colors.emLine,
                  transform: [{ rotate: '45deg' }],
                }}
              />
              <BodyText body={body} />
            </View>
          </View>

          {/* ── Action zone: hint chip (gated) → stamp → Next / Finish ── */}
          {showHint ? (
            <View
              style={{
                marginHorizontal: PAD_H,
                marginBottom: SPACE.md,
                minHeight: CHIP_MIN_HEIGHT,
                backgroundColor: colors.emDim,
                borderWidth: 1,
                borderColor: colors.emLine,
                borderRadius: RADIUS.md,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: SPACE.md,
                paddingVertical: SPACE.md,
              }}
            >
              <Text
                style={{
                  fontFamily: fonts.bold,
                  fontWeight: '700',
                  fontSize: SIZE.sm,
                  color: colors.emHi,
                  textAlign: 'center',
                }}
              >
                {hint}
              </Text>
            </View>
          ) : null}

          {stamp ? (
            <View style={{ marginHorizontal: PAD_H, marginBottom: SPACE.sm, alignItems: 'center' }}>
              <Text
                style={{
                  fontFamily: fonts.mono,
                  fontSize: SIZE.xs,
                  letterSpacing: 1.2,
                  textTransform: 'uppercase',
                  color: colors.emHi,
                }}
              >
                {stamp}
              </Text>
            </View>
          ) : null}

          {/* Static style OBJECTS on every Pressable below — the function
              form is what rendered unstyled on device (bare black "Next"
              text at x=0 overlapping the skip row). House idiom is plain
              objects everywhere else; press feedback comes from haptics. */}
          {showNext ? (
            <Pressable
              onPress={onNext}
              style={{
                marginHorizontal: PAD_H,
                marginBottom: SPACE.md,
                height: NEXT_HEIGHT,
                backgroundColor: colors.em,
                borderRadius: RADIUS.md,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text
                style={{
                  fontFamily: fonts.bold,
                  fontWeight: '700',
                  fontSize: 14, // own geometry: label in a fixed-height (46) button
                  color: onAccent,
                  letterSpacing: -0.2,
                }}
              >
                {isLast ? 'Finish' : 'Next'}
              </Text>
            </Pressable>
          ) : null}

          {confirming ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: SPACE.md,
                marginHorizontal: PAD_H,
                marginBottom: SPACE.md,
              }}
            >
              <Pressable
                onPress={onConfirmEnd}
                style={{
                  flex: 1,
                  height: NEXT_HEIGHT,
                  backgroundColor: colors.em,
                  borderRadius: RADIUS.md,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text
                  style={{
                    fontFamily: fonts.bold,
                    fontWeight: '700',
                    fontSize: 14, // own geometry: label in a fixed-height (46) button
                    color: onAccent,
                    letterSpacing: -0.2,
                  }}
                >
                  End tour
                </Text>
              </Pressable>
              <Pressable
                onPress={onCancelEnd}
                style={{
                  flex: 1,
                  height: NEXT_HEIGHT,
                  backgroundColor: colors.cardHi,
                  borderWidth: 1,
                  borderColor: colors.borderHi,
                  borderRadius: RADIUS.md,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text
                  style={{
                    fontFamily: fonts.bold,
                    fontWeight: '700',
                    fontSize: 14, // own geometry: label in a fixed-height (46) button
                    color: colors.text,
                    letterSpacing: -0.2,
                  }}
                >
                  Keep going
                </Text>
              </Pressable>
            </View>
          ) : null}

          {/* ── Skips: on every step, gated ones included (§1.3) ── */}
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingHorizontal: PAD_H,
              paddingBottom: SPACE.sm,
            }}
          >
            <Pressable
              onPress={onSkipStep}
              hitSlop={8}
              style={{
                minHeight: 44,
                justifyContent: 'center',
                paddingHorizontal: 4,
              }}
            >
              <Text style={{ fontFamily: fonts.regular, fontSize: SKIP_SIZE, color: colors.mutedHi }}>
                Skip this step
              </Text>
            </Pressable>
            <Pressable
              onPress={onSkipTour}
              hitSlop={8}
              style={{
                minHeight: 44,
                justifyContent: 'center',
                paddingHorizontal: 4,
              }}
            >
              <Text style={{ fontFamily: fonts.regular, fontSize: SKIP_SIZE, color: colors.mutedHi }}>
                Skip tour
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Animated.View>
  );
}
