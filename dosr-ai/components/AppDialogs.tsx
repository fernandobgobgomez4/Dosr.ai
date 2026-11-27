// The hosts for lib/dialogs.ts (lab 5sCBcEiDetDAX9v27fmFYW). Rendered once, at the root.
//
//   DialogHost — the confirm / notice sheet: the app's sheet (surface, top radius 22, the grip,
//     swipe down = keep it), the exact thing as a row, what stays and what goes, then the action.
//     Red is spent once: the destructive button and its icon.
//   UndoHost — the Undo toast: bottom, above the tab bar where the thumb already is, a ring that
//     drains over 5 s. Non-modal, so the screen stays usable.
import React, { useEffect } from 'react';
import { MOTION } from '../lib/motion';
import { AccessibilityInfo, Modal, Text, View } from 'react-native';
import Animated, { Easing, FadeInDown, FadeOutDown, SlideInDown, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { Pressable } from './Pressable';
import { Icon } from './Icon';
import { SheetGrip, SheetRoot, useSheetDrag } from './SheetDrag';
import { useTheme } from '../lib/ThemeContext';
import { useOnAccent } from './nutrition/kit';
import { useRest } from '../lib/restTimer';
import { useGymLive } from '../lib/gymSession';
import { RADIUS, SCRIM, SIZE, SPACE, fonts, TEXT_SCALE_CAP, TYPE } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { closeDialog, finishUndo, UNDO_MS, useDialog, useUndo, type ConfirmOpts, type NoticeOpts } from '../lib/dialogs';

const EASE = Easing.bezier(0.22, 1, 0.36, 1);

export function DialogHost() {
  const d = useDialog();
  if (!d) return null;
  // Keyed by id: a new dialog is a fresh sheet, never a reused one.
  return <DialogSheet key={d.id} kind={d.kind} opts={d.opts} />;
}

function DialogSheet({ kind, opts }: { kind: 'confirm' | 'notice'; opts: ConfirmOpts | NoticeOpts }) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on the accent button: white on Crimson (C9 #20)
  const insets = useSafeAreaInsets();
  const drag = useSheetDrag(closeDialog);
  const isConfirm = kind === 'confirm';
  const c = opts as ConfirmOpts;
  const n = opts as NoticeOpts;

  const primary = () => {
    closeDialog();
    if (isConfirm) {
      haptic('medium');
      c.onConfirm();
    } else {
      haptic('light');
      // "Try again" can fail fast and open another notice: iOS won't present a Modal while this
      // one is still fading out, so the action waits for the close (fade ≈ 300 ms).
      const run = n.action?.onPress;
      if (run) setTimeout(run, 350);
    }
  };
  const btn = { minHeight: 52, borderRadius: RADIUS.lg, alignItems: 'center' as const, justifyContent: 'center' as const, paddingHorizontal: SPACE.lg };
  const btnText = { fontSize: SIZE.md, fontFamily: fonts.extrabold, fontWeight: '800' as const };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={closeDialog} statusBarTranslucent>
      <SheetRoot>
        <Pressable feel="none" onPress={closeDialog} accessibilityLabel="Close" style={{ flex: 1, backgroundColor: SCRIM, justifyContent: 'flex-end' }}>
          <Animated.View entering={SlideInDown.duration(MOTION.duration.base).easing(EASE)} style={drag.style}>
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
                {(isConfirm || n.action) && (
                  <Pressable onPress={primary} accessibilityRole="button" style={[btn, { backgroundColor: isConfirm ? colors.red : colors.em }]}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[btnText, { color: isConfirm ? colors.white : onAccent }]}>
                      {isConfirm ? c.action : n.action?.label}
                    </Text>
                  </Pressable>
                )}
                <Pressable onPress={closeDialog} accessibilityRole="button" style={[btn, { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border }]}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[btnText, { color: colors.text }]}>
                    {isConfirm ? 'Keep it' : n.dismiss ?? (n.action ? 'Not now' : 'OK')}
                  </Text>
                </Pressable>
              </View>
            </Pressable>
          </Animated.View>
        </Pressable>
      </SheetRoot>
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

function UndoToast({ label }: { label: string }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // A rest timer or the Gym pill floats in the same band above the tab bar (bottom 10, 60 high):
  // while either can be showing, the toast sits above it instead of on it (C9 #25).
  const rest = useRest();
  const gymLive = useGymLive();
  const lift = rest || gymLive ? 64 : 0;
  const left = useSharedValue(1);
  useEffect(() => {
    left.value = withTiming(0, { duration: UNDO_MS, easing: Easing.linear });
    AccessibilityInfo.announceForAccessibility(`${label}. Undo available for 5 seconds.`);
  }, [left, label]);
  const ring = useAnimatedProps(() => ({ strokeDashoffset: LEN * (1 - left.value) }));
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 84 + lift, alignItems: 'center' }}>
      <Animated.View
        entering={FadeInDown.duration(MOTION.duration.nav).easing(EASE)}
        exiting={FadeOutDown.duration(MOTION.duration.fast)}
        accessibilityLiveRegion="polite"
        style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingVertical: 7, paddingLeft: 10, paddingRight: 7, borderRadius: RADIUS.pill, backgroundColor: colors.cardHi, borderWidth: 1, borderColor: colors.borderHi }}
      >
        <View style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={22} height={22} viewBox="0 0 22 22" style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
            <Circle cx={11} cy={11} r={R} fill="none" stroke={colors.borderHi} strokeWidth={2} />
            <AnimatedCircle cx={11} cy={11} r={R} fill="none" stroke={colors.em} strokeWidth={2} strokeLinecap="round" strokeDasharray={LEN} animatedProps={ring} />
          </Svg>
          <Icon name="rotate" size={11} color={colors.mutedHi} strokeWidth={2.4} />
        </View>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, fontWeight: '600', color: colors.white }}>{label}</Text>
        <Pressable
          onPress={() => {
            haptic('light');
            finishUndo(true);
          }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`Undo: ${label}`}
          style={{ minHeight: 32, paddingHorizontal: 13, borderRadius: RADIUS.pill, backgroundColor: colors.emDim, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: colors.em }}>Undo</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}
