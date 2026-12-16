// The compound page's "What studies used" section (D20). Data and rules: lib/studyDosing.ts.
import React from 'react';
import { Linking, Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, TYPE } from '../../lib/theme';
import { Icon, type IconName } from '../Icon';
import { sourceLabel, sourceUrl, type StudyDosing as Data, type StudyRow } from '../../lib/studyDosing';

const FIXED_LINE = 'What published studies used. DOSR-AI is a logger, not advice.';
const DOCTOR_LINE = 'Not medical advice. Talk to your doctor before you start, stop or change anything.'; // safety line, his call 11-18

function Row({ r, first, accent }: { r: StudyRow; first: boolean; accent: string }) {
  const { colors } = useTheme();
  const meta = [r.length, r.result].filter(Boolean).join(' · ');
  return (
    <View style={{ flexDirection: 'row', gap: SPACE.md, paddingVertical: SPACE.md, borderTopWidth: first ? 0 : 1, borderTopColor: colors.border }}>
      <View style={{ width: 120 /* own geometry: dose column, fits '4.21–140.45' on two lines */ }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.md, color: colors.white, letterSpacing: -0.5 }}>{r.dose}</Text>
        {!!r.per && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.caption, color: colors.mutedHi, marginTop: SPACE.xs }}>{r.per}</Text>}
      </View>
      <View style={{ flex: 1, gap: SPACE.xs }}>
        {!!r.model && (
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowSub, color: colors.mutedHi }}>{r.model === 'animal' ? 'ANIMAL STUDY' : 'LAB STUDY'}</Text>
        )}
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.text, lineHeight: 18 }}>{r.who}</Text>
        {!!meta && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.caption, color: colors.mutedHi }}>{meta}</Text>}
        <Pressable
          onPress={() => { Linking.openURL(sourceUrl(r.source)).catch(() => {}); }}
          accessibilityRole="link"
          accessibilityLabel={`Open source: ${sourceLabel(r.source)}`}
          style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', minHeight: 44 }}
        >
          {/* D25: the label wraps inside the row; the icon keeps a fixed 44pt box at the right edge, never pushed off-screen. */}
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowSub, color: accent, flex: 1, minWidth: 0 }}>{sourceLabel(r.source)}</Text>
          <View style={{ width: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' }}>
            <Icon name="share" size={12} color={accent} strokeWidth={2.2} />
          </View>
        </Pressable>
      </View>
    </View>
  );
}

export function StudyDosing({ data, accent, header }: {
  data: Data | undefined;
  accent: string;
  header: (label: string, color: string, icon: IconName) => React.ReactNode;
}) {
  const { colors } = useTheme();
  const rows = data?.rows ?? [];
  const human = !!data?.humanStudy && rows.some((r) => !r.model);
  return (
    <View>
      {header('What studies used', accent, 'book')}
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.caption, color: colors.mutedHi, marginBottom: SPACE.sm }}>{FIXED_LINE}</Text>
      <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md }}>
        {!human && (
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.body, color: colors.text, paddingTop: SPACE.md, paddingBottom: rows.length ? 0 : SPACE.md }}>
            {data?.humanStudy
              ? 'Published human studies exist, but none we checked states a dose in its summary.'
              : 'No published human dosing study found.'}
          </Text>
        )}
        {rows.map((r, i) => <Row key={i} r={r} first={i === 0 && human} accent={accent} />)}
      </View>
      <View style={{ marginTop: SPACE.sm, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, backgroundColor: colors.amberDim, borderWidth: 1, borderColor: colors.amberLine, borderRadius: RADIUS.sm, flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.sm }}>
        <Icon name="warn" size={11} color={colors.amber} strokeWidth={2} />
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.xs, color: colors.amber, fontFamily: fonts.semibold, lineHeight: 16, letterSpacing: -0.05 }}>{DOCTOR_LINE}</Text>
      </View>
    </View>
  );
}
