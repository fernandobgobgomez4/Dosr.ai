// DumbbellLoader — pick dumbbells off a rack. Design approved 2026-09-24
// (canvas board 7): a drawn pair whose heads grow with the weight on a spring
// (the handle stays the same size, like a real rack), and a seven-slot rack
// strip that re-centres on whatever you pick. The weight is per hand, as the
// app has always stored dumbbell sets.
//
// Controlled: the sheet owns the weight (display unit, per dumbbell).
import React, { useEffect } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import Svg, { Rect } from 'react-native-svg';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import type { PlateUnit } from '../../lib/plates';

const RACK: Record<PlateUnit, { min: number; max: number; step: number; big: number }> = {
  lb: { min: 5, max: 150, step: 5, big: 120 },
  kg: { min: 2.5, max: 70, step: 2.5, big: 55 },
};
const SLOTS = 7;
const fmt = (n: number) => String(Math.round(n * 100) / 100);

export function DumbbellLoader({
  unit,
  weight,
  onChange,
}: {
  unit: PlateUnit;
  weight: number; // per hand, display unit; 0 = not picked yet
  onChange: (w: number) => void;
}) {
  const { colors } = useTheme();
  const R = RACK[unit];
  const clamp = (v: number) => Math.max(R.min, Math.min(R.max, v));
  const size = (w: number) => Math.min(w || R.min, R.big) / R.big; // 0..1
  const pick = (w: number) => {
    haptic('tick');
    onChange(Math.round(clamp(w) * 100) / 100);
  };

  // Heads grow with the weight; springy, like the lab.
  const s = useSharedValue(0.55 + size(weight) * 0.75);
  useEffect(() => {
    s.value = withSpring(0.55 + size(weight) * 0.75, { damping: 9, stiffness: 170, mass: 0.7 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weight]);
  const headStyle = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));

  // The rack window, centred on the current weight.
  const centre = clamp(Math.round((weight || R.min) / R.step) * R.step);
  const first = Math.max(R.min, Math.min(R.max - (SLOTS - 1) * R.step, centre - Math.floor(SLOTS / 2) * R.step));
  const slots = Array.from({ length: SLOTS }, (_, i) => Math.round((first + i * R.step) * 100) / 100);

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
          opacity: back ? 0.38 : 1,
        },
        headStyle,
      ]}
    >
      <View style={{ width: 14, height: 52, borderRadius: 5, backgroundColor: back ? '#1f1f25' : '#26262d', borderWidth: 1, borderColor: back ? '#3a3a44' : '#44444f' }} />
      <View style={{ width: 26, height: 64, borderRadius: 7, backgroundColor: back ? '#1f1f25' : '#26262d', borderWidth: 1, borderColor: back ? '#3a3a44' : '#44444f', alignItems: 'center', justifyContent: 'center' }}>
        {!back && (
          <>
            <View style={{ position: 'absolute', [side === 'L' ? 'right' : 'left']: 2, top: 4, bottom: 4, width: 3, borderRadius: 1.5, backgroundColor: colors.em }} />
            <Text style={{ fontSize: 10, fontFamily: fonts.mono, fontWeight: '800', color: '#a1a1aa' }}>{weight ? fmt(weight) : ''}</Text>
          </>
        )}
      </View>
    </Animated.View>
  );

  return (
    <View style={{ gap: 10 }}>
      {/* The pair, drawn: a faded back dumbbell behind the front one */}
      <View accessible accessibilityLabel={weight ? `A pair of ${fmt(weight)} ${unit} dumbbells` : 'No dumbbells picked'} style={{ height: 118, alignSelf: 'stretch' }}>
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, transform: [{ translateX: 18 }, { translateY: -14 }] }}>
          <Svg width="100%" height={118} style={{ position: 'absolute' }}>
            <Rect x="30%" y={49} width="40%" height={9} rx={4} fill="#6b6b75" opacity={0.38} />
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

      {/* Per-hand weight, typeable */}
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 5 }}>
        <TextInput
          value={weight ? fmt(weight) : ''}
          onChangeText={(t) => {
            const v = parseFloat(t);
            onChange(isNaN(v) ? 0 : Math.min(R.max, v));
          }}
          keyboardType="decimal-pad"
          placeholder="0"
          placeholderTextColor={colors.muted}
          accessibilityLabel={`Dumbbell weight in ${unit}, each hand`}
          style={{ minWidth: 70, textAlign: 'center', fontSize: 30, fontWeight: '800', fontFamily: fonts.mono, color: colors.white, paddingVertical: 0 }}
        />
        <Text style={{ fontSize: 12, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
          {unit} each{weight ? ` · ${fmt(weight * 2)} in hand` : ''}
        </Text>
      </View>

      {/* The rack */}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4 }}>
        <Pressable
          onPress={() => pick((weight || R.min) - R.step)}
          accessibilityLabel="Lighter dumbbells"
          style={{ width: 32, height: 64, borderRadius: 9, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontSize: 18, color: colors.mutedHi }}>‹</Text>
        </Pressable>
        {slots.map((w) => {
          const sel = Math.abs(w - weight) < 1e-9;
          const f = size(w);
          const hh = Math.round(12 + f * 26);
          const hw = Math.round(5 + f * 4);
          return (
            <Pressable
              key={w}
              onPress={() => pick(w)}
              accessibilityRole="button"
              accessibilityState={{ selected: sel }}
              accessibilityLabel={`${fmt(w)} ${unit}`}
              style={{
                flex: 1,
                height: 64,
                borderRadius: 9,
                backgroundColor: sel ? colors.emDim : colors.card,
                borderWidth: 1,
                borderColor: sel ? colors.em : colors.border,
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: 4,
                paddingBottom: 6,
              }}
            >
              <Svg width={34} height={hh} viewBox={`0 0 34 ${hh}`}>
                <Rect x={9} y={hh / 2 - 1.5} width={16} height={3} rx={1.5} fill="#8a8a94" />
                <Rect x={10 - hw} y={0} width={hw} height={hh} rx={2} fill={sel ? colors.em : '#3a3a44'} />
                <Rect x={24} y={0} width={hw} height={hh} rx={2} fill={sel ? colors.em : '#3a3a44'} />
              </Svg>
              <Text style={{ fontSize: 10.5, fontFamily: fonts.mono, fontWeight: '800', color: sel ? colors.emHi : colors.mutedHi }}>{fmt(w)}</Text>
            </Pressable>
          );
        })}
        <Pressable
          onPress={() => pick((weight || R.min - R.step) + R.step)}
          accessibilityLabel="Heavier dumbbells"
          style={{ width: 32, height: 64, borderRadius: 9, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontSize: 18, color: colors.mutedHi }}>›</Text>
        </Pressable>
      </View>
    </View>
  );
}
