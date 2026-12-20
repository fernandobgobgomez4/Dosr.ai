// The hosts for lib/dialogs.ts (lab 5sCBcEiDetDAX9v27fmFYW). Rendered once, at the root.
//
//   DialogHost — the confirm / notice sheet: the app's sheet (surface, top radius 22, the grip,
//     swipe down = keep it), the exact thing as a row, what stays and what goes, then the action.
//     Red is spent once: the destructive button (kit Btn, red with its pressed edge) and its icon.
//     It rises on MOTION.spring.soft and every way out (Keep it, a tap outside, a swipe, Android
//     back on the root host) drops it the same 180 ms (lab TFTeMJiRds2yS4eDcwo3Lk, picks 1-A and
//     2-B). An inline one closes at once on Android back (its sheet's back handler owns the key).
//     <DialogHost inline /> goes inside a sheet that is itself a Modal (iOS won't stack a second
//     Modal): while it's mounted, dialogs draw there instead (lib/dialogs.ts).
//   UndoHost — the Undo toast: bottom, above the tab bar where the thumb already is, a ring that
//     drains over 5 s. Non-modal, so the screen stays usable.
import React, { useEffect, useRef } from 'react';
import { MOTION } from '../lib/motion';
import { AccessibilityInfo, Modal, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, Extrapolation, FadeInDown, FadeOutDown, interpolate, useAnimatedProps, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomChromeHidden } from './Mascot';
import Svg, { Circle } from 'react-native-svg';
import { Pressable } from './Pressable';
import { Icon } from './Icon';
import { DROP_PX, SheetGrip, SheetRoot, useSheetDrag } from './SheetDrag';
import { useTheme } from '../lib/ThemeContext';
import { Btn } from './nutrition/kit';
import { useRest } from '../lib/restTimer';
import { useGymLive } from '../lib/gymSession';
import { RADIUS, SIZE, SPACE, fonts, TEXT_SCALE_CAP, TYPE } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { closeDialog, finishUndo, UNDO_MS, useDialog, useInlineHostId, useTopHost, useUndo, type ConfirmOpts, type NoticeOpts } from '../lib/dialogs';

const EASE = Easing.bezier(0.22, 1, 0.36, 1);

/** The root host (once, in app/_layout.tsx), or `inline` inside a sheet that is its own Modal. */
export function DialogHost({ inline }: { inline?: boolean }) {
  return inline ? <InlineDialogHost /> : <RootDialogHost />;
}

function RootDialogHost() {
  const d = useDialog();
  const top = useTopHost();
  if (!d || top !== 0) return null;
  // Keyed by id: a new dialog is a fresh sheet, never a reused one.
  return <DialogSheet key={d.id} id={d.id} kind={d.kind} opts={d.opts} />;
}

function InlineDialogHost() {
  const me = useInlineHostId();
  const d = useDialog();
  const top = useTopHost();
  if (!d || top !== me) return null;
  return <DialogSheet key={d.id} id={d.id} kind={d.kind} opts={d.opts} inline />;
}

