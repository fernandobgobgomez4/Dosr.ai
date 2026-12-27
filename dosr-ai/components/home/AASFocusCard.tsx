// Steroid / SARM focus card on Home (lab FX1FC5VGTKrscUjT5e7pUy, his calls 11-04):
// on cycle = labs due, hematocrit gauge, BP, years of use; coming off = recovery
// labs, weekly mood check, support + 988; off = recovery check, fertility, BP
// chart with the phases as bands. "Something feels wrong?" on every phase.
// Harm reduction only — never doses, cycles, stacks, PCT or sourcing.
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { useRouter } from 'expo-router';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP, type Palette } from '../../lib/theme';
import { useHoldsTour } from '../../lib/tourFlags';
import { haptic } from '../../lib/haptics';
import { localDateStr, parseLocalDate } from '../../lib/dates';
import { BP_TONE, bpCategory, useBloodPressure, type BPEntry } from '../../lib/bloodPressure';
import { HCT, hctLines, hctNote, PHASE_COLOR, PHASE_LABEL, phaseBands, phaseTag, RECOVERY_LAB_IDS, type PhaseMark, type useAASMode } from '../../lib/aasMode';
import { BLOODWORK_PANELS, judgeMarker } from '../../lib/bloodworkPanels';
import { useFoodSetup } from '../../lib/AppDataContext';
import { AASLabsSheet, AddSexLine, PhaseSheet, useLatestMarkers } from '../AASSheets';
import { RedFlagSheet } from '../RedFlagSheet';
import { FeelSheet } from '../FeelSheet';

type Mode = ReturnType<typeof useAASMode>;
const TT = BLOODWORK_PANELS.flatMap((p) => p.markers).find((m) => m.id === 'tt')!;
const daysAgo = (d: string) => Math.round((parseLocalDate(localDateStr()).getTime() - parseLocalDate(d).getTime()) / 86_400_000);
const shortName = (n: string) => n.replace(/\s*\(.*\)\s*/, '').replace(/^Testosterone /, 'Test ');

