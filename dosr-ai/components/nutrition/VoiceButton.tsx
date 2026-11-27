// The Quick log mic (11-10): Alex's round accent button between Snap and Scan, back now that voice
// works. Tap to talk, tap again to stop (it also stops on its own when you pause). While it listens
// the mic turns into a stop square inside a ring, and the words appear in the text box as you speak.
import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { Pressable } from '../Pressable';
import { haptic } from '../../lib/haptics';
import { A, BOLD, useKit } from './kit';
import { RADIUS, SIZE } from '../../lib/theme';

export function VoiceButton({ listening, onPress }: { listening: boolean; onPress: () => void }) {
  const k = useKit();
  return (
    <View style={{ width: 86, height: 86, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: listening ? k.accent : 'transparent' }}>
      <Pressable
        onPress={() => {
          haptic('light');
          onPress();
        }}
        accessibilityRole="button"
        accessibilityLabel={listening ? 'Stop listening' : 'Say it: tell us what you ate'}
        accessibilityState={{ busy: listening }}
        style={{ width: 74, height: 74, borderRadius: RADIUS.pill, backgroundColor: k.accent, borderBottomWidth: 6, borderBottomColor: k.accentEdge, alignItems: 'center', justifyContent: 'center' }}
      >
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={k.onAccent} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
          {listening ? (
            <Rect x={6} y={6} width={12} height={12} rx={3} fill={k.onAccent} />
          ) : (
            <>
              <Rect x={9} y={3} width={6} height={11} rx={3} />
              <Path d="M5 11a7 7 0 0014 0M12 18v3" />
            </>
          )}
        </Svg>
      </Pressable>
    </View>
  );
}

/** The line under the mode buttons: "Listening…" while it listens, or what went wrong. */
export function VoiceStatus({ listening, error }: { listening: boolean; error: string | null }) {
  const k = useKit();
  if (listening) return <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.accent, textAlign: 'center' }}>Listening… tap to stop</Text>;
  if (error) return <Text style={{ fontSize: SIZE.sm, lineHeight: 16, ...BOLD, color: A.muted, textAlign: 'center' }}>{error}</Text>;
  return null;
}
