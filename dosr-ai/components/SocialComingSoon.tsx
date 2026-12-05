// "Coming soon" placeholder for the Social tab. Shown when SOCIAL_PLACEHOLDER is
// on while SOCIAL_ENABLED is off, so the nav entry stays visible WITHOUT exposing
// the real feed/composer/DMs. Pure presentational: it imports NOTHING from the
// social feed (no useAppData, no feed/discover/messages/templates/composer/DM
// components, no social data hooks) — so showing it cannot run any feed code.
import React from 'react';
import { View, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../lib/ThemeContext';
import { SIZE, SPACE, fonts } from '../lib/theme';

export function SocialComingSoon() {
  const { colors } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 32 /* own geometry: above the scale */ }}>
        <Text
          style={{
            fontSize: SIZE.lg,
            fontWeight: '800',
            color: colors.white,
            fontFamily: fonts.extrabold,
            letterSpacing: -0.3,
            marginBottom: SPACE.sm,
          }}
        >
          Community
        </Text>
        <Text
          style={{
            fontSize: SIZE.sm,
            color: colors.mutedHi,
            fontFamily: fonts.regular,
            lineHeight: 19,
            textAlign: 'center',
          }}
        >
          Community is coming soon. We&apos;re building a space to share progress and connect with
          others — stay tuned.
        </Text>
      </View>
    </SafeAreaView>
  );
}
