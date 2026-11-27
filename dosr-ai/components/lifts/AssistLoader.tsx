// AssistLoader — the assisted pull-up / dip machine: a counterweight you reduce
// as you get stronger. Design approved 2026-09-24 (canvas board 11). The big
// number is what you actually lift, body weight minus assist, which is also
// what gets stored on the set (lib/lifts.ts LiftSet.assist), so every chart and
// PR reads "up = stronger" without a special case.
//
// Controlled: the sheet owns `assist` (display unit) and the body weight it
// found for the session date. With no body weight logged, the sheet can't
// know the load, so this asks for one inline (it goes into the Body log too).
import React, { useState } from 'react';
import {
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { Pressable } from '../Pressable';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import type { PlateUnit } from '../../lib/plates';
import { LoaderHeader, LoaderPanel, PanelDivider } from './LoaderPanel';

import { AppTextInput } from '../Input';
// The counterweight stack: 15 plates of 10 lb (150 lb) or 5 kg (75 kg).
export const ASSIST_STEPS: Record<PlateUnit, { step: number; count: number }> = {
  lb: { step: 10, count: 15 },
  kg: { step: 5, count: 15 },
};
export const assistMax = (unit: PlateUnit) => ASSIST_STEPS[unit].step * ASSIST_STEPS[unit].count;
/** Snap any assist to the stack's plates. */
export const snapAssist = (unit: PlateUnit, a: number) => {
  const { step, count } = ASSIST_STEPS[unit];
  return Math.max(0, Math.min(count, Math.round(a / step))) * step;
};

const fmt = (n: number) => String(Math.round(n * 100) / 100);

export function AssistLoader({
  unit,
  assist,
  bodyWeight,
  bodyWeightDate,
  drawing,
  note,
  onChange,
  onBodyWeight,
}: {
  unit: PlateUnit;
  assist: number; // display unit, on the stack's plates
  bodyWeight: number | null; // display unit; null = nothing logged yet
  bodyWeightDate?: string; // "Sep 23", for the detail line
  drawing?: React.ReactNode; // the machine, above the counterweight
  note?: React.ReactNode; // est. 1RM or PR pace
  onChange: (assist: number) => void;
  onBodyWeight?: (display: number) => void; // typed inline when none is logged
}) {
  const { colors } = useTheme();
  const { step, count } = ASSIST_STEPS[unit];
  const n = Math.round(assist / step);
  const lift = bodyWeight != null ? Math.max(0, bodyWeight - assist) : null;
  const [bwText, setBwText] = useState('');
  const [trackW, setTrackW] = useState(0);

  const setN = (k: number) => {
    const next = Math.max(0, Math.min(count, k)) * step;
    if (next !== assist) {
      haptic('tick');
      onChange(next);
    }
  };
  // Drag along the counterweight, or tap a plate.
  const fromX = (x: number) => { if (trackW > 0) setN(Math.round((x / trackW) * count)); };
  const drag = Gesture.Pan()
    .minDistance(0)
    .onBegin((e) => runOnJS(fromX)(e.x))
    .onUpdate((e) => runOnJS(fromX)(e.x));

  const kicker = { fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.bold, fontWeight: '700' as const, letterSpacing: 1, textTransform: 'uppercase' as const };

  return (
    <LoaderPanel>
      <LoaderHeader
        label="You lift"
        value={lift != null ? fmt(lift) : '—'}
        unit={unit}
        detail={
          bodyWeight != null
            ? `body ${fmt(bodyWeight)} ${unit}${bodyWeightDate ? ` (${bodyWeightDate})` : ''} − ${fmt(assist)} assist`
            : 'log your body weight to see the load'
        }
        right={
          <>
            <View style={{ backgroundColor: '#1f1f25', borderWidth: 1, borderColor: '#2e2e36', borderRadius: RADIUS.sm, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm }}>
              <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, fontWeight: '800', color: '#e4e4e7' }}>
                assist −{fmt(assist)} {unit}
              </Text>
            </View>
            {note}
          </>
        }
      />

      {drawing ? drawing : <View style={{ height: 10 }} />}

      <PanelDivider />
      <View style={{ paddingHorizontal: SPACE.md, paddingTop: SPACE.sm, paddingBottom: SPACE.md, gap: SPACE.sm }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={kicker}>Counterweight</Text>
          <Text style={{ fontSize: SIZE.xs, color: colors.emHi, fontFamily: fonts.mono, fontWeight: '700' }}>← less assist = stronger</Text>
        </View>

        {/* The stack, laid flat: plate i is lit while it's in play. */}
        <GestureDetector gesture={drag}>
          <View
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={`Assistance ${fmt(assist)} ${unit}`}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={(e) => setN(n + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
            onLayout={(e: LayoutChangeEvent) => setTrackW(e.nativeEvent.layout.width)}
            style={{ gap: SPACE.xs }}
          >
            <View style={{ flexDirection: 'row', gap: 2, height: 32 }}>
              {Array.from({ length: count }, (_, i) => {
                const on = i < n;
                return (
                  <View
                    key={i}
                    style={{
                      flex: 1,
                      borderRadius: 4,
                      backgroundColor: on ? `${colors.em}38` : '#1f1f25',
                      borderWidth: 1,
                      borderColor: on ? `${colors.em}99` : '#2e2e36',
                    }}
                  />
                );
              })}
            </View>
            <View style={{ flexDirection: 'row', gap: 2 }}>
              {Array.from({ length: count }, (_, i) => (
                <Text
                  key={i}
                  style={{ flex: 1, textAlign: 'center', fontSize: 8.5 /* own geometry: one cell per stack plate */, fontFamily: fonts.mono, fontWeight: '700', color: i === n - 1 ? colors.emHi : colors.muted }}
                >
                  {i === n - 1 || (i + 1) % 3 === 0 ? fmt((i + 1) * step) : ''}
                </Text>
              ))}
            </View>
          </View>
        </GestureDetector>

        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: SPACE.sm }}>
          <Pressable
            onPress={() => setN(n + 1)}
            accessibilityRole="button"
            style={{ minHeight: 38, paddingHorizontal: SPACE.md, borderRadius: RADIUS.sm, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, justifyContent: 'center' }}
          >
            <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.bold, fontWeight: '700', color: colors.mutedHi }}>More assist</Text>
          </Pressable>
          <Pressable
            onPress={() => setN(n - 1)}
            accessibilityRole="button"
            style={{ minHeight: 38, paddingHorizontal: SPACE.md, borderRadius: RADIUS.sm, backgroundColor: colors.emDim, borderWidth: 1, borderColor: colors.emLine, justifyContent: 'center' }}
          >
            <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.extrabold, fontWeight: '800', color: colors.emHi }}>Less assist</Text>
          </Pressable>
        </View>

        {/* No body weight on record: ask once, here. */}
        {bodyWeight == null && onBodyWeight && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: SPACE.md }}>
            <View style={{ flex: 1 }}>
              <Text style={kicker}>Your body weight</Text>
              <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.regular, marginTop: 2 }}>Needed to work out the load. It goes in your Body log too.</Text>
            </View>
            <AppTextInput
              maxLength={8}
              value={bwText}
              onChangeText={(t) => {
                setBwText(t);
                const v = parseFloat(t.replace(',', '.'));
                if (Number.isFinite(v) && v > 0) onBodyWeight(Math.round(v * 10) / 10);
              }}
              keyboardType="decimal-pad"
              placeholder={unit === 'lb' ? '180' : '82'}
              placeholderTextColor={colors.muted}
              accessibilityLabel={`Body weight in ${unit}`}
              style={{ width: 76, minHeight: 38, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md, paddingHorizontal: 10 /* own geometry: fixed 76 wide field */, color: colors.white, fontSize: 14 /* own geometry: fixed 76 wide field */, fontFamily: fonts.mono, fontWeight: '700', textAlign: 'center' }}
            />
            <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>{unit}</Text>
          </View>
        )}
      </View>
    </LoaderPanel>
  );
}
