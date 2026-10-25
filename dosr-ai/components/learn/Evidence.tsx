// Evidence badge — how solid the research behind a lesson is. Strong = reviews
// or position stands agree · Mixed = studies disagree or it's coaching
// consensus · Early = small, animal or lab studies. Grades are drafts until
// Alex signs them off (lab section 14).
import React from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, TYPE } from '../../lib/theme';
import type { Evidence } from '../../lib/learn/types';

export function EvidenceBadge({ evidence }: { evidence: Evidence }) {
  const { colors } = useTheme();
  const strong = evidence === 'Strong';
  const early = evidence === 'Early';
  return (
    <View
      style={{
        borderRadius: 6,
        paddingVertical: 3,
        paddingHorizontal: 6,
        backgroundColor: strong ? colors.em : 'transparent',
        borderWidth: strong ? 0 : 1,
        borderStyle: early ? 'dashed' : 'solid',
        borderColor: early ? colors.mutedHi : colors.em,
      }}
    >
      <Text style={{ ...TYPE.kicker, fontSize: 9, letterSpacing: 0.9, color: strong ? '#000' : early ? colors.mutedHi : colors.em }}>
        {evidence} evidence
      </Text>
    </View>
  );
}

export function SourceLine({ source }: { source: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'baseline' }}>
      <Text style={{ fontFamily: fonts.mono, fontSize: 9.5, letterSpacing: 1, color: colors.muted }}>SOURCE</Text>
      <Text style={{ ...TYPE.caption, flex: 1, color: colors.mutedHi }}>{source}</Text>
    </View>
  );
}
