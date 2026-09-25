// BarbellLoader — load the bar like the gym: tap a plate and a pair goes on,
// one each side. Design approved 2026-09-24 (canvas board 6): dark plates in
// the dumbbell's greys, told apart by size (heavier = taller and thicker), the
// weight printed along each plate, a thin accent stripe down its centre, and
// heaviest plates nearest the collar. No bumper colours, no glow.
//
// Controlled: the Log a lift sheet owns `plates` (one side, display unit) and
// `bar`; this draws them and reports changes. The drawing is an SVG bar in a
// 358×150 design box with the plates as native Views laid over it, so each new
// plate can slide on by itself at full frame rate.
import React, { useState } from 'react';
import { Pressable, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Keyframe,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import Svg, { Circle, Line, Rect } from 'react-native-svg';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import {
  PLATES,
  SLEEVE_ROOM,
  plateFits,
  plateSpec,
  type PlateUnit,
} from '../../lib/plates';

export type LoadedPlate = { id: number; w: number };

const BOX_W = 358;
const BOX_H = 150;
const CY = 68; // bar centre in the design box
const LEFT_COLLAR = 101; // inner edge where left-side plates start (growing left)
const RIGHT_COLLAR = 257; // inner edge where right-side plates start (growing right)

// The pair slides on from the end of each sleeve with a little overshoot.
const slideFrom = (dx: number) =>
  new Keyframe({
    0: { opacity: 0, transform: [{ translateX: dx }] },
    60: { opacity: 1, transform: [{ translateX: -dx * 0.06 }], easing: Easing.out(Easing.cubic) },
    100: { opacity: 1, transform: [{ translateX: 0 }] },
  }).duration(440);
const SLIDE_LEFT = slideFrom(-34);
const SLIDE_RIGHT = slideFrom(34);

const fmt = (n: number) => String(Math.round(n * 100) / 100);

export function BarbellLoader({
  unit,
  plates,
  bar,
  barOptions,
  newestId,
  onChange,
  onBar,
}: {
  unit: PlateUnit;
  plates: LoadedPlate[]; // one side, in the order they were added
  bar: number;
  barOptions: number[];
  newestId: number | null; // the pair to outline in accent
  onChange: (next: LoadedPlate[], added: number | null) => void;
  onBar: (bar: number) => void;
}) {
  const { colors } = useTheme();
  const [boxW, setBoxW] = useState(BOX_W);
  const k = boxW / BOX_W;

  // The bar dips a little as a pair lands.
  const dip = useSharedValue(0);
  const dipStyle = useAnimatedStyle(() => ({ transform: [{ translateY: dip.value }] }));

  // Heaviest nearest the collar, the way plates actually sit.
  const sorted = [...plates].sort((a, b) => b.w - a.w || a.id - b.id);
  const weights = plates.map((p) => p.w);
  const smallest = PLATES[unit][PLATES[unit].length - 1].weight;
  const full = !plateFits(unit, weights, smallest, SLEEVE_ROOM);
  const tallest = sorted.length ? plateSpec(unit, sorted[0].w)?.halfHeight ?? 20 : 13;

  const add = (w: number) => {
    if (!plateFits(unit, weights, w, SLEEVE_ROOM)) {
      haptic('error');
      return;
    }
    haptic('tick');
    dip.value = withSequence(
      withTiming(0, { duration: 120 }),
      withTiming(2.5, { duration: 110 }),
      withTiming(-0.8, { duration: 120 }),
      withTiming(0, { duration: 110 }),
    );
    const id = Date.now() + Math.random();
    onChange([...plates, { id, w }], id);
  };

  // Lay out one side's plates in design units.
  let cum = 0;
  const laid = sorted.map((p) => {
    const spec = plateSpec(unit, p.w);
    const t = spec?.thickness ?? 6;
    const R = spec?.halfHeight ?? 20;
    const at = cum;
    cum += t + 1;
    return { ...p, t, R, at };
  });

  const plateView = (p: (typeof laid)[number], side: 'L' | 'R') => {
    const x = side === 'L' ? LEFT_COLLAR - p.at - p.t : RIGHT_COLLAR + p.at;
    const isNew = p.id === newestId;
    const fs = p.t >= 13 ? 10 : p.t >= 10 ? 8.5 : p.t >= 7.5 ? 7 : 0;
    const label = fs ? fmt(p.w) : '';
    // Stripe down the centre, split around the printed weight.
    const gap = fs ? (label.length * fs * 0.62) / 2 + 4 : 0;
    const top = 6;
    const half = p.R - 6 - gap;
    return (
      <Animated.View
        key={`${side}${p.id}`}
        entering={side === 'L' ? SLIDE_LEFT : SLIDE_RIGHT}
        style={{
          position: 'absolute',
          left: x * k,
          top: (CY - p.R) * k,
          width: p.t * k,
          height: p.R * 2 * k,
          borderRadius: 3 * k,
          backgroundColor: '#26262d',
          borderWidth: 1,
          borderColor: isNew ? colors.em : '#44444f',
          alignItems: 'center',
          overflow: 'hidden',
        }}
      >
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3 * k, backgroundColor: 'rgba(255,255,255,0.06)' }} />
        {half > 0 && (
          <>
            <View style={{ position: 'absolute', top: top * k, width: 2.5 * k, height: half * k, borderRadius: 1.25 * k, backgroundColor: colors.em }} />
            <View style={{ position: 'absolute', bottom: top * k, width: 2.5 * k, height: half * k, borderRadius: 1.25 * k, backgroundColor: colors.em }} />
          </>
        )}
        {label ? (
          <View style={{ position: 'absolute', top: 0, bottom: 0, justifyContent: 'center' }}>
            <Text
              style={{
                width: 40 * k,
                textAlign: 'center',
                fontSize: fs * k,
                fontFamily: fonts.mono,
                fontWeight: '800',
                color: isNew ? colors.emHi : '#e4e4e7',
                transform: [{ rotate: side === 'L' ? '-90deg' : '90deg' }],
              }}
            >
              {label}
            </Text>
          </View>
        ) : null}
      </Animated.View>
    );
  };

  const knurl = [[124, 162], [196, 234], [172, 186]].flatMap(([a, b]) => {
    const xs: number[] = [];
    for (let x = a; x <= b; x += 4) xs.push(x);
    return xs;
  });

  return (
    <View style={{ gap: 10 }}>
      {/* Bar weight */}
      <View style={{ flexDirection: 'row', alignSelf: 'flex-end', gap: 3, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 2 }}>
        {barOptions.map((b) => {
          const sel = b === bar;
          return (
            <Pressable
              key={b}
              onPress={() => {
                haptic('tick');
                onBar(b);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: sel }}
              style={{ minHeight: 30, paddingHorizontal: 9, borderRadius: 6, justifyContent: 'center', backgroundColor: sel ? colors.border : 'transparent' }}
            >
              <Text style={{ fontSize: 10.5, fontFamily: fonts.bold, fontWeight: '700', color: sel ? colors.white : colors.mutedHi }}>
                {b === 0 ? 'No bar' : `${fmt(b)} ${unit} bar`}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* The bar, drawn */}
      <View
        onLayout={(e: LayoutChangeEvent) => setBoxW(e.nativeEvent.layout.width)}
        accessible
        accessibilityLabel={`Barbell: ${sorted.length ? sorted.map((p) => fmt(p.w)).join(', ') + ` ${unit} each side` : 'empty'}`}
        style={{ width: '100%', aspectRatio: BOX_W / BOX_H }}
      >
        <Svg width="100%" height="100%" viewBox={`0 0 ${BOX_W} ${BOX_H}`} style={{ position: 'absolute' }}>
          <Rect x={179 - (110 + (tallest / 57) * 50)} y={CY + 60} width={(110 + (tallest / 57) * 50) * 2} height={8} rx={4} fill="#000" opacity={0.35} />
        </Svg>
        <Animated.View style={[{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }, dipStyle]}>
          <Svg width="100%" height="100%" viewBox={`0 0 ${BOX_W} ${BOX_H}`} style={{ position: 'absolute' }}>
            <Rect x={4} y={CY - 6} width={100} height={12} rx={3} fill="#7a7a84" />
            <Rect x={254} y={CY - 6} width={100} height={12} rx={3} fill="#7a7a84" />
            <Rect x={110} y={CY - 4} width={138} height={8} rx={3} fill="#8a8a94" />
            {knurl.map((x) => (
              <Line key={x} x1={x} y1={CY - 4} x2={x} y2={CY + 4} stroke="#6b6b75" strokeWidth={1.2} />
            ))}
            <Rect x={102} y={CY - 13} width={9} height={26} rx={2} fill="#a1a1aa" />
            <Rect x={247} y={CY - 13} width={9} height={26} rx={2} fill="#a1a1aa" />
          </Svg>
          {laid.map((p) => plateView(p, 'L'))}
          {laid.map((p) => plateView(p, 'R'))}
        </Animated.View>
        {plates.length === 0 && (
          <Text style={{ position: 'absolute', bottom: 4, alignSelf: 'center', fontSize: 10, fontFamily: fonts.mono, fontWeight: '700', color: colors.muted }}>
            tap a plate to load it
          </Text>
        )}
        {full && (
          <Text style={{ position: 'absolute', bottom: 0, alignSelf: 'center', fontSize: 10, fontFamily: fonts.mono, fontWeight: '700', color: colors.mutedHi }}>
            sleeve full
          </Text>
        )}
      </View>

      {/* Plates to add: dark discs sized by weight, accent ring */}
      <View style={{ flexDirection: 'row', gap: 5 }}>
        {PLATES[unit].map((spec) => {
          const d = Math.round(16 + (spec.halfHeight / 57) * 26);
          return (
            <Pressable
              key={spec.weight}
              onPress={() => add(spec.weight)}
              accessibilityRole="button"
              accessibilityLabel={`Add a pair of ${fmt(spec.weight)} ${unit} plates`}
              style={({ pressed }) => ({
                flex: 1,
                height: 72,
                borderRadius: 10,
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: colors.border,
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                transform: [{ scale: pressed ? 0.95 : 1 }],
              })}
            >
              {/* Every disc centred on one line; only the size changes. */}
              <View style={{ height: 44, justifyContent: 'center', alignItems: 'center' }}>
              <Svg width={d} height={d} viewBox="0 0 40 40">
                <Circle cx={20} cy={20} r={19} fill="#26262d" stroke="#44444f" strokeWidth={1.4} />
                <Circle cx={20} cy={20} r={16.5} fill="none" stroke={colors.em} strokeWidth={1.6} />
                <Circle cx={20} cy={20} r={13.5} fill="none" stroke="#1a1a20" strokeWidth={2} />
                <Circle cx={20} cy={20} r={5} fill="#8a8a94" />
                <Circle cx={20} cy={20} r={2.6} fill="#0e0e11" />
              </Svg>
              </View>
              <Text style={{ fontSize: 12, fontFamily: fonts.mono, fontWeight: '800', color: colors.white }}>{fmt(spec.weight)}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
        {[
          { l: 'Undo', on: () => onChange(plates.slice(0, -1), null), off: plates.length === 0 },
          { l: 'Strip bar', on: () => onChange([], null), off: plates.length === 0 },
        ].map((b) => (
          <Pressable
            key={b.l}
            onPress={() => {
              if (b.off) return;
              haptic('light');
              b.on();
            }}
            accessibilityRole="button"
            accessibilityState={{ disabled: b.off }}
            style={{ minHeight: 36, paddingHorizontal: 14, borderRadius: 8, borderWidth: 1, borderColor: colors.border, justifyContent: 'center', opacity: b.off ? 0.45 : 1 }}
          >
            <Text style={{ fontSize: 11.5, fontFamily: fonts.bold, fontWeight: '700', color: colors.mutedHi }}>{b.l}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
