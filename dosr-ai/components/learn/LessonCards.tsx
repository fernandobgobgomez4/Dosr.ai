// The lesson card types (decision 05): text, slider and tap scale. The action
// card lives in the player because it changes app state. Each card is a small
// toy that shows the idea working: nothing is graded and nothing can be wrong.
//
// The slider is drawn here with PanResponder rather than a slider package:
// a new native dependency would change the fingerprint and need a store build.
import React, { useMemo, useRef, useState } from 'react';
import { MOTION } from '../../lib/motion';
import { PanResponder, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Pressable } from '../Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { CARD_DEPTH } from '../../lib/depth';
import { haptic } from '../../lib/haptics';
import { fonts, TYPE } from '../../lib/theme';
import type { ScaleCard as ScaleCardT, SliderCard as SliderCardT, TextCard as TextCardT } from '../../lib/learn/types';
import { LearnText, plain } from './LearnText';
import { Mascot } from '../Mascot';

export function CardTitle({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Text style={{ fontFamily: fonts.bold, fontSize: 21, lineHeight: 26, letterSpacing: -0.5, color: colors.white }}>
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
        borderRadius: 14,
        padding: 14,
        gap: 6,
      }}
    >
      <Text style={{ ...TYPE.rowTitle, color: colors.white }}>{title}</Text>
      <LearnText style={{ ...TYPE.body, fontSize: 13.5, lineHeight: 21, color: colors.text }}>{body}</LearnText>
    </Animated.View>
  );
}

// ─── TEXT ────────────────────────────────────────────────────────────────────
export function TextCard({ card }: { card: TextCardT }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 12 }}>
      {card.title ? <CardTitle>{card.title}</CardTitle> : null}
      <LearnText style={{ ...TYPE.body, fontSize: 15.5, lineHeight: 24, color: colors.text }}>{card.body}</LearnText>
      {card.panda ? (
        <Animated.View entering={FadeIn.duration(MOTION.duration.nav).delay(200)} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 6 }}>
          <Mascot pose="happy" size={58} />
          <View style={{ flex: 1, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.emLine, borderRadius: 14, borderBottomLeftRadius: 4, padding: 12 }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: colors.white }}>{card.panda}</Text>
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

// ─── SLIDER ──────────────────────────────────────────────────────────────────
const THUMB = 28;

export function SliderCard({ card }: { card: SliderCardT }) {
  const { colors } = useTheme();
  const step = card.step ?? 1;
  const [value, setValue] = useState(card.start);
  const width = useRef(0);
  const last = useRef(card.start);

  const snap = (x: number) => {
    const w = Math.max(1, width.current - THUMB);
    const t = Math.min(1, Math.max(0, (x - THUMB / 2) / w));
    const raw = card.min + t * (card.max - card.min);
    return Math.min(card.max, Math.max(card.min, Math.round(raw / step) * step));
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
        // Keep the drag when the finger drifts vertically: the lesson screen
        // isn't a scroll view, so nothing else needs the gesture.
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => move(e.nativeEvent.locationX),
        onPanResponderMove: (e) => move(e.nativeEvent.locationX),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [card],
  );

  const zone = card.zones.find((z) => value <= z.upTo) ?? card.zones[card.zones.length - 1];
  const t = (value - card.min) / (card.max - card.min);

  return (
    <View style={{ gap: 16 }}>
      <CardTitle>{card.title}</CardTitle>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <Text
          style={{
            fontFamily: fonts.bold,
            fontSize: 60,
            lineHeight: 64,
            letterSpacing: -2,
            color: colors.white,
            fontVariant: ['tabular-nums'],
          }}
        >
          {value}
        </Text>
        <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: colors.mutedHi }}>{card.unit}</Text>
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
          const v = Math.min(card.max, Math.max(card.min, value + d));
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

      <View style={{ flexDirection: 'row', gap: 3 }}>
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
                borderRadius: 7,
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
                style={{ ...TYPE.kicker, letterSpacing: 0.4, color: on ? '#000' : colors.mutedHi }}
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
  const [pick, setPick] = useState<number | null>(null);
  const chosen = pick == null ? null : card.options[pick];
  const anySweet = card.options.some((o) => o.sweet);
  // One label size per card, so "Up" doesn't outsize "Down" beside it.
  const labelSize = card.options.some((o) => o.label.length > 3) ? 13 : 18;
  return (
    <View style={{ gap: 14 }}>
      <CardTitle>{card.title}</CardTitle>
      <View style={{ flexDirection: 'row', gap: 6 }}>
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
                borderRadius: 12,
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
                style={{ fontFamily: fonts.bold, fontSize: labelSize, color: on ? '#000' : colors.white }}
              >
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {card.hint && anySweet ? (
        <Text style={{ ...TYPE.caption, color: colors.mutedHi, textAlign: 'center', marginTop: -6 }}>{card.hint}</Text>
      ) : null}
      {chosen ? (
        <Explain title={chosen.title} body={chosen.body} />
      ) : (
        <View
          style={{
            borderWidth: 1,
            borderColor: colors.border,
            borderStyle: 'dashed',
            borderRadius: 14,
            padding: 14,
            gap: 6,
          }}
        >
          <Text style={{ ...TYPE.rowTitle, color: colors.mutedHi }}>Tap one</Text>
          {card.intro ? (
            <LearnText style={{ ...TYPE.body, fontSize: 13.5, lineHeight: 21, color: colors.text }}>{card.intro}</LearnText>
          ) : null}
        </View>
      )}
    </View>
  );
}
