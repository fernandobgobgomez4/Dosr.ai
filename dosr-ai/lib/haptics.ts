// Haptic feedback — the React Native replacement for the web build's
// navigator.vibrate() helper. expo-haptics maps to the native Taptic Engine
// on iOS and the vibrator on Android. The intensity names are kept identical
// to the web version so call sites elsewhere in the app don't change.
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

// Settings → Vibration (11-11). One switch for every buzz in the app: every
// call goes through haptic() below. Stored per phone, not per account; on
// until someone turns it off.
const KEY = 'dosr_haptics';
let enabled = true;
const listeners = new Set<() => void>();
AsyncStorage.getItem(KEY)
  .then((v) => {
    if (v === '0') {
      enabled = false;
      listeners.forEach((l) => l());
    }
  })
  .catch(() => {});

export const hapticsEnabled = () => enabled;
export function setHapticsEnabled(on: boolean) {
  enabled = on;
  listeners.forEach((l) => l());
  AsyncStorage.setItem(KEY, on ? '1' : '0').catch(() => {});
}
export function useHapticsEnabled() {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, hapticsEnabled);
}

export type HapticIntensity =
  | 'tick'
  | 'light'
  | 'medium'
  | 'heavy'
  | 'soft'
  | 'double'
  | 'success'
  | 'error';

/**
 * The Pro unlock's rhythm (components/ProUnlock.tsx): `count` light ticks
 * `gap` ms apart, then a success. Reused for streak milestones (queue #22) so
 * the big moments feel the same in the hand.
 */
export function hapticRhythm(count = 5, gap = 110) {
  for (let i = 0; i < count; i++) setTimeout(() => haptic('tick'), i * gap);
  setTimeout(() => haptic('success'), count * gap + 60);
}

export function haptic(intensity: HapticIntensity = 'light') {
  if (!enabled) return;
  try {
    switch (intensity) {
      case 'tick':
      case 'soft':
      case 'light':
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      case 'medium':
      case 'double':
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        break;
      case 'heavy':
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        break;
      case 'success':
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        break;
      case 'error':
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        break;
    }
  } catch {
    // Haptics unsupported on this device — silently no-op.
  }
}
