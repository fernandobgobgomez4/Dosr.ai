// DumbbellLoader — pick dumbbells off a rack. Layout follows the approved
// board 7 (one panel: "Each hand" header, the drawn pair, a divider, the rack),
// with Fernando's changes from the phone the same day: the heads change size
// only every 10 lb (5 kg) and within a narrow range, so 20s already look like
// real dumbbells; the rack is a strip of every weight you scroll through, and
// it centres on whatever you pick. The weight is per hand, as the app has
// always stored dumbbell sets.
//
// Controlled: the sheet owns the weight (display unit, per dumbbell).
import React, { useEffect, useRef, useState } from 'react';
import { MOTION } from '../../lib/motion';
import {
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Pressable } from '../Pressable';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import Svg, { Rect } from 'react-native-svg';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import type { PlateUnit } from '../../lib/plates';
import { LoaderHeader, LoaderPanel, PanelDivider } from './LoaderPanel';
import { decimalInput, parseNum } from '../../lib/numericField';

import { AppTextInput } from '../Input';
// `tier`: the size only steps up every 10 lb / 5 kg, so neighbours look the same.
const RACK: Record<PlateUnit, { min: number; max: number; step: number; tier: number; big: number }> = {
  lb: { min: 5, max: 150, step: 5, tier: 10, big: 120 },
  kg: { min: 2.5, max: 70, step: 2.5, tier: 5, big: 55 },
};
const SLOT_W = 46;
const SLOT_GAP = 4;
const fmt = (n: number) => String(Math.round(n * 100) / 100);

