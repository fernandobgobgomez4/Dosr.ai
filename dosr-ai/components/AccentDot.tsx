// The accent option, everywhere an accent is picked (Settings, the Pro
// welcome's Choose your accent). Fernando 10-13: the mark alone, no tile,
// floating; each accent to its own rhythm, so the row never moves in
// unison and every colour has a character. The chosen one gets a floor
// light beneath it that shrinks as the mark rises (a real hover's shadow)
// and a soft halo behind. Draft he approved:
// https://claude.ai/artifact/GsbCGp6wgK3zEb6UPbuk4D
//
// The mark is a flat PNG (assets/images/app-icons/<accent>-mark.png, from
// scripts/app-icons.py); only its wrapper moves, on the UI thread, so it
// stays crisp. Reduce Motion stops the float and keeps the lights.
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  type EasingFunction,
  type EasingFunctionFactory,
} from 'react-native-reanimated';
import { Pressable } from './Pressable';
import { AccentMark } from './AccentIcon';
import { useTheme } from '../lib/ThemeContext';
import { ACCENTS, fonts, type AccentKey, RADIUS, SPACE } from '../lib/theme';
import { useCalmMotion } from '../lib/useCalmMotion';

const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);
const EASE_IN_OUT = Easing.inOut(Easing.sin);

// One character per accent. `t` runs 0 → 1 → 0 over `period` ms (1 = the top
// of the float); the beat pattern, when there is one, drives `t` instead.
type Character = {
  period: number;
  lift: number; // px, how high it floats
  sway?: number; // px, sideways at the top
  tilt?: number; // deg, at the top
  swell?: number; // scale at the top
  easing?: EasingFunction | EasingFunctionFactory;
  /** a rhythm instead of a pingpong: [target t, ms] steps, looped */
  beat?: [number, number][];
};
const CHARACTER: Record<string, Character> = {
  // the brand: a slow, even float. Settled, sure of itself.
  emerald: { period: 3600, lift: 4, easing: EASE_IN_OUT },
  // E20. Platinum (retired E27): the brand's slow even float. Steel: cool and level, a small tilt.
  platinum: { period: 3600, lift: 4, easing: EASE_IN_OUT },
  steel: { period: 3000, lift: 3.4, tilt: 3, easing: Easing.inOut(Easing.quad) },
  // E24. Ink: steady and sure, a firm short bob. Bone: calm, slow. Rose gold: warm, a small swell. Orchid: a bright, lifted drift.
  ink: { period: 2800, lift: 3.4, easing: Easing.inOut(Easing.quad) },
  bone: { period: 4200, lift: 3.6, easing: EASE_IN_OUT },
  rosegold: { period: 3800, lift: 4, swell: 1.04, easing: EASE_IN_OUT },
  orchid: { period: 4800, lift: 4.2, sway: 2.4, easing: EASE_IN_OUT },
  // E27. Petrol: the default, the brand's slow even float. Mulberry: a warm swell. Lime: quick and light.
  // Azure: steady, a firm short bob. Coral: bright, a lifted drift.
  petrol: { period: 3600, lift: 4, easing: EASE_IN_OUT },
  mulberry: { period: 3800, lift: 4, swell: 1.04, easing: EASE_IN_OUT },
  lime: { period: 2400, lift: 3.2, tilt: 4, easing: Easing.inOut(Easing.quad) },
  azure: { period: 2800, lift: 3.4, easing: Easing.inOut(Easing.quad) },
  // 1.1.2. Raspberry: a warm swell. Peach: slow and soft. Yellow: quick, a small tilt. Purple: a wide drift.
  raspberry: { period: 3800, lift: 4, swell: 1.04, easing: EASE_IN_OUT },
  peach: { period: 4400, lift: 4.2, sway: 2.2, easing: EASE_IN_OUT },
  yellow: { period: 2600, lift: 3.4, tilt: 4, easing: Easing.inOut(Easing.quad) },
  purple: { period: 5000, lift: 4.5, sway: 3, easing: EASE_IN_OUT },
  coral: { period: 4400, lift: 4.2, sway: 2.2, easing: EASE_IN_OUT },
  // drifts: slower and wider, with a little sideways sway. Dreamy.
  violet: { period: 5200, lift: 4.5, sway: 3.3, easing: EASE_IN_OUT },
  // quick and light: a small fast bob with a slight tilt. Electric.
  cyan: { period: 2100, lift: 3.2, tilt: 5, easing: Easing.inOut(Easing.quad) },
  // warm: rises slowly like heat and swells a touch at the top.
  amber: { period: 4400, lift: 4.3, swell: 1.06, easing: Easing.bezier(0.3, 0.1, 0.3, 1) },
  // a heartbeat: two quick lifts, then rest.
  rose: {
    period: 2600,
    lift: 4,
    beat: [
      [1, 260],
      [0.25, 260],
      [0.8, 260],
      [0, 390],
      [0, 1430],
    ],
  },
};
const FALLBACK: Character = { period: 3600, lift: 4, easing: EASE_IN_OUT };

