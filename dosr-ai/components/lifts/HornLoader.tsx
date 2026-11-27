// HornLoader — plate-loaded machines (Leg Press, Hack Squat, T-Bar Row…),
// laid out as the approved board 9: one panel with a "Loaded" header (sled
// switch and est. 1RM on the right), the machine drawing, a divider, then
// "Each horn" with its plate chips, one horn in side view, the plate tiles and
// Undo / Strip horns. One tap puts a plate on each horn. The sled never counts:
// the headline and the saved set are plates only; the sled shows in the detail line.
//
// Controlled, like BarbellLoader: the sheet owns the plates on one horn.
import React from 'react';
import { Text, View } from 'react-native';
import Animated, { Keyframe, Easing } from 'react-native-reanimated';
import Svg, { Rect } from 'react-native-svg';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { HORN_ROOM, PLATES, plateFits, plateSpec, type PlateUnit } from '../../lib/plates';
import type { LoadedPlate } from './BarbellLoader';
import { LoaderHeader, LoaderPanel, MiniSegment, PanelActions, PanelDivider, PlateChips, PlateTiles, panelPad } from './LoaderPanel';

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
  drawing,
  note,
  onChange,
  onSled,
}: {
  unit: PlateUnit;
  plates: LoadedPlate[]; // one horn; the other matches
  newestId: number | null;
  sled: number;
  sledOn: boolean;
  drawing?: React.ReactNode; // the machine, under the header
  note?: React.ReactNode; // est. 1RM or PR pace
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
  const total = weights.reduce((a, b) => a + b, 0) * 2; // plates only: what gets logged (C2 #23)
  const newestIdx = sorted.findIndex((p) => p.id === newestId);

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
    // A touch smaller than on the bar so a stack of 45s still fits the strip.
    const t = spec?.thickness ?? 6;
    const R = Math.min(spec?.halfHeight ?? 20, 50);
    const at = cum;
    cum += t + 1;
    return { ...p, t, R, at };
  });

  return (
    <LoaderPanel>
      <LoaderHeader
        label="Loaded"
        value={fmt(total)}
        unit={unit}
        detail={sledOn ? `+ sled ${fmt(sled)} on the machine · not counted` : undefined}
        right={
          <>
            <MiniSegment
              options={[
                { value: 'off', label: 'Plates only' },
                { value: 'on', label: `+ sled ${fmt(sled)}` },
              ]}
              value={sledOn ? 'on' : 'off'}
              onChange={(v) => onSled(v === 'on')}
            />
            {note}
          </>
        }
      />
      {drawing}

      <PanelDivider />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACE.md, paddingTop: SPACE.md }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.bold, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' }}>
          Each horn
        </Text>
        {sorted.length > 0 && <PlateChips label="" weights={sorted.map((p) => fmt(p.w))} newest={newestIdx >= 0 ? newestIdx : undefined} />}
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
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ width: 40 * k, textAlign: 'center', fontSize: fs * k, fontFamily: fonts.mono, fontWeight: '800', color: isNew ? colors.emHi : '#e4e4e7', transform: [{ rotate: '90deg' }] }}>
                    {label}
                  </Text>
                </View>
              ) : null}
            </Animated.View>
          );
        })}
        {plates.length === 0 && (
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ position: 'absolute', bottom: 2, alignSelf: 'center', fontSize: 10 /* own geometry: sits inside the drawing */, fontFamily: fonts.mono, fontWeight: '700', color: colors.muted }}>
            tap a plate: one goes on each horn
          </Text>
        )}
        {full && (
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ position: 'absolute', bottom: 0, alignSelf: 'center', fontSize: 10 /* own geometry: sits inside the drawing */, fontFamily: fonts.mono, fontWeight: '700', color: colors.mutedHi }}>
            horn full
          </Text>
        )}
      </View>

      <View style={panelPad}>
        <PlateTiles
          plates={PLATES[unit].map((p) => ({ weight: p.weight, halfHeight: p.halfHeight }))}
          unit={unit}
          label={(w) => `Add one ${w} plate to each horn`}
          onAdd={add}
        />
        <PanelActions
          actions={[
            { label: 'Undo', onPress: () => onChange(plates.slice(0, -1), null), disabled: plates.length === 0 },
            { label: 'Strip horns', onPress: () => onChange([], null), disabled: plates.length === 0 },
          ]}
        />
      </View>
    </LoaderPanel>
  );
}
