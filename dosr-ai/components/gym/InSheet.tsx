// A sheet drawn inside Gym Mode's layer (no Modal on a Modal), swipe down to close. Same look as
// LiteSheet's 'modal': SCRIM shade, surface sheet, RADIUS.sheet tops, 40 px close.
import React from 'react';
import { MOTION } from '../../lib/motion';
import { Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { SheetGrip, SheetScroll, useSheetDrag } from '../SheetDrag';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../lib/ThemeContext';
import { TEXT_SCALE_CAP, TYPE, RADIUS, SCRIM, SIZE, SPACE } from '../../lib/theme';

// `enter={false}` when this sheet replaces another open one (a hop inside Gym Mode): the scrim and
// sheet are already on screen, so they appear in place instead of fading and sliding in again.
// `hidden`: kept mounted but invisible while another sheet covers it (Plan under Add a lift), so its
// scroll and state are still there on the way back.
export function InSheet({ title, sub, enter = true, hidden = false, onClose, onBack, footer, children }: { title: string; sub?: string; enter?: boolean; hidden?: boolean; onClose: () => void; onBack?: () => void; footer?: React.ReactNode; children: React.ReactNode }) {
  const { colors } = useTheme();
  const drag = useSheetDrag(onClose);
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents={hidden ? 'none' : 'auto'}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, opacity: hidden ? 0 : 1 }}
    >
      <Animated.View entering={enter ? FadeIn.duration(MOTION.duration.fast) : undefined} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: SCRIM }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" feel="none" />
      </Animated.View>
      <View style={{ flex: 1, justifyContent: 'flex-end' }} pointerEvents="box-none">
        <Animated.View entering={enter ? FadeInDown.duration(MOTION.duration.nav) : undefined} style={[{ maxHeight: '86%', backgroundColor: colors.surface, borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.border }, drag.style]}>
          <SheetGrip drag={drag} color={colors.border}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingHorizontal: SPACE.lg, paddingTop: SPACE.sm, paddingBottom: SPACE.xs }}>
              <View style={{ flex: 1 }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.sheetTitle, { color: colors.white }]}>{title}</Text>
                {sub ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.mutedHi, marginTop: 1 }}>{sub}</Text> : null}
              </View>
              <Pressable onPress={onBack ?? onClose} accessibilityRole="button" accessibilityLabel={onBack ? 'Back' : 'Close'} hitSlop={6} style={{ width: 40, height: 40, borderRadius: RADIUS.md, backgroundColor: colors.sub, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={onBack ? 'chevL' : 'x'} size={14} color={colors.muted} strokeWidth={2} />
              </Pressable>
            </View>
          </SheetGrip>
          <SheetScroll drag={drag} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.sm, paddingBottom: footer ? SPACE.md : 34, gap: SPACE.md }}>
            {children}
          </SheetScroll>
          {footer ? <View style={{ paddingHorizontal: SPACE.lg, paddingBottom: Math.max(24, insets.bottom + 10), paddingTop: SPACE.sm, gap: SPACE.sm }}>{footer}</View> : null}
        </Animated.View>
      </View>
    </View>
  );
}

