import React from 'react';
import { Text, View } from 'react-native';
import { Icon } from '../Icon';
import { A, BOLD, Btn, useKit } from '../nutrition/kit';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';

// ── Free account (E3, his call C7, 12-12): "we don't tell them it's locked; when they click on it they
// find out." No lock on the tab. Opened, the header and the shelves show their own data; under them one
// plain Pro card (the Labs › Bloodwork locked card, in this screen's kit) says what Pro adds and opens the
// shared paywall, where the price is. The rest of the page sits dimmed under it, untouchable, so they see
// what they'd get. Logs stay free (History); the free photo row still works, and the
// weekly check-in stays free above this card (E7, his C10/C11).
export function ProgressLocked({ onUnlock }: { onUnlock: () => void }) {
  const kit = useKit();
  return (
    <View style={{ alignItems: 'center', borderRadius: RADIUS.lg, borderWidth: 1, borderColor: kit.line2, backgroundColor: kit.card, paddingTop: SPACE.xl, paddingHorizontal: SPACE.lg, paddingBottom: SPACE.lg }}>
      <View style={{ width: 44, height: 44, borderRadius: RADIUS.md, backgroundColor: `${kit.accent}14`, borderWidth: 1, borderColor: `${kit.accent}66`, alignItems: 'center', justifyContent: 'center', marginBottom: SPACE.md }}>
        <Icon name="lock" size={SIZE.lg} color={kit.accent} />
      </View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 1.1, color: kit.accent }}>PRO</Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, ...BOLD, color: kit.white, letterSpacing: -0.3, textAlign: 'center', marginTop: SPACE.xs }}>Progress is part of Pro</Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: kit.text, fontFamily: fonts.regular, lineHeight: 19, textAlign: 'center', marginTop: SPACE.sm, maxWidth: 300 }}>
        See what moved this week.
      </Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: A.muted, fontFamily: fonts.regular, textAlign: 'center', marginTop: SPACE.sm }}>
        Everything you log stays free in History.
      </Text>
      <Btn kind="primary" size="lg" label="Unlock with Pro" onPress={onUnlock} style={{ alignSelf: 'stretch', marginTop: SPACE.lg }} />
    </View>
  );
}
