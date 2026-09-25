// HornLoader — plate-loaded machines (Leg Press, Hack Squat, T-Bar Row…): the
// machine drawing sits above, and this strip loads one horn in side view with
// the same plates and buttons as the barbell (canvas board 9). One tap puts a
// plate on each horn. Optional sled weight; a PR is judged on plates alone
// (the sheet handles that), so counting the sled never manufactures one.
//
// Controlled, like BarbellLoader: the sheet owns the plates on one horn.
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { Keyframe, Easing } from 'react-native-reanimated';
import Svg, { Circle, Rect } from 'react-native-svg';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { HORN_ROOM, PLATES, plateFits, plateSpec, type PlateUnit } from '../../lib/plates';
import type { LoadedPlate } from './BarbellLoader';

const BOX_W = 358;
const BOX_H = 124;
const CY = 62;
const START = 38; // first plate's inner edge, just past the horn's stop

const SLIDE = new Keyframe({
  0: { opacity: 0, transform: [{ translateX: 34 }] },
  60: { opacity: 1, transform: [{ translateX: -2 }], easing: Easing.out(Easing.cubic) },
  100: { opacity: 1, transform: [{ translateX: 0 }] },
}).duration(440);

const fmt = (n: number) => String(Math.round(n * 100) / 100);

