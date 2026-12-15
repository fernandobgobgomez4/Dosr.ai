// SplitHeader — the top of every page that is split in two (Nutrition Today |
// Plan, Labs Bloodwork | Serum, Library Compounds | Lifts). Fernando 11-08:
// title centred with its small kicker above, and directly under it a
// full-width two-half switch. Nothing in the top-right corner.
//
// The switch's lit half is a pill that SLIDES between the halves with a small
// spring (lab round 2, option A). When the two halves are separate routes
// (Nutrition) or different trees (Library), the screen that shows next has
// never "seen" the other side, so a tap is remembered per `group` for a moment:
// the screen that comes into view right after it starts the pill on the side
// that was tapped from and slides it over. Only a fresh tap does this; opening
// the page later never animates (the memory expires and is used once).
import React, { useEffect, useState } from 'react';
import { MOTION } from '../lib/motion';
import { Text, View, type LayoutChangeEvent } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Pressable } from './Pressable';
import { Icon, type IconName } from './Icon';
import { useNeutralTheme, useTheme } from '../lib/ThemeContext';
import { haptic } from '../lib/haptics';
import { RADIUS, SIZE, SPACE, fonts, TEXT_SCALE_CAP, TYPE } from '../lib/theme';
import { CARD_DEPTH } from '../lib/depth';
import { inkOn } from './nutrition/kit';

export type SplitOption<T extends string> = { id: T; label: string; icon: IconName };

const PAD = 4;
const SLIDE = MOTION.spring.snappy;
const TAP_FRESH_MS = 1500;
const lastTap = new Map<string, { from: number; at: number }>();

/** Darken a #rrggbb colour: the pill's bottom edge, like the app's pressable buttons. */
function shade(hex: string, amt = 0.38): string {
  const n = parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(n)) return hex;
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * (1 - amt))));
  return `#${((f((n >> 16) & 255) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0')}`;
}

export function SplitSwitch<T extends string>({
  options,
  value,
  onChange,
  group,
}: {
  options: [SplitOption<T>, SplitOption<T>];
  value: T;
  onChange: (v: T) => void;
  /** Shared by screens that are two halves of one switch (separate routes). */
  group?: string;
}) {
  // The split switch is chrome: the user's accent even inside a domain's page (E20).
  const { colors } = useNeutralTheme();
  const onAccent = inkOn(colors.em); // by contrast, not by name (E14)
  const idx = Math.max(0, options.findIndex((o) => o.id === value));
  const [half, setHalf] = useState(0);
  const pos = useSharedValue(idx);
  const focused = useIsFocused();

  useEffect(() => {
    // Not laid out yet, or off screen: no slide to show, so just sit on the current side. A copy that
    // stays mounted out of sight (Library's other half) would otherwise slide twice when it appears (D24).
    if (!half || !focused) {
      pos.value = idx;
      return;
    }
    const tap = group != null ? lastTap.get(group) : undefined;
    if (tap && Date.now() - tap.at < TAP_FRESH_MS && tap.from !== idx) {
      // This screen appeared because of a tap on the other half (a route or
      // view change): start there and slide over. Use the tap once.
      lastTap.delete(group!);
      pos.value = tap.from;
    }
    pos.value = withSpring(idx, SLIDE);
  }, [idx, half, group, pos, focused]);

  const onLayout = (e: LayoutChangeEvent) => setHalf((e.nativeEvent.layout.width - PAD * 2) / 2);
  const pillStyle = useAnimatedStyle(() => ({ transform: [{ translateX: pos.value * half }] }));

  return (
    <View
      onLayout={onLayout}
      style={{
        flexDirection: 'row',
        backgroundColor: colors.card,
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: RADIUS.md,
        padding: PAD,
      }}
    >
      {half > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              top: PAD,
              bottom: PAD,
              left: PAD,
              width: half,
              borderRadius: RADIUS.sm,
              backgroundColor: colors.em,
              borderBottomWidth: 3,
              borderBottomColor: shade(colors.em),
            },
            pillStyle,
          ]}
        />
      )}
      {options.map((o, i) => {
        const on = i === idx;
        const tint = on ? onAccent : colors.mutedHi;
        return (
          <Pressable
            key={o.id}
            onPress={() => {
              if (on) return;
              haptic('tick');
              if (group != null) lastTap.set(group, { from: idx, at: Date.now() });
              onChange(o.id);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
            style={{ flex: 1, minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.sm }}
          >
            <Icon name={o.icon} size={16} color={tint} strokeWidth={2} />
            <Text
              maxFontSizeMultiplier={TEXT_SCALE_CAP}
              numberOfLines={1}
              style={{ fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold, color: tint }}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SplitHeader<T extends string>({
  kicker,
  title,
  onBack,
  ...sw
}: {
  /** The small line above the title: plain text, or a node (Nutrition's date with its day arrows). */
  kicker: React.ReactNode;
  title: string;
  /** Left out on a tab (Library): the slot stays empty so the title stays centred. */
  onBack?: () => void;
  options: [SplitOption<T>, SplitOption<T>];
  value: T;
  onChange: (v: T) => void;
  group?: string;
}) {
  const { colors } = useTheme();
  const slot = <View style={{ width: 36, height: 36 }} />;
  return (
    <View style={{ gap: SPACE.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={{
              width: 36,
              height: 36,
              borderRadius: RADIUS.md,
              backgroundColor: colors.sub,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="chevL" size={16} color={colors.muted} strokeWidth={2} />
          </Pressable>
        ) : (
          slot
        )}
        <View style={{ flex: 1, alignItems: 'center', gap: SPACE.xs, minWidth: 0 }}>
          {typeof kicker === 'string' ? (
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.mutedHi }}>
              {kicker}
            </Text>
          ) : (
            kicker
          )}
          <Text
            maxFontSizeMultiplier={TEXT_SCALE_CAP}
            numberOfLines={1}
            style={{ fontSize: SIZE.xxl, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.white, lineHeight: 30.8, letterSpacing: -0.84 }}
          >
            {title}
          </Text>
        </View>
        {slot}
      </View>
      <SplitSwitch {...sw} />
    </View>
  );
}