function DialogSheet({ id, kind, opts, inline }: { id: number; kind: 'confirm' | 'notice'; opts: ConfirmOpts | NoticeOpts; inline?: boolean }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // What runs once the sheet has dropped (the primary action); a swipe or Keep it runs nothing.
  const after = useRef<(() => void) | null>(null);
  const leaving = useRef(false);
  const drag = useSheetDrag(() => {
    closeDialog(id);
    const run = after.current;
    after.current = null;
    run?.();
  }, { enter: true });
  const leave = (then?: () => void) => {
    if (leaving.current) return;
    leaving.current = true;
    after.current = then ?? null;
    // Grabbed mid-drop and let go short: the sheet stays, so nothing queued may run later
    // (a swipe after that must never fire the Delete that was tapped), and the buttons work again.
    drag.drop(() => {
      leaving.current = false;
      after.current = null;
    });
  };
  // The scrim comes and goes with the sheet (0 = open, DROP_PX = gone).
  const scrim = useAnimatedStyle(() => ({ opacity: interpolate(drag.y.value, [0, DROP_PX], [1, 0], Extrapolation.CLAMP) }));
  const isConfirm = kind === 'confirm';
  const c = opts as ConfirmOpts;
  const n = opts as NoticeOpts;

  const primary = () => {
    if (isConfirm) {
      leave(c.onConfirm); // kit Btn already gives the tap its haptic
    } else {
      // "Try again" can fail fast and open another notice: iOS won't present a Modal while this
      // one is still closing, so the action waits a beat after the drop.
      const run = n.action?.onPress;
      leave(run ? () => setTimeout(run, 350) : undefined);
    }
  };

  const body = (
    <SheetRoot style={inline ? StyleSheet.absoluteFill : undefined}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Animated.View style={[StyleSheet.absoluteFill, scrim]}>
          <Pressable feel="none" onPress={() => leave()} accessibilityLabel="Close" style={{ flex: 1, backgroundColor: colors.scrim }} />
        </Animated.View>
        <Animated.View style={drag.style}>
          <Pressable
            feel="none"
            onPress={(e) => e.stopPropagation()}
            accessibilityRole="none"
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth: 1,
              borderBottomWidth: 0,
              borderTopLeftRadius: RADIUS.sheet,
              borderTopRightRadius: RADIUS.sheet,
              paddingHorizontal: SPACE.lg,
              paddingBottom: Math.max(insets.bottom, SPACE.md) + SPACE.lg,
            }}
          >
            <SheetGrip drag={drag} color={colors.borderHi}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingTop: SPACE.sm }}>
                {!isConfirm && (
                  <View style={{ width: 34, height: 34, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', backgroundColor: n.warn ? colors.redDim : colors.sub }}>
                    <Icon name={n.icon ?? 'info'} size={17} color={n.warn ? colors.red : colors.mutedHi} strokeWidth={2} />
                  </View>
                )}
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.sheetTitle, { color: colors.text, flex: 1 }]}>
                  {opts.title}
                </Text>
              </View>
            </SheetGrip>

            {isConfirm ? (
              <>
                {c.object && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, marginTop: SPACE.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border }}>
                    <View style={{ width: 38, height: 38, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.redDim }}>
                      <Icon name={c.icon ?? 'x'} size={18} color={colors.red} strokeWidth={2} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={[TYPE.rowTitle, { color: colors.text }]}>{c.object.title}</Text>
                      {!!c.object.meta && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={[TYPE.rowSub, { color: colors.mutedHi, marginTop: 2 }]}>{c.object.meta}</Text>}
                    </View>
                  </View>
                )}
                <View style={{ gap: SPACE.sm, marginTop: SPACE.md }}>
                  {(c.keep ?? []).map((t) => (
                    <View key={`k${t}`} style={{ flexDirection: 'row', gap: SPACE.sm }}>
                      <Icon name="check" size={14} color={colors.em} strokeWidth={2.6} />
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.sm, lineHeight: 18, fontFamily: fonts.regular, color: colors.mutedHi }}>{t}</Text>
                    </View>
                  ))}
                  {(c.lose ?? []).map((t) => (
                    <View key={`l${t}`} style={{ flexDirection: 'row', gap: SPACE.sm }}>
                      <Icon name="x" size={14} color={colors.red} strokeWidth={2.6} />
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.sm, lineHeight: 18, fontFamily: fonts.regular, color: colors.mutedHi }}>{t}</Text>
                    </View>
                  ))}
                </View>
              </>
            ) : (
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ marginTop: SPACE.md, fontSize: SIZE.md, lineHeight: 21, fontFamily: fonts.regular, color: colors.mutedHi }}>{n.body}</Text>
            )}

            <View style={{ gap: SPACE.md, marginTop: SPACE.lg }}>
              {/* The one primary: kit Btn with its pressed edge. Confirm = red (edge #942a2a via
                  shade()), white text; a notice's fix = the accent. The way out = kit secondary. */}
              {isConfirm ? (
                <Btn kind="color" color={colors.red} textColor={colors.ink} size="xl" lines={1} label={c.action} onPress={primary} />
              ) : n.action ? (
                <Btn kind="primary" size="xl" lines={1} label={n.action.label} onPress={primary} />
              ) : null}
              <Btn size="xl" lines={1} label={isConfirm ? 'Keep it' : n.dismiss ?? (n.action ? 'Not now' : 'OK')} onPress={() => leave()} />
            </View>
          </Pressable>
        </Animated.View>
      </View>
    </SheetRoot>
  );
  if (inline) return body;
  return (
    <Modal visible transparent animationType="none" onRequestClose={() => leave()} statusBarTranslucent>
      {body}
    </Modal>
  );
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const R = 9;
const LEN = 2 * Math.PI * R;