export function DumbbellLoader({
  unit,
  weight,
  note,
  onChange,
}: {
  unit: PlateUnit;
  weight: number; // per hand, display unit; 0 = not picked yet
  note?: React.ReactNode; // est. 1RM or PR pace, top right
  onChange: (w: number) => void;
}) {
  const { colors } = useTheme();
  const R = RACK[unit];
  const clamp = (v: number) => Math.max(R.min, Math.min(R.max, v));
  // 0..1 by 10 lb (5 kg) tier.
  const size = (w: number) => Math.min(Math.floor((w || R.min) / R.tier) * R.tier, R.big) / R.big;
  const pick = (w: number) => {
    haptic('tick');
    onChange(Math.round(clamp(w) * 100) / 100);
  };

  // A narrow range: light dumbbells still look like dumbbells, heavy ones a
  // little bigger, never cartoonish.
  const scaleFor = (w: number) => 0.84 + size(w) * 0.3;
  const s = useSharedValue(scaleFor(weight));
  useEffect(() => {
    s.value = withSpring(scaleFor(weight), MOTION.character.plate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weight]);
  const headStyle = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));

  // The whole rack, scrollable; it centres on the current weight.
  const slots = Array.from(
    { length: Math.round((R.max - R.min) / R.step) + 1 },
    (_, i) => Math.round((R.min + i * R.step) * 100) / 100,
  );
  const rack = useRef<ScrollView>(null);
  const [rackW, setRackW] = useState(0);
  // The raw text while typing, so "22." keeps its point on the way to 22.5 (C2 #9). Shown only while
  // it still reads as the current weight: a rack tap mid-edit shows the rack's weight.
  const [draft, setDraft] = useState<string | null>(null);
  const readDraft = (t: string) => {
    const v = parseNum(t);
    return isNaN(v) ? 0 : Math.min(R.max, v);
  };
  const fieldText = draft != null && readDraft(draft) === weight ? draft : weight ? fmt(weight) : '';
  useEffect(() => {
    if (!rackW || !weight) return;
    const i = Math.round((clamp(weight) - R.min) / R.step);
    const x = i * (SLOT_W + SLOT_GAP) - (rackW - SLOT_W) / 2;
    rack.current?.scrollTo({ x: Math.max(0, x), animated: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weight, rackW]);

  const head = (side: 'L' | 'R', back = false) => (
    <Animated.View
      style={[
        {
          position: 'absolute',
          top: 22,
          [side === 'L' ? 'left' : 'right']: 70,
          width: 40,
          height: 64,
          flexDirection: side === 'L' ? 'row' : 'row-reverse',
          alignItems: 'center',
          opacity: back ? 0.45 : 1,
        },
        headStyle,
      ]}
    >
      <View style={{ width: 14, height: 52, borderRadius: 5, backgroundColor: back ? '#1f1f25' : '#26262d', borderWidth: 1, borderColor: back ? '#3a3a44' : '#44444f' }} />
      <View style={{ width: 26, height: 64, borderRadius: 7, backgroundColor: back ? '#1f1f25' : '#26262d', borderWidth: 1, borderColor: back ? '#3a3a44' : '#44444f', alignItems: 'center', justifyContent: 'center' }}>
        {!back && (
          <>
            <View style={{ position: 'absolute', [side === 'L' ? 'right' : 'left']: 2, top: 4, bottom: 4, width: 3, borderRadius: 1.5, backgroundColor: colors.em }} />
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 10 /* own geometry: fixed 26 wide dumbbell head */, fontFamily: fonts.mono, fontWeight: '800', color: '#a1a1aa' }}>{weight ? fmt(weight) : ''}</Text>
          </>
        )}
      </View>
    </Animated.View>
  );

  return (
    <LoaderPanel>
      <LoaderHeader
        label="Each hand"
        value={
          <AppTextInput
            maxLength={8}
            value={fieldText}
            onFocus={() => setDraft(weight ? fmt(weight) : '')}
            onBlur={() => setDraft(null)}
            onChangeText={(t) => {
              const c = decimalInput(t);
              setDraft(c);
              onChange(readDraft(c));
            }}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={colors.muted}
            accessibilityLabel={`Dumbbell weight in ${unit}, each hand`}
            style={{ width: Math.max(1, (fieldText || '0').length) * 23 + 4, fontSize: 36 /* own geometry: width is 23 per char at this size */, lineHeight: 42, fontWeight: '800', fontFamily: fonts.mono, color: colors.white, paddingVertical: 0, letterSpacing: -1.2 }}
          />
        }
        unit={unit}
        detail={weight ? `${fmt(weight * 2)} ${unit} in hand · 2 × ${fmt(weight)}` : 'tap a dumbbell below'}
        right={note}
      />

      {/* The pair, drawn: a faded back dumbbell behind the front one */}
      <View accessible accessibilityLabel={weight ? `A pair of ${fmt(weight)} ${unit} dumbbells` : 'No dumbbells picked'} style={{ height: 118, alignSelf: 'stretch' }}>
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, transform: [{ translateX: 14 }, { translateY: -8 }], opacity: 0.55 }}>
          <Svg width="100%" height={118} style={{ position: 'absolute' }}>
            <Rect x="30%" y={49} width="40%" height={9} rx={4} fill="#3a3a44" />
          </Svg>
          {head('L', true)}
          {head('R', true)}
        </View>
        <Svg width="100%" height={118} style={{ position: 'absolute' }}>
          <Rect x="22%" y={104} width="56%" height={7} rx={3.5} fill="#000" opacity={0.35} />
          <Rect x="30%" y={49} width="40%" height={9} rx={4} fill="#8a8a94" />
        </Svg>
        {head('L')}
        {head('R')}
      </View>

      <PanelDivider />
      {/* The rack: every weight, scroll to it or tap */}
      <ScrollView
        ref={rack}
        horizontal
        showsHorizontalScrollIndicator={false}
        onLayout={(e) => setRackW(e.nativeEvent.layout.width)}
        contentContainerStyle={{ gap: SLOT_GAP, padding: SPACE.md }}
        snapToInterval={SLOT_W + SLOT_GAP}
        decelerationRate="fast"
      >
        {slots.map((w) => {
          const sel = Math.abs(w - weight) < 1e-9;
          const f = size(w);
          const hh = Math.round(24 + f * 12);
          const hw = Math.round(6 + f * 3);
          return (
            <Pressable
              key={w}
              onPress={() => pick(w)}
              accessibilityRole="button"
              accessibilityState={{ selected: sel }}
              accessibilityLabel={`${fmt(w)} ${unit}`}
              style={{
                width: SLOT_W,
                height: 66,
                borderRadius: RADIUS.md,
                backgroundColor: sel ? colors.emDim : colors.card,
                borderWidth: 1,
                borderColor: sel ? colors.em : colors.border,
                alignItems: 'center',
                justifyContent: 'center',
                gap: SPACE.xs,
              }}
            >
              <View style={{ height: 36, justifyContent: 'center' }}>
                <Svg width={34} height={hh} viewBox={`0 0 34 ${hh}`}>
                  <Rect x={9} y={hh / 2 - 1.5} width={16} height={3} rx={1.5} fill="#8a8a94" />
                  <Rect x={10 - hw} y={0} width={hw} height={hh} rx={2} fill={sel ? colors.em : '#3a3a44'} />
                  <Rect x={24} y={0} width={hw} height={hh} rx={2} fill={sel ? colors.em : '#3a3a44'} />
                </Svg>
              </View>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 10.5 /* own geometry: fixed 46 wide rack slot */, fontFamily: fonts.mono, fontWeight: '800', color: sel ? colors.emHi : colors.mutedHi }}>{fmt(w)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </LoaderPanel>
  );
}
