// "Since you started" on a compound's Library page (tunneling lab P1QA1Rh4tMyHhc3vUCNgwd, part A).
// Only drawn when the compound sits in one of the user's stacks. One bar per day since that
// stack began, then on schedule, feel and weight, each line only when it has data. Facts only:
// no verdict on whether it works. Report style, like the Stacks card: hairlines, no boxes in boxes,
// colour only where it means something (accent = a logged day). Numbers come from lib/compoundRun.
import React, { useMemo } from 'react';
import { Text, View, type TextStyle } from 'react-native';
import { useTheme } from '../../lib/ThemeContext';
import { useDepth } from '../../lib/depth';
import { useAppData, useDoses, useStack, useBodyLogs, usePrefs } from '../../lib/AppDataContext';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { localDateStr, parseLocalDate } from '../../lib/dates';
import { compoundRun, type RunDay } from '../../lib/compoundRun';
import { SYMPTOMS, type Symptom } from '../../lib/symptoms';
import type { Dose } from '../../lib/streak';

const NUM: TextStyle = { fontVariant: ['tabular-nums'] };
const LB = 2.20462;
const BAR_H = 28;

const dateLabel = (key: string) => parseLocalDate(key).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const addDays = (key: string, n: number) => {
  const d = parseLocalDate(key);
  d.setDate(d.getDate() + n);
  return localDateStr(d);
};

function Bar({ state }: { state: RunDay }) {
  const { colors } = useTheme();
  const base = { flex: 1, maxWidth: 10, borderRadius: 2 };
  if (state === 'logged') return <View style={[base, { height: BAR_H, backgroundColor: colors.em }]} />;
  if (state === 'missed') return <View style={[base, { height: BAR_H, backgroundColor: colors.borderHi }]} />;
  if (state === 'due') return <View style={[base, { height: BAR_H, borderWidth: 1, borderColor: colors.white }]} />;
  // Not a dose day: a low stub, so the strip still reads as one bar per day.
  return <View style={[base, { height: 4, backgroundColor: colors.border }]} />;
}

function Fact({ label, value, sub }: { label: string; value: string; sub?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.md, paddingVertical: SPACE.md, borderTopWidth: 1, borderTopColor: colors.border }}>
      {/* D25: the label wraps by word at large text instead of clipping to "ON SCHE…"; minWidth keeps the value column aligned. */}
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={2} style={{ ...TYPE.kicker, color: colors.mutedHi, minWidth: 92, maxWidth: '40%' }}>
        {label}
      </Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, minWidth: 0, ...NUM, fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>
        {value}
        {sub ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.regular, fontWeight: '400', color: colors.mutedHi }}>{` ${sub}`}</Text> : null}
      </Text>
    </View>
  );
}

export function RunCard({ compound }: { compound: string }) {
  const { colors } = useTheme();
  const depth = useDepth();
  const { customSymptoms } = useAppData();
  const { doses } = useDoses();
  const { protocols } = useStack();
  const { symptomEntries, weights } = useBodyLogs();
  const { unitSystem } = usePrefs();
  const today = localDateStr();
  const run = useMemo(
    () => compoundRun(compound, protocols, (doses || []) as Dose[], symptomEntries || [], weights || [], today),
    [compound, protocols, doses, symptomEntries, weights, today],
  );
  if (!run) return null;

  const imp = unitSystem === 'imperial';
  const feelName = run.feel
    ? ([...SYMPTOMS, ...(customSymptoms || [])] as Symptom[]).find((s) => s.id === run.feel!.top.symptomId)?.name
    : undefined;
  const delta = run.weight ? (run.weight.toKg - run.weight.fromKg) * (imp ? LB : 1) : 0;
  const deltaText = `${delta > 0 ? '+' : delta < 0 ? '−' : '±'}${Math.abs(delta).toFixed(1)} ${imp ? 'lb' : 'kg'}`;
  const showBars = run.bars.length > 1;
  const firstShown = addDays(today, -(run.bars.length - 1));
  const hasFacts = !!(run.schedule || run.feel || run.weight);
  const head = run.day === 0 ? `Starts ${dateLabel(run.start)}` : `Day ${run.day}`;

  return (
    <View style={[{ borderWidth: 1, borderRadius: RADIUS.lg, paddingHorizontal: SPACE.lg, paddingTop: SPACE.lg, paddingBottom: hasFacts ? SPACE.xs : SPACE.lg }, depth.card]}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.sm }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.mutedHi }}>Since you started</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={2} style={{ flex: 1, minWidth: 0, textAlign: 'right', ...TYPE.rowSub, ...NUM, color: colors.mutedHi }}>
          {`${head} · ${run.stack.name}`}
        </Text>
      </View>

      {showBars ? (
        <View style={{ marginTop: SPACE.md, gap: SPACE.sm }}>
          <View
            accessible
            accessibilityLabel={`${run.bars.filter((b) => b === 'logged').length} of the last ${run.bars.length} days logged`}
            style={{ height: BAR_H, flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}
          >
            {run.bars.map((b, i) => ( // index key: static list (one bar per day, oldest first)
              <Bar key={i} state={b} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowSub, color: colors.muted }}>{dateLabel(firstShown)}</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowSub, color: colors.muted }}>Today</Text>
          </View>
        </View>
      ) : (
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.caption, color: colors.mutedHi, marginTop: SPACE.sm }}>
          {run.day === 0 ? 'Your days show here once it starts.' : 'Day one. A bar a day shows here from tomorrow.'}
        </Text>
      )}

      {hasFacts ? (
      <View style={{ marginTop: SPACE.md }}>
        {run.schedule ? <Fact label="On schedule" value={`${run.schedule.kept} of ${run.schedule.due}`} sub="dose days logged" /> : null}
        {run.feel ? (
          <Fact
            label="Feel"
            value={`${run.feel.count} check-in${run.feel.count === 1 ? '' : 's'}`}
            sub={feelName ? `· ${feelName} ${run.feel.top.n}×` : undefined}
          />
        ) : null}
        {run.weight ? <Fact label="Weight" value={deltaText} sub={`since ${dateLabel(run.weight.from)}`} /> : null}
      </View>
      ) : null}
    </View>
  );
}
