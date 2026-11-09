// Calm motion (11-08). True when the phone asks us to move less:
//   - iOS Low Power Mode / Android Battery Saver (the screen drops to 60 fps
//     and the CPU is throttled, so always-on loops make the app feel slow), or
//   - the OS "Reduce Motion" setting (reanimated's useReducedMotion).
// When it's true, idle loops (flame sway, embers, dial charge, mascot idle,
// water waves, skeleton pulse, mechanism diagrams) hold still. One-shot
// feedback on a tap still plays, and nothing that carries information is
// hidden: only motion goes.
//
// Low Power Mode comes from expo-battery, which is native and only ships in a
// store build. The module is resolved at runtime (same pattern as
// lib/appIcon.ts), so a build without it just reports "not low power" and the
// hook falls back to Reduce Motion alone.
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { useReducedMotion, withTiming, type SharedValue } from 'react-native-reanimated';

type BatteryModule = {
  isLowPowerModeEnabledAsync: () => Promise<boolean>;
  addLowPowerModeListener: (listener: (e: { lowPowerMode: boolean }) => void) => { remove: () => void };
};

let cached: BatteryModule | null | undefined;
function batteryModule(): BatteryModule | null {
  if (cached !== undefined) return cached;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cached = require('expo-battery') as BatteryModule;
  } catch {
    cached = null; // the native module isn't in this build
  }
  return cached;
}

// One app-wide reading and one native subscription, shared by every component.
let lowPower = false;
let started = false;
const listeners = new Set<(v: boolean) => void>();
function setLowPower(v: boolean) {
  if (v === lowPower) return;
  lowPower = v;
  listeners.forEach((f) => f(v));
}
function start() {
  if (started) return;
  started = true;
  if (Platform.OS === 'web') return;
  const m = batteryModule();
  if (!m) return;
  try {
    m.isLowPowerModeEnabledAsync().then((v) => setLowPower(!!v)).catch(() => {});
    m.addLowPowerModeListener((e) => setLowPower(!!e?.lowPowerMode));
  } catch {
    // older build or unsupported platform: stay "not low power"
  }
}

/** iOS Low Power Mode / Android Battery Saver. False where it can't be read. */
export function useLowPowerMode(): boolean {
  const [v, setV] = useState(lowPower);
  useEffect(() => {
    start();
    listeners.add(setV);
    setV(lowPower);
    return () => {
      listeners.delete(setV);
    };
  }, []);
  return v;
}

/** True when idle loops should hold still: Low Power Mode or Reduce Motion. */
export function useCalmMotion(): boolean {
  const reduced = useReducedMotion();
  const low = useLowPowerMode();
  return reduced || low;
}

/** Stops a running loop (it can switch on mid-animation) and eases it to its rest value. */
export function stopLoop(v: SharedValue<number>, rest: number) {
  v.value = withTiming(rest, { duration: 250 });
}