export function AASFocusCard({ mode, onLogBP }: { mode: Mode; onLogBP: () => void }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { entries, latest } = useBloodPressure();
  const recovery = useLatestMarkers(RECOVERY_LAB_IDS);
  const hctVal = useLatestMarkers(HCT_IDS).hct;
  const sex = useFoodSetup().demographics?.gender ?? undefined;
  const [sheet, setSheet] = useState<'labs' | 'phase' | 'red' | 'mood' | null>(null);
  useHoldsTour(!!sheet);
  const { cur, labs, years, suggestion } = mode;
  const pc = PHASE_COLOR[cur.phase];

  const btn = (label: string, onPress: () => void) => (
    <Pressable
      onPress={() => {
        haptic('light');
        onPress();
      }}
      style={[styles.btn, { borderColor: colors.emLine, backgroundColor: colors.emDim }]}
    >
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.btnText, { color: colors.em }]}>{label}</Text>
    </Pressable>
  );
  const sep = { borderTopWidth: 1, borderTopColor: colors.border };

  const bpRow = (
    <Pressable onPress={onLogBP} feel="none" style={[styles.row, sep]}>
      <View style={{ flex: 1 }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.t, { color: colors.ink }]}>{latest ? `Blood pressure ${latest.sys}/${latest.dia}` : 'Blood pressure'}</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.s, { color: latest ? BP_TONE[bpCategory(latest.sys, latest.dia).tone] : colors.mutedHi }]}>
          {latest ? `${bpCategory(latest.sys, latest.dia).label} · ${daysAgo(latest.date) === 0 ? 'today' : `${daysAgo(latest.date)}d ago`}` : 'Weekly is enough · not logged yet'}
        </Text>
      </View>
      {btn('Log BP', onLogBP)}
    </Pressable>
  );

  const labsLine = labs && (
    <>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.title, { color: labs.days < 0 ? colors.amber : colors.ink }]}>
        {labs.label} {labs.days < 0 ? `${-labs.days} days past due` : labs.days === 0 ? 'due today' : `in ${labs.days} days`}
      </Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.s, { color: colors.mutedHi }]}>
        {cur.phase === 'on' ? 'hematocrit · lipids · liver · kidney · estradiol' : 'testosterone · LH · FSH'}
      </Text>
    </>
  );

  const tt = recovery.tt;
  // Judged like Labs (E10): the lab's range when printed, else the typical one for the user's sex; null = no range.
  const ttStatus = tt ? judgeMarker(TT, tt.v, sex, tt.meta).status : null;
  const ttJudged = !!ttStatus;
  const ttOk = ttJudged && ttStatus !== 'low' && ttStatus !== 'low-far';

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.emLine }]}>
      <View style={styles.head}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.em, flex: 1 }]} numberOfLines={1}>
          Focus · {mode.compounds.slice(0, 2).map(shortName).join(' + ')}
          {mode.compounds.length > 2 ? ` +${mode.compounds.length - 2}` : ''}
        </Text>
        <Pressable onPress={() => setSheet('phase')} style={[styles.phase, { borderColor: `${pc}55`, backgroundColor: `${pc}14` }]}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.phaseText, { color: pc }]}>{phaseTag(cur)} ▾</Text>
        </Pressable>
      </View>

      {suggestion && (
        <View style={[styles.suggest, { borderColor: `${PHASE_COLOR[suggestion.to]}55`, backgroundColor: `${PHASE_COLOR[suggestion.to]}10` }]}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.sugText, { color: colors.text }]}>{suggestion.text}</Text>
          <View style={{ flexDirection: 'row', gap: SPACE.sm, marginTop: SPACE.sm }}>
            <Pressable
              onPress={() => {
                haptic('light');
                mode.setPhase(suggestion.to);
              }}
              style={[styles.btn, { borderColor: `${PHASE_COLOR[suggestion.to]}66`, backgroundColor: `${PHASE_COLOR[suggestion.to]}1f` }]}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.btnText, { color: PHASE_COLOR[suggestion.to] }]}>Yes, {PHASE_LABEL[suggestion.to].toLowerCase()}</Text>
            </Pressable>
            <Pressable onPress={() => mode.dismiss(suggestion.key)} style={[styles.btn, { borderColor: colors.borderHi }]}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.btnText, { color: colors.mutedHi }]}>Not now</Text>
            </Pressable>
          </View>
        </View>
      )}

      {cur.phase === 'on' && (
        <>
          {labsLine}
          <Pressable onPress={() => setSheet('labs')} feel="none" style={[styles.row, { marginTop: SPACE.xs }]}>
            <View style={{ flex: 1 }}>
              {hctVal ? (
                <>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.t, { color: colors.ink }]}>Hematocrit {hctVal.v}%</Text>
                  <HctGauge v={hctVal.v} sex={sex} />
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.s, { color: toneOf(colors)[hctNote(hctVal.v, sex, hctVal.meta).tone] }]}>{hctNote(hctVal.v, sex, hctVal.meta).text}</Text>
                  <AddSexLine />
                </>
              ) : (
                <>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.t, { color: colors.ink }]}>Hematocrit</Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.s, { color: colors.mutedHi }]}>The number to watch on cycle · not logged yet</Text>
                </>
              )}
            </View>
            {btn('Labs ›', () => setSheet('labs'))}
          </Pressable>
          {bpRow}
          <Pressable onPress={() => setSheet('phase')} feel="none" style={[styles.row, sep]}>
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.t, { color: colors.ink }]}>Years of use {years.toFixed(1)}</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.s, { color: colors.mutedHi }]}>Heart risk builds with total years. Ask a doctor about a heart scan.</Text>
            </View>
          </Pressable>
        </>
      )}

      {cur.phase === 'coming' && (
        <>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.title, { color: colors.ink }]}>Your recovery</Text>
          <Pressable onPress={() => setSheet('labs')} feel="none" style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.t, { color: colors.ink }]}>Testosterone · LH · FSH</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.s, { color: colors.mutedHi }]}>
                {labs ? (labs.days > 0 ? `Check in ${labs.days} days (about 3 months after stopping)` : 'Check now: about 3 months after stopping') : 'Results logged · keep checking with your doctor'}
              </Text>
            </View>
            {btn('Labs ›', () => setSheet('labs'))}
          </Pressable>
          <Pressable onPress={() => setSheet('mood')} feel="none" style={[styles.row, sep]}>
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.t, { color: colors.ink }]}>How&apos;s your mood this week?</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.s, { color: colors.mutedHi }]}>Low mood, low drive and cravings are common now</Text>
            </View>
            {btn('Check in', () => setSheet('mood'))}
          </Pressable>
          {bpRow}
          <View style={[styles.support, { borderColor: 'rgba(167,139,250,0.3)', backgroundColor: 'rgba(167,139,250,0.07)' }]}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.why, { color: '#ddd6fe', marginTop: 0 }]}>
              Coming off is hard for a lot of people, and it&apos;s temporary for most. If you&apos;re struggling, talk to someone. If you have thoughts of harming yourself, call or text{' '}
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.extrabold }}>988</Text> (US) now.
            </Text>
          </View>
        </>
      )}

      {cur.phase === 'off' && (
        <>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.title, { color: colors.ink }]}>Recovery check</Text>
          <Pressable onPress={() => setSheet('labs')} feel="none" style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.t, { color: colors.ink }]}>{tt ? `Testosterone ${tt.v} ${TT.unit}${ttOk ? ' ✓' : ''}` : 'Testosterone'}</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.s, { color: tt && ttJudged ? (ttOk ? colors.green : colors.amber) : colors.mutedHi }]}>
                {tt ? (!ttJudged ? 'No range to judge it against' : ttOk ? 'Back in range' : 'Still below range') : 'Not logged yet'} · most men recover within about 3 months
              </Text>
            </View>
            {btn('Labs ›', () => setSheet('labs'))}
          </Pressable>
          <View style={[styles.row, sep]}>
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.t, { color: colors.ink }]}>Fertility</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.s, { color: colors.mutedHi }]}>Sperm often takes about a year to recover. Planning kids? Talk to a doctor first.</Text>
            </View>
          </View>
          {bpRow}
          {entries.length >= 3 && <BPPhaseChart entries={entries} history={mode.history} cur={cur} />}
        </>
      )}

      <Pressable
        onPress={() => {
          haptic('light');
          setSheet('red');
        }}
        style={{ marginTop: SPACE.md, alignSelf: 'flex-start' }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs }}>
          <Icon name="warn" size={SIZE.sm} color={styles.red.color} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.red, { flexShrink: 1 }]}>Something feels wrong?</Text>
        </View>
      </Pressable>
      <Pressable onPress={() => router.push({ pathname: '/learn/path/[id]', params: { id: 'anabolics' } })} hitSlop={{ right: 16 }} style={{ marginTop: SPACE.sm, alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.red, { color: colors.em }]}>Learn: Health on anabolics ›</Text>
      </Pressable>

      {sheet === 'labs' && <AASLabsSheet onClose={() => setSheet(null)} />}
      {sheet === 'red' && <RedFlagSheet onClose={() => setSheet(null)} />}
      {sheet === 'mood' && <FeelSheet compound="" variant="mood" onClose={() => setSheet(null)} />}
      {sheet === 'phase' && (
        <PhaseSheet phase={cur.phase} priorYears={mode.priorYears} onPick={mode.setPhase} onPriorYears={mode.setPriorYears} onClose={() => setSheet(null)} />
      )}
    </View>
  );
}

