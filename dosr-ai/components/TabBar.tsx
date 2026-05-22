// Custom bottom tab bar — five slots: Home · Social · More · Library · Profile.
// All five tabs are flush. The More button is visually identical to the
// outer four (no circle, no raise, same muted face icon) and behaves as a
// soft-tap toggle: tap to open the wheel, tap again (or tap outside) to
// dismiss. After opening, the user drags across the wheel to pick a tool —
// that gesture lives in the overlay (MoreWheel.tsx).
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useTheme } from '../lib/ThemeContext';
import { haptic } from '../lib/haptics';
import { fonts } from '../lib/theme';
import { Icon, type IconName } from './Icon';
import { useMoreWheel } from './MoreWheel';

const BAR = 58;

export function TabBar({ state, navigation }: BottomTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const wheel = useMoreWheel();

  const activeName = state.routes[state.index]?.name;

  const onTriggerPress = () => {
    haptic('light');
    if (wheel.active) wheel.close();
    else wheel.open();
  };

  const tabButton = (
    name: string | null, // null = More (no nav route)
    label: string,
    icon: IconName,
    onPress: () => void,
    active: boolean,
  ) => (
    <Pressable
      key={name ?? `__${label}`}
      onPress={onPress}
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'flex-start',
        gap: 4,
        paddingTop: 8,
      }}
    >
      <Icon name={icon} size={23} color={active ? colors.em : colors.muted} filled={active} />
      <Text
        style={{
          fontSize: 10.5,
          fontWeight: active ? '700' : '600',
          fontFamily: fonts.bold,
          color: active ? colors.em : colors.muted,
          letterSpacing: -0.05,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );

  return (
    <View style={{ height: BAR + insets.bottom }}>
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          top: 0,
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: BAR + insets.bottom,
          paddingBottom: insets.bottom,
          flexDirection: 'row',
          alignItems: 'flex-start',
        }}
      >
        {tabButton(
          'index',
          'Home',
          'home',
          () => {
            haptic('light');
            if (activeName !== 'index') navigation.navigate('index' as never);
          },
          activeName === 'index',
        )}
        {tabButton(
          'social',
          'Social',
          'users',
          () => {
            haptic('light');
            if (activeName !== 'social') navigation.navigate('social' as never);
          },
          activeName === 'social',
        )}
        {/* More — flush, same look as the other four. No coloured background,
            no border ring, no raise. */}
        {tabButton(null, 'More', 'face', onTriggerPress, wheel.active)}
        {tabButton(
          'library',
          'Library',
          'lib',
          () => {
            haptic('light');
            if (activeName !== 'library') navigation.navigate('library' as never);
          },
          activeName === 'library',
        )}
        {tabButton(
          'profile',
          'Profile',
          'user',
          () => {
            haptic('light');
            if (activeName !== 'profile') navigation.navigate('profile' as never);
          },
          activeName === 'profile',
        )}
      </View>
    </View>
  );
}
