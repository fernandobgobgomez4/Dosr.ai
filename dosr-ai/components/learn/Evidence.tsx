// Evidence badge — how solid the research behind a lesson is. Strong = reviews
// or position stands agree · Mixed = studies disagree or it's coaching
// consensus · Early = small, animal or lab studies. Grades are drafts until
// Alex signs them off (lab section 14).
import React from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../../lib/ThemeContext';
import { useOnAccent } from '../nutrition/kit';
import { fonts, RADIUS, SIZE, SPACE, TYPE } from '../../lib/theme';
import type { Evidence } from '../../lib/learn/types';

export function EvidenceBadge({ evidence }: { evidence: Evidence }) {
  const { colors } = useTheme();
  const strong = evidence === 'Strong';
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C5 #3)
  const early = evidence === 'Early';
  return (
    <View
      style={{
        borderRadius: RADIUS.sm,
        // own geometry: a small badge pill beside the caption
        paddingVertical: SPACE.xs,
        paddingHorizontal: SPACE.sm,
        backgroundColor: strong ? colors.em : 'transparent',
        borderWidth: strong ? 0 : 1,
        borderStyle: early ? 'dashed' : 'solid',
        borderColor: early ? colors.mutedHi : colors.em,
      }}
    >
      <Text style={{ ...TYPE.kicker, letterSpacing: 0.9, color: strong ? onAccent : early ? colors.mutedHi : colors.em }}>
        {evidence} evidence
      </Text>
    </View>
  );
}

export function SourceLine({ source }: { source: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: SPACE.sm, alignItems: 'baseline' }}>
      <Text style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 1, color: colors.muted }}>SOURCE</Text>
      <Text style={{ ...TYPE.caption, flex: 1, color: colors.mutedHi }}>{source}</Text>
    </View>
  );
}
