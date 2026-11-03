// Haptic feedback — the React Native replacement for the web build's
// navigator.vibrate() helper. expo-haptics maps to the native Taptic Engine
// on iOS and the vibrator on Android. The intensity names are kept identical
// to the web version so call sites elsewhere in the app don't change.
import * as Haptics from 'expo-haptics';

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