export const AccentDot = React.memo(function AccentDot({
  accentKey,
  sel,
  k = 1,
  bare,
  onPick,
}: {
  accentKey: AccentKey;
  sel: boolean;
  /** Layout scale (the welcome passes its screen scale; Settings uses 1). */
  k?: number;
  /** Settings, all in one row: still and level, no lights and no name; a ring marks the chosen one (12-26, cleaner). */
  bare?: boolean;
  onPick: (key: AccentKey) => void;
}) {
  const a = ACCENTS[accentKey];
  const c = CHARACTER[accentKey] ?? FALLBACK;
  const { colors } = useTheme();
  // Low Power Mode or Reduce Motion: no float (it's an idle loop).
  const reduced = useCalmMotion();

  // The float. Each accent starts at a different point of its cycle, so the
  // row is never in step even on first paint.
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduced || bare) {
      t.value = 0;
      return;
    }
    const start = (Object.keys(CHARACTER).indexOf(accentKey) + 1) * 0.19;
    t.value = start % 1;
    if (c.beat) {
      const steps = c.beat.map(([to, ms]) => withTiming(to, { duration: ms, easing: Easing.inOut(Easing.quad) }));
      t.value = withRepeat(withSequence(...steps), -1, false);
    } else {
      const half = c.period / 2;
      t.value = withTiming(1, { duration: half * (1 - t.value), easing: c.easing ?? EASE_IN_OUT }, (done) => {
        if (done) t.value = withRepeat(withTiming(0, { duration: half, easing: c.easing ?? EASE_IN_OUT }), -1, true);
      });
    }
  }, [accentKey, bare, c, reduced, t]);

  // The chosen state fades in and out.
  const on = useSharedValue(sel ? 1 : 0);
  useEffect(() => {
    on.value = withTiming(sel ? 1 : 0, { duration: 260, easing: EASE_OUT });
  }, [sel, on]);

  const d = 34 * k;
  const stage = 44 * k;

  const markStyle = useAnimatedStyle(() => {
    if (bare) return { transform: [] };
    const y = -c.lift * k * t.value;
    const x = c.sway ? interpolate(t.value, [0, 0.5, 1], [-c.sway * k * 0.45, c.sway * k * 0.3, c.sway * k * 0.55]) : 0;
    const transform: ({ translateY: number } | { translateX: number } | { rotate: string } | { scale: number })[] = [
      { translateY: y },
      { translateX: x },
    ];
    if (c.tilt) transform.push({ rotate: `${interpolate(t.value, [0, 1], [-c.tilt / 2, c.tilt / 2])}deg` });
    if (c.swell) transform.push({ scale: interpolate(t.value, [0, 1], [1, c.swell]) });
    return { transform };
  });
  // The floor light: full under a resting mark, smaller and dimmer at the top.
  const floorStyle = useAnimatedStyle(() => ({
    opacity: on.value * interpolate(t.value, [0, 1], [0.95, 0.45]),
    transform: [{ translateX: c.sway ? interpolate(t.value, [0, 1], [-c.sway * k * 0.3, c.sway * k * 0.4]) : 0 }, { scaleX: interpolate(t.value, [0, 1], [1, 0.62]) }, { scaleY: interpolate(t.value, [0, 1], [1, 0.75]) }],
  }));
  const haloStyle = useAnimatedStyle(() => ({ opacity: on.value }));
  const nameStyle = useAnimatedStyle(() => ({ opacity: interpolate(on.value, [0, 1], [0.55, 1]) }));

  return (
    <Pressable
      onPress={() => onPick(accentKey)}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={`${a.name} accent`}
      accessibilityState={{ selected: sel }}
      style={{ flex: 1, alignItems: 'center', gap: 8 * k, paddingTop: (bare ? 8 : SPACE.md) * k, paddingBottom: 8 * k, paddingHorizontal: 2, borderRadius: 12 * k }}
    >
      <View style={{ width: stage, height: stage, alignItems: 'center', justifyContent: 'center' }}>
        {bare ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: sel ? a.base : 'transparent' }]} /> : <>
        {/* halo behind the chosen mark: a soft disc of the accent, blurred by its own shadow */}
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              width: d * 0.8,
              height: d * 0.8,
              borderRadius: d * 0.4,
              backgroundColor: a.dim,
              boxShadow: `0px 0px ${10 * k}px ${3 * k}px ${a.glow}`,
            },
            haloStyle,
          ]}
        />
        {/* floor light beneath it */}
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              bottom: -1 * k,
              width: d * 0.78,
              height: d * 0.2,
              borderRadius: d * 0.1,
              backgroundColor: a.glow,
              boxShadow: `0px 0px ${5 * k}px ${1.5 * k}px ${a.glow}`,
            },
            floorStyle,
          ]}
        />
        </>}
        <Animated.View style={markStyle}>
          <AccentMark accentKey={accentKey} size={d} />
        </Animated.View>
      </View>
      {bare ? null : (
        <Animated.Text
          maxFontSizeMultiplier={1.1}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          style={[{ fontSize: 9.5 * k, fontFamily: fonts.mono, fontWeight: '500', letterSpacing: 0.4 * k, color: sel ? colors.ink : colors.mutedHi }, nameStyle]}
        >
          {a.name.toUpperCase()}
        </Animated.Text>
      )}
    </Pressable>
  );
});

/** The picker's rows: four accents a row; the name shrinks a touch on the smallest phones instead of being cut. */
export function accentRows<T>(keys: readonly T[], per = 4): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < keys.length; i += per) rows.push(keys.slice(i, i + per));
  return rows;
}