export function HornLoader({
  unit,
  plates,
  newestId,
  sled,
  sledOn,
  onChange,
  onSled,
}: {
  unit: PlateUnit;
  plates: LoadedPlate[]; // one horn; the other matches
  newestId: number | null;
  sled: number;
  sledOn: boolean;
  onChange: (next: LoadedPlate[], added: number | null) => void;
  onSled: (on: boolean) => void;
}) {
  const { colors } = useTheme();
  const [boxW, setBoxW] = React.useState(BOX_W);
  const k = boxW / BOX_W;
  const sorted = [...plates].sort((a, b) => b.w - a.w || a.id - b.id);
  const weights = plates.map((p) => p.w);
  const smallest = PLATES[unit][PLATES[unit].length - 1].weight;
  const full = !plateFits(unit, weights, smallest, HORN_ROOM);

  const add = (w: number) => {
    if (!plateFits(unit, weights, w, HORN_ROOM)) {
      haptic('error');
      return;
    }
    haptic('tick');
    const id = Date.now() + Math.random();
    onChange([...plates, { id, w }], id);
  };

  let cum = 0;
  const laid = sorted.map((p) => {
    const spec = plateSpec(unit, p.w);
    // Machines take full-size plates too; draw them a touch smaller than on
    // the bar so a stack of 45s still fits the strip.
    const t = spec?.thickness ?? 6;
    const R = Math.min(spec?.halfHeight ?? 20, 50);
    const at = cum;
    cum += t + 1;
    return { ...p, t, R, at };
  });

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ fontSize: 9.5, color: colors.mutedHi, fontFamily: fonts.bold, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' }}>
          Each horn
        </Text>
        <Pressable
          onPress={() => {
            haptic('tick');
            onSled(!sledOn);
          }}
          accessibilityRole="switch"
          accessibilityState={{ checked: sledOn }}
          style={{
            minHeight: 30,
            paddingHorizontal: 9,
            borderRadius: 8,
            justifyContent: 'center',
            borderWidth: 1,
            borderColor: sledOn ? colors.emLine : colors.border,
            backgroundColor: sledOn ? colors.emDim : 'transparent',
          }}
        >
          <Text style={{ fontSize: 10.5, fontFamily: fonts.bold, fontWeight: '700', color: sledOn ? colors.em : colors.mutedHi }}>
            {sledOn ? `+ sled ${fmt(sled)} ${unit}` : 'Plates only'}
          </Text>
        </Pressable>
      </View>

      <View
        onLayout={(e) => setBoxW(e.nativeEvent.layout.width)}
        accessible
        accessibilityLabel={`One horn: ${sorted.length ? sorted.map((p) => fmt(p.w)).join(', ') + ` ${unit}` : 'empty'}. The other horn matches.`}
        style={{ width: '100%', aspectRatio: BOX_W / BOX_H }}
      >
        <Svg width="100%" height="100%" viewBox={`0 0 ${BOX_W} ${BOX_H}`} style={{ position: 'absolute' }}>
          <Rect x={6} y={28} width={24} height={68} rx={5} fill="#1a1a20" stroke="#3a3a44" />
          <Rect x={30} y={CY - 6} width={316} height={12} rx={3} fill="#7a7a84" />
          <Rect x={30} y={CY - 6} width={316} height={3} rx={1.5} fill="#ffffff" opacity={0.12} />
          <Rect x={30} y={CY - 11} width={7} height={22} rx={2} fill="#a1a1aa" />
          <Rect x={344} y={CY - 9} width={7} height={18} rx={2} fill="#a1a1aa" />
        </Svg>
        {laid.map((p) => {
          const x = START + p.at;
          const isNew = p.id === newestId;
          const fs = p.t >= 13 ? 10 : p.t >= 10 ? 8.5 : p.t >= 7.5 ? 7 : 0;
          const label = fs ? fmt(p.w) : '';
          const gap = fs ? (label.length * fs * 0.62) / 2 + 4 : 0;
          const half = p.R - 6 - gap;
          return (
            <Animated.View
              key={p.id}
              entering={SLIDE}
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
              {half > 0 && (
                <>
                  <View style={{ position: 'absolute', top: 6 * k, width: 2.5 * k, height: half * k, borderRadius: 1.25 * k, backgroundColor: colors.em }} />
                  <View style={{ position: 'absolute', bottom: 6 * k, width: 2.5 * k, height: half * k, borderRadius: 1.25 * k, backgroundColor: colors.em }} />
                </>
              )}
              {label ? (
                <View style={{ position: 'absolute', top: 0, bottom: 0, justifyContent: 'center' }}>
                  <Text style={{ width: 40 * k, textAlign: 'center', fontSize: fs * k, fontFamily: fonts.mono, fontWeight: '800', color: isNew ? colors.emHi : '#e4e4e7', transform: [{ rotate: '90deg' }] }}>
                    {label}
                  </Text>
                </View>
              ) : null}
            </Animated.View>
          );
        })}
        {plates.length === 0 && (
          <Text style={{ position: 'absolute', bottom: 2, alignSelf: 'center', fontSize: 10, fontFamily: fonts.mono, fontWeight: '700', color: colors.muted }}>
            tap a plate: one goes on each horn
          </Text>
        )}
        {full && (
          <Text style={{ position: 'absolute', bottom: 0, alignSelf: 'center', fontSize: 10, fontFamily: fonts.mono, fontWeight: '700', color: colors.mutedHi }}>
            horn full
          </Text>
        )}
      </View>

      <View style={{ flexDirection: 'row', gap: 5 }}>
        {PLATES[unit].map((spec) => {
          const d = Math.round(16 + (spec.halfHeight / 57) * 26);
          return (
            <Pressable
              key={spec.weight}
              onPress={() => add(spec.weight)}
              accessibilityRole="button"
              accessibilityLabel={`Add one ${fmt(spec.weight)} ${unit} plate to each horn`}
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
          { l: 'Undo', on: () => onChange(plates.slice(0, -1), null) },
          { l: 'Strip horns', on: () => onChange([], null) },
        ].map((b) => (
          <Pressable
            key={b.l}
            onPress={() => {
              if (!plates.length) return;
              haptic('light');
              b.on();
            }}
            accessibilityRole="button"
            accessibilityState={{ disabled: plates.length === 0 }}
            style={{ minHeight: 36, paddingHorizontal: 14, borderRadius: 8, borderWidth: 1, borderColor: colors.border, justifyContent: 'center', opacity: plates.length ? 1 : 0.45 }}
          >
            <Text style={{ fontSize: 11.5, fontFamily: fonts.bold, fontWeight: '700', color: colors.mutedHi }}>{b.l}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
