// The lesson card types (decision 05): text, slider and tap scale. The action
// card lives in the player because it changes app state. Each card is a small
// toy that shows the idea working: nothing is graded and nothing can be wrong.
//
// The slider is drawn here with PanResponder rather than a slider package:
// a new native dependency would change the fingerprint and need a store build.
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { MOTION } from '../../lib/motion';
import { PanResponder, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Pressable } from '../Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { useOnAccent } from '../nutrition/kit';
import { CARD_DEPTH } from '../../lib/depth';
import { haptic } from '../../lib/haptics';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import type { ScaleCard as ScaleCardT, SliderCard as SliderCardT, TextCard as TextCardT } from '../../lib/learn/types';
import { LearnText, plain } from './LearnText';
import { Mascot } from '../Mascot';

export function CardTitle({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Text style={{ fontFamily: fonts.bold, fontSize: SIZE.xl, lineHeight: 26, letterSpacing: -0.5, color: colors.white }}>
      {plain(children)}
    </Text>
  );
}

function Explain({ title, body }: { title: string; body: string }) {
  const { colors } = useTheme();
  return (
    <Animated.View
      key={title + body}
      entering={FadeIn.duration(MOTION.duration.fast)}
      style={{
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: RADIUS.lg,
        padding: SPACE.lg,
        gap: SPACE.sm,
      }}
    >
      <Text style={{ ...TYPE.rowTitle, color: colors.white }}>{title}</Text>
      <LearnText style={{ ...TYPE.body, color: colors.text }}>{body}</LearnText>
    </Animated.View>
  );
}

// ─── TEXT ────────────────────────────────────────────────────────────────────
export function TextCard({ card }: { card: TextCardT }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: SPACE.md }}>
      {card.title ? <CardTitle>{card.title}</CardTitle> : null}
      {/* The lesson's main reading text: TYPE.body's face, one ladder step up so long prose stays easy to read. */}
      <LearnText style={{ ...TYPE.body, fontSize: SIZE.md, lineHeight: 24, color: colors.text }}>{card.body}</LearnText>
      {card.panda ? (
        <Animated.View entering={FadeIn.duration(MOTION.duration.nav).delay(200)} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: SPACE.md, marginTop: SPACE.sm }}>
          <Mascot pose="happy" size={58} />
          <View style={{ flex: 1, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.emLine, borderRadius: RADIUS.lg, borderBottomLeftRadius: RADIUS.sm, padding: SPACE.md }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: SIZE.md, lineHeight: 21, color: colors.white }}>{card.panda}</Text>
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

// ─── SLIDER ──────────────────────────────────────────────────────────────────
const THUMB = 28;

/**
 * The lesson player's scroll lock (C5 #17): the player is a ScrollView, so a
 * slightly vertical drag on the slider could scroll the page mid-drag on iOS.
 * The slider turns the page's scrolling off while a finger is on it.
 */
export const LessonScrollLock = createContext<(locked: boolean) => void>(() => {});

/** Decimal places in a step (0.1 -> 1, 0.25 -> 2, 5 -> 0). */
export function decimalsOf(step: number): number {
  const s = String(step);
  const dot = s.indexOf('.');
  return dot < 0 ? 0 : s.length - dot - 1;
}

/** A slider value on the step grid, with float noise cut (0.6, never 0.6000000000000001). */
export function onStep(v: number, step: number, min: number, max: number): number {
  const snapped = Number((Math.round(v / step) * step).toFixed(decimalsOf(step)));
  return Math.min(max, Math.max(min, snapped));
}