export function UndoHost() {
  const u = useUndo();
  if (!u) return null;
  return <UndoToast key={u.id} label={u.label} />;
}

// D4 (12-19; every screen he shows on since D2): Kuma peeks in the bottom-right corner at the toast's height, so the toast keeps
// left of his whole footprint: his peek (Panda.tsx PEEK_W, 84) plus the corner's inset from the edge
// (Mascot.tsx cornerInner right: 10), plus a gap. A width, so not E3's KUMA_LANE (that's his strip's
// height above the tab bar). His ~2 s pop reactions are wider than the peek and can still meet it.
const KUMA_CLEAR = 84 + 10 + SPACE.sm;

function UndoToast({ label }: { label: string }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // A rest timer or the Gym pill floats in the same band above the tab bar (bottom 10, 60 high):
  // while either can be showing, the toast sits above it instead of on it (C9 #25).
  const rest = useRest();
  const gymLive = useGymLive();
  const lift = rest || gymLive ? 64 : 0;
  // Kuma's corner shows on every screen but the ones that hide him (pinned bottom bars, full-screen flows,
  // the keyboard): wherever he is, the toast keeps left of him, not only on Home (D2, 1.1.2).
  const kumaHere = !useBottomChromeHidden();
  const left = useSharedValue(1);
  useEffect(() => {
    left.value = withTiming(0, { duration: UNDO_MS, easing: Easing.linear });
    AccessibilityInfo.announceForAccessibility(`${label}. Undo available for 5 seconds.`);
  }, [left, label]);
  const ring = useAnimatedProps(() => ({ strokeDashoffset: LEN * (1 - left.value) }));
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: SPACE.md, right: kumaHere ? KUMA_CLEAR : SPACE.md, bottom: insets.bottom + 84 + lift, alignItems: 'center' }}>
      <Animated.View
        entering={FadeInDown.duration(MOTION.duration.nav).easing(EASE)}
        exiting={FadeOutDown.duration(MOTION.duration.fast)}
        accessibilityLiveRegion="polite"
        style={{ maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingVertical: SPACE.sm, paddingLeft: SPACE.md, paddingRight: SPACE.sm, borderRadius: RADIUS.pill, backgroundColor: colors.cardHi, borderWidth: 1, borderColor: colors.borderHi }}
      >
        <View style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={22} height={22} viewBox="0 0 22 22" style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
            <Circle cx={11} cy={11} r={R} fill="none" stroke={colors.borderHi} strokeWidth={2} />
            <AnimatedCircle cx={11} cy={11} r={R} fill="none" stroke={colors.em} strokeWidth={2} strokeLinecap="round" strokeDasharray={LEN} animatedProps={ring} />
          </Svg>
          <Icon name="rotate" size={11} color={colors.mutedHi} strokeWidth={2.4} />
        </View>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} ellipsizeMode="middle" style={{ flexShrink: 1, fontSize: SIZE.sm, fontFamily: fonts.semibold, fontWeight: '600', color: colors.ink }}>{label}</Text>
        <Pressable
          onPress={() => {
            haptic('light');
            finishUndo(true);
          }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`Undo: ${label}`}
          style={{ minHeight: 32, paddingHorizontal: SPACE.md, borderRadius: RADIUS.pill, backgroundColor: colors.emDim, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: colors.em }}>Undo</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}
