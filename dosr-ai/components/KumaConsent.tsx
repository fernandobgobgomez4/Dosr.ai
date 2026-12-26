// What Kuma sends and to whom, asked before the first message leaves the phone (lib/useKumaChat.ts consentNeeded).
// Only the words and the two buttons: it sits in the chat page's sheet or inside Home's Kuma card.
import React from 'react';
import { Text, View } from 'react-native';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../lib/theme';
import { useTheme } from '../lib/ThemeContext';
import { Icon, type IconName } from './Icon';
import { useOnAccent } from './nutrition/kit';
import { Pressable } from './Pressable';

export function KumaConsent({ onAgree, onDismiss }: { onAgree: () => void; onDismiss: () => void }) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills, by contrast (E14)
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginBottom: SPACE.md }}>
        <Icon name={'spark' as IconName} size={18} color={colors.em} strokeWidth={2} />
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
          style={{
            fontSize: SIZE.lg,
            fontWeight: '800',
            color: colors.ink,
            fontFamily: fonts.extrabold,
            letterSpacing: -0.3,
          }}
        >
          Kuma uses cloud AI
        </Text>
      </View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
        style={{
          fontSize: SIZE.sm,
          color: colors.text,
          fontFamily: fonts.regular,
          lineHeight: 20,
          marginBottom: SPACE.md,
        }}
      >
        To answer your questions, Kuma (the AI coach) sends your message and your relevant tracked
        data — including your protocols, dose logs, body weight, training and nutrition logs,
        streak, and basic profile details (age/sex/weight) — to Anthropic, a third-party AI
        provider, through our secure server. Your conversation history is included so
        Kuma has context.
      </Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
        style={{
          fontSize: SIZE.xs,
          color: colors.mutedHi,
          fontFamily: fonts.regular,
          lineHeight: 17,
          marginBottom: SPACE.lg,
        }}
      >
        Your data is sent only to generate Kuma&apos;s replies. You can keep using the rest of the
        app without this.
      </Text>
      <Pressable
        onPress={onAgree}
        style={{
          backgroundColor: colors.em,
          borderRadius: RADIUS.md,
          paddingVertical: SPACE.lg,
          minHeight: 50,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
          style={{
            fontSize: SIZE.md,
            fontWeight: '800',
            color: onAccent,
            fontFamily: fonts.extrabold,
            letterSpacing: -0.13,
          }}
        >
          I Agree
        </Text>
      </Pressable>
      <Pressable
        onPress={onDismiss}
        style={{
          paddingVertical: SPACE.md,
          minHeight: 44,
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: SPACE.sm,
        }}
      >
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
          style={{ fontSize: SIZE.sm, fontWeight: '700', color: colors.mutedHi, fontFamily: fonts.bold }}
        >
          Not now
        </Text>
      </Pressable>
    </View>
  );
}
