// A sheet drawn inside Gym Mode's layer (no Modal on a Modal), swipe down to close. Same look as
// LiteSheet's 'modal': 0.8 shade, surface sheet, 24 radius, 40 px close.
import React from 'react';
import { MOTION } from '../../lib/motion';
import { Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { SheetGrip, SheetScroll, useSheetDrag } from '../SheetDrag';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../lib/ThemeContext';
import { TEXT_SCALE_CAP, TYPE, RADIUS } from '../../lib/theme';

export function InSheet({ title, sub, onClose, onBack, footer, children }: { title: string; sub?: string; onClose: () => void; onBack?: () => void; footer?: React.ReactNode; children: React.ReactNode }) {
  const { colors } = useTheme();
  const drag = useSheetDrag(onClose);
  const insets = useSafeAreaInsets();
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      <Animated.View entering={FadeIn.duration(MOTION.duration.fast)} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.8)' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" feel="none" />
      </Animated.View>
      <View style={{ flex: 1, justifyContent: 'flex-end' }} pointerEvents="box-none">
        <Animated.View entering={FadeInDown.duration(MOTION.duration.nav)} style={[{ maxHeight: '86%', backgroundColor: colors.surface, borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.border }, drag.style]}>
          <SheetGrip drag={drag} color={colors.border}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 4 }}>
              <View style={{ flex: 1 }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.sheetTitle, { color: colors.white }]}>{title}</Text>
                {sub ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 12, color: colors.mutedHi, marginTop: 1 }}>{sub}</Text> : null}
              </View>
              <Pressable onPress={onBack ?? onClose} accessibilityRole="button" accessibilityLabel={onBack ? 'Back' : 'Close'} hitSlop={6} style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: colors.sub, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={onBack ? 'chevL' : 'x'} size={14} color={colors.muted} strokeWidth={2} />
              </Pressable>
            </View>
          </SheetGrip>
          <SheetScroll drag={drag} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: footer ? 10 : 34, gap: 10 }}>
            {children}
          </SheetScroll>
          {footer ? <View style={{ paddingHorizontal: 16, paddingBottom: Math.max(24, insets.bottom + 10), paddingTop: 6, gap: 8 }}>{footer}</View> : null}
        </Animated.View>
      </View>
    </View>
  );
}

