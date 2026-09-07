// Animated count-up — tweens between successive `value` props frame by frame.
// Drop-in replacement for a plain number inside a <Text>. Ported from the web
// build's AnimatedNumber (App.jsx.txt:2775); the web-only glow filter is
// dropped since RN has no CSS drop-shadow on text.
import React, { useEffect, useRef, useState } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';

type AnimatedNumberProps = {
  value: number;
  duration?: number;
  // Return a string to control exact formatting (e.g. fixed decimals / trailing
  // zeros); return a number for plain integer/decimal output. Defaults to round.
  format?: (n: number) => number | string;
  style?: StyleProp<TextStyle>;
};

export function AnimatedNumber({
  value,
  duration = 600,
  format = Math.round,
  style,
}: AnimatedNumberProps) {
  // Initialise to the FORMATTED value — not the raw prop. Otherwise a static
  // number (no count-up running) renders the raw float, e.g. 165 lb stored as
  // kg and converted back shows "165.0108843537…". Formatting only kicked in
  // during the tween before, so resting values leaked the full float.
  const [display, setDisplay] = useState<number | string>(() => format(value));
  const fromRef = useRef(value);

  useEffect(() => {
    const from = fromRef.current;
    const to = value;
    // No change to tween — still make sure the resting display is formatted
    // (covers first paint and any value that updates without animating).
    if (from === to) {
      setDisplay(format(value));
      return;
    }

    const t0 = Date.now();
    let raf: number;
    const tick = () => {
      const p = Math.min(1, (Date.now() - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(format(from + (to - from) * eased));
      if (p < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        fromRef.current = to;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration, format]);

  return <Text style={style}>{display}</Text>;
}
