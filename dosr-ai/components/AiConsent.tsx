// What a cloud AI feature sends and to whom, asked before the first thing leaves the phone. Only the words
// and the two buttons, so it sits in a sheet, a card or a page. The words: KumaConsent, FoodAiConsent, LabScanConsent.
import React from 'react';
import { Text, View } from 'react-native';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../lib/theme';
import { useTheme } from '../lib/ThemeContext';
import { Icon, type IconName } from './Icon';
import { useOnAccent } from './nutrition/kit';
import { Pressable } from './Pressable';

export function AiConsent({ title, body, fine, agree = 'I Agree', onAgree, onDismiss }: { /** None where the page's own header says it. */ title?: string; /** Several = paragraphs. */ body: string | string[]; fine: string; agree?: string; onAgree: () => void; onDismiss: () => void }) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills, by contrast (E14)
  return (
    <View>
      {!!title && <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginBottom: SPACE.md }}>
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
          {title}
        </Text>
      </View>}
      {[body].flat().map((words) => <Text key={words} maxFontSizeMultiplier={TEXT_SCALE_CAP}
        style={{
          fontSize: SIZE.sm,
          color: colors.text,
          fontFamily: fonts.regular,
          lineHeight: 20,
          marginBottom: SPACE.md,
        }}
      >
        {words}
      </Text>)}
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
        style={{
          fontSize: SIZE.xs,
          color: colors.mutedHi,
          fontFamily: fonts.regular,
          lineHeight: 17,
          marginBottom: SPACE.lg,
        }}
      >
        {fine}
      </Text>
      <Pressable
        onPress={onAgree}
        accessibilityRole="button"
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
          {agree}
        </Text>
      </Pressable>
      <Pressable
        onPress={onDismiss}
        accessibilityRole="button"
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
