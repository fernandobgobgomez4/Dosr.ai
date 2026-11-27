// LiftScrubChart — the lift detail's chart of the weight you moved, one point
// per session (canvas board 3; top weight since 2026-09-28, was est. 1RM). Drag
// across it to read any session (like the Body chart); let go and it returns to
// "now". Filled dots are new bests; guide lines mark your first log and the last
// round-number milestone you cleared.
import React, { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS, useSharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { haptic } from '../../lib/haptics';

const W = 358;
const H = 190;
const PL = 14;
const PR = 14;
const PT = 18;
const PB = 18;

export type ChartPoint = { value: number; pr: boolean };
export type ChartGuide = { value: number; label: string; accent: boolean; below?: boolean };

export function LiftScrubChart({
  points,
  guides,
  active,
  label,
  onProbe,
}: {
  points: ChartPoint[]; // display unit, oldest first
  guides: ChartGuide[];
  active: number | null; // probed index, or null for "now"
  label: string; // what the points are, for screen readers ("Top weight")
  onProbe: (i: number | null) => void;
}) {
  const { colors } = useTheme();
  const [w, setW] = useState(0);
  const n = points.length;
  const iw = W - PL - PR;
  const ih = H - PT - PB;
  const vals = points.map((p) => p.value);
  const guideVals = guides.map((g) => g.value);
  const lo = Math.min(...vals, ...guideVals) - 6;
  const hi = Math.max(...vals) + 6;
  const X = (i: number) => PL + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
  const Y = (v: number) => PT + ih - ((v - lo) / Math.max(1, hi - lo)) * ih;
  const P = points.map((p, i) => [X(i), Y(p.value)] as const);

  // Smooth curve (Catmull-Rom as cubic Béziers), clamped so it never overshoots.
  let path = n ? `M${P[0][0].toFixed(1)} ${P[0][1].toFixed(1)}` : '';
  for (let i = 0; i < n - 1; i++) {
    const p0 = P[i - 1] ?? P[i];
    const p1 = P[i];
    const p2 = P[i + 1];
    const p3 = P[i + 2] ?? p2;
    const t = 0.18;
    const lo1 = Math.min(p1[1], p2[1]);
    const hi1 = Math.max(p1[1], p2[1]);
    const c1 = [p1[0] + (p2[0] - p0[0]) * t, Math.max(lo1, Math.min(hi1, p1[1] + (p2[1] - p0[1]) * t))];
    const c2 = [p2[0] - (p3[0] - p1[0]) * t, Math.max(lo1, Math.min(hi1, p2[1] - (p3[1] - p1[1]) * t))];
    path += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  const floor = (PT + ih).toFixed(1);
  const area = n ? `${path} L${P[n - 1][0].toFixed(1)} ${floor} L${P[0][0].toFixed(1)} ${floor} Z` : '';
  const cur = active ?? n - 1;

  const probeAt = (x: number) => {
    if (w <= 0 || n === 0) return;
    const vx = (x / w) * W;
    const i = Math.max(0, Math.min(n - 1, Math.round(((vx - PL) / iw) * (n - 1))));
    if (i !== active) {
      haptic('tick');
      onProbe(i);
    }
  };
  // Scrub only on a sideways drag: a touch that starts here to scroll the page fails the pan and
  // scrolls (C2 #21: minDistance(0) claimed every touch).
  // A tap still probes (verify 11-26): it shows that point, and a tap on the same point goes back
  // to "now". Only a drag that really scrubbed clears on release.
  const scrubbing = useSharedValue(false);
  const pan = Gesture.Pan()
    .activeOffsetX([-8, 8])
    .failOffsetY([-10, 10])
    .onStart((e) => {
      scrubbing.value = true;
      runOnJS(probeAt)(e.x);
    })
    .onUpdate((e) => runOnJS(probeAt)(e.x))
    .onFinalize(() => {
      if (!scrubbing.value) return;
      scrubbing.value = false;
      runOnJS(onProbe)(null);
    });
  const tapAt = (x: number) => {
    if (w <= 0 || n === 0) return;
    const i = Math.max(0, Math.min(n - 1, Math.round((((x / w) * W - PL) / iw) * (n - 1))));
    haptic('tick');
    onProbe(i === active ? null : i);
  };
  const tap = Gesture.Tap().onEnd((e, ok) => {
    if (ok) runOnJS(tapAt)(e.x);
  });
  const chartGesture = Gesture.Race(pan, tap);

  return (
    <GestureDetector gesture={chartGesture}>
      <View
        onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
        accessible
        accessibilityLabel={`${label} by session. Drag to read any session.`}
        style={{ width: '100%', aspectRatio: W / H }}
      >
        <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
          <Defs>
            <LinearGradient id="liftDetailArea" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor={colors.em} stopOpacity={0.4} />
              <Stop offset="70%" stopColor={colors.em} stopOpacity={0.06} />
              <Stop offset="100%" stopColor={colors.em} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          {guides.map((g) => (
            <React.Fragment key={g.label}>
              <Line x1={8} y1={Y(g.value)} x2={W - 8} y2={Y(g.value)} stroke={g.accent ? colors.emLine : colors.border} strokeDasharray="3 5" />
              <SvgText
                x={W - 8}
                y={Y(g.value) + (g.below ? 12 : -5)}
                textAnchor="end"
                fill={g.accent ? colors.emHi : colors.muted}
                fontSize={9}
                fontWeight="700"
                fontFamily={fonts.mono}
              >
                {g.label}
              </SvgText>
            </React.Fragment>
          ))}
          {n > 1 && <Path d={area} fill="url(#liftDetailArea)" />}
          {n > 1 && <Path d={path} stroke={colors.em} strokeWidth={2.2} strokeLinecap="round" fill="none" />}
          {active != null && (
            <Line x1={P[cur][0]} y1={10} x2={P[cur][0]} y2={H - 18} stroke={colors.emHi} strokeOpacity={0.55} strokeDasharray="2 3" />
          )}
          {P.map(([x, y], i) => {
            const on = i === cur;
            const pr = points[i].pr;
            return (
              <React.Fragment key={i}>
                {on && <Circle cx={x} cy={y} r={11} fill={colors.em} fillOpacity={0.22} />}
                <Circle
                  cx={x}
                  cy={y}
                  r={on ? 5 : pr ? 3.4 : 2.4}
                  fill={on ? '#ffffff' : pr ? colors.em : colors.cardHi}
                  stroke={on || pr ? colors.em : colors.emLine}
                  strokeWidth={1.6}
                />
              </React.Fragment>
            );
          })}
        </Svg>
      </View>
    </GestureDetector>
  );
}
