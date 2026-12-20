// The rest timer's pill (lab 11-15, option C). One component, two places:
// - floating: mounted once in app/_layout.tsx, above the tab bar, so the rest follows you to any
//   screen after the log sheet closes;
// - inline: inside the log sheet, above Add set, while you're still logging.
// Accent while counting down; red at 0 with the overtime counting up, so you know to get back
// under the bar. Tap the red pill to clear it. Logic lives in lib/restTimer.ts.
import React, { memo, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { endRest, fmtClock, nudgeRest, secondsLeft, useRest } from '../../lib/restTimer';
import { useGymLive } from '../../lib/gymSession';
import { useBottomChromeHidden } from '../Mascot';

import { TuckAway } from '../TuckAway';
import { KUMA_CLEAR } from '../../lib/kumaCorner';
const R = 13;
const CIRC = 2 * Math.PI * R;

// Memoised: Gym Mode's set screen re-renders on every rep tap; the pill keeps its own 250 ms tick.
export const RestPill = memo(function RestPill({ floating = false }: { floating?: boolean }) {
  const { colors } = useTheme();
  const rest = useRest();
  // While a Gym Mode workout is live, its own pill carries the rest outside the layer (one pill, never two).
  const gymLive = useGymLive(); // start/end only, not every edit (C2 #2)
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!rest) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [rest]);
  const chromeHidden = useBottomChromeHidden();
  if (!rest) return null;
  if (floating && (gymLive || chromeHidden)) return null;

  const left = secondsLeft(rest, now);
  const over = left <= 0;
  const tone = over ? colors.red : colors.em;
  const line = over ? colors.redLine : colors.emLine;
  const done = over ? 1 : 1 - left / rest.total;

  const small = {
    width: 44,
    height: 44,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };
  const smallTxt = { fontFamily: fonts.mono, fontSize: SIZE.xs, fontWeight: '700' as const, color: colors.text };

  const pill = (
    <View
      accessibilityRole="timer"
      accessibilityLabel={over ? `Rest is up. ${rest.liftName}, set ${rest.nextSet}` : `Rest ${fmtClock(left)}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6, // own geometry: fixed-height pill, three 44 buttons share the row
        height: floating ? 60 : 56,
        paddingLeft: 10, // own geometry: fixed-height pill
        paddingRight: 8,
        borderRadius: RADIUS.pill,
        backgroundColor: over ? colors.redDim : colors.card,
        borderWidth: 1,
        borderColor: line,
        ...(floating
          ? { shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 16, shadowOffset: { width: 0, height: 12 }, elevation: 12 }
          : {}),
      }}
    >
      <Svg width={34} height={34} viewBox="0 0 34 34" style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={17} cy={17} r={R} fill="none" stroke={colors.border} strokeWidth={3.5} />
        <Circle
          cx={17}
          cy={17}
          r={R}
          fill="none"
          stroke={tone}
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeDasharray={CIRC}
          strokeDashoffset={CIRC * (1 - done)}
        />
      </Svg>
      <View style={{ flex: 1, paddingLeft: SPACE.xs, gap: 1 }}>
        {/* One line that shrinks to fit (D9): the pill clears Kuma with KUMA_CLEAR, and on a 375 pt phone that leaves
            a column just under "1:30" at 20 pt; a 10:00 rest or a large text size never fitted. */}
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.55} // 10:00 at the largest text size still fits on a 375 pt phone
          maxFontSizeMultiplier={TEXT_SCALE_CAP}
          style={{
            fontFamily: fonts.mono,
            fontSize: 20, // own geometry: fixed-height pill
            fontWeight: '800',
            lineHeight: 22,
            color: over ? colors.red : colors.text,
            fontVariant: ['tabular-nums'],
          }}
        >
          {fmtClock(left)}
        </Text>
        <Text numberOfLines={1} style={{ fontFamily: over ? fonts.bold : fonts.regular, fontSize: 10.5 /* own geometry: fixed-height pill */, color: over ? colors.red : colors.mutedHi }}>
          {over ? `Go · ${rest.liftName} set ${rest.nextSet}` : `${rest.liftName} · set ${rest.nextSet} next`}
        </Text>
      </View>
      {!over && (
        <>
          <Pressable
            accessibilityLabel="Take 15 seconds off"
            onPress={() => {
              haptic('tick');
              nudgeRest(-15);
            }}
            style={small}
          >
            <Text style={smallTxt}>−15</Text>
          </Pressable>
          <Pressable
            accessibilityLabel="Add 15 seconds"
            onPress={() => {
              haptic('tick');
              nudgeRest(15);
            }}
            style={small}
          >
            <Text style={smallTxt}>+15</Text>
          </Pressable>
        </>
      )}
      <Pressable
        accessibilityLabel={over ? 'Clear the rest timer' : 'Skip rest'}
        onPress={() => {
          haptic('tick');
          endRest();
        }}
        style={{ ...small, borderWidth: 0, backgroundColor: 'transparent' }}
      >
        <Icon name="x" size={14} color={over ? colors.red : colors.mutedHi} strokeWidth={2.6} />
      </Pressable>
    </View>
  );

  if (!floating) return pill;
  return (
    // right: KUMA_CLEAR leaves the panda's corner (components/Mascot.tsx, 84 wide, bottom-right) free to tap.
    <TuckAway style={{ position: 'absolute', left: 12, right: KUMA_CLEAR, bottom: 10 }}>
      {pill}
    </TuckAway>
  );
});
