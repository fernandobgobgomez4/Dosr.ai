// The frame a played Hand card's lite logger sits in (Home, lab
// 16a1totWiq9wGhz5ADMa4T round 4): a dark shade, the card you played drawn
// lifted above it (passed in as `above`, at its spot in the hand), and the
// sheet sliding up from the bottom. Two looks, matching where each logger comes
// from: 'kit' is Alex's nutrition/water sheet (2 px line), 'modal' is Log Dose /
// Log a lift (1 px border). Both take RADIUS.sheet corners and the one SCRIM (A3, 11-26).
import React, { useEffect } from 'react';
import { Modal, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SCRIM, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { useKit, BOLD } from '../nutrition/kit';
import { SheetGrip, SheetRoot, SheetScroll, useSheetDrag } from '../SheetDrag';
import { KeyboardRoom, SheetKeyboard } from '../SheetKeyboard';
import { liteSheetMounted } from '../../lib/liteSheetOpen';

export function LiteSheet({
  onClose,
  title,
  sub,
  look = 'modal',
  above,
  footer,
  overlay,
  scrollRef,
  children,
}: {
  onClose: () => void;
  title: string;
  sub?: string;
  look?: 'kit' | 'modal';
  above?: React.ReactNode;
  footer?: React.ReactNode;
  /** A full-cover layer drawn over the sheet inside the same Modal (iOS won't stack a second Modal). */
  overlay?: React.ReactNode;
  scrollRef?: React.Ref<Animated.ScrollView>;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const k = useKit();
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withTiming(1, { duration: 300, easing: Easing.out(Easing.cubic) });
  }, [t]);
  // ReminderAsk and other automatic sheets wait while this one is up (iOS shows one Modal at a time).
  useEffect(() => liteSheetMounted(), []);
  const shade = useAnimatedStyle(() => ({ opacity: t.value }));
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - t.value) * 500 }] }));
  const kit = look === 'kit';
  const drag = useSheetDrag(onClose);
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <SheetRoot>
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: SCRIM }, shade]}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" feel="none" />
      </Animated.View>
      {above}
      {/* The keyboard lifts the sheet on iOS and Android and lets it grow to full height (SheetKeyboard, 12-08). */}
      <SheetKeyboard style={{ justifyContent: 'flex-end' }} pointerEvents="box-none">
        <KeyboardRoom closedMax="86%" style={drag.style}>
        <Animated.View
          style={[
            {
              flexShrink: 1,
              backgroundColor: kit ? k.card : colors.surface,
              borderTopLeftRadius: RADIUS.sheet,
              borderTopRightRadius: RADIUS.sheet,
              borderWidth: kit ? 2 : 1,
              borderBottomWidth: 0,
              borderColor: kit ? k.line : colors.border,
            },
            slide,
          ]}
        >
          <SheetGrip drag={drag} color={kit ? k.line : colors.border}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACE.lg, paddingTop: SPACE.sm, paddingBottom: SPACE.xs }}>
              <View style={{ flex: 1 }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={kit ? { fontSize: SIZE.xl, ...BOLD, color: k.white, letterSpacing: -0.7 } : { ...TYPE.sheetTitle, color: colors.white }}>{title}</Text>
                {sub ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: kit ? fonts.bold : fonts.regular, color: colors.mutedHi, marginTop: 1 }}>{sub}</Text> : null}
              </View>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close"
                hitSlop={6}
                style={kit
                  ? { width: 38, height: 38, borderRadius: RADIUS.md, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line, alignItems: 'center', justifyContent: 'center' }
                  : { width: 40, height: 40, borderRadius: RADIUS.md, backgroundColor: colors.sub, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
              >
                <Icon name="x" size={14} color={kit ? k.white : colors.muted} strokeWidth={kit ? 3 : 2} />
              </Pressable>
            </View>
          </SheetGrip>
          <SheetScroll drag={drag} scrollRef={scrollRef} keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.sm, paddingBottom: footer ? SPACE.md : 34, gap: SPACE.md }}>
            {children}
          </SheetScroll>
          {footer ? <View style={{ paddingHorizontal: SPACE.lg, paddingBottom: 30 /* own geometry: scroll-end clearance */, paddingTop: SPACE.sm, gap: SPACE.sm }}>{footer}</View> : <View style={{ height: 0 }} />}
        </Animated.View>
        </KeyboardRoom>
      </SheetKeyboard>
      {overlay}
      </SheetRoot>
    </Modal>
  );
}
