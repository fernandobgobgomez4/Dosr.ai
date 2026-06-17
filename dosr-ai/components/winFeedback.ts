// useWinFeedback — the one-call "celebrate a win" helper. Bundles haptics, the
// Celebration tiers, and Mascot reactions so any screen can fire emotional
// feedback the moment something good happens, without re-wiring three systems.
//
// Tiers (intensity: "a bit more than subtle, still premium"):
//   - small      → routine wins (logged a dose/food/weight/symptom): success
//                  haptic + a floating "+1"-style inline badge + a quick mascot
//                  "happy". Light, instant, not interrupting.
//   - milestone  → earned wins (PR, daily goal hit, cycle complete, first-time
//                  setup): success haptic + a top toast + mascot "cheering",
//                  with an optional spoken line.
//   - big        → rare, screen-worthy wins (streak milestones): the full
//                  Celebration modal + confetti + mascot "celebrating". Use
//                  sparingly; Home's streak flow already owns this for streaks.
//
// All screens sit under both MascotProvider and CelebrationProvider (app/_layout),
// so this hook is safe to call from anywhere in the tree.
import { useMemo } from 'react';
import { useCelebrate } from './Celebration';
import { useMascot, type MascotPose } from './Mascot';
import { haptic } from '../lib/haptics';
import type { IconName } from './Icon';

export type WinOpts = {
  title?: string;
  body?: string;
  icon?: IconName; // glyph tagging the win type (app symbol set, not emoji)
  pose?: MascotPose; // mascot pose for the reaction
  line?: string; // optional mascot speech-bubble line (milestone/big)
  anchor?: { x: number; y: number }; // where the inline badge floats up from
  confetti?: boolean; // big tier only
  dismissLabel?: string; // big tier modal button label
};

export function useWinFeedback() {
  const celebrate = useCelebrate();
  const { reactMascot, say } = useMascot();

  return useMemo(
    () => ({
      // High-frequency micro-win (a like, a small toggle) — light haptic + a
      // tiny floating badge, NO mascot reaction so rapid repeats don't spam.
      tap(opts: WinOpts = {}) {
        haptic('light');
        celebrate({
          level: 'inline',
          title: opts.title ?? '+1',
          icon: opts.icon,
          anchor: opts.anchor,
        });
      },

      // Routine win — instant, light.
      small(opts: WinOpts = {}) {
        haptic('success');
        celebrate({
          level: 'inline',
          title: opts.title ?? 'Logged',
          icon: opts.icon,
          anchor: opts.anchor,
        });
        reactMascot(opts.pose ?? 'happy', 1300);
      },

      // Earned win — toast + cheer.
      milestone(opts: WinOpts = {}) {
        haptic('success');
        celebrate({
          level: 'toast',
          title: opts.title ?? 'Nice work!',
          body: opts.body,
          icon: opts.icon,
        });
        reactMascot(opts.pose ?? 'cheering', 2000);
        if (opts.line) {
          say(opts.line, { pose: opts.pose ?? 'cheering', urgent: true, duration: 4200 });
        }
      },

      // Big win — full modal + confetti. Use sparingly.
      big(opts: WinOpts = {}) {
        haptic('success');
        celebrate({
          level: 'modal',
          title: opts.title ?? 'Milestone!',
          body: opts.body,
          icon: opts.icon,
          confetti: opts.confetti ?? true,
          dismissLabel: opts.dismissLabel,
        });
        reactMascot(opts.pose ?? 'celebrating', 2600);
        if (opts.line) {
          say(opts.line, { pose: opts.pose ?? 'celebrating', urgent: true, duration: 5000 });
        }
      },
    }),
    [celebrate, reactMascot, say],
  );
}
