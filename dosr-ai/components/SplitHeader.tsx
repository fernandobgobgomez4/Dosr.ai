// SplitHeader — the top of every page that is split in two (Nutrition Today |
// Plan, Labs Bloodwork | Serum, Library Compounds | Lifts). Fernando 11-08:
// title centred with its small kicker above, and directly under it a
// full-width two-half switch. Nothing in the top-right corner.
//
// The switch's lit half is a pill that SLIDES between the halves with a small
// spring (lab round 2, option A). When the two halves are separate routes
// (Nutrition), the screen that just mounted has never "seen" the other side,
// so the last value per `group` is remembered at module level: a fresh mount
// whose group last showed the other half starts the pill there and slides it
// over, so a route change still reads as one switch moving.
import React, { useEffect, useRef, useState } from 'react';
import { Text, View, type LayoutChangeEvent } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Pressable } from './Pressable';
import { Icon, type IconName } from './Icon';
import { useTheme } from '../lib/ThemeContext';
import { haptic } from '../lib/haptics';
import { fonts, TEXT_SCALE_CAP, TYPE } from '../lib/theme';
import { CARD_DEPTH } from '../lib/depth';

export type SplitOption<T extends string> = { id: T; label: string; icon: IconName };

const PAD = 4;
const SLIDE = { damping: 16, stiffness: 260, mass: 0.6 };
const lastByGroup = new Map<string, number>();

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
  const { colors, accentKey } = useTheme();
  const onAccent = accentKey === 'rose' ? '#fff' : '#000';
  const idx = Math.max(0, options.findIndex((o) => o.id === value));
  const [half, setHalf] = useState(0);
  const pos = useSharedValue(group != null ? (lastByGroup.get(group) ?? idx) : idx);
  const placed = useRef(false);
  const focused = useIsFocused();

  useEffect(() => {
    if (!half || !focused) return;
    // Coming (back) into view after the other half of the group was showing:
    // start the pill there so it visibly slides over (Plan -> back -> Today).
    const last = group != null ? lastByGroup.get(group) : undefined;
    if (group != null) lastByGroup.set(group, idx);
    if (!placed.current) {
      placed.current = true;
      if (pos.value === idx && (last === undefined || last === idx)) return;
    } else if (last !== undefined && last !== idx) {
      pos.value = last;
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
        borderRadius: 13,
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
              borderRadius: 9,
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
              onChange(o.id);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
            style={{ flex: 1, minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 }}
          >
            <Icon name={o.icon} size={16} color={tint} strokeWidth={2} />
            <Text
              maxFontSizeMultiplier={TEXT_SCALE_CAP}
              numberOfLines={1}
              style={{ fontSize: 13.5, fontWeight: '700', fontFamily: fonts.bold, color: tint }}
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
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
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
        <View style={{ flex: 1, alignItems: 'center', gap: 3, minWidth: 0 }}>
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
            style={{ fontSize: 28, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.white, lineHeight: 30.8, letterSpacing: -0.84 }}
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