const HCT_IDS = ['hct'] as const;
/** The Hct tones in the live look (E9: read from the theme, not fixed at Dark). */
const toneOf = (c: Palette) => ({ ok: c.green, warn: c.amber, high: c.red }) as const;

/** Green to the ask line, amber to the urgent line, red past it (men 52/60, women 48/56); the white tick is
 *  their last value. */
function HctGauge({ v, sex }: { v: number; sex?: string }) {
  const { colors } = useTheme();
  const { ask, urgent } = hctLines(sex);
  const span = HCT.max - HCT.low;
  const at = (x: number) => `${((Math.max(HCT.low, Math.min(HCT.max, x)) - HCT.low) / span) * 100}%` as const;
  return (
    <View style={{ marginTop: SPACE.sm }}>
      <View style={styles.gauge}>
        <View style={{ flex: ask - HCT.low, backgroundColor: colors.green, borderTopLeftRadius: 4, borderBottomLeftRadius: 4 }} />
        <View style={{ flex: urgent - ask, backgroundColor: colors.amber }} />
        <View style={{ flex: HCT.max - urgent, backgroundColor: colors.red, borderTopRightRadius: 4, borderBottomRightRadius: 4 }} />
        <View style={[styles.tick, { left: at(v), backgroundColor: colors.ink }]} />
      </View>
      <View style={{ height: 14, marginTop: SPACE.xs }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.gl, { color: colors.mutedHi, left: 0 }]}>{HCT.low}%</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.gl, { color: colors.mutedHi, left: at(ask), transform: [{ translateX: -10 }] }]}>{ask} ask</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.gl, { color: colors.mutedHi, left: at(urgent), transform: [{ translateX: -10 }] }]}>{urgent} urgent</Text>
      </View>
    </View>
  );
}