export function SliderCard({ card }: { card: SliderCardT }) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C5 #3)
  const step = card.step ?? 1;
  const [value, setValue] = useState(card.start);
  const width = useRef(0);
  const last = useRef(card.start);
  const lockScroll = useContext(LessonScrollLock);
  // A slider unmounted mid-touch (Android back while dragging) must never leave the page locked.
  useEffect(() => () => lockScroll(false), [lockScroll]);

  const snap = (x: number) => {
    const w = Math.max(1, width.current - THUMB);
    const t = Math.min(1, Math.max(0, (x - THUMB / 2) / w));
    const raw = card.min + t * (card.max - card.min);
    return onStep(raw, step, card.min, card.max);
  };
  const move = (x: number) => {
    const v = snap(x);
    if (v !== last.current) {
      last.current = v;
      haptic('tick');
      setValue(v);
    }
  };

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        // Keep the drag when the finger drifts vertically, and stop the lesson's
        // ScrollView from taking it while the finger is down.
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          lockScroll(true);
          move(e.nativeEvent.locationX);
        },
        onPanResponderMove: (e) => move(e.nativeEvent.locationX),
        onPanResponderRelease: () => lockScroll(false),
        onPanResponderTerminate: () => lockScroll(false),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [card, lockScroll],
  );

  const zone = card.zones.find((z) => value <= z.upTo) ?? card.zones[card.zones.length - 1];
  const t = (value - card.min) / (card.max - card.min);

  return (
    <View style={{ gap: SPACE.lg }}>
      <CardTitle>{card.title}</CardTitle>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.sm }}>
        <Text
          maxFontSizeMultiplier={TEXT_SCALE_CAP}
          style={{
            fontFamily: fonts.bold,
            // own geometry: the slider's hero readout, the toy's whole point; above the ladder on purpose
            fontSize: 60,
            lineHeight: 64,
            letterSpacing: -2,
            color: colors.white,
            fontVariant: ['tabular-nums'],
          }}
        >
          {value}
        </Text>
        <Text style={{ fontFamily: fonts.bold, fontSize: SIZE.md, color: colors.mutedHi }}>{card.unit}</Text>
      </View>

      <View
        {...pan.panHandlers}
        onLayout={(e: LayoutChangeEvent) => {
          width.current = e.nativeEvent.layout.width;
        }}
        accessibilityRole="adjustable"
        accessibilityLabel={card.title}
        accessibilityValue={{ min: card.min, max: card.max, now: value, text: `${value} ${card.unit}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => {
          const d = e.nativeEvent.actionName === 'increment' ? step : -step;
          const v = onStep(value + d, step, card.min, card.max);
          last.current = v;
          setValue(v);
        }}
        style={{ height: 44, justifyContent: 'center' }}
      >
        <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: colors.sub, marginHorizontal: THUMB / 2 }}>
          <View style={{ width: `${t * 100}%`, height: 6, borderRadius: 3, backgroundColor: colors.em }} />
        </View>
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: `${t * 100}%`,
            marginLeft: -t * THUMB,
            width: THUMB,
            height: THUMB,
            borderRadius: THUMB / 2,
            backgroundColor: colors.white,
            boxShadow: '0px 2px 8px rgba(0,0,0,0.5)',
          }}
        />
      </View>

      <View style={{ flexDirection: 'row', gap: SPACE.xs }}>
        {card.zones.map((z, i) => {
          const lo = i === 0 ? card.min : card.zones[i - 1].upTo;
          const span = Math.max(1, Math.min(card.max, z.upTo) - lo);
          const on = z === zone;
          return (
            <View
              key={z.label}
              style={{
                flex: span,
                height: 30,
                borderRadius: RADIUS.sm,
                backgroundColor: on ? colors.em : colors.sub,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 2,
              }}
            >
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
                style={{ ...TYPE.kicker, letterSpacing: 0.4, color: on ? onAccent : colors.mutedHi }}
              >
                {z.label}
              </Text>
            </View>
          );
        })}
      </View>

      <Explain title={zone.title} body={zone.body} />
    </View>
  );
}

// ─── TAP SCALE ───────────────────────────────────────────────────────────────
export function ScaleCard({ card }: { card: ScaleCardT }) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C5 #3)
  const [pick, setPick] = useState<number | null>(null);
  const chosen = pick == null ? null : card.options[pick];
  const anySweet = card.options.some((o) => o.sweet);
  // One label size per card, so "Up" doesn't outsize "Down" beside it.
  const labelSize = card.options.some((o) => o.label.length > 3) ? SIZE.sm : SIZE.lg;
  return (
    <View style={{ gap: SPACE.md }}>
      <CardTitle>{card.title}</CardTitle>
      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
        {card.options.map((o, i) => {
          const on = pick === i;
          return (
            <Pressable
              key={o.label}
              onPress={() => {
                haptic(on ? 'tick' : 'light');
                setPick(i);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={{
                flex: 1,
                minHeight: 56,
                borderRadius: RADIUS.md,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 2,
                backgroundColor: on ? colors.em : colors.card,
                borderWidth: 1,
                borderStyle: o.sweet && !on ? 'dashed' : 'solid',
                borderColor: on ? 'transparent' : o.sweet ? colors.emLine : colors.border,
              }}
            >
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={{ fontFamily: fonts.bold, fontSize: labelSize, color: on ? onAccent : colors.white }}
              >
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {card.hint && anySweet ? (
        <Text style={{ ...TYPE.caption, color: colors.mutedHi, textAlign: 'center' }}>{card.hint}</Text>
      ) : null}
      {chosen ? (
        <Explain title={chosen.title} body={chosen.body} />
      ) : (
        <View
          style={{
            borderWidth: 1,
            borderColor: colors.border,
            borderStyle: 'dashed',
            borderRadius: RADIUS.lg,
            padding: SPACE.lg,
            gap: SPACE.sm,
          }}
        >
          <Text style={{ ...TYPE.rowTitle, color: colors.mutedHi }}>Tap one</Text>
          {card.intro ? (
            <LearnText style={{ ...TYPE.body, color: colors.text }}>{card.intro}</LearnText>
          ) : null}
        </View>
      )}
    </View>
  );
}
