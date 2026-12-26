// The frame a played Hand card's lite logger sits in (Home, lab
// 16a1totWiq9wGhz5ADMa4T round 4): a dark shade, the card you played drawn
// lifted above it (passed in as `above`, at its spot in the hand), and the
// sheet sliding up from the bottom. Two looks, matching where each logger comes
// from: 'kit' is Alex's nutrition/water sheet (2 px line), 'modal' is Log Dose /
// Log a lift (1 px border). Both take RADIUS.sheet corners and the one SCRIM (A3, 11-26).
import React, { useEffect } from 'react';
import { MOTION } from '../../lib/motion';
import { SheetSurface } from '../SheetSurface';
import { Modal, Text, View } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useReducedMotion } from 'react-native-reanimated';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SHEET_FOOT, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { useKit, BOLD } from '../nutrition/kit';
import { SheetGrip, SheetRoot, SheetScroll, useSheetDrag } from '../SheetDrag';
import { KeyboardRoom, SheetKeyboard } from '../SheetKeyboard';
import { liteSheetMounted } from '../../lib/liteSheetOpen';
import { QuadCard } from './QuadCard';
import type { HandKey } from './TodayHand';

/** `card`: this logger is one of the Hand's four, so it opens as that card (QuadCard), not as a sheet. */
export function LiteSheet({ card, onLeave, view, ...props }: SheetProps & { /** With `card`: which sub-screen it is on (QuadCard). */ view?: string; card?: HandKey; /** With `card`: the screen was left; close outright. */ onLeave?: () => void }) {
  if (!card) return <Sheet {...props} />;
  const { title, onClose, footer, above, overlay, scrollRef, children } = props;
  return <QuadCard card={card} title={title} onClose={onClose} onLeave={onLeave} footer={footer} above={above} overlay={overlay} scrollRef={scrollRef} view={view}>{children}</QuadCard>;
}

type SheetProps = React.ComponentProps<typeof Sheet>;

function Sheet({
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
  // E5 Fill (C135): the sheet rises on MOTION.arrive.sheet (was a 300 ms tween) with its liquid surface
  // settling; the shade follows the sheet, so a drop or a swipe fades it too. Its own X and shade drop it.
  const reduced = useReducedMotion();
  // ReminderAsk and other automatic sheets wait while this one is up (iOS shows one Modal at a time).
  useEffect(() => liteSheetMounted(), []);
  const kit = look === 'kit';
  const drag = useSheetDrag(onClose, { enter: true, enterSpring: MOTION.arrive.sheet, reduced });
  const shade = useAnimatedStyle(() => ({ opacity: interpolate(drag.y.value, [0, 520], [1, 0], Extrapolation.CLAMP) }));
  const close = () => drag.drop();
  return (
    <Modal visible transparent animationType="none" onRequestClose={close} statusBarTranslucent>
      <SheetRoot>
      <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: colors.scrim }, shade]}>
        <Pressable style={{ flex: 1 }} onPress={close} accessibilityLabel="Close" feel="none" />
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
          ]}
        >
          <SheetSurface fill={kit ? k.card : colors.surface} line={kit ? k.line : colors.border} lineWidth={kit ? 2 : 1} />
          <SheetGrip drag={drag} color={kit ? k.line : colors.border}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACE.lg, paddingTop: SPACE.sm, paddingBottom: SPACE.xs }}>
              <View style={{ flex: 1 }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={kit ? { fontSize: SIZE.xl, ...BOLD, color: k.white, letterSpacing: -0.7 } : { ...TYPE.sheetTitle, color: colors.ink }}>{title}</Text>
                {sub ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: kit ? fonts.bold : fonts.regular, color: colors.mutedHi, marginTop: 1 }}>{sub}</Text> : null}
              </View>
              <Pressable
                onPress={close}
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
          <SheetScroll drag={drag} scrollRef={scrollRef} keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.sm, paddingBottom: footer ? SPACE.md : SHEET_FOOT, gap: SPACE.md }}>
            {children}
          </SheetScroll>
          {footer ? <View style={{ paddingHorizontal: SPACE.lg, paddingBottom: SHEET_FOOT, paddingTop: SPACE.sm, gap: SPACE.sm }}>{footer}</View> : <View style={{ height: 0 }} />}
        </Animated.View>
        </KeyboardRoom>
      </SheetKeyboard>
      {overlay}
      </SheetRoot>
    </Modal>
  );
}