/** Blood pressure over the last 16 weeks with each phase as a band. */
function BPPhaseChart({ entries, history, cur }: { entries: BPEntry[]; history: PhaseMark[]; cur: PhaseMark }) {
  const { colors } = useTheme();
  const today = localDateStr();
  const fromD = new Date();
  fromD.setDate(fromD.getDate() - 112);
  const from = localDateStr(fromD);
  const pts = useMemo(() => [...entries].filter((e) => e.date >= from).sort((a, b) => (a.date < b.date ? -1 : 1)), [entries, from]);
  const bands = useMemo(() => phaseBands(history, cur, from, today), [history, cur, from, today]);
  if (pts.length < 2) return null;
  const W = 300;
  const H = 74;
  const t0 = parseLocalDate(from).getTime();
  const t1 = parseLocalDate(today).getTime();
  const x = (d: string) => 8 + ((parseLocalDate(d).getTime() - t0) / Math.max(1, t1 - t0)) * (W - 16);
  const lo = Math.min(110, ...pts.map((p) => p.sys)) - 4;
  const hi = Math.max(145, ...pts.map((p) => p.sys)) + 4;
  const y = (v: number) => H - 8 - ((v - lo) / (hi - lo)) * (H - 20);
  return (
    <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} style={{ marginTop: SPACE.sm }}>
      <Rect x={0} y={0} width={W} height={H} rx={8} fill={colors.surface} />
      {bands.map((b, i) => ( // index key: chart marks, read-only
        <React.Fragment key={i}>
          <Rect x={x(b.from)} y={0} width={Math.max(1, x(b.to) - x(b.from))} height={H} fill={PHASE_COLOR[b.phase]} opacity={0.1} />
          <SvgText x={x(b.from) + 4} y={10} fontSize={8} fontFamily={fonts.regular} fill={PHASE_COLOR[b.phase]}>
            {PHASE_LABEL[b.phase].toUpperCase()}
          </SvgText>
        </React.Fragment>
      ))}
      <Line x1={8} x2={W - 8} y1={y(130)} y2={y(130)} stroke={colors.amber} strokeDasharray="3 3" strokeWidth={1} />
      <SvgText x={W - 10} y={y(130) - 3} fontSize={8} fontFamily={fonts.mono} textAnchor="end" fill={colors.amber}>
        130
      </SvgText>
      <Polyline fill="none" stroke={colors.ink} strokeWidth={2} points={pts.map((p) => `${x(p.date)},${y(p.sys)}`).join(' ')} />
      {pts.map((p) => (
        <Circle key={p.id} cx={x(p.date)} cy={y(p.sys)} r={2.2} fill={colors.ink} />
      ))}
    </Svg>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  phase: { borderWidth: 1, borderRadius: RADIUS.sm, paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs },
  phaseText: { fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.mono, letterSpacing: 0.8, textTransform: 'uppercase' },
  title: { fontSize: SIZE.lg, fontFamily: fonts.extrabold, letterSpacing: -0.5, marginTop: SPACE.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md },
  t: { fontSize: SIZE.sm, fontFamily: fonts.bold },
  s: { fontSize: SIZE.xs, fontFamily: fonts.mono, marginTop: 2 },
  btn: { borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md },
  btnText: { fontSize: SIZE.sm, fontFamily: fonts.extrabold },
  why: { fontSize: SIZE.sm, lineHeight: 17, fontFamily: fonts.regular, marginTop: SPACE.xs },
  support: { borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.md, marginTop: SPACE.xs },
  suggest: { borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.md, marginTop: SPACE.md },
  sugText: { fontSize: SIZE.sm, fontFamily: fonts.regular, lineHeight: 18 },
  red: { fontSize: SIZE.sm, fontFamily: fonts.bold, color: '#f87171' },
  gauge: { height: 8, borderRadius: 4, flexDirection: 'row', overflow: 'visible' },
  tick: { position: 'absolute', top: -4, width: 3, height: 16, borderRadius: 2, borderWidth: 1, borderColor: '#000', marginLeft: -1.5 }, // on-fill outline; the fill is colors.ink where it renders (E9)
  gl: { position: 'absolute', fontSize: SIZE.xs, fontFamily: fonts.mono },
});
